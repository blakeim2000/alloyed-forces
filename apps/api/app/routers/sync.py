"""WORKSTREAM: real-sync — ingest live telemetry from robots / platforms."""
from fastapi import APIRouter, Depends, WebSocket

from ..models import Device, SyncEvent
from ..store import store
from ..workspace import workspace
from ._deps import get_device

router = APIRouter(prefix="/devices/{device_id}/syncs", tags=["sync"])


@router.post("", response_model=SyncEvent)
def ingest(event: SyncEvent, device: Device = Depends(get_device), ws: str = Depends(workspace)) -> SyncEvent:
    event.device_id = device.id
    store.add_sync(ws, event)
    # TODO: trigger incremental diagnosis + push to subscribed websockets.
    return event


@router.get("", response_model=list[SyncEvent])
def list_syncs(limit: int = 100, device: Device = Depends(get_device),
               ws: str = Depends(workspace)) -> list[SyncEvent]:
    return store.list_syncs(ws, device.id, limit=limit)


@router.websocket("/live")
async def live(ws: WebSocket, device_id: str) -> None:
    # TODO: stream new SyncEvents + updated twin state to the 3D viewer.
    # Needs workspace auth (?ws=) and a websocket-capable proxy in apps/web.
    await ws.accept()
    await ws.send_json({"device_id": device_id, "todo": "live sync not implemented"})
    await ws.close()
