from .alloy import AlloyIntegration
from .antioch import AntiochIntegration
from .base import Integration

INTEGRATIONS: dict[str, Integration] = {i.name: i for i in (AlloyIntegration(), AntiochIntegration())}
