"""Antigravity run_workflow parallel-agent harness for SO-101 visual failure-mode inspection.

Triggered with a simple prompt via Args, e.g.:
    Args = {
        "prompt": "look for cracks in this image",
        "images_dir": "docs/robot real images",
        "retag": False,
    }

Pipeline:
  Phase 1: Parse docs/failure_tree.html (+ prompts/diagnostic_prompts.yaml + viewer/annotations.json)
           and map the simple user prompt to applicable failure modes.
  Phase 2: Load or build docs/robot real images/image_tags.json in parallel so every image
           is tagged with its visible SO-101 part IDs (P1..P11, M1..M6, E1..E4, F1..F3, C1..C2).
  Phase 3: Dispatch parallel vision agents across all matching images using the user prompt,
           each image's part tags, and the failure-mode criteria from docs/failure_tree.html.
  Phase 4: Validate and reconcile findings across multi-angle photos, filter false positives,
           and roll up compound/system failure modes (C-1..C-9).
  Phase 5: Compile JSON, Markdown, HTML, and 3D-viewer (viewer/inspection_report.json) reports.
"""

import importlib.util
import json
from datetime import datetime, timezone
from pathlib import Path

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def _load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, str(path))
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


REPO_ROOT = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()
ft_mod = _load_module("failure_tree_parser", REPO_ROOT / "harness" / "failure_tree_parser.py")
rb_mod = _load_module("report_builder", REPO_ROOT / "harness" / "report_builder.py")

USER_PROMPT = (args.get("prompt") or "look for cracks in this image").strip()
IMAGES_DIR = Path(args.get("images_dir") or (REPO_ROOT / "docs" / "robot real images"))
if not IMAGES_DIR.is_absolute():
    IMAGES_DIR = (REPO_ROOT / IMAGES_DIR).resolve()
RETAG = bool(args.get("retag", False))
SKIP_DUPLICATES = bool(args.get("skip_duplicates", True))
TAG_MODEL = args.get("tag_model", "flash")
ASSESS_MODEL = args.get("assess_model", "inherit")
VALIDATE_MODEL = args.get("validate_model", "inherit")
TAGS_PATH = IMAGES_DIR / "image_tags.json"


# ---------------------------------------------------------------------------
# Phase 1: Parse failure_tree.html & map prompt -> failure modes
# ---------------------------------------------------------------------------
phase("Parse failure tree & plan")
ctx = ft_mod.load_full_context(REPO_ROOT)
tree = ctx["tree"]
ann_by_photo = ctx["annotations"]["by_photo"]

plan = ft_mod.match_prompt_to_modes(USER_PROMPT, tree)
selected_modes = plan["selected_modes"]
selected_mode_ids = plan["selected_mode_ids"]
visual_dispatch_modes = plan.get("visual_dispatch_modes", selected_modes)
IS_BROAD = bool(plan.get("is_broad", False))

log(f"Prompt: {USER_PROMPT!r}")
log(f"Parsed docs/failure_tree.html: {len(tree['modes'])} modes, {len(tree['joints'])} joints, {len(tree['compounds'])} compounds")
log(f"Mode scope: {'EXHAUSTIVE BROAD (all 27 modes)' if IS_BROAD else 'TARGETED'} -> visual dispatch={len(visual_dispatch_modes)} modes, validator catalog={len(selected_mode_ids)} modes")
log(f"Relevant compound roll-ups: {', '.join(c['id'] for c in plan['relevant_compounds'])}")

image_files = sorted(
    [p for p in IMAGES_DIR.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS],
    key=lambda p: p.name,
)
if not image_files:
    raise RuntimeError(f"No images found in {IMAGES_DIR}")
log(f"Found {len(image_files)} images in {IMAGES_DIR}")


# ---------------------------------------------------------------------------
# Phase 2: Load (or incrementally extend) docs/robot real images/image_tags.json
# ---------------------------------------------------------------------------
phase("Load / update image_tags.json")

loaded_tags = ft_mod.load_image_tags(TAGS_PATH) if (TAGS_PATH.exists() and not RETAG) else {"raw": {}, "schema": None, "by_file": {}}
tags_by_file = loaded_tags["by_file"]
if tags_by_file:
    log(f"Loaded {len(tags_by_file)} tagged entries from {TAGS_PATH.name} (schema={loaded_tags.get('schema')})")

untagged_files = [p for p in image_files if p.name not in tags_by_file]

PARTS_REF_LINES = "\n".join(
    f"- {pid}: {meta['name']} (category={meta['category']}, link={meta['link']}, joint={meta['joint']})"
    for pid, meta in tree["parts_catalog"].items()
)

TAG_SCHEMA = {
    "type": "object",
    "properties": {
        "file": {"type": "string"},
        "view": {"type": "string"},
        "pose_hint": {"type": "string"},
        "parts": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "name": {"type": "string"},
                    "visibility": {"type": "string", "enum": ["full", "partial", "edge"]},
                    "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
                },
                "required": ["id", "name", "visibility", "confidence"],
            },
        },
        "servos": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "joint": {"type": "string"},
                    "visibility": {"type": "string", "enum": ["full", "partial", "edge"]},
                    "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
                },
                "required": ["id", "joint", "visibility", "confidence"],
            },
        },
        "observations": {"type": "array", "items": {"type": "string"}},
        "tags": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["file", "view", "pose_hint", "parts", "servos", "observations", "tags"],
}


def build_tag_prompt(img_path: Path) -> str:
    hints = ann_by_photo.get(img_path.name, [])
    hint_block = (
        "\nExisting 3D viewer annotations referencing this photo:\n"
        + "\n".join(f"- [{h['category']}] {h['title']} (links={h['links']}, part={h['part']})" for h in hints)
        if hints
        else "\nNo pre-existing viewer annotations reference this photo."
    )
    return f"""Tag SO-101 robot parts in image `{img_path.name}` in schema `so101-image-tags/v1`.

1. Call `read_file` on `{str(img_path)}` to inspect the photograph.
2. Identify every SO-101 printed/camera part (`P1..P11`, `C1`, `C2`) and servo (`M1..M6`) visible using ONLY canonical IDs from:
{PARTS_REF_LINES}
{hint_block}

Return your answer via `finish` matching the schema exactly, with `file` set to `{img_path.name}`."""


if untagged_files:
    log(f"Running {len(untagged_files)} parallel tagging agents ({TAG_MODEL}) for untagged images...")
    tagged_results = await parallel(
        untagged_files,
        lambda p: agent(
            build_tag_prompt(p),
            schema=TAG_SCHEMA,
            role=f"Tag {p.name}",
            type_name="research",
            model=TAG_MODEL,
        ),
    )
    raw_doc = loaded_tags["raw"] or {
        "schema": "so101-image-tags/v1",
        "source_dir": str(IMAGES_DIR),
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "images": [],
    }
    if isinstance(raw_doc.get("images"), list):
        raw_doc["images"].extend(tagged_results)
    else:
        raw_doc["images"] = tagged_results
    TAGS_PATH.write_text(json.dumps(raw_doc, indent=2), encoding="utf-8")
    loaded_tags = ft_mod.load_image_tags(TAGS_PATH)
    tags_by_file = loaded_tags["by_file"]
    log(f"Updated {TAGS_PATH.name} ({len(tags_by_file)} total tagged images).")
else:
    log("All images in folder are already tagged in image_tags.json.")


# ---------------------------------------------------------------------------
# Phase 3: Parallel Failure-Mode Assessment Agents
# ---------------------------------------------------------------------------
phase("Parallel failure-mode image assessment")

dispatch_items = []
skipped_duplicates = []
for p in image_files:
    tag = tags_by_file.get(p.name, {})
    if SKIP_DUPLICATES and tag.get("duplicate_of"):
        skipped_duplicates.append((p.name, tag["duplicate_of"]))
        continue
    vis_parts = set(tag.get("parts", []))
    applicable_modes = [
        m for m in visual_dispatch_modes if not vis_parts or vis_parts.intersection(m.get("applicable_parts", []))
    ]
    if applicable_modes:
        dispatch_items.append((p, tag, applicable_modes))

if skipped_duplicates:
    log(
        "Skipped near-duplicate burst frame(s): "
        + ", ".join(f"{f} (dup of {orig})" for f, orig in skipped_duplicates)
    )
log(f"Dispatching {len(dispatch_items)} parallel assessment agents ({ASSESS_MODEL})...")

ASSESS_SCHEMA = {
    "type": "object",
    "properties": {
        "image": {"type": "string"},
        "parts_inspected": {"type": "array", "items": {"type": "string"}},
        "image_quality_notes": {"type": "string"},
        "findings": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "failure_mode_id": {"type": "string"},
                    "part_id": {"type": "string"},
                    "part_name": {"type": "string"},
                    "joint": {"type": "string"},
                    "status": {
                        "type": "string",
                        "enum": ["confirmed", "suspected", "inconclusive", "not_detected"],
                    },
                    "severity": {"type": "string", "enum": ["critical", "high", "medium", "low"]},
                    "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
                    "location_in_image": {"type": "string"},
                    "visual_evidence": {"type": "string"},
                    "false_positive_checks": {"type": "string"},
                    "ttf_hint": {"type": "string"},
                    "recommended_action": {"type": "string"},
                },
                "required": [
                    "failure_mode_id",
                    "part_id",
                    "part_name",
                    "joint",
                    "status",
                    "severity",
                    "confidence",
                    "location_in_image",
                    "visual_evidence",
                    "false_positive_checks",
                    "ttf_hint",
                    "recommended_action",
                ],
            },
        },
    },
    "required": ["image", "parts_inspected", "image_quality_notes", "findings"],
}


def format_modes_for_prompt(modes: list) -> str:
    blocks = []
    for m in modes:
        det = "; ".join(f"{d['code']}: {d['detail']}" for d in m.get("detections", []))
        cues = "\n".join(f"    [{c['node_id']}] {c['prompt']}" for c in m.get("visual_cues", []))
        diff = "; ".join(f"{d['id']}: {d['distinguish']}" for d in m.get("differential", []))
        block = (
            f"### {m['id']} — {m['title']} (category: {m['category']})\n"
            f"- Mechanism: {m['mechanism']}\n"
            f"- Detection (failure_tree.html): {det}"
        )
        if cues:
            block += f"\n- Visual inspection cues:\n{cues}"
        if diff:
            block += f"\n- Differentials to distinguish: {diff}"
        blocks.append(block)
    return "\n\n".join(blocks)


def build_assess_prompt(item) -> str:
    img_path, tag, app_modes = item
    hints = ann_by_photo.get(img_path.name, [])
    hint_lines = (
        "\nAs-built 3D viewer notes for this photo:\n"
        + "\n".join(f"- [{h['category']}/{h['status']}] {h['title']}: {h['note']}" for h in hints)
        if hints
        else ""
    )
    tag_obs = (
        "\nExisting image_tags.json observations:\n"
        + "\n".join(f"- {o}" for o in tag.get("observations", []))
        if tag.get("observations")
        else ""
    )
    parts_desc = "\n".join(
        f"- {p['id']}: {p.get('name', tree['parts_catalog'].get(p['id'], {}).get('name', p['id']))} "
        f"(visibility={p.get('visibility', '?')}, confidence={p.get('confidence', '?')}, "
        f"joint={tree['parts_catalog'].get(p['id'], {}).get('joint', '?')})"
        for p in tag.get("part_details", [])
    )
    servos_desc = ", ".join(
        f"{s['id']} ({s.get('joint', '?')}, {s.get('visibility', '?')})" for s in tag.get("servos", [])
    )
    return f"""Inspect `{img_path.name}` for: "{USER_PROMPT}"

1. Call `read_file` on `{str(img_path)}` and inspect the image carefully at full detail.
2. Focus on the user's inspection request: "{USER_PROMPT}"

Tagged parts visible in this image (from docs/robot real images/image_tags.json):
{parts_desc}
- Servos visible: {servos_desc or 'none'}
- Primary foreground parts: {', '.join(tag.get('primary_parts', []))}
- Camera view: {tag.get('view', 'unknown')}
- Pose hint: {tag.get('pose_hint', 'unknown')}
{tag_obs}{hint_lines}

Applicable failure modes from docs/failure_tree.html:
{format_modes_for_prompt(app_modes)}

Strict visual assessment rules:
- Inspect EVERY full/partial visible part across ALL applicable failure modes above:
  * Printed parts (`P-1..P-6`): cracks, delamination, stress-whitening, heat warp/bowing, stripped/proud screws, loose motor pockets, print defects / weak layer orientation, impact chips.
  * Fasteners & mounting (`F1-1`, `F2-1`, `F3-1`): missing/unverified horn-centre screws, backed-out horn or structural screws, brittle glue/putty instead of nuts, missing table clamp if base is visible.
  * Wiring & electronics (`E1-3`, `E2-1`, `E4-1`, `E4-2`, `M-8`): unclipped/snag-prone cables, pinch points at elbow/wrist/shoulder, unstrained JST plugs, exposed bare PCB/lens, taut or sharply bent 3-pin bus cables, unseated connectors.
  * Servos (`M-2`, `M-7`, `M-8`, `M-9`): horn misalignment/tilt, loose horn coupling, fatigued bus plugs, hard-stop contact marks.
- Distinguish genuine failure signatures from normal 0.2 mm FDM layer lines, top-skin infill lines, design cutouts/honeycomb ventilation holes, molded/printed seams, shadows, dust, and specular glare.
- Status definitions:
  * `confirmed`: unmistakable active failure, hazardous defect, or missing critical retention clearly visible in this photo (e.g. unclipped camera cable passing loosely through upper-arm slot, exposed unprotected lens/PCB, glue blobs instead of nuts, missing clamp where base is shown, unstrained JST plug carrying cable load, visible crack/pinch).
  * `suspected`: localized anomaly or latent hazard consistent with the failure mode (e.g., localized stress-whitening near a screw boss/jaw root, unverified open horn-centre access hole, questionable jaw print orientation, tight service loop at full roll) that warrants verification or preventive action.
  * `inconclusive`: part is visible (e.g. edge-of-frame, occluded, or too small) and cannot be reliably cleared or flagged.
  * `not_detected`: part is clearly visible in focus and shows NO evidence of this failure mode.
- For each finding, provide `severity` (`critical`|`high`|`medium`|`low`) and `ttf_hint` (brief estimate of how soon this could fail under normal teleop/manipulation use, e.g. "immediate (<10 moves)", "short-term (10-100 cycles)", "medium-term (hundreds of cycles)", "long-term (>1000 cycles)", or "N/A (cleared)").
- Keep output concise and high-signal: record every `confirmed`, `suspected`, or significant `inconclusive` finding in full detail, plus at most 1–3 concise `not_detected` entries summarizing the primary in-focus parts that look cleanly intact.
- Return JSON via `finish` with `image` set to `{img_path.name}`."""


image_assessments = await parallel(
    dispatch_items,
    lambda item: agent(
        build_assess_prompt(item),
        schema=ASSESS_SCHEMA,
        role=f"Inspect {item[0].name}",
        type_name="research",
        model=ASSESS_MODEL,
    ),
)

total_raw_flags = sum(
    1
    for ia in image_assessments
    for f in ia.get("findings", [])
    if f.get("status") in ("confirmed", "suspected")
)
log(f"Completed {len(image_assessments)} parallel image inspections ({total_raw_flags} raw confirmed/suspected flags).")


# ---------------------------------------------------------------------------
# Phase 4: Cross-Image Validation & Synthesis
# ---------------------------------------------------------------------------
phase("Validate & synthesize failure modes")

VALIDATION_SCHEMA = {
    "type": "object",
    "properties": {
        "executive_summary": {"type": "string"},
        "validated_failure_modes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "priority_rank": {"type": "integer"},
                    "failure_mode_id": {"type": "string"},
                    "failure_mode_title": {"type": "string"},
                    "part_id": {"type": "string"},
                    "part_name": {"type": "string"},
                    "joint": {"type": "string"},
                    "status": {
                        "type": "string",
                        "enum": ["confirmed", "suspected", "inconclusive", "not_detected"],
                    },
                    "assessment_basis": {
                        "type": "string",
                        "enum": [
                            "visual_confirmed",
                            "visual_suspected",
                            "visual_cleared",
                            "unphotographed_gap",
                            "telemetry_or_functional_only",
                        ],
                    },
                    "severity": {"type": "string", "enum": ["critical", "high", "medium", "low"]},
                    "severity_score": {"type": "integer"},
                    "likelihood_score": {"type": "integer"},
                    "risk_score": {"type": "integer"},
                    "ttf_bucket": {
                        "type": "string",
                        "enum": ["immediate", "short_term", "medium_term", "long_term", "unknown"],
                    },
                    "ttf_hours_min": {"type": "number"},
                    "time_to_failure_estimate": {"type": "string"},
                    "ttf_rationale": {"type": "string"},
                    "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
                    "evidence_photos": {"type": "array", "items": {"type": "string"}},
                    "summary": {"type": "string"},
                    "cross_image_notes": {"type": "string"},
                    "recommended_action": {"type": "string"},
                },
                "required": [
                    "priority_rank",
                    "failure_mode_id",
                    "failure_mode_title",
                    "part_id",
                    "part_name",
                    "joint",
                    "status",
                    "assessment_basis",
                    "severity",
                    "severity_score",
                    "likelihood_score",
                    "risk_score",
                    "ttf_bucket",
                    "ttf_hours_min",
                    "time_to_failure_estimate",
                    "ttf_rationale",
                    "confidence",
                    "evidence_photos",
                    "summary",
                    "cross_image_notes",
                    "recommended_action",
                ],
            },
        },
        "false_positives_filtered": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "image": {"type": "string"},
                    "part_id": {"type": "string"},
                    "reason": {"type": "string"},
                },
                "required": ["image", "part_id", "reason"],
            },
        },
        "coverage_gaps": {"type": "array", "items": {"type": "string"}},
        "recommended_next_captures": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "executive_summary",
        "validated_failure_modes",
        "false_positives_filtered",
        "coverage_gaps",
        "recommended_next_captures",
    ],
}

# Build compact payload for the validator agent
compact_assessments = json.dumps(image_assessments, indent=2)
compact_modes = json.dumps(
    [
        {
            "id": m["id"],
            "category": m["category"],
            "title": m["title"],
            "mechanism": m["mechanism"],
            "detections": m["detections"],
        }
        for m in selected_modes
    ],
    indent=2,
)
part_coverage_summary = {}
for fname, t in tags_by_file.items():
    for pid in t.get("parts", []):
        part_coverage_summary.setdefault(pid, []).append(fname)

as_built_path = REPO_ROOT / "docs" / "ROBOT_AS_BUILT.md"
as_built_text = as_built_path.read_text(encoding="utf-8") if as_built_path.exists() else ""

exhaustive_instruction = (
    f"""CRITICAL EXHAUSTIVE COVERAGE REQUIREMENT:
Because this is a broad/exhaustive failure-mode assessment, your `validated_failure_modes` list MUST account for EVERY SINGLE ONE of the {len(selected_modes)} failure modes from docs/failure_tree.html (`M-1..M-9`, `P-1..P-6`, `E1-1..E4-3`, `F1-1..F3-1`)!
- Where a failure mode has distinct active risks on specific parts (e.g., `E1-3` on exposed camera `C2` JST solder strain vs unphotographed driver board `E1`; or `P-1` suspected stress-whitening on `P10` vs cleared `P5/P6/P8/P9`), include separate clearly-named entries for the specific affected part(s) so nothing is hidden.
- For failure modes that cannot be observed in static photos (e.g., `M-1` gear wear, `M-3` encoder drift, `M-4` overheating, `M-5` H-bridge, `M-6` EEPROM, `E1-1` half-duplex, `E3-1` PSU sag, `E4-3` duplicate ID) or parts not photographed (`E1-2` board jumper, `E3-2` wrong PSU voltage, `E1-3` driver board), STILL include them in `validated_failure_modes` with `status: "inconclusive"`, `assessment_basis: "telemetry_or_functional_only"` or `"unphotographed_gap"`, realistic `severity`/`severity_score`/`likelihood_score`/`risk_score`, honest `time_to_failure_estimate` (based on SO-101 failure physics & setup risk — e.g. `E3-2` wrong PSU voltage is Critical severity & Immediate TTF on first power-on if unchecked!), and exact telemetry/photo check needed."""
    if IS_BROAD
    else """Include every confirmed and suspected failure mode (deduplicated per `(failure_mode_id, part_id)`), plus key inconclusive gaps and consolidated `not_detected` entries for clearly inspected primary parts."""
)

validator_prompt = f"""Validate, prioritize, and estimate Time-to-Failure (Remaining Useful Life) for SO-101 failure modes.

User prompt: "{USER_PROMPT}"
Target failure modes from docs/failure_tree.html ({len(selected_modes)} total):
{compact_modes}

Part-to-photo coverage (from docs/robot real images/image_tags.json):
{json.dumps(part_coverage_summary, indent=2)}

As-built robot state reference (docs/ROBOT_AS_BUILT.md):
{as_built_text}

Raw per-image findings from {len(image_assessments)} parallel vision agents:
{compact_assessments}

Your job as Lead Reliability & Diagnostic Validator:
1. Deduplicate and reconcile findings across all 14 photos.
   - Cross-check multi-angle evidence and verify any disputed or top-priority visual anomaly by calling `read_file` on 1-4 key photos in `{str(IMAGES_DIR)}` if needed to confirm exact part IDs and visual facts.
   - Put any rejected/misattributed raw alerts in `false_positives_filtered`.
2. {exhaustive_instruction}
3. Score EVERY entry in `validated_failure_modes` consistently so the list is genuinely sortable by Priority, Severity, and Time to Failure:
   - `severity`: `"critical"` (9-10: whole-arm/electronics destruction, sudden drop/tip-over, irreversible damage), `"high"` (7-8: joint/end-effector failure, cascading bus drop, camera/cable rip-out), `"medium"` (4-6: degraded accuracy, progressive fatigue/wear, intermittent faults), `"low"` (1-3: minor cosmetic or easily recoverable).
   - `severity_score`: integer 1-10 matching severity band.
   - `likelihood_score`: integer 1-10 reflecting how likely this failure is to occur SOON on THIS specific robot given its photographed/as-built state (e.g. unclipped camera cable + unstrained JST or missing table clamp = 8-9; suspected P10 stress-whitening + unverified M6 centre screw = 6-7; cleared uncracked P5/P6/P8/P9 = 1-2).
   - `risk_score`: integer `severity_score * likelihood_score` (1-100).
   - `ttf_bucket` & `ttf_hours_min` (operating hours until likely failure under active teleop/manipulation, lower = fails sooner):
     * `"immediate"` (`ttf_hours_min`: 0.05 to 1.0): can fail on first power-on or first few fast moves/cycles (0-20 cycles), e.g., missing table clamp tipping/walking (`F3-1`), wrong PSU voltage if unchecked (`E3-2`), camera cable snag/yank at JST (`E2-1`/`E1-3`), wrist-roll cable wrap (`E4-2`).
     * `"short_term"` (`ttf_hours_min`: 2 to 25): likely within hours to a few sessions (50-500 cycles), e.g., unverified M6 horn-centre screw backing out (`F1-1`/`M-2`), brittle rear glue blobs loosening camera PCB (`F2-1`), P10 jaw-root fatigue if whitening is active stress (`P-1`), unclipped bus/camera pinch (`E4-2`).
     * `"medium_term"` (`ttf_hours_min`: 30 to 250): likely over days-to-weeks of regular use (500-5,000 cycles), e.g., thermal creep/overheat under sustained holds (`M-4`, `P-2`), connector fatigue (`M-8`), structural screw wear (`P-3`), pocket loosening (`P-4`).
     * `"long_term"` (`ttf_hours_min`: 300 to 2000): healthy/cleared parts or slow wearout mechanisms (>5,000 cycles / months), e.g., cleared P5/P6/P8/P9 brackets, normal gear wear (`M-1`), shaft bushing play (`M-7`).
     * `"unknown"` (`ttf_hours_min`: 9999): purely configuration/random faults with no wear clock unless triggered by an event (e.g., `M-5` ESD, `M-6` EEPROM write loss, `E1-1` random IC fault) — UNLESS it's a first-power-on setup risk like `E1-2` or `E3-2`, in which case give its true immediate operational horizon!
   - `time_to_failure_estimate`: crisp human-readable horizon (e.g. `"Immediate (first 1–10 fast moves / <0.5 hr)"`, `"Short-term (~5–25 operating hrs / 100–500 cycles)"`, etc.).
   - `ttf_rationale`: 1 crisp sentence explaining the physical mechanism and current observed state driving that timeframe.
   - `priority_rank`: assign strict 1..N ordering from most urgent action first (combining active visual risk, risk_score, severity, and immediacy of failure).
4. List unphotographed/telemetry gaps in `coverage_gaps` and concrete next captures/checks in `recommended_next_captures`.
5. Write an authoritative `executive_summary` (4-6 sentences) highlighting the top immediate risks, soonest-to-fail items, highest-severity hazards, and overall structural health of this SO-101 arm.
Return your validated output via `finish`."""

validation = await agent(
    validator_prompt,
    schema=VALIDATION_SCHEMA,
    role="Validate & synthesize findings",
    type_name="research",
    model=VALIDATE_MODEL,
)


# ---------------------------------------------------------------------------
# Phase 5: Compile Summary Reports + Update 3D Viewer Overlay
# ---------------------------------------------------------------------------
phase("Compile reports & viewer overlay")

outputs = rb_mod.compile_report_bundle(
    repo_root=REPO_ROOT,
    prompt=USER_PROMPT,
    images_dir=IMAGES_DIR,
    tree=tree,
    plan=plan,
    image_tags=loaded_tags,
    image_assessments=image_assessments,
    validation=validation,
)

c_conf = sum(1 for x in validation["validated_failure_modes"] if x["status"] == "confirmed")
c_susp = sum(1 for x in validation["validated_failure_modes"] if x["status"] == "suspected")
c_clr = sum(1 for x in validation["validated_failure_modes"] if x["status"] == "not_detected")

log(f"Validated counts -> Confirmed: {c_conf}, Suspected: {c_susp}, Cleared: {c_clr}")
log(f"Markdown report: {outputs['latest_md']}")
log(f"HTML report:     {outputs['latest_html']}")
log(f"JSON report:     {outputs['latest_json']}")
log(f"3D Viewer data:  {outputs['viewer_json']}")

print(
    json.dumps(
        {
            "prompt": USER_PROMPT,
            "image_tags": str(TAGS_PATH),
            "counts": {"confirmed": c_conf, "suspected": c_susp, "cleared": c_clr},
            "executive_summary": validation["executive_summary"],
            "outputs": {k: str(v) for k, v in outputs.items()},
        },
        indent=2,
    )
)
