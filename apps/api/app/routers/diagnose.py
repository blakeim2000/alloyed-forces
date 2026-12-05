"""WORKSTREAM: diagnosis — diagnose from syncs."""
from fastapi import APIRouter, Depends

from ..models import Diagnosis, FailureMap
from ..services.diagnosis import diagnose
from ..store import store
from ..workspace import workspace
from ._deps import get_failure_map

router = APIRouter(prefix="/devices/{device_id}/diagnose", tags=["diagnosis"])


@router.post("", response_model=Diagnosis)
def run(fmap: FailureMap = Depends(get_failure_map), ws: str = Depends(workspace)) -> Diagnosis:
    d = diagnose(fmap, store.list_syncs(ws, fmap.device_id))
    store.add_diagnosis(ws, d)
    return d
