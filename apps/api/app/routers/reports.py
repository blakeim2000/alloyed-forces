"""WORKSTREAM: reports — problems over time + across the fleet."""
from collections import Counter

from fastapi import APIRouter
from pydantic import BaseModel

from ..store import store

router = APIRouter(prefix="/reports", tags=["reports"])


class FleetReport(BaseModel):
    device_count: int
    diagnosis_count: int
    top_failure_modes: list[tuple[str, int]]   # (title, #devices where it's a top-3 suspect)
    # TODO: time series buckets, per-model breakdowns, MTBF, trend deltas.


@router.get("/fleet", response_model=FleetReport)
def fleet() -> FleetReport:
    c: Counter[str] = Counter()
    for diags in store.diagnoses.values():
        if diags:
            c.update({s.title for s in diags[-1].suspects[:3]})
    return FleetReport(device_count=len(store.devices),
                       diagnosis_count=sum(len(d) for d in store.diagnoses.values()),
                       top_failure_modes=c.most_common(10))
