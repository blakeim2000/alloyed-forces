"""Antioch integration.

WORKSTREAM: antioch-integration
Config: ANTIOCH_API_KEY, ANTIOCH_API_URL.
TODO:
  - Push TwinArtifact (components + failure modes) for sim / scenario testing.
  - Pull sim results back as SyncEvents (source="antioch").
"""
import os

from ..models import TwinArtifact
from .base import Integration


class AntiochIntegration(Integration):
    name = "antioch"

    def is_configured(self) -> bool:
        return bool(os.getenv("ANTIOCH_API_KEY"))

    async def push_artifact(self, artifact: TwinArtifact) -> dict:
        raise NotImplementedError("Antioch push not implemented yet")
