# Alloyed Forces — General-Purpose End-to-End Agent Prompt Architecture

This document reviews every prompt used across the project (the original ad-hoc SO-101 creation prompts, `prompts/diagnostic_prompts.yaml`, and `harness/` parallel workflows) and consolidates them into a **single, robot-agnostic, schema-driven pipeline**.

**Core design principle:** The agent **never generates custom UI per robot**. Every stage outputs a fixed JSON contract under `robots/<robot_id>/` (mirrored today in `viewer/` + `docs/` for the SO-101 reference bot), and one shared frontend (`viewer/flow.html` / `apps/web`) renders the entire workflow for *any* robot (`SO-101`, `UR5e`, `Unitree Go2`, `Franka Panda`, custom hardware).

Machine-readable prompt templates live in [`prompts/agent_pipeline_prompts.yaml`](agent_pipeline_prompts.yaml).

---

## 1. Audit of All Existing Prompts → Unified Pipeline Stages

| # | Historical / Existing Prompt | What Worked Well | What Was Too Specific / Ad-Hoc | Unified General-Purpose Stage & Artifact |
|---|---|---|---|---|
| **H1** | *"find and download the CAD for so101 arm and correlate against images... wiring pathways, other components... view 3D model and annotate"* | Grounded the 3D twin in official URDF/STL + traced real-world cables/add-ons | Mixed two separate phases (CAD ingestion + real-photo reconciliation) and asked for custom viewer creation | **Stage 1A (`ingest_cad_and_catalog`)** → `robot_manifest.json` + **Stage 2A (`reconcile_as_built`)** → `annotations.json` |
| **H2** | *"estimate layer lines, fasteners, wiring runs based on images; suggest more images; real-world considerations (clamp, camera cover...)"* | Produced high-value as-built observations (`ROBOT_AS_BUILT.md`) & concrete hardware risks | Assumed 3D-printed PLA arm ("layer lines", "clamp", "camera cover") and emitted prose markdown instead of typed UI records | **Stage 2A (`reconcile_as_built`)** → generalized to *manufacturing/wear cues, fasteners, harnesses, mounting, and environmental exposure* in `annotations.json` + `as_built_summary.json` |
| **H3** | *"show me a preview using 3D viewer (photo-take) of photos I need to take, batch by moving robot into new poses"* | Pose-batched capture plans (`shotlist.json`) minimize physical re-posing and highlight target part IDs | Needed a fixed camera-spec schema so any robot's URDF/3D scene can render the phone-frame previews automatically | **Stage 2B (`plan_missing_shots`)** → `shotlist.json` (`batches[].pose` + `shots[].camera` + `highlight[]`) |
| **H4** | *"in parallel create tags for all images with parts, materials, components and tell me the path"* | Parallel photo tagging (`so101-image-tags/v1`) enabled exact part-to-photo routing for all downstream agents | Manually triggered as a side-task | **Stage 2C (`tag_and_deduplicate_photos`)** → `image_tags.json` (auto-runs on every photo upload batch) |
| **H5–H6** | *"added remaining photos in Downloads... roughly same order, may be duplicates"* | Incremental ingestion + near-duplicate detection (`duplicate_of`) saved redundant vision calls | Local folder path & manual deduplication | Built directly into **Stage 2C** (incremental diff + perceptual/EXIF duplicate tagging) |
| **H7** | *"get all data for SO101... label all parts, CAD, URDF... generate tree map of failure modes from part-specific up to compound"* | Clean 3-tier FMEA hierarchy: Part-specific leaves → Subsystem/Joint aggregation → Compound/System failures | Generated a custom HTML file (`failure_tree.html`) with hardcoded JS arrays | **Stage 1B (`build_failure_tree`)** → pure JSON `failure_tree.json` rendered by the shared Failure Map UI |
| **H8** | *"generate possible modalities and methods for detecting these failure modes as downstream nodes"* | Standardized modality codes (`D-TEL`, `D-BUS`, `D-VIS`, `D-MAN`, `D-THERM`, `D-ACOU`, `D-ELEC`, `D-HOST`, `D-PROC`) | Separate second pass over the tree | Merged into **Stage 1B (`build_failure_tree`)** so every leaf & compound node ships with typed `detections[]` from day one |
| **H9** | *"construct a set of prompts that start high level and refine down to 'figure out what's wrong' from real world info (photos, audio...) and suggest what info to gather"* | `prompts/diagnostic_prompts.yaml` (L0→L1→L2→L3) is rock-solid diagnostic discipline (cite evidence, don't infer from absence, request cheapest discriminating capture) | Hardcoded SO-101 joints, Waveshare jumpers, and STS3215 registers inside the preamble | **Stage 6 (`live_debug_turn`)** — keeps the exact L0→L3 diagnostic discipline & output contract, injecting `{robot_manifest}` + `{failure_tree}` + `{latest_inspection}` dynamically |
| **H10** | `harness/workflow.py` + `harness/annotate_workflow.py` | Parallel vision fan-out per photo, cross-image validator filtering false positives, severity + time-to-failure ranking, and `0..1000` IRL bounding-box grounding | Slightly coupled to SO-101 `failure_tree.html` JS regex parser & part-prefix heuristics | **Stage 4A/4B/4C (`assess_sync_parallel`, `validate_and_rank`, `ground_irl_callouts`)** — reads `failure_tree.json` + `image_tags.json` directly for *any* robot! |

---

## 2. End-to-End Site Data Contract (Fixed Artifacts Per Robot)

Every robot onboarded into the system lives under one standardized artifact bundle. The frontend reads **only** these files:

| Artifact | Producer Stage | Consumed By Frontend Step(s) |
|---|---|---|
| `robot_manifest.json` | Stage 1A (Onboarding) | Step 1 (Onboarding status), Step 2 (3D Twin loader), Step 6 (Debug context), Step 7 (Fleet) |
| `failure_tree.json` | Stage 1B (Onboarding) | Step 1 (Ingestion), Step 3 (Failure Map), Step 4 (Assessment criteria), Step 6 (Debug hypotheses) |
| `image_tags.json` | Stage 2C (Real-Sync) | Step 2 (Photo coverage), Step 4 (Parallel agent dispatch) |
| `annotations.json` | Stage 2A (Real-Sync) | Step 2 (3D Twin + traced wires/components), Step 4 (3D Failure Explorer highlights) |
| `shotlist.json` | Stage 2B (Real-Sync) | Step 2 (Guided missing-photo checklist & pose batches) |
| `inspection_report.json` | Stage 4A + 4B (Diagnose) | Step 3 (Live status overlay), Step 4 (3D Failure Explorer), Step 5 (Top-X Dashboard), Step 7 (Reports) |
| `photo_annotations.json` + `annotated/*.jpg` | Stage 4C (Diagnose) | Step 4 (Annotated IRL evidence drawer & lightbox), Step 5 (Dashboard quick-inspect) |
| `runs_history.json` | Stage 4B + Stage 6 | Step 7 (Problems over time & fleet report) |

---

## 3. Minimal Workflow Mapping (Top-to-Bottom UX)

1. **Onboarding** → User enters `{robot_model}` (or picks previous bot / views fleet) → runs **Stage 1A** (CAD/URDF + datasheets + part catalog) and **Stage 1B** (Failure-mode tree + detection modalities) while streaming ingestion step statuses to the UI.
2. **Real-Sync** → User drops/takes photos → runs **Stage 2C** (deduplicate + tag parts/materials), **Stage 2A** (reconcile as-built wires/fasteners/components/wear into `annotations.json`), and **Stage 2B** (generate pose-batched missing-photo `shotlist.json` with 3D camera previews).
3. **Failure Map** → Renders `failure_tree.json` (Part-specific → Subsystem/Joint → Compound + Detection modalities) overlaid with latest validation status.
4. **Diagnose from Syncs** → Runs **Stage 4A** (parallel image agents), **Stage 4B** (cross-image validator + priority/severity/time-to-failure ranking), and **Stage 4C** (1–2 annotated IRL photos per mode) → rendered in the interactive 3D Failure Explorer (`parts + cables + components + annotated IRL photos`).
5. **Top-X Dashboard** → Sorts `inspection_report.json` by Priority, Severity, or Soonest-to-Fail and presents actionable fixes with one-click deep-link into Step 4.
6. **"I Have This Problem" (Live Debug)** → Runs **Stage 6** (`L0 → L3` observational troubleshooting grounded in `robot_manifest.json`, `failure_tree.json`, and `inspection_report.json`), requesting only the single cheapest capture or check to narrow down the root cause.
7. **Fleet & History Reports** → Aggregates `runs_history.json` across time and across robots. *(Alloy & Antioch push endpoints remain clearly parked for post-MVP once the core loop is proven.)*
