"""In-memory store. Replace with a real DB (Postgres/SQLite) — see docs/ARCHITECTURE.md."""
from __future__ import annotations

from collections import defaultdict

from .models import Device, Diagnosis, FailureMap, SyncEvent


class Store:
    def __init__(self) -> None:
        self.devices: dict[str, Device] = {}
        self.failure_maps: dict[str, FailureMap] = {}
        self.syncs: dict[str, list[SyncEvent]] = defaultdict(list)
        self.diagnoses: dict[str, list[Diagnosis]] = defaultdict(list)
        self.pushes: dict[str, list[dict]] = defaultdict(list)  # integration push receipts


store = Store()
