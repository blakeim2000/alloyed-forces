"""WORKSTREAM: failure-map."""
from fastapi import APIRouter, Depends

from ..models import Device, FailureMap
from ..services.failure_tree import generate_failure_map
from ..store import store
from ..workspace import workspace
from ._deps import get_device, get_failure_map

router = APIRouter(prefix="/devices/{device_id}/failure-map", tags=["failure-map"])


@router.get("", response_model=FailureMap)
def read_map(m: FailureMap = Depends(get_failure_map)) -> FailureMap:
    return m


@router.post("/regenerate", response_model=FailureMap)
def regenerate(device: Device = Depends(get_device), ws: str = Depends(workspace)) -> FailureMap:
    prev = store.get_failure_map(ws, device.id)
    m = generate_failure_map(device.id, device.components)
    m.version = (prev.version + 1) if prev else 1
    store.put_failure_map(ws, m)
    return m
