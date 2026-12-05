# Contributing

The skeleton wires every feature end to end with stub logic. Pick a workstream, claim it with a GitHub issue or in chat, and replace the stub. Each workstream maps to a handful of files, so people rarely collide.

Search the code for `WORKSTREAM: <name>` to find its files.

| # | Workstream | API | Web | First milestones |
|---|---|---|---|---|
| 1 | **onboarding** | `routers/onboarding.py` | `app/onboarding/` | Real file storage (S3/local), async job + `processing` status, photo checklist UI |
| 2 | **component-mapping** | `services/component_mapper.py` | — | Model catalog lookup (URDF/spec sheets), vision model over photos, confidence merging |
| 3 | **3d-twin** | `routers/devices.py` | `components/TwinViewer.tsx`, `app/devices/[id]/` | GLTF/URDF meshes, click-to-inspect, heat-map by suspect probability |
| 4 | **real-sync** | `routers/sync.py` | `app/devices/[id]/` | Agent SDK / ingestion protocol, websocket live stream, signal charts |
| 5 | **failure-map** | `services/failure_tree.py`, `routers/failure_map.py` | `components/FailureTree.tsx`, `app/devices/[id]/failure-map/` | Per-kind FMEA library, LLM expansion, graph view |
| 6 | **diagnosis** | `services/diagnosis.py`, `routers/diagnose.py` | — | Signal thresholds/anomaly detection, Bayesian scoring, fleet priors |
| 7 | **dashboard** | `routers/dashboard.py` | `app/dashboard/` | Severity × probability ranking, acknowledge/snooze, suggestions |
| 8 | **debug** ("I have this problem") | `routers/debug.py` | `app/devices/[id]/debug/` | Guided follow-up questions, select component on twin, mark resolved |
| 9 | **reports** | `routers/reports.py` | `app/reports/` | Time series, per-model fleet breakdown, MTBF, export |
| 10 | **alloy-integration** | `integrations/alloy.py` | `components/IntegrationsPanel.tsx` | Done: push the artifact to Alloy Storage. Next: write syncs as `recording.mcap` so pushes become Alloy missions, and pull Alloy telemetry back with `alloy.sql` |
| 11 | **antioch-integration** | `integrations/antioch.py` | `app/integrations/` | Push artifact for sim, pull sim results back as syncs |
| 12 | **platform** | `store.py`, `workspace.py`, `main.py` | `lib/`, `app/api/` proxy | Done: SQLite store, share-link workspaces, Railway deploy (`docs/DEPLOY.md`). Next: real auth, Postgres, encrypted keys, CI, generated TS types from OpenAPI |

## Ground rules

- **The data contract is `apps/api/app/models.py`.** If you change it, update `apps/web/lib/types.ts` in the same PR, until workstream 12 generates the types.
- **Integrations only consume `TwinArtifact`.** Don't reach into internal models from an integration. Extend the artifact and bump `schema_version` instead.
- **Never commit secrets.** Keys go in `.env`, which is gitignored. Add new ones to `.env.example` with empty values.
- Keep `pytest -q` (in `apps/api`) and `npm run typecheck` / `npm run build:web` green.
- Use a branch for each change (`<workstream>/<short-desc>`) and open a PR into `main`.
