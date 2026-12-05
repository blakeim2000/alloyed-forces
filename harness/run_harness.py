"""Standalone CLI harness for SO-101 prompt-driven failure-mode inspection.

Usage:
    # Preview the failure-tree mapping, image tags, and parallel agent dispatch plan:
    python harness/run_harness.py "look for cracks in this image" --plan

    # Run parallel vision agents directly from the terminal (uses `gemini` CLI if installed
    # or `google-genai` SDK when GEMINI_API_KEY is set):
    python harness/run_harness.py "look for cracks in this image"

    # Inside Antigravity, use harness/workflow.py with `run_workflow` for native parallel agents.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from harness.failure_tree_parser import load_full_context, load_image_tags, match_prompt_to_modes
from harness.report_builder import compile_report_bundle

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def _extract_json_block(text: str) -> Any:
    text = text.strip()
    m = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if m:
        text = m.group(1).strip()
    start = min((i for i in (text.find("{"), text.find("[")) if i != -1), default=-1)
    if start == -1:
        raise ValueError(f"No JSON object found in model output:\n{text[:400]}")
    return json.loads(text[start:])


def _run_gemini_cli(prompt: str, cwd: Path) -> Any:
    gemini_exe = shutil.which("gemini") or shutil.which("gemini.cmd") or shutil.which("gemini.ps1")
    if not gemini_exe:
        raise RuntimeError(
            "Neither GEMINI_API_KEY (google-genai) nor `gemini` CLI was found. "
            "Run inside Antigravity via harness/workflow.py (`run_workflow`), or install/configure Gemini CLI."
        )
    cmd = ["powershell", "-NoProfile", "-File", gemini_exe, "-p", prompt] if gemini_exe.endswith(".ps1") else [gemini_exe, "-p", prompt]
    proc = subprocess.run(cmd, cwd=str(cwd), capture_output=True, text=True, timeout=180)
    if proc.returncode != 0:
        raise RuntimeError(f"gemini CLI failed ({proc.returncode}): {proc.stderr.strip()}")
    return _extract_json_block(proc.stdout)


def _run_genai_sdk(prompt: str, image_path: Path | None, model_name: str) -> Any:
    from google import genai  # type: ignore
    from google.genai import types  # type: ignore

    client = genai.Client()
    contents: list[Any] = [prompt]
    if image_path is not None:
        mime = "image/jpeg" if image_path.suffix.lower() in {".jpg", ".jpeg"} else f"image/{image_path.suffix.lstrip('.').lower()}"
        contents.append(types.Part.from_bytes(data=image_path.read_bytes(), mime_type=mime))
    resp = client.models.generate_content(
        model=model_name,
        contents=contents,
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    return json.loads(resp.text)


def call_vision_agent(prompt: str, image_path: Path | None, backend: str, model_name: str) -> Any:
    if backend == "genai":
        return _run_genai_sdk(prompt, image_path, model_name)
    full_prompt = (
        f"{prompt}\n\nRespond ONLY with valid JSON (no prose outside JSON)."
        + (f"\nImage file path to inspect: {image_path}" if image_path else "")
    )
    return _run_gemini_cli(full_prompt, REPO_ROOT)


def build_dispatch_plan(prompt: str, images_dir: Path, skip_duplicates: bool = True) -> dict[str, Any]:
    ctx = load_full_context(REPO_ROOT)
    tree = ctx["tree"]
    plan = match_prompt_to_modes(prompt, tree)
    tags_path = images_dir / "image_tags.json"
    image_files = sorted(p for p in images_dir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
    loaded_tags = load_image_tags(tags_path)
    tags_by_file = loaded_tags["by_file"]

    dispatch = []
    skipped = []
    for p in image_files:
        tag = tags_by_file.get(p.name, {})
        if skip_duplicates and tag.get("duplicate_of"):
            skipped.append({"image": p.name, "duplicate_of": tag["duplicate_of"]})
            continue
        vis_parts = set(tag.get("parts", []))
        app_modes = [
            m for m in plan["selected_modes"] if not vis_parts or vis_parts.intersection(m.get("applicable_parts", []))
        ]
        if app_modes:
            dispatch.append(
                {
                    "image": p.name,
                    "path": str(p),
                    "view": tag.get("view", ""),
                    "primary_parts": tag.get("primary_parts", []),
                    "tagged_parts": sorted(vis_parts),
                    "applicable_modes": [m["id"] for m in app_modes],
                }
            )
    return {
        "prompt": prompt,
        "images_dir": str(images_dir),
        "tags_exists": tags_path.exists(),
        "tags_schema": loaded_tags.get("schema"),
        "total_images": len(image_files),
        "tagged_images": len(tags_by_file),
        "skipped_duplicates": skipped,
        "selected_mode_ids": plan["selected_mode_ids"],
        "relevant_compound_ids": [c["id"] for c in plan["relevant_compounds"]],
        "dispatch_count": len(dispatch),
        "dispatch": dispatch,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="SO-101 prompt-driven parallel failure-mode inspection harness")
    parser.add_argument("prompt", nargs="?", default="look for cracks in this image", help="Simple inspection prompt")
    parser.add_argument(
        "--images-dir",
        default=str(REPO_ROOT / "docs" / "robot real images"),
        help="Folder containing robot images and image_tags.json",
    )
    parser.add_argument("--plan", action="store_true", help="Print the failure-mode dispatch plan without invoking agents")
    parser.add_argument("--backend", choices=["auto", "genai", "gemini-cli"], default="auto", help="Vision agent backend")
    parser.add_argument("--model", default="gemini-2.5-flash", help="Model name when using google-genai backend")
    parser.add_argument("--workers", type=int, default=6, help="Max parallel agent workers")
    args = parser.parse_args()

    images_dir = Path(args.images_dir).resolve()
    if not images_dir.exists():
        raise SystemExit(f"Images directory not found: {images_dir}")

    dispatch_plan = build_dispatch_plan(args.prompt, images_dir)
    if args.plan:
        print(json.dumps(dispatch_plan, indent=2))
        return

    backend = args.backend
    if backend == "auto":
        backend = "genai" if os.environ.get("GEMINI_API_KEY") else "gemini-cli"

    tags_path = images_dir / "image_tags.json"
    if not tags_path.exists():
        raise SystemExit(
            f"{tags_path} does not exist yet. Run harness/workflow.py via Antigravity `run_workflow` "
            "to generate image_tags.json and run the full pipeline."
        )

    ctx = load_full_context(REPO_ROOT)
    tree = ctx["tree"]
    plan = match_prompt_to_modes(args.prompt, tree)
    image_tags_doc = load_image_tags(tags_path)

    def assess_one(entry: dict[str, Any]) -> dict[str, Any]:
        img_path = Path(entry["path"])
        modes = [tree["modes_by_id"][mid] for mid in entry["applicable_modes"]]
        modes_txt = "\n".join(f"- {m['id']} ({m['title']}): {m['mechanism']}" for m in modes)
        p_txt = (
            f'Inspect {img_path.name} for: "{args.prompt}".\n'
            f"Tagged visible parts: {entry['tagged_parts']}.\n"
            f"Failure modes from docs/failure_tree.html:\n{modes_txt}\n"
            'Return JSON: {"image": str, "parts_inspected": [str], "image_quality_notes": str, '
            '"findings": [{"failure_mode_id": str, "part_id": str, "part_name": str, "joint": str, '
            '"status": "confirmed"|"suspected"|"inconclusive"|"not_detected", "confidence": "high"|"medium"|"low", '
            '"location_in_image": str, "visual_evidence": str, "false_positive_checks": str, "recommended_action": str}]}'
        )
        return call_vision_agent(p_txt, img_path, backend, args.model)

    print(f"Dispatching {len(dispatch_plan['dispatch'])} parallel agents ({backend}, workers={args.workers})...")
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        assessments = list(pool.map(assess_one, dispatch_plan["dispatch"]))

    val_prompt = (
        f'Validate and deduplicate these parallel SO-101 inspection findings for prompt "{args.prompt}".\n'
        f"Raw findings:\n{json.dumps(assessments, indent=2)}\n"
        'Return JSON: {"executive_summary": str, "validated_failure_modes": [{"failure_mode_id": str, '
        '"failure_mode_title": str, "part_id": str, "part_name": str, "joint": str, "status": str, '
        '"confidence": str, "evidence_photos": [str], "summary": str, "cross_image_notes": str, '
        '"recommended_action": str}], "false_positives_filtered": [{"image": str, "part_id": str, "reason": str}], '
        '"coverage_gaps": [str], "recommended_next_captures": [str]}'
    )
    validation = call_vision_agent(val_prompt, None, backend, args.model)

    outputs = compile_report_bundle(
        repo_root=REPO_ROOT,
        prompt=args.prompt,
        images_dir=images_dir,
        tree=tree,
        plan=plan,
        image_tags=image_tags_doc,
        image_assessments=assessments,
        validation=validation,
    )
    print("Compiled reports:")
    for k, v in outputs.items():
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
