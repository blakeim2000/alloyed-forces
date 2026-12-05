from fastapi import Depends, HTTPException

from ..models import Device, FailureMap
from ..store import store
from ..workspace import workspace


def get_device(device_id: str, ws: str = Depends(workspace)) -> Device:
    d = store.get_device(ws, device_id)
    if not d:
        raise HTTPException(404, "device not found")
    return d


def get_failure_map(device_id: str, ws: str = Depends(workspace)) -> FailureMap:
    m = store.get_failure_map(ws, device_id)
    if not m:
        raise HTTPException(404, "failure map not generated")
    return m
