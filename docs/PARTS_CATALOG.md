# SO-101 parts catalog

Source of truth: [TheRobotStudio/SO-ARM100](https://github.com/TheRobotStudio/SO-ARM100) (cloned into
[`data/SO-ARM100`](../data/SO-ARM100)), Apache-2.0, which hosts the official SO-101 BOM, STEP/STL CAD
and URDF/MJCF. Cross-checked against the [LeRobot SO-101 docs](https://huggingface.co/docs/lerobot/so101)
and the Feetech STS3215 datasheet family. SO-101 is a 6-DOF (5 arm joints + 1 gripper) serial manipulator,
sold as an identical-looking **leader** (teleoperation input, handheld) and **follower** (the actual
working arm) pair.

Kinematic chain (from [`Simulation/SO101/so101_new_calib.urdf`](../data/SO-ARM100/Simulation/SO101/so101_new_calib.urdf)):

```
base_link --[shoulder_pan, M1]--> shoulder_link --[shoulder_lift, M2]--> upper_arm_link
  --[elbow_flex, M3]--> lower_arm_link --[wrist_flex, M4]--> wrist_link
  --[wrist_roll, M5]--> gripper_link --[gripper, M6]--> moving_jaw_link
```

## Mechanical — 3D-printed structure (PLA+, follower & leader share most parts)

| ID | Part (repo filename) | Role | CAD |
|----|----|----|----|
| P1 | `Base_SO101` | Base shell / pedestal, anchors the whole arm to the work surface | [STEP](../data/SO-ARM100/STEP/SO101/Base_SO101.step) · [STL](../data/SO-ARM100/STL/SO101/Individual/Base_SO101.stl) |
| P2 | `Base_motor_holder_SO101` | Clamps M1 (shoulder_pan) inside the base | [STL](../data/SO-ARM100/STL/SO101/Individual/Base_motor_holder_SO101.stl) |
| P3 | `Motor_holder_SO101_Base` | Clamps M2 (shoulder_lift) at the shoulder | [STEP](../data/SO-ARM100/STEP/SO101/Motor_holder_SO101_Base.step) |
| P4 | `Rotation_Pitch_SO101` | Shoulder bracket; couples M1's output to the M2 housing | [STEP](../data/SO-ARM100/STEP/SO101/Rotation_Pitch_SO101.step) |
| P5 | `Upper_arm_SO101` | Upper-arm link; carries M3 (elbow_flex) | [STEP](../data/SO-ARM100/STEP/SO101/Upper_arm_SO101.step) |
| P6 | `Under_arm_SO101` | Forearm/lower-arm link; carries M4 (wrist_flex) | [STEP](../data/SO-ARM100/STEP/SO101/Under_arm_SO101.step) |
| P7 | `Motor_holder_SO101_Wrist` | Clamps M4 at the forearm/wrist junction | [STEP](../data/SO-ARM100/STEP/SO101/Motor_holder_SO101_Wrist.step) |
| P8 | `Wrist_Roll_Pitch_SO101` | Wrist bracket; couples M4's output to M5 (wrist_roll) housing | [STEP](../data/SO-ARM100/STEP/SO101/Wrist_Roll_Pitch_SO101.step) |
| P9 | `Wrist_Roll_Follower_SO101` | Gripper body (follower only); carries M5 output and M6 (gripper) | STL only |
| P10 | `Moving_Jaw_SO101` | Gripper moving jaw (follower only) | [STL](../data/SO-ARM100/STL/SO101/Individual/Moving_Jaw_SO101.stl) |
| P11 | `WaveShare_Mounting_Plate_SO101` / `Seeedstudio_Mounting_Plate_SO101` | Mounts the servo driver board to the base (two variants, vendor-dependent) | [STEP](../data/SO-ARM100/STEP/SO101) |
| P12 | `Handle_SO101` (leader only) | Operator hand grip | STL only |
| P13 | `Trigger_SO101` (leader only) | Mechanical trigger linked to the gripper axis for haptic grasp feedback | STL only |
| P14 | `Wrist_Roll_SO101` (leader only) | Leader-side wrist piece (no jaw — leader has no gripper payload) | STL only |

## Electromechanical — actuators

All 6 joints on both arms use the **Feetech STS3215** smart serial-bus servo (plastic case, metal gear
train, 12-bit magnetic encoder, half-duplex TTL comms, ~2 A/2 s overcurrent protection). Gear ratio
differs by joint and by arm — follower uses the highest-torque variant everywhere; leader uses lower
reduction (easier to backdrive by hand) except at the shoulder-lift joint, which still needs to hold the
leader arm's own weight. Leader assignment per the [LeRobot SO-101 docs](https://huggingface.co/docs/lerobot/so101):

| Joint | Motor ID | Follower servo | Leader servo |
|----|----|----|----|
| M1 — shoulder_pan | 1 | STS3215 1/345 (C001) | 1/191 (C044) |
| M2 — shoulder_lift | 2 | STS3215 1/345 (C001) | 1/345 (C001) |
| M3 — elbow_flex | 3 | STS3215 1/345 (C001) | 1/191 (C044) |
| M4 — wrist_flex | 4 | STS3215 1/345 (C001) | 1/147 (C046) |
| M5 — wrist_roll | 5 | STS3215 1/345 (C001) | 1/147 (C046) |
| M6 — gripper | 6 | STS3215 1/345 (C001) | 1/147 (C046) |

## Electronics & power

| ID | Part | Role |
|----|----|----|
| E1 | Motor control/driver board (Waveshare or Seeedstudio servo driver) | USB↔half-duplex-TTL bridge; one per arm; hosts the 3-pin servo bus header, USB-C port, DC barrel jack, and an A/B channel jumper |
| E2 | USB-C cable | Host PC ↔ driver board link |
| E3 | DC power supply (5 V for the standard 7.4 V servos per the repo README; 12 V 5 A+ for the 12 V servo variant) | Powers all 6 servos on that arm through the shared bus |
| E4 | 3-pin servo bus cables | Daisy-chain: board → M1 → M2 → M3 → M4 → M5 → M6, carrying **both** power and half-duplex serial data on one shared line |

## Fasteners & mounting

| ID | Part | Role |
|----|----|----|
| F1 | Horn/output-shaft screws (per motor) | Couples each servo's output horn to its printed bracket |
| F2 | Structural screws (printed part-to-part) | Holds P1–P14 assemblies together |
| F3 | Table clamp(s) | Secures the base to the work surface |

See [`FAILURE_MODE_TREE.md`](FAILURE_MODE_TREE.md) for the FMEA-style failure-mode analysis built on this
parts list.
