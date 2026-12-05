"""Components -> exhaustive failure-mode tree.

WORKSTREAM: failure-map
TODO:
  - Per ComponentKind library of known failure modes (FMEA templates).
  - LLM expansion for model-specific modes + cross-component interactions.
  - Attach telemetry `signals` to every leaf so diagnosis can score it.
  - Version maps; regenerate when components change.
"""
from ..models import Component, ComponentKind, FailureMap, FailureNode

_TEMPLATES: dict[ComponentKind, list[tuple[str, list[str], str]]] = {
    ComponentKind.actuator: [
        ("Overheating", ["motor_temp"], "Check duty cycle, cooling, and current limits."),
        ("Encoder drift / slip", ["joint_pos_error"], "Recalibrate encoder; inspect coupling."),
        ("Gear backlash / wear", ["joint_pos_error", "vibration"], "Inspect gearbox; replace if worn."),
    ],
    ComponentKind.battery: [
        ("Undervoltage under load", ["battery_voltage"], "Check cell health and connectors."),
        ("Cell imbalance", ["cell_delta_v"], "Run balance charge; replace pack if persistent."),
    ],
    ComponentKind.camera: [
        ("Frame drops", ["camera_fps"], "Check bandwidth, cable, and USB power."),
        ("Lens obstruction / defocus", ["image_sharpness"], "Clean lens; refocus."),
    ],
    ComponentKind.controller: [
        ("Brownout reset", ["uptime", "supply_voltage"], "Check supply rail and decoupling."),
        ("Comms timeout", ["bus_errors"], "Inspect bus wiring and termination."),
    ],
}


def generate_failure_map(device_id: str, components: list[Component]) -> FailureMap:
    roots: list[FailureNode] = []
    for c in components:
        children = [
            FailureNode(id=f"{c.id}:{i}", title=title, component_id=c.id,
                        signals=signals, remediation=fix)
            for i, (title, signals, fix) in enumerate(_TEMPLATES.get(c.kind, []))
        ]
        if children:
            roots.append(FailureNode(id=c.id, title=f"{c.name} failure",
                                     component_id=c.id, children=children))
    return FailureMap(device_id=device_id, roots=roots)
