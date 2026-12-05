"""WORKSTREAM: failure-map."""
from fastapi import APIRouter

from ..models import FailureMap
from ..services.failure_tree import generate_failure_map
from ..store import store
from ._deps import get_device, get_failure_map

router = APIRouter(prefix="/devices/{device_id}/failure-map", tags=["failure-map"])


@router.get("", response_model=FailureMap)
def read_map(device_id: str) -> FailureMap:
    return get_failure_map(device_id)


@router.post("/regenerate", response_model=FailureMap)
def regenerate(device_id: str) -> FailureMap:
    d = get_device(device_id)
    prev = store.failure_maps.get(device_id)
    m = generate_failure_map(device_id, d.components)
    m.version = (prev.version + 1) if prev else 1
    store.failure_maps[device_id] = m
    return m
