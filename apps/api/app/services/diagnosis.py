"""Score failure-map leaves against syncs and/or a user problem report.

WORKSTREAM: diagnosis
TODO:
  - Real signal thresholds / anomaly detection per signal key.
  - Bayesian update: prior = occurrence, likelihood from evidence.
  - LLM matching of free-text problem reports to failure nodes.
  - Fleet priors: learn occurrence from other devices of the same model.
"""
from ..models import Diagnosis, FailureMap, FailureNode, ProblemReport, Suspect, SyncEvent


def _leaves(nodes: list[FailureNode]):
    for n in nodes:
        if n.children:
            yield from _leaves(n.children)
        else:
            yield n


def diagnose(fmap: FailureMap, syncs: list[SyncEvent], report: ProblemReport | None = None) -> Diagnosis:
    seen_signals = {k for s in syncs for k in s.signals}
    text = (report.description.lower() if report else "")
    suspects: list[Suspect] = []
    for leaf in _leaves(fmap.roots):
        score = leaf.occurrence / 10 * 0.3
        evidence = [f"signal '{k}' present" for k in leaf.signals if k in seen_signals]
        score += 0.2 * len(evidence)
        if text and any(w in text for w in leaf.title.lower().split()):
            score += 0.3
            evidence.append("matches reported symptom")
        if report and report.component_id == leaf.component_id:
            score += 0.2
            evidence.append("on reported component")
        suspects.append(Suspect(failure_node_id=leaf.id, title=leaf.title,
                                component_id=leaf.component_id, probability=min(score, 1.0),
                                evidence=evidence, remediation=leaf.remediation))
    suspects.sort(key=lambda s: s.probability, reverse=True)
    return Diagnosis(device_id=fmap.device_id, suspects=suspects,
                     trigger="user_report" if report else "sync")
