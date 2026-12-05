"""WORKSTREAM: debug — 'I have this problem'."""
from fastapi import APIRouter

from ..models import Diagnosis, ProblemReport
from ..services.diagnosis import diagnose
from ..store import store
from ._deps import get_failure_map

router = APIRouter(prefix="/devices/{device_id}/problems", tags=["debug"])


@router.post("", response_model=Diagnosis)
def report_problem(device_id: str, report: ProblemReport) -> Diagnosis:
    # TODO: conversational follow-ups ("does it happen under load?") to narrow suspects.
    d = diagnose(get_failure_map(device_id), store.syncs[device_id], report)
    store.diagnoses[device_id].append(d)
    return d
