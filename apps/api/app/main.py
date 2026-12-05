from dotenv import find_dotenv, load_dotenv

load_dotenv(find_dotenv(usecwd=True))  # nearest .env walking up from cwd (repo root locally)

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402

from .routers import dashboard, debug, devices, diagnose, failure_map, integrations, onboarding, reports, settings, sync  # noqa: E402

app = FastAPI(title="Alloyed Forces API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (settings, onboarding, devices, sync, failure_map, diagnose, dashboard, debug, reports, integrations):
    app.include_router(r.router)


@app.get("/health")
def health() -> dict:
    return {"ok": True}
