"""WORKSTREAM: devices / 3D twin."""
from fastapi import APIRouter

from ..models import Device
from ..store import store
from ._deps import get_device

router = APIRouter(prefix="/devices", tags=["devices"])


@router.get("", response_model=list[Device])
def list_devices() -> list[Device]:
    return list(store.devices.values())


@router.get("/{device_id}", response_model=Device)
def read_device(device_id: str) -> Device:
    return get_device(device_id)
