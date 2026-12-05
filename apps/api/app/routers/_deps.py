from fastapi import HTTPException

from ..models import Device, FailureMap
from ..store import store


def get_device(device_id: str) -> Device:
    d = store.devices.get(device_id)
    if not d:
        raise HTTPException(404, "device not found")
    return d


def get_failure_map(device_id: str) -> FailureMap:
    m = store.failure_maps.get(device_id)
    if not m:
        raise HTTPException(404, "failure map not generated")
    return m
