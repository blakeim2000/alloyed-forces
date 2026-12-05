"""WORKSTREAM: real-sync — ingest live telemetry from robots / platforms."""
from fastapi import APIRouter, WebSocket

from ..models import SyncEvent
from ..store import store
from ._deps import get_device

router = APIRouter(prefix="/devices/{device_id}/syncs", tags=["sync"])


@router.post("", response_model=SyncEvent)
def ingest(device_id: str, event: SyncEvent) -> SyncEvent:
    get_device(device_id)
    event.device_id = device_id
    store.syncs[device_id].append(event)
    # TODO: trigger incremental diagnosis + push to subscribed websockets.
    return event


@router.get("", response_model=list[SyncEvent])
def list_syncs(device_id: str, limit: int = 100) -> list[SyncEvent]:
    return store.syncs[device_id][-limit:]


@router.websocket("/live")
async def live(ws: WebSocket, device_id: str) -> None:
    # TODO: stream new SyncEvents + updated twin state to the 3D viewer.
    await ws.accept()
    await ws.send_json({"device_id": device_id, "todo": "live sync not implemented"})
    await ws.close()
