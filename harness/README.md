# SO-101 Prompt-Driven Failure Mode Inspection Harness

A reusable harness that takes a simple natural-language prompt (e.g. `"look for cracks in this image"`), maps it against the FMEA tree in [`docs/failure_tree.html`](../docs/failure_tree.html) and part tags in [`docs/robot real images/image_tags.json`](../docs/robot%20real%20images/image_tags.json), dispatches parallel vision agents across all matching robot photos, validates cross-image findings, and compiles summary reports + a 3D viewer overlay.

## Components

| File | Role |
|---|---|
| `harness/failure_tree_parser.py` | Parses `MOTOR_MODES`, `PRINT_MODES`, `ELEC_MODES`, `FASTENER_MODES`, `JOINTS`, and `COMPOUND` directly from `docs/failure_tree.html`, enriches them with L3 visual criteria from `prompts/diagnostic_prompts.yaml`, and maps any simple prompt to the relevant failure modes. |
| `harness/workflow.py` | Antigravity `run_workflow` script executing the full 5-phase parallel-agent pipeline: (1) parse & plan, (2) ensure/build `image_tags.json` in parallel, (3) fan-out parallel vision assessment agents per image, (4) cross-image validation & false-positive filtering, (5) report compilation & 3D viewer sync. |
| `harness/report_builder.py` | Compiles validated results + compound failure roll-ups (`C-1..C-9`) + per-part coverage matrix into `reports/latest_summary.md`, `reports/latest_report.html`, `reports/latest_report.json`, and `viewer/inspection_report.json`. |
| `harness/run_harness.py` | Standalone CLI to preview dispatch plans (`--plan`) or run parallel workers via Gemini SDK / CLI from the terminal. |

## Running the Harness

### 1. Inside Antigravity (`run_workflow`, recommended)

Invoke `harness/workflow.py` with a simple prompt:

```json
{
  "prompt": "look for cracks in this image",
  "images_dir": "docs/robot real images",
  "retag": false
}
```

Other example prompts supported out of the box:
- `"look for cracks in this image"` → targets `P-1`, `P-5`, `P-6`, `E1-3`
- `"check for loose screws or horn slip"` → targets `F1-1`, `F2-1`, `P-3`, `M-2`
- `"check cable pinch and strain relief"` → targets `E4-1`, `E4-2`, `E2-1`, `M-8`, `E1-3`
- `"check for heat warp near servos"` → targets `P-2`, `M-4`
- `"full inspection for all failure modes"` → targets all visually inspectable modes

### 2. From the Terminal (Plan Preview or Standalone Run)

```powershell
# Preview parsed failure modes, tag coverage, and parallel dispatch matrix
python harness/run_harness.py "look for cracks in this image" --plan

# Run directly from CLI (uses google-genai if GEMINI_API_KEY is set, else gemini CLI)
python harness/run_harness.py "look for cracks in this image"
```

## Outputs

- **Image-to-Part Tags:** `docs/robot real images/image_tags.json`
- **Summary Reports:** `reports/latest_summary.md`, `reports/latest_report.html`, `reports/latest_report.json` (plus timestamped copies under `reports/<run_id>/`)
- **3D Viewer Overlay:** `viewer/inspection_report.json` — open `python viewer/serve.py` → **Checks** tab to highlight confirmed/suspected parts on the 3D SO-101 model and jump directly to evidence photos.
