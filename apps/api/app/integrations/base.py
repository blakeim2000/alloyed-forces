"""Integration interface. Every external platform consumes the single TwinArtifact."""
from abc import ABC, abstractmethod

from ..models import SyncEvent, TwinArtifact


class Integration(ABC):
    name: str

    @abstractmethod
    def is_configured(self) -> bool: ...

    @abstractmethod
    async def push_artifact(self, artifact: TwinArtifact) -> dict:
        """Publish/update the robot's artifact on the platform. Returns platform refs."""

    async def pull_syncs(self, device_id: str) -> list[SyncEvent]:
        """Optional: pull telemetry from the platform into real-sync."""
        return []
