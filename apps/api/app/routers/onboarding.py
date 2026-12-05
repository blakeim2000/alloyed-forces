"""WORKSTREAM: onboarding — photo upload + model name -> Device (+ components + failure map)."""
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from ..models import Device, DeviceStatus
from ..services.component_mapper import map_components
from ..services.failure_tree import generate_failure_map
from ..store import DATA_DIR, store
from ..workspace import workspace

router = APIRouter(prefix="/onboarding", tags=["onboarding"])
UPLOAD_DIR = DATA_DIR / "uploads"
MAX_PHOTOS = 12
MAX_PHOTO_BYTES = 15 * 1024 * 1024


@router.post("", response_model=Device)
async def onboard(
    model_name: str = Form(..., max_length=120),
    name: str = Form("", max_length=120),
    photos: list[UploadFile] = File(default=[]),
    ws: str = Depends(workspace),
) -> Device:
    if len(photos) > MAX_PHOTOS:
        raise HTTPException(413, f"at most {MAX_PHOTOS} photos")
    device_id = uuid.uuid4().hex[:12]
    dest = UPLOAD_DIR / ws / device_id
    dest.mkdir(parents=True, exist_ok=True)
    paths = []
    for p in photos:
        data = await p.read(MAX_PHOTO_BYTES + 1)
        if len(data) > MAX_PHOTO_BYTES:
            raise HTTPException(413, f"{p.filename}: photos must be under 15 MB")
        path = dest / Path(p.filename or "photo").name
        path.write_bytes(data)
        paths.append(str(path))

    # TODO: run mapping as a background job; return status=processing and poll.
    components = map_components(model_name, paths)
    device = Device(id=device_id, name=name or model_name, model_name=model_name,
                    photo_urls=paths, components=components, status=DeviceStatus.ready)
    store.put_device(ws, device)
    store.put_failure_map(ws, generate_failure_map(device_id, components))
    return device
