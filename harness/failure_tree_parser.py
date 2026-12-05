"""Parse docs/failure_tree.html, prompts/diagnostic_prompts.yaml, and viewer/annotations.json.

Single source of truth for:
- Part-specific failure modes (M-1..M-9, P-1..P-6, E1-1..E4-3, F1-1..F3-1)
- Joint-level aggregation (shoulder_pan..gripper -> motor + brackets)
- Compound/system failure modes (C-1..C-9)
- Part catalog metadata (P1..P14, M1..M6, E1..E4, F1..F3, C1..C2)
- L3 visual-diagnostic criteria from prompts/diagnostic_prompts.yaml
- Existing as-built annotations from viewer/annotations.json
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Any

try:
    import yaml  # type: ignore
except ImportError:
    yaml = None


# Canonical SO-101 parts catalog (matches docs/PARTS_CATALOG.md and viewer/app.js)
PARTS_CATALOG: dict[str, dict[str, Any]] = {
    "P1": {"id": "P1", "name": "Base (Base_SO101)", "category": "printed", "link": "base_link", "joint": "shoulder_pan"},
    "P2": {"id": "P2", "name": "Base motor holder (Base_motor_holder_SO101)", "category": "printed", "link": "base_link", "joint": "shoulder_pan"},
    "P3": {"id": "P3", "name": "Shoulder motor holder (Motor_holder_SO101_Base)", "category": "printed", "link": "shoulder_link", "joint": "shoulder_lift"},
    "P4": {"id": "P4", "name": "Rotation pitch / shoulder bracket (Rotation_Pitch_SO101)", "category": "printed", "link": "shoulder_link", "joint": "shoulder_lift"},
    "P5": {"id": "P5", "name": "Upper arm (Upper_arm_SO101)", "category": "printed", "link": "upper_arm_link", "joint": "elbow_flex"},
    "P6": {"id": "P6", "name": "Under arm / forearm (Under_arm_SO101)", "category": "printed", "link": "lower_arm_link", "joint": "wrist_flex"},
    "P7": {"id": "P7", "name": "Wrist motor holder (Motor_holder_SO101_Wrist)", "category": "printed", "link": "lower_arm_link", "joint": "wrist_flex"},
    "P8": {"id": "P8", "name": "Wrist roll/pitch bracket (Wrist_Roll_Pitch_SO101)", "category": "printed", "link": "wrist_link", "joint": "wrist_roll"},
    "P9": {"id": "P9", "name": "Gripper body (Wrist_Roll_Follower_SO101)", "category": "printed", "link": "gripper_link", "joint": "gripper"},
    "P10": {"id": "P10", "name": "Moving jaw (Moving_Jaw_SO101)", "category": "printed", "link": "moving_jaw_so101_v1_link", "joint": "gripper"},
    "P11": {"id": "P11", "name": "Driver board mounting plate", "category": "printed", "link": "base_link", "joint": "shoulder_pan"},
    "C1": {"id": "C1", "name": "Wrist camera mount (Hex-Nut Recess)", "category": "printed", "link": "wrist_camera_link", "joint": "gripper"},
    "C2": {"id": "C2", "name": "Wrist camera PCB & lens (32x32 UVC)", "category": "electronics", "link": "wrist_camera_link", "joint": "gripper"},
    "M1": {"id": "M1", "name": "Servo M1 (shoulder_pan, STS3215)", "category": "servo", "link": "base_link", "joint": "shoulder_pan"},
    "M2": {"id": "M2", "name": "Servo M2 (shoulder_lift, STS3215)", "category": "servo", "link": "shoulder_link", "joint": "shoulder_lift"},
    "M3": {"id": "M3", "name": "Servo M3 (elbow_flex, STS3215)", "category": "servo", "link": "upper_arm_link", "joint": "elbow_flex"},
    "M4": {"id": "M4", "name": "Servo M4 (wrist_flex, STS3215)", "category": "servo", "link": "lower_arm_link", "joint": "wrist_flex"},
    "M5": {"id": "M5", "name": "Servo M5 (wrist_roll, STS3215)", "category": "servo", "link": "wrist_link", "joint": "wrist_roll"},
    "M6": {"id": "M6", "name": "Servo M6 (gripper, STS3215)", "category": "servo", "link": "gripper_link", "joint": "gripper"},
    "E1": {"id": "E1", "name": "Servo driver board (Waveshare/Seeed)", "category": "electronics", "link": "base_link", "joint": "base"},
    "E2": {"id": "E2", "name": "USB-C / camera USB cable", "category": "electronics", "link": "upper_arm_link", "joint": "bus"},
    "E3": {"id": "E3", "name": "DC power supply & barrel jack", "category": "electronics", "link": "base_link", "joint": "base"},
    "E4": {"id": "E4", "name": "3-pin Feetech servo bus cables", "category": "electronics", "link": "upper_arm_link", "joint": "bus"},
    "F1": {"id": "F1", "name": "Horn / output-shaft screws", "category": "fastener", "link": "gripper_link", "joint": "all"},
    "F2": {"id": "F2", "name": "Structural printed-part screws", "category": "fastener", "link": "upper_arm_link", "joint": "all"},
    "F3": {"id": "F3", "name": "Table clamp(s)", "category": "fastener", "link": "base_link", "joint": "base"},
}

LINK_TO_PARTS: dict[str, list[str]] = {
    "base_link": ["P1", "P2", "P11", "M1", "E1", "E3", "F3"],
    "shoulder_link": ["P3", "P4", "M2"],
    "upper_arm_link": ["P5", "M3", "E4", "E2"],
    "lower_arm_link": ["P6", "P7", "M4", "E4"],
    "wrist_link": ["P8", "M5", "E4"],
    "gripper_link": ["P9", "M6", "C1", "E4", "F1"],
    "moving_jaw_so101_v1_link": ["P10", "F1"],
    "wrist_camera_link": ["C1", "C2", "F2", "E2"],
}


def _extract_js_array(html: str, const_name: str) -> Any:
    """Extract a JS `const NAME = [...]` literal from docs/failure_tree.html and parse it."""
    pattern = rf"const\s+{re.escape(const_name)}\s*=\s*(\[[\s\S]*?\n\]);"
    m = re.search(pattern, html)
    if not m:
        raise ValueError(f"Could not find JS constant `{const_name}` in failure_tree.html")
    raw = m.group(1)
    # Remove single-line JS comments if any
    raw = re.sub(r"//[^\n]*", "", raw)
    # Quote unquoted JS object keys like {id:"C-1", title:"...", why:"...", from:[...], detect:[...]}
    raw = re.sub(r"([\{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:", r'\1"\2":', raw)
    # Remove trailing commas before ] or }
    raw = re.sub(r",\s*([\]\}])", r"\1", raw)
    return json.loads(raw)


def _applicable_parts_for_mode(mode_id: str, category: str) -> list[str]:
    if category == "servo":
        return ["M1", "M2", "M3", "M4", "M5", "M6"]
    if category == "printed":
        return ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9", "P10", "P11", "C1"]
    if category == "electronics":
        prefix = mode_id.split("-")[0]  # E1, E2, E3, E4
        if prefix == "E1":
            return ["E1", "C2"]
        if prefix == "E2":
            return ["E2", "C2"]
        return [prefix]
    if category == "fastener":
        prefix = mode_id.split("-")[0]  # F1, F2, F3
        if prefix == "F1":
            return ["F1", "M1", "M2", "M3", "M4", "M5", "M6", "P4", "P8", "P9", "P10"]
        if prefix == "F2":
            return ["F2", "P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9", "P10", "C1"]
        return [prefix, "P1"]
    return []


def parse_failure_tree(html_path: Path) -> dict[str, Any]:
    """Parse docs/failure_tree.html into a structured dict of modes, joints, and compounds."""
    html = html_path.read_text(encoding="utf-8")

    groups = [
        ("MOTOR_MODES", "servo"),
        ("PRINT_MODES", "printed"),
        ("ELEC_MODES", "electronics"),
        ("FASTENER_MODES", "fastener"),
    ]

    modes: list[dict[str, Any]] = []
    modes_by_id: dict[str, dict[str, Any]] = {}
    for const_name, category in groups:
        arr = _extract_js_array(html, const_name)
        for item in arr:
            mode_id, title, mechanism, detections = item
            entry = {
                "id": mode_id,
                "category": category,
                "title": title,
                "mechanism": mechanism,
                "detections": [{"code": d[0], "detail": d[1]} for d in detections],
                "applicable_parts": _applicable_parts_for_mode(mode_id, category),
                "visual_cues": [],
                "differential": [],
                "diagnostic_node_ids": [],
            }
            modes.append(entry)
            modes_by_id[mode_id] = entry

    joints_raw = _extract_js_array(html, "JOINTS")
    joints = [
        {
            "name": j[0],
            "motor": j[1],
            "brackets": [b.strip() for b in j[2].split(",") if b.strip()],
            "bus_position": j[3],
        }
        for j in joints_raw
    ]

    compound_raw = _extract_js_array(html, "COMPOUND")
    compounds = []
    for c in compound_raw:
        # Extract referenced leaf IDs from `from` strings (e.g., P-1, M-2, E4-1, F1-1)
        ref_ids = sorted(set(re.findall(r"\b(?:[MP]-\d+|[EF]\d-\d+)\b", " ".join(c.get("from", [])))))
        compounds.append(
            {
                "id": c["id"],
                "title": c["title"],
                "why": c["why"],
                "from": c["from"],
                "referenced_modes": ref_ids,
                "detections": [{"code": d[0], "detail": d[1]} for d in c.get("detect", [])],
            }
        )

    return {
        "source": str(html_path),
        "modes": modes,
        "modes_by_id": modes_by_id,
        "joints": joints,
        "compounds": compounds,
        "parts_catalog": PARTS_CATALOG,
    }


def enrich_with_diagnostic_prompts(tree: dict[str, Any], yaml_path: Path) -> dict[str, Any]:
    """Attach L3 visual inspection prompts & differential cues from prompts/diagnostic_prompts.yaml."""
    if not yaml_path.exists() or yaml is None:
        return tree
    data = yaml.safe_load(yaml_path.read_text(encoding="utf-8"))
    nodes = data.get("nodes", [])
    for node in nodes:
        if node.get("level") != 3:
            continue
        for fid in node.get("diagnoses", []):
            mode = tree["modes_by_id"].get(fid)
            if not mode:
                continue
            mode["diagnostic_node_ids"].append(node["id"])
            mode["visual_sufficiency"] = node.get("visual_sufficiency", "unknown")
            prompt_text = (node.get("prompt") or "").strip()
            if prompt_text:
                mode["visual_cues"].append({"node_id": node["id"], "title": node.get("title", ""), "prompt": prompt_text})
            for diff in node.get("differential", []):
                mode["differential"].append(diff)
            if node.get("confirm_with"):
                mode["confirm_with"] = node["confirm_with"]
            if node.get("if_confirmed"):
                mode["if_confirmed"] = node["if_confirmed"]
    return tree


def load_viewer_annotations(annotations_path: Path) -> dict[str, Any]:
    """Load viewer/annotations.json and index existing observations by photo filename."""
    if not annotations_path.exists():
        return {"raw": {}, "by_photo": {}}
    raw = json.loads(annotations_path.read_text(encoding="utf-8"))
    by_photo: dict[str, list[dict[str, Any]]] = {}

    for kind, key in [("note", "notes"), ("wire", "wires"), ("component", "components")]:
        for item in raw.get(key, []):
            photos = item.get("photos", [])
            links = [item["link"]] if item.get("link") else sorted(
                {pt["link"] for pt in item.get("points", []) if pt.get("link")}
            )
            entry = {
                "kind": kind,
                "id": item.get("id"),
                "title": item.get("title") or item.get("name"),
                "category": item.get("category", kind),
                "status": item.get("status", "unknown"),
                "links": links,
                "part": item.get("part"),
                "note": item.get("note", ""),
            }
            for photo in photos:
                by_photo.setdefault(photo, []).append(entry)

    return {"raw": raw, "by_photo": by_photo}


# Prompt-to-failure-mode keyword routing (fast deterministic baseline; workflow may also refine)
PROMPT_MODE_RULES: list[tuple[list[str], list[str], str]] = [
    (
        ["crack", "cracks", "delam", "delamination", "fracture", "broken", "snap", "split", "whitening", "stress", "fatigue", "crazing"],
        ["P-1", "P-5", "P-6", "E1-3"],
        "Structural crack, delamination, stress-whitening, fracture, and solder/housing crack inspection",
    ),
    (
        ["warp", "creep", "melt", "heat", "thermal", "overheat", "deform", "bow"],
        ["P-2", "M-4"],
        "Heat-induced plastic warp/creep and servo thermal damage inspection",
    ),
    (
        ["screw", "fastener", "bolt", "loose", "strip", "stripped", "horn", "back out", "missing screw"],
        ["F1-1", "F2-1", "P-3", "M-2"],
        "Fastener, horn coupling, and screw-boss integrity inspection",
    ),
    (
        ["pocket", "wobble", "play", "gap", "fit", "seat"],
        ["P-4", "M-7", "P-3"],
        "Motor pocket retention and mechanical play inspection",
    ),
    (
        ["cable", "wire", "wiring", "pinch", "crush", "connector", "plug", "unseated", "usb", "bus", "snag", "strain"],
        ["E4-1", "E4-2", "E2-1", "M-8", "E1-3"],
        "Cable routing, pinch/crush, strain relief, and bus connector inspection",
    ),
    (
        ["board", "jumper", "power", "psu", "voltage", "barrel", "pcb", "electronics", "solder"],
        ["E1-1", "E1-2", "E1-3", "E3-1", "E3-2"],
        "Driver board, power supply, and electronics inspection",
    ),
    (
        ["clamp", "base", "table", "mount", "tip", "stability"],
        ["F3-1", "P-1"],
        "Base mounting and table-clamp stability inspection",
    ),
    (
        ["gripper", "jaw", "grasp"],
        ["P-1", "P-6", "M-2", "F1-1"],
        "Gripper and moving jaw structural & coupling inspection",
    ),
]


def match_prompt_to_modes(prompt: str, tree: dict[str, Any]) -> dict[str, Any]:
    """Map a simple user prompt to relevant failure modes and rolled-up compound modes."""
    p_low = prompt.lower()

    # Check if user explicitly mentions failure mode IDs (e.g. P-1, E4-2, M-8)
    explicit_ids = [
        mid for mid in re.findall(r"\b(?:[MP]-\d+|[EF]\d-\d+)\b", prompt.upper())
        if mid in tree["modes_by_id"]
    ]

    matched_ids: list[str] = list(explicit_ids)
    matched_rationales: list[str] = []

    is_broad = any(
        w in p_low
        for w in [
            "all failure",
            "full inspection",
            "everything",
            "all modes",
            "comprehensive",
            "broad",
            "exhaustive",
            "priority",
            "severity",
            "time to failure",
            "how much longer",
        ]
    )

    if is_broad:
        # Exhaustive: include ALL 27 failure modes from docs/failure_tree.html in the target set
        for m in tree["modes"]:
            if m["id"] not in matched_ids:
                matched_ids.append(m["id"])
        matched_rationales.append(
            "Exhaustive broad assessment across all 27 failure modes in docs/failure_tree.html "
            "(visual screening on all visually inspectable modes + telemetry/coverage audit on non-visual modes)"
        )
    else:
        for keywords, mode_ids, rationale in PROMPT_MODE_RULES:
            if any(re.search(rf"\b{re.escape(kw)}", p_low) for kw in keywords):
                matched_rationales.append(rationale)
                for mid in mode_ids:
                    if mid in tree["modes_by_id"] and mid not in matched_ids:
                        matched_ids.append(mid)

        # Also score direct token overlap with mode titles & mechanisms
        tokens = {t for t in re.findall(r"[a-z]{4,}", p_low) if t not in {"look", "check", "find", "this", "image", "images", "robot", "inspect", "assess", "parts", "mode", "modes"}}
        if tokens and not matched_ids:
            for m in tree["modes"]:
                hay = f"{m['title']} {m['mechanism']}".lower()
                if any(t in hay for t in tokens):
                    matched_ids.append(m["id"])

    # Fallback: all D-MAN / printed+fastener visual modes if prompt is very generic
    if not matched_ids:
        matched_ids = ["P-1", "P-2", "P-3", "P-4", "P-5", "P-6", "E4-1", "E4-2", "F1-1", "F2-1", "F3-1"]
        matched_rationales.append("Default visual inspection mode set (generic prompt)")

    selected_modes = [tree["modes_by_id"][mid] for mid in matched_ids if mid in tree["modes_by_id"]]

    # Visual-dispatch subset: modes that can be screened from static photos (so parallel image agents stay sharp)
    VISUAL_STATIC_IDS = {
        "P-1", "P-2", "P-3", "P-4", "P-5", "P-6",
        "M-2", "M-7", "M-8", "M-9",
        "E1-2", "E1-3", "E2-1", "E3-2", "E4-1", "E4-2",
        "F1-1", "F2-1", "F3-1",
    }
    if is_broad:
        visual_dispatch_modes = [m for m in selected_modes if m["id"] in VISUAL_STATIC_IDS]
    else:
        visual_dispatch_modes = selected_modes

    # Determine relevant compound modes that roll up from any selected leaf mode
    selected_set = set(matched_ids)
    relevant_compounds = [
        c for c in tree["compounds"] if selected_set.intersection(c["referenced_modes"])
    ]

    return {
        "prompt": prompt,
        "is_broad": is_broad,
        "selected_mode_ids": [m["id"] for m in selected_modes],
        "selected_modes": selected_modes,
        "visual_dispatch_mode_ids": [m["id"] for m in visual_dispatch_modes],
        "visual_dispatch_modes": visual_dispatch_modes,
        "relevant_compounds": relevant_compounds,
        "rationales": matched_rationales,
    }


def load_image_tags(tags_path: Path) -> dict[str, Any]:
    """Load and normalize image_tags.json (supports `so101-image-tags/v1` list schema and dict schema).

    Returns:
        {
            "raw": original parsed JSON,
            "schema": str,
            "by_file": {
                "<filename>": {
                    "file": str,
                    "view": str,
                    "pose_hint": str,
                    "parts": [str, ...],              # all canonical IDs (P*, C*, M*, E*, F*)
                    "primary_parts": [str, ...],      # full / high-confidence parts
                    "part_details": [...],            # rich dicts {id, name, visibility, confidence}
                    "servos": [...],
                    "fasteners": [...],
                    "wiring": [...],
                    "components": [...],
                    "observations": [...],
                    "tags": [...],
                    "duplicate_of": str | None,
                }
            }
        }
    """
    if not tags_path.exists():
        return {"raw": {}, "schema": None, "by_file": {}}

    raw = json.loads(tags_path.read_text(encoding="utf-8"))
    raw_images = raw.get("images", [])
    by_file: dict[str, dict[str, Any]] = {}

    if isinstance(raw_images, list):
        for entry in raw_images:
            fname = entry.get("file") or entry.get("image")
            if not fname:
                continue
            part_details = entry.get("parts", [])
            servo_details = entry.get("servos", [])
            wiring = entry.get("wiring", [])
            fasteners = entry.get("fasteners", [])

            all_ids: list[str] = []
            primary_ids: list[str] = []

            for p in part_details:
                pid = p["id"] if isinstance(p, dict) else p
                all_ids.append(pid)
                if isinstance(p, dict) and (
                    p.get("visibility") == "full"
                    or (p.get("visibility") == "partial" and p.get("confidence") == "high")
                ):
                    primary_ids.append(pid)

            for s in servo_details:
                sid = s["id"] if isinstance(s, dict) else s
                all_ids.append(sid)
                if isinstance(s, dict) and s.get("visibility") in ("full", "partial") and s.get("confidence") == "high":
                    primary_ids.append(sid)

            # Infer E2 / E4 / F1 / F2 presence from rich wiring & fastener lists
            for w in wiring:
                run = w.get("run", "") if isinstance(w, dict) else str(w)
                if "camera_usb" in run:
                    all_ids.append("E2")
                elif "->" in run:
                    all_ids.append("E4")
            for f in fasteners:
                loc = (f.get("location", "") if isinstance(f, dict) else str(f)).lower()
                if "horn" in loc:
                    all_ids.append("F1")
                else:
                    all_ids.append("F2")

            dedup_all = list(dict.fromkeys(all_ids))
            dedup_primary = list(dict.fromkeys(primary_ids)) or dedup_all[:4]

            by_file[fname] = {
                "file": fname,
                "view": entry.get("view", ""),
                "pose_hint": entry.get("pose_hint", ""),
                "parts": dedup_all,
                "primary_parts": dedup_primary,
                "part_details": part_details,
                "servos": servo_details,
                "fasteners": fasteners,
                "wiring": wiring,
                "components": entry.get("components", []),
                "observations": entry.get("observations", []),
                "tags": entry.get("tags", []),
                "duplicate_of": entry.get("duplicate_of"),
            }
    elif isinstance(raw_images, dict):
        for fname, entry in raw_images.items():
            parts = entry.get("parts", [])
            by_file[fname] = {
                "file": fname,
                "view": entry.get("summary", entry.get("view", "")),
                "pose_hint": entry.get("pose_hint", ""),
                "parts": list(dict.fromkeys(parts)),
                "primary_parts": entry.get("primary_parts", parts[:4]),
                "part_details": [{"id": pid, "visibility": "partial", "confidence": "high"} for pid in parts],
                "servos": [],
                "fasteners": [],
                "wiring": [],
                "components": [],
                "observations": [],
                "tags": [],
                "duplicate_of": entry.get("duplicate_of"),
            }

    return {"raw": raw, "schema": raw.get("schema"), "by_file": by_file}


def load_full_context(repo_root: Path) -> dict[str, Any]:
    """Load failure tree + diagnostic prompts + viewer annotations from the repo."""
    html_path = repo_root / "docs" / "failure_tree.html"
    yaml_path = repo_root / "prompts" / "diagnostic_prompts.yaml"
    ann_path = repo_root / "viewer" / "annotations.json"

    tree = parse_failure_tree(html_path)
    tree = enrich_with_diagnostic_prompts(tree, yaml_path)
    annotations = load_viewer_annotations(ann_path)
    return {
        "tree": tree,
        "annotations": annotations,
    }


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    ctx = load_full_context(root)
    tree = ctx["tree"]
    print(f"Parsed {len(tree['modes'])} failure modes, {len(tree['joints'])} joints, {len(tree['compounds'])} compounds.")
    matched = match_prompt_to_modes("look for cracks in this image", tree)
    print("Prompt match for 'look for cracks in this image':", matched["selected_mode_ids"])
    print("Relevant compounds:", [c["id"] for c in matched["relevant_compounds"]])
