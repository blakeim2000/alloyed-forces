# Architecture

## Components

- **apps/api**: FastAPI. Owns the data model, all processing (mapping, failure trees, diagnosis), and integrations. Currently backed by an in-memory store (`app/store.py`), so restarting the API clears all data.
- **apps/web**: Next.js App Router with react-three-fiber. Thin client over the API (`lib/api.ts`).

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
| GET | `/integrations` · `/devices/{id}/artifact` · POST `/devices/{id}/integrations/{name}/push` | integrations |

Interactive docs are served at `http://localhost:8000/docs` while the API is running.

## Open decisions

- Database: Postgres vs SQLite to start. Time-series storage for syncs (Timescale?).
- Background jobs for mapping and failure-map generation (RQ, Celery, or Arq).
- Auth and multi-tenant orgs (fleets belong to orgs).
- 3D assets: a URDF catalog for known models vs. reconstruction from photos.
- Generating `web/lib/types.ts` from OpenAPI (`openapi-typescript`).
