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
  DEPLOY.md         Railway deployment
CONTRIBUTING.md     workstreams + how to pick one up
```

## Quick start

```bash
cp .env.example .env            # fill in keys (never commit .env)

# API  → http://localhost:8000  (docs at /docs)
cd apps/api                      # Python 3.12 exactly (alloy-sdk does not install on 3.11/3.13)
uv venv --python 3.12 .venv     # or: py -3.12 -m venv .venv
.venv/Scripts/activate          # Windows; use `source .venv/bin/activate` on macOS/Linux
uv pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest -q

# Web  → http://localhost:3000   (proxies /api/* to the API above)
npm install                     # from repo root
npm run dev:web
```

There are no accounts. Each browser gets a private **workspace**, which you can share with a link from Settings. Users add their own Alloy API key in **Settings**.

Deploying: see [docs/DEPLOY.md](docs/DEPLOY.md) (Railway, two services plus a volume).
