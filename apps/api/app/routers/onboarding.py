"""WORKSTREAM: onboarding — photo upload + model name -> Device (+ components + failure map)."""
import os
import uuid
from pathlib import Path

from fastapi import APIRouter, File, Form, UploadFile

from ..models import Device, DeviceStatus
from ..services.component_mapper import map_components
from ..services.failure_tree import generate_failure_map
from ..store import store

router = APIRouter(prefix="/onboarding", tags=["onboarding"])
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./data/uploads"))


@router.post("", response_model=Device)
async def onboard(
    model_name: str = Form(...),
    name: str = Form(""),
    photos: list[UploadFile] = File(default=[]),
) -> Device:
    device_id = uuid.uuid4().hex[:12]
    dest = UPLOAD_DIR / device_id
    dest.mkdir(parents=True, exist_ok=True)
    paths = []
    for p in photos:
        path = dest / Path(p.filename or "photo").name
        path.write_bytes(await p.read())
        paths.append(str(path))

    # TODO: run mapping as a background job; return status=processing and poll.
    components = map_components(model_name, paths)
    device = Device(id=device_id, name=name or model_name, model_name=model_name,
                    photo_urls=paths, components=components, status=DeviceStatus.ready)
    store.devices[device_id] = device
    store.failure_maps[device_id] = generate_failure_map(device_id, components)
    return device
