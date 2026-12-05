"""Photos + model name -> list of Components with 3D placement.

WORKSTREAM: component-mapping
TODO:
  - Look up known model names in a catalog (URDF / spec sheets) first.
  - Fall back to vision model (ANTHROPIC_MODEL) over the uploaded photos to
    identify components, part numbers and rough positions.
  - Merge photo evidence with catalog data; keep per-component confidence.
"""
from ..models import Component, ComponentKind, Vec3


def map_components(model_name: str, photo_paths: list[str]) -> list[Component]:
    # Placeholder: a generic 2-DOF arm on a base so the UI has something to render.
    return [
        Component(id="base", name="Base", kind=ComponentKind.link,
                  position=Vec3(y=0.05), size=Vec3(x=0.4, y=0.1, z=0.4)),
        Component(id="battery", name="Battery pack", kind=ComponentKind.battery, parent_id="base",
                  position=Vec3(x=0.12, y=0.05), size=Vec3(x=0.1, y=0.06, z=0.15)),
        Component(id="mcu", name="Main controller", kind=ComponentKind.controller, parent_id="base",
                  position=Vec3(x=-0.12, y=0.05), size=Vec3(x=0.1, y=0.04, z=0.1)),
        Component(id="j1", name="Shoulder joint", kind=ComponentKind.actuator, parent_id="base",
                  position=Vec3(y=0.15), size=Vec3(x=0.1, y=0.1, z=0.1)),
        Component(id="l1", name="Upper arm", kind=ComponentKind.link, parent_id="j1",
                  position=Vec3(y=0.4), size=Vec3(x=0.06, y=0.4, z=0.06)),
        Component(id="j2", name="Elbow joint", kind=ComponentKind.actuator, parent_id="l1",
                  position=Vec3(y=0.65), size=Vec3(x=0.09, y=0.09, z=0.09)),
        Component(id="cam", name="Wrist camera", kind=ComponentKind.camera, parent_id="j2",
                  position=Vec3(y=0.75), size=Vec3(x=0.05, y=0.05, z=0.05)),
    ]
