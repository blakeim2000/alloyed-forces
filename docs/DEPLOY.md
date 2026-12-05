# Deploying to Railway

**One service** runs everything. The root `Dockerfile` builds the Next.js web app and the FastAPI API into one image. `deploy/start.sh` starts the API on `127.0.0.1:18000`, which is private, and the web app on Railway's `$PORT`, which is public. The web app forwards `/api/*` to the API inside the container.

```
browser ──► Railway domain ──► [ web :$PORT ──/api/*──► api 127.0.0.1:18000 ] ──► SQLite on volume /data
                                                                └──► Alloy Storage (each workspace's own key)
```

## Setup

1. Railway → **New Project** → **Deploy from GitHub repo** → your repo, e.g. `blakeim2000/alloyed-forces`, branch `main`.
2. On that service:
   - **Settings → Source → Root Directory:** leave empty (the repo root).
   - **Settings → Config-as-code → Railway config file:** leave empty (uses `/railway.json`), or `/railway.json`.
   - **Volume:** right-click the service → Attach volume → mount path **`/data`**.
   - **Settings → Networking → Generate Domain.** Accept the port Railway suggests.
3. Variables: **none required.** Don't set `PORT`, because Railway provides it. `API_INTERNAL_URL` is ignored by this setup.
   Optional: `ALLOY_API_KEY` plus `ALLOW_SHARED_ALLOY_KEY=true`, only if visitors without their own key should push into your Alloy org.

The deploy is healthy when `/api/health` returns `{"ok":true}`, which means both processes are up. If either process dies, the container exits and Railway restarts it.

## Check it

- Open the domain. **Integrations** should list `alloy` and `antioch` as "not configured".
- In **Settings**, paste an Alloy key. It's checked against Alloy before it's saved.
- In the deploy logs, look for `start.sh: api on 127.0.0.1:18000, web on :<port>` followed by `Uvicorn running on http://127.0.0.1:18000`.

## Limits of this setup

- **Run one replica.** SQLite lives on a single volume.
- **Security is a share link.** Anyone with a workspace ID has full access to that workspace and its saved keys. Keys are stored unencrypted on the volume.
- **Uploads:** at most 12 photos of 15 MB each per robot.
- **The `/syncs/live` websocket isn't proxied.** It's a stub today.

## Splitting into two services later

`apps/api/Dockerfile` and `apps/api/railway.json` still build the API on its own. To split, run the API as its own private service and set `API_INTERNAL_URL=http://<api-service>.railway.internal:<its PORT>` on the web service. You'd also need a web-only image and a `start.sh` that doesn't override `API_INTERNAL_URL`.
