"""Integration interface. Every external platform consumes the single TwinArtifact.

Credentials come from the caller's WorkspaceSettings, never from global state,
so each workspace pushes into its own account.
"""
from abc import ABC, abstractmethod

from ..models import SyncEvent, TwinArtifact, WorkspaceSettings


class Integration(ABC):
    name: str

    @abstractmethod
    def api_key(self, settings: WorkspaceSettings) -> str | None: ...

    def is_configured(self, settings: WorkspaceSettings) -> bool:
        return bool(self.api_key(settings))

    async def verify(self, key: str) -> None:
        """Raise if the key doesn't work. Default: no check."""

    @abstractmethod
    async def push_artifact(self, artifact: TwinArtifact, settings: WorkspaceSettings) -> dict:
        """Publish/update the robot's artifact on the platform. Returns a receipt."""

    async def pull_syncs(self, device_id: str, settings: WorkspaceSettings) -> list[SyncEvent]:
        """Optional: pull telemetry from the platform into real-sync."""
        return []
