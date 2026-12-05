"""WORKSTREAM: devices / 3D twin."""
from fastapi import APIRouter, Depends

from ..models import Device
from ..store import store
from ..workspace import workspace
from ._deps import get_device

router = APIRouter(prefix="/devices", tags=["devices"])


@router.get("", response_model=list[Device])
def list_devices(ws: str = Depends(workspace)) -> list[Device]:
    return store.list_devices(ws)


@router.get("/{device_id}", response_model=Device)
def read_device(device: Device = Depends(get_device)) -> Device:
    return device
