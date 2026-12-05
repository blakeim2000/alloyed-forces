"""WORKSTREAM: integrations — build the single TwinArtifact and push it to platforms."""
from fastapi import APIRouter, Depends, HTTPException

from ..integrations.registry import INTEGRATIONS
from ..models import Device, FailureMap, TwinArtifact
from ..store import store
from ..workspace import workspace
from ._deps import get_device, get_failure_map

router = APIRouter(tags=["integrations"])


@router.get("/integrations")
def list_integrations(ws: str = Depends(workspace)) -> list[dict]:
    s = store.get_settings(ws)
    return [{"name": n, "configured": i.is_configured(s)} for n, i in INTEGRATIONS.items()]


def build_artifact(ws: str, device: Device, fmap: FailureMap) -> TwinArtifact:
    return TwinArtifact(device=device, failure_map=fmap, latest_diagnosis=store.latest_diagnosis(ws, device.id))


@router.get("/devices/{device_id}/artifact", response_model=TwinArtifact)
def artifact(device: Device = Depends(get_device), fmap: FailureMap = Depends(get_failure_map),
             ws: str = Depends(workspace)) -> TwinArtifact:
    return build_artifact(ws, device, fmap)


@router.post("/devices/{device_id}/integrations/{name}/push")
async def push(name: str, device: Device = Depends(get_device), fmap: FailureMap = Depends(get_failure_map),
               ws: str = Depends(workspace)) -> dict:
    integ = INTEGRATIONS.get(name)
    if not integ:
        raise HTTPException(404, "unknown integration")
    settings = store.get_settings(ws)
    if not integ.is_configured(settings):
        raise HTTPException(400, f"{name} is not configured: add an API key in Settings")
    try:
        receipt = await integ.push_artifact(build_artifact(ws, device, fmap), settings)
    except NotImplementedError as e:
        raise HTTPException(501, str(e))
    except Exception as e:  # SDK/network errors -> surface the message to the UI
        raise HTTPException(502, f"{name} push failed: {type(e).__name__}: {e}")
    store.add_push(ws, device.id, receipt)
    return receipt


@router.get("/devices/{device_id}/integrations/pushes")
def pushes(device: Device = Depends(get_device), ws: str = Depends(workspace)) -> list[dict]:
    return store.list_pushes(ws, device.id)
