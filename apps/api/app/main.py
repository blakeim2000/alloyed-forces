from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[3] / ".env")  # repo-root .env

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402

from .routers import dashboard, debug, devices, diagnose, failure_map, integrations, onboarding, reports, sync  # noqa: E402

app = FastAPI(title="Alloyed Forces API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (onboarding, devices, sync, failure_map, diagnose, dashboard, debug, reports, integrations):
    app.include_router(r.router)


@app.get("/health")
def health() -> dict:
    return {"ok": True}
