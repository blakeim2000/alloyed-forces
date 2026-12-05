"""WORKSTREAM: reports — problems over time + across the fleet (= this workspace)."""
from collections import Counter

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ..store import store
from ..workspace import workspace

router = APIRouter(prefix="/reports", tags=["reports"])


class FleetReport(BaseModel):
    device_count: int
    diagnosis_count: int
    top_failure_modes: list[tuple[str, int]]   # (title, #devices where it's a top-3 suspect)
    # TODO: time series buckets, per-model breakdowns, MTBF, trend deltas.


@router.get("/fleet", response_model=FleetReport)
def fleet(ws: str = Depends(workspace)) -> FleetReport:
    devices = store.list_devices(ws)
    c: Counter[str] = Counter()
    for dev in devices:
        diag = store.latest_diagnosis(ws, dev.id)
        if diag:
            c.update({s.title for s in diag.suspects[:3]})
    return FleetReport(device_count=len(devices), diagnosis_count=store.count_diagnoses(ws),
                       top_failure_modes=c.most_common(10))
