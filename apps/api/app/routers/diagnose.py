"""WORKSTREAM: diagnosis — diagnose from syncs."""
from fastapi import APIRouter

from ..models import Diagnosis
from ..services.diagnosis import diagnose
from ..store import store
from ._deps import get_failure_map

router = APIRouter(prefix="/devices/{device_id}/diagnose", tags=["diagnosis"])


@router.post("", response_model=Diagnosis)
def run(device_id: str) -> Diagnosis:
    d = diagnose(get_failure_map(device_id), store.syncs[device_id])
    store.diagnoses[device_id].append(d)
    return d
