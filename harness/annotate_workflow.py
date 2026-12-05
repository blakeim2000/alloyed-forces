"""Parallel-agent IRL photo annotation workflow for SO-101 failure modes.

Selects the 1-2 clearest, most complementary evidence photos per failure mode from
`viewer/inspection_report.json` + `docs/robot real images/image_tags.json`, runs
parallel vision agents to localize exact `[ymin, xmin, ymax, xmax]` (0..1000) callout
boxes on `viewer/photos/<name>`, saves `viewer/photo_annotations.json`, and renders
annotated JPEGs to `viewer/annotated/` via `harness/render_annotations.py`.
"""

import importlib.util
import json
import re
from datetime import datetime, timezone
from pathlib import Path


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, str(path))
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


REPO_ROOT = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()
ft_mod = _load_module("failure_tree_parser", REPO_ROOT / "harness" / "failure_tree_parser.py")

REPORT_PATH = REPO_ROOT / "viewer" / "inspection_report.json"
TAGS_PATH = REPO_ROOT / "docs" / "robot real images" / "image_tags.json"
PHOTOS_DIR = REPO_ROOT / "viewer" / "photos"
MANIFEST_PATH = REPO_ROOT / "viewer" / "photo_annotations.json"

TOP_MODEL = args.get("top_model", "inherit")
STD_MODEL = args.get("std_model", "flash")
TOP_N_HIGH_TIER = int(args.get("top_n_high_tier", 12))

# ---------------------------------------------------------------------------
# Phase 1: Select the best 1-2 IRL evidence photos per failure mode
# ---------------------------------------------------------------------------
phase("Select best 1-2 photos per failure mode")

report = json.loads(REPORT_PATH.read_text(encoding="utf-8"))
tags_by_file = ft_mod.load_image_tags(TAGS_PATH)["by_file"]


def pick_best_photos(fm: dict) -> list[str]:
    """Select 1-2 sharpest, most complementary evidence photos for a failure mode."""
    ev = [p for p in fm.get("evidence_photos", []) if (PHOTOS_DIR / p).exists()]
    if not ev:
        return []
    if len(ev) == 1:
        return ev

    # Prefer photos explicitly mentioned by timestamp stem in summary / cross_image_notes
    note_text = f"{fm.get('summary', '')} {fm.get('cross_image_notes', '')}"
    mentioned = []
    for p in ev:
        stem_short = p.replace("20261205_", "").replace(".jpg", "")
        if stem_short in note_text:
            mentioned.append(p)

    # Score photos: mentioned in rationale > close-up/high-visibility of affected parts > distinct view
    part_tokens = {t.strip() for t in str(fm.get("part_id", "")).replace("/", ",").split(",") if t.strip()}

    def score_photo(fname: str) -> tuple:
        tag = tags_by_file.get(fname, {})
        is_mentioned = 1 if fname in mentioned else 0
        primary_hits = len(part_tokens.intersection(tag.get("primary_parts", [])))
        view = (tag.get("view") or "").lower()
        is_closeup = 1 if any(k in view for k in ("close", "macro", "square-on", "straight-on", "rear", "front")) else 0
        is_overview = 1 if "overview" in view or "top-down" in view else 0
        # Slight boost for Batch 2 diagnostic shots (135xxx) when they directly illustrate base/horn/macro
        is_batch2 = 1 if "_135" in fname else 0
        return (is_mentioned, primary_hits, is_closeup, is_batch2, is_overview)

    ranked = sorted(ev, key=score_photo, reverse=True)
    # Decide 2 photos for Confirmed/Suspected/top entries with >=2 distinct views, 1 photo for purely secondary inconclusive
    want_two = fm.get("status") in ("confirmed", "suspected") or fm.get("priority_rank", 99) <= 15 or fm.get("status") == "not_detected"
    if not want_two:
        return ranked[:1]

    chosen = [ranked[0]]
    first_view = (tags_by_file.get(ranked[0], {}).get("view") or "").lower()
    # Pick a second photo with a complementary view (avoid near-identical consecutive angles if another exists)
    for cand in ranked[1:]:
        cand_view = (tags_by_file.get(cand, {}).get("view") or "").lower()
        # Check token overlap of view descriptions to encourage distinct angles
        w1 = set(re.findall(r"[a-z]{4,}", first_view))
        w2 = set(re.findall(r"[a-z]{4,}", cand_view))
        overlap = len(w1 & w2) / max(1, len(w1 | w2))
        if overlap < 0.65:
            chosen.append(cand)
            break
    if len(chosen) < 2:
        chosen.append(ranked[1])
    return chosen


jobs = []
for fm in report.get("validated_failure_modes", []):
    picked = pick_best_photos(fm)
    if not picked:
        continue
    jobs.append((fm, picked))
    log(f"#{fm['priority_rank']:02d} {fm['failure_mode_id']:5s} [{fm['status']:12s}] -> {', '.join(picked)}")

log(f"Selected {sum(len(p) for _, p in jobs)} photos across {len(jobs)} visually-evidenced failure modes.")


# ---------------------------------------------------------------------------
# Phase 2: Parallel Vision Agents for Pinpoint IRL Bounding-Box Localization
# ---------------------------------------------------------------------------
phase("Localize defects on IRL photos (parallel agents)")

ANN_SCHEMA = {
    "type": "object",
    "properties": {
        "priority_rank": {"type": "integer"},
        "failure_mode_id": {"type": "string"},
        "annotated_photos": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "photo": {"type": "string"},
                    "caption": {"type": "string"},
                    "callouts": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "label": {"type": "string"},
                                "shape": {"type": "string", "enum": ["box", "circle"]},
                                "bbox": {
                                    "type": "array",
                                    "items": {"type": "integer"},
                                    "minItems": 4,
                                    "maxItems": 4,
                                },
                                "color_role": {
                                    "type": "string",
                                    "enum": ["critical", "high", "medium", "low", "cleared", "info"],
                                },
                                "detail": {"type": "string"},
                            },
                            "required": ["label", "shape", "bbox", "color_role", "detail"],
                        },
                    },
                },
                "required": ["photo", "caption", "callouts"],
            },
        },
    },
    "required": ["priority_rank", "failure_mode_id", "annotated_photos"],
}


def build_localize_prompt(job) -> str:
    fm, picked = job
    default_role = "cleared" if fm["status"] == "not_detected" else fm.get("severity", "high")
    photo_blocks = []
    for fname in picked:
        abs_path = str(PHOTOS_DIR / fname)
        tag = tags_by_file.get(fname, {})
        photo_blocks.append(
            f"- Photo `{fname}`: call `read_file` on `{abs_path}`\n"
            f"  View context: {tag.get('view', 'n/a')}\n"
            f"  Visible parts: {', '.join(tag.get('parts', []))}"
        )
    return f"""Annotate IRL evidence photo(s) for SO-101 failure mode #{fm['priority_rank']} `{fm['failure_mode_id']}`.

Failure mode details:
- Rank: #{fm['priority_rank']} | Mode: `{fm['failure_mode_id']}` — {fm['failure_mode_title']}
- Affected part(s): `{fm['part_id']}` ({fm['part_name']}) | Joint: `{fm['joint']}`
- Status: `{fm['status']}` | Severity: `{fm['severity']}` | Time to failure: {fm.get('time_to_failure_estimate', '')}
- Finding summary: {fm['summary']}
- Cross-image notes: {fm.get('cross_image_notes', '')}
- Recommended action: {fm.get('recommended_action', '')}

Photo(s) to inspect and annotate (all are 1500x2000 upright portrait JPEGs):
{chr(10).join(photo_blocks)}

Instructions:
1. Call `read_file` on EVERY photo listed above so you inspect the exact image pixels directly.
2. For each photo, place **1 to 3 tight, accurate visual callouts** showing a human engineer EXACTLY where this failure mode (or cleared check / inspection zone) appears in real life!
3. Coordinate format (CRITICAL — read carefully):
   - `bbox` MUST be `[ymin, xmin, ymax, xmax]` as integers in `0..1000` (where `y=0` is the top edge, `y=1000` is the bottom edge, `x=0` is the left edge, `x=1000` is the right edge).
   - Make each box tight and accurate around the specific physical feature (e.g., the unclipped cable entering P5's slot, the white 4-pin JST plug, the overhanging Waveshare board, the suspected radial line on P10's horn plate, the 4 grey putty blobs, the empty front base flange holes, the yellow jumper on B, etc.).
   - Use `shape: "circle"` for small focused points (a screw hole, a JST plug, a yellow jumper, a putty blob, a hairline line) and `shape: "box"` for wider regions/cables/brackets.
4. Labels & captions:
   - `label`: short, punchy callout text (max 38 characters, e.g., `"Unclipped USB in P5 slot"`, `"Unstrained 4-pin JST plug"`, `"Empty front clamp holes"`, `"Yellow jumper verified on B"`).
   - `color_role`: use `"{default_role}"` for primary defect/cleared callouts, and `"info"` for secondary context callouts (e.g., highlighting a nearby intact reference like the rear C-clamps while the primary callout highlights the empty front holes).
   - `detail`: 1 concise sentence explaining what the viewer is looking at in real life and how it relates to the 3D robot model.
   - `caption`: 1 concise sentence (<= 135 chars) summarizing what this specific photo proves about `{fm['failure_mode_id']}`.
5. Return your JSON via `finish` with `priority_rank={fm['priority_rank']}`, `failure_mode_id="{fm['failure_mode_id']}"`, and one entry in `annotated_photos` for every photo listed above."""


results = await parallel(
    jobs,
    lambda job: agent(
        build_localize_prompt(job),
        schema=ANN_SCHEMA,
        role=f"Annotate #{job[0]['priority_rank']} {job[0]['failure_mode_id']}",
        type_name="research",
        model=TOP_MODEL if job[0]["priority_rank"] <= TOP_N_HIGH_TIER else STD_MODEL,
    ),
)

log(f"Received IRL localization coordinates from {len(results)} parallel vision agents.")


# ---------------------------------------------------------------------------
# Phase 3: Save Annotation Manifest (rendered to JPEGs via render_annotations.py)
# ---------------------------------------------------------------------------
phase("Save IRL annotation manifest")

manifest_entries = []
for (fm, picked), res in zip(jobs, results):
    rank = fm["priority_rank"]
    fmid_safe = re.sub(r"[^A-Za-z0-9_-]+", "", fm["failure_mode_id"])
    ttf_short = (fm.get("time_to_failure_estimate") or "").split("(")[0].strip()

    ann_photos = []
    for pa in res.get("annotated_photos", []):
        fname = pa["photo"]
        stem = Path(fname).stem.replace("(", "_").replace(")", "")
        rel_out = f"annotated/{rank:02d}_{fmid_safe}_{stem}.jpg"
        ann_photos.append(
            {
                "photo": fname,
                "annotated_path": rel_out,
                "caption": pa.get("caption", ""),
                "callouts": pa.get("callouts", []),
            }
        )

    manifest_entries.append(
        {
            "priority_rank": rank,
            "failure_mode_id": fm["failure_mode_id"],
            "failure_mode_title": fm["failure_mode_title"],
            "part_id": fm["part_id"],
            "status": fm["status"],
            "severity": fm.get("severity", "medium"),
            "time_to_failure_short": ttf_short,
            "annotated_photos": ann_photos,
        }
    )

manifest_doc = {
    "schema_version": 1,
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "run_id": report.get("run_id"),
    "entries": manifest_entries,
}
MANIFEST_PATH.write_text(json.dumps(manifest_doc, indent=2), encoding="utf-8")

total_photos = sum(len(e["annotated_photos"]) for e in manifest_entries)
log(f"Saved {MANIFEST_PATH} with {total_photos} annotated photos across {len(manifest_entries)} failure modes.")

print(
    json.dumps(
        {
            "manifest": str(MANIFEST_PATH),
            "failure_modes_annotated": len(manifest_entries),
            "photos_localized": total_photos,
        },
        indent=2,
    )
)
