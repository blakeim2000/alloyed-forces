"""WORKSTREAM: integrations — build the single TwinArtifact and push it to platforms."""
from fastapi import APIRouter, HTTPException

from ..integrations.registry import INTEGRATIONS
from ..models import TwinArtifact
from ..store import store
from ._deps import get_device, get_failure_map

router = APIRouter(tags=["integrations"])


@router.get("/integrations")
def list_integrations() -> list[dict]:
    return [{"name": n, "configured": i.is_configured()} for n, i in INTEGRATIONS.items()]


@router.get("/devices/{device_id}/artifact", response_model=TwinArtifact)
def artifact(device_id: str) -> TwinArtifact:
    diags = store.diagnoses.get(device_id) or []
    return TwinArtifact(device=get_device(device_id), failure_map=get_failure_map(device_id),
                        latest_diagnosis=diags[-1] if diags else None)


@router.post("/devices/{device_id}/integrations/{name}/push")
async def push(device_id: str, name: str) -> dict:
    integ = INTEGRATIONS.get(name)
    if not integ:
        raise HTTPException(404, "unknown integration")
    if not integ.is_configured():
        raise HTTPException(400, f"{name} is not configured")
    try:
        receipt = await integ.push_artifact(artifact(device_id))
    except NotImplementedError as e:
        raise HTTPException(501, str(e))
    except Exception as e:  # SDK/network errors -> surface the message to the UI
        raise HTTPException(502, f"{name} push failed: {type(e).__name__}: {e}")
    store.pushes[device_id].append(receipt)
    return receipt


@router.get("/devices/{device_id}/integrations/pushes")
def pushes(device_id: str) -> list[dict]:
    get_device(device_id)
    return list(reversed(store.pushes[device_id]))
