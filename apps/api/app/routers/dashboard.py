"""WORKSTREAM: dashboard — top-N likely problems across devices (things to address)."""
from fastapi import APIRouter
from pydantic import BaseModel

from ..models import Suspect
from ..store import store

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


class DashboardItem(BaseModel):
    device_id: str
    device_name: str
    suspect: Suspect


@router.get("/top-problems", response_model=list[DashboardItem])
def top_problems(limit: int = 10) -> list[DashboardItem]:
    items = []
    for device_id, diags in store.diagnoses.items():
        if not diags:
            continue
        dev = store.devices[device_id]
        items += [DashboardItem(device_id=device_id, device_name=dev.name, suspect=s)
                  for s in diags[-1].suspects]
    items.sort(key=lambda i: i.suspect.probability, reverse=True)
    return items[:limit]
