"""WORKSTREAM: debug — 'I have this problem'."""
from fastapi import APIRouter, Depends

from ..models import Diagnosis, FailureMap, ProblemReport
from ..services.diagnosis import diagnose
from ..store import store
from ..workspace import workspace
from ._deps import get_failure_map

router = APIRouter(prefix="/devices/{device_id}/problems", tags=["debug"])


@router.post("", response_model=Diagnosis)
def report_problem(report: ProblemReport, fmap: FailureMap = Depends(get_failure_map),
                   ws: str = Depends(workspace)) -> Diagnosis:
    # TODO: conversational follow-ups ("does it happen under load?") to narrow suspects.
    d = diagnose(fmap, store.list_syncs(ws, fmap.device_id), report)
    store.add_diagnosis(ws, d)
    return d
