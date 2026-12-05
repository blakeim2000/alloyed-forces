# Architecture

## Components

- **apps/api**: FastAPI. Owns the data model, all processing (mapping, failure trees, diagnosis), and integrations. Data is stored in SQLite (`app/store.py`), one table of JSON records, in `DATA_DIR` along with uploaded photos.
- **apps/web**: Next.js App Router with react-three-fiber. Thin client over the API (`lib/api.ts`). The browser only talks to `/api/*` on the web origin, and `app/api/[...path]/route.ts` forwards those requests to the API (`API_INTERNAL_URL`).

## Workspaces (hacky multi-tenancy)

There are no accounts. Each browser creates a random workspace ID (`lib/workspace.ts`) and sends it as `X-Workspace-Id`. Plain links use `?ws=` instead. Every record in the API is scoped to a workspace (`app/workspace.py` dependency). Holding the ID is the only access control, so the Settings page has a share link and a warning. Integration API keys are stored per workspace and are only ever returned masked. To add real auth later, replace the `workspace()` dependency and `lib/workspace.ts`. Nothing else needs to change.

## Data model (`apps/api/app/models.py`)

| Model | What it is |
|---|---|
| `Device` | A robot: name, model name, photos, status, `components[]` |
| `Component` | A part with kind, parent (assembly tree), 3D position/size, and mapping confidence |
| `FailureMap` / `FailureNode` | FMEA-style tree from symptom to cause to root cause on a component. Each node carries severity, occurrence, detection, the telemetry `signals` that evidence it, and a remediation |
| `SyncEvent` | Telemetry snapshot (signals + logs) from the robot agent, Alloy, Antioch, or manual entry |
| `Diagnosis` / `Suspect` | Ranked failure nodes with probability and evidence, triggered by syncs or a user report |
| `ProblemReport` | A free-text "I have this problem" report |
| `TwinArtifact` | **The single, self-contained artifact** handed to every integration: device, failure map, and latest diagnosis. Versioned with `schema_version` |

## API surface

| Method | Path | Feature |
|---|---|---|
| POST | `/onboarding` (multipart: `model_name`, `name`, `photos[]`) | onboarding |
| GET | `/devices`, `/devices/{id}` | devices / twin |
| POST/GET | `/devices/{id}/syncs` · WS `/devices/{id}/syncs/live` | real-sync |
| GET | `/devices/{id}/failure-map` · POST `/regenerate` | failure map |
| POST | `/devices/{id}/diagnose` | diagnose from syncs |
| POST | `/devices/{id}/problems` | debug |
| GET | `/dashboard/top-problems?limit=N` | dashboard |
| GET | `/reports/fleet` | reports |
| GET | `/integrations` · `/devices/{id}/artifact` · POST `/devices/{id}/integrations/{name}/push` · GET `/devices/{id}/integrations/pushes` | integrations |
| GET/PUT | `/settings` | per-workspace API keys (masked) |

Every route except `/health` requires `X-Workspace-Id` (or `?ws=`).

Interactive docs are served at `http://localhost:8000/docs` while the API is running.

## Alloy integration

The app talks to Alloy through `alloy-sdk` (Storage API), authenticated with the workspace's own Alloy key, which is saved in Settings and checked against Alloy on save. The server's `ALLOY_API_KEY` is only a fallback, and only when `ALLOW_SHARED_ALLOY_KEY=true`. The Alloy MCP server is for AI agents and the app doesn't use it. Each push of a device writes one append-only folder:

```
uploads/sdk-uploads/alloyed-forces/<device_id>/v<failure_map_version>-<UTC timestamp>/
  twin_artifact.json   full TwinArtifact
  metadata.json        flat sidecar: device_id, robot_model, top_suspect, ...
```

- **Uploads can't be overwritten** (`overwrite=True` raises, and the SDK has no delete), so every push gets a new version folder. Delete old folders in the Alloy app under Storage → Data.
- **Only `.mcap`, `.json` and `.yaml` files are accepted.** Only MCAP gets ingested into SQL tables or becomes a mission. When syncs are added as MCAP, type every JSON Schema leaf and never change a field's type afterwards, because all topics share one `data` struct per org.
- **A file is read as a sidecar only if its name contains `metadata`.** Its keys appear as `sidecar.<key>` filters on MCAPs in the same folder or below.

## Open decisions

- Database: SQLite JSON records work for the demo. Move to Postgres with real tables, and time-series storage for syncs, before scaling the API beyond one replica.
- Background jobs for mapping and failure-map generation (RQ, Celery, or Arq).
- Real auth (Clerk, Auth.js or Supabase) to replace share-link workspaces. Encrypt stored API keys.
- 3D assets: a URDF catalog for known models vs. reconstruction from photos.
- Generating `web/lib/types.ts` from OpenAPI (`openapi-typescript`).
