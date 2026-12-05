"""WORKSTREAM: dashboard — top-N likely problems across this workspace's devices."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ..models import Suspect
from ..store import store
from ..workspace import workspace

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


class DashboardItem(BaseModel):
    device_id: str
    device_name: str
    suspect: Suspect


@router.get("/top-problems", response_model=list[DashboardItem])
def top_problems(limit: int = 10, ws: str = Depends(workspace)) -> list[DashboardItem]:
    items = []
    for dev in store.list_devices(ws):
        diag = store.latest_diagnosis(ws, dev.id)
        if diag:
            items += [DashboardItem(device_id=dev.id, device_name=dev.name, suspect=s) for s in diag.suspects]
    items.sort(key=lambda i: i.suspect.probability, reverse=True)
    return items[:limit]
