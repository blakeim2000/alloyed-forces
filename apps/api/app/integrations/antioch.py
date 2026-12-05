"""Antioch integration.

WORKSTREAM: antioch-integration
Config: per-workspace `antioch_api_key` (Settings page); ANTIOCH_API_URL.
TODO:
  - Push TwinArtifact (components + failure modes) for sim / scenario testing.
  - Pull sim results back as SyncEvents (source="antioch").
"""
from ..models import TwinArtifact, WorkspaceSettings
from .base import Integration


class AntiochIntegration(Integration):
    name = "antioch"

    def api_key(self, settings: WorkspaceSettings) -> str | None:
        return settings.antioch_api_key

    async def push_artifact(self, artifact: TwinArtifact, settings: WorkspaceSettings) -> dict:
        raise NotImplementedError("Antioch push not implemented yet")
