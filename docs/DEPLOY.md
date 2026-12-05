# Deploying to Railway

Two services from this one repo. Only `web` is public, and it forwards `/api/*` to `api` over Railway's private network.

```
browser ──► web (Next.js, public domain) ──/api/*──► api (FastAPI, private) ──► SQLite on volume /data
                                                           └──► Alloy Storage (each workspace's own key)
```

## 1. Create the project

Railway → **New Project** → **Deploy from GitHub repo** → pick the repo you control (e.g. your fork of `arfintr/alloyed-forces`). Railway's GitHub app must be allowed to access that repo, which needs admin rights on it. The first service it creates will fail to build until you set it up as below. That's expected.

## 2. `api` service

Name the service exactly **`api`**, because the web service's variable refers to it by name.

| Setting | Value |
|---|---|
| Settings → Source → Root Directory | `/apps/api` |
| Settings → Config-as-code → Railway config file | `/apps/api/railway.json` |
| Volume (right-click service → Attach volume) | mount path **`/data`** |
| Networking | **no public domain** (keep it private) |

Variables:

| Variable | Value |
|---|---|
| `PORT` | `8000` |
| `DATA_DIR` | `/data` |
| `ALLOY_API_KEY` | *(optional)* your key, used as a fallback only if the next variable is on |
| `ALLOW_SHARED_ALLOY_KEY` | `false`. Set `true` only if you want visitors without their own key to push into **your** Alloy org |

## 3. `web` service

**+ New** → **GitHub Repo** → the same repo again. Name it `web`.

| Setting | Value |
|---|---|
| Settings → Source → Root Directory | *(leave empty: repo root, because npm workspaces share the root lockfile)* |
| Settings → Config-as-code → Railway config file | `/apps/web/railway.json` |
| Networking | **Generate Domain** (this is the link you share) |

Variables:

| Variable | Value |
|---|---|
| `API_INTERNAL_URL` | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}` |

## 4. Check it

- Open the web domain. The dashboard should load, and **Settings** should show a workspace link.
- Paste an Alloy key in Settings. It's checked against Alloy before it's saved.
- If the browser shows `API unreachable at http://…`, check that `API_INTERNAL_URL` resolved (the service must be named `api`, and `PORT` must be set on it) and that the api service's deploy is healthy (`/health`).

## Limits of this setup

- **Run one replica of `api`.** SQLite lives on a single volume, so don't scale it horizontally. `web` can scale freely.
- **Security is a share link.** Anyone with a workspace ID has full access to that workspace and its saved keys. Keys are stored unencrypted in SQLite on the volume.
- **Uploads:** at most 12 photos of 15 MB each per robot, stored on the volume.
- **The `/syncs/live` websocket isn't proxied.** It's a stub today, and it will need a separate route when it's built.
