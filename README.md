# Alloyed Forces

Upload photos of your robot + its model name → get an **interactive 3D digital twin**, a **map of every component**, and an **exhaustive failure-mode tree** that powers live debugging. Push all of it to platforms like **Alloy** and **Antioch** as one self-contained artifact.

> Status: **skeleton**. Every feature has a stub end-to-end (API route → service → UI page) that returns placeholder data, so workstreams can be built in parallel. Grep for `WORKSTREAM:` and `TODO` to find open work.

## Flow

```
Onboarding (photos + model name)
   └─► Component mapping ─► Device (+ 3D twin under /devices)
           └─► Failure map (failure-mode tree per component)
                  ├─► Real-sync telemetry ─► Diagnose from syncs ─► Dashboard (top-N problems)
                  ├─► "I have this problem" (debug) ─► Diagnosis
                  └─► Reports (over time + across fleet)
   TwinArtifact (device + failure map + latest diagnosis) ─► Alloy (MCP) / Antioch
```

## Repo layout

```
apps/
  api/   FastAPI (Python): models, services, integrations, routers
  web/   Next.js + react-three-fiber: pages for each feature
docs/
  ARCHITECTURE.md   data model, API surface, design decisions
CONTRIBUTING.md     workstreams + how to pick one up
```

## Quick start

```bash
cp .env.example .env            # fill in keys (never commit .env)

# API  → http://localhost:8000  (docs at /docs)
cd apps/api
python -m venv .venv
.venv/Scripts/activate          # Windows; use `source .venv/bin/activate` on macOS/Linux
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest -q

# Web  → http://localhost:3000
npm install                     # from repo root
npm run dev:web
```

## SO-101 Visual Failure-Mode Harness & 3D Explorer

This repo also includes the working SO-101 follower failure-mode tree, real robot photo set, prompt-driven parallel inspection harness, annotated IRL photos, and interactive 3D viewers:

- **CAD + Cable/Component Viewer:** `viewer/index.html`
- **3D Failure Mode Explorer (with cables, severity/TTF heatmaps & annotated IRL photos):** `viewer/failures.html`
- **Sortable Inspection Reports:** `reports/latest_report.html`, `reports/latest_summary.md`, `reports/latest_report.json`
- **Failure Mode Tree & As-Built Docs:** `docs/failure_tree.html`, `docs/FAILURE_MODE_TREE.md`, `docs/ROBOT_AS_BUILT.md`, `docs/PARTS_CATALOG.md`, `docs/DIAGNOSTIC_PROMPTS.md`
- **Parallel Inspection & IRL Annotation Harness:** `harness/` (`failure_tree_parser.py`, `workflow.py`, `run_harness.py`, `annotate_workflow.py`, `render_annotations.py`, `report_builder.py`)

```bash
# Clone with SO-ARM100 URDF/STL CAD submodule
git clone --recurse-submodules https://github.com/arfintr/alloyed-forces.git

# Launch the 3D CAD viewer & 3D Failure Mode Explorer
python viewer/serve.py 8765
# → http://127.0.0.1:8765/viewer/
# → http://127.0.0.1:8765/viewer/failures.html
```
