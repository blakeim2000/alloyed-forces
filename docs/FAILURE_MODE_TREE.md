# SO-101 failure mode tree

Built from the parts in [`PARTS_CATALOG.md`](PARTS_CATALOG.md) (grounded in the official SO-ARM100 repo,
URDF kinematic chain, and Feetech STS3215 datasheet). The failure modes themselves are standard FMEA
engineering judgment for FDM-printed, serial-bus-servo manipulators — no public SO-101 FMEA was found
during research, so treat the causal reasoning below as an analysis built *for* this arm, not a
transcription of a vendor document. The detection methods are likewise engineering judgment, except
where they cite a specific STS3215 register — those are verified against the
[Waveshare ST servo memory map](https://docs.waveshare.com/Memory_Map_Explanation/ST_Servo_Memory_Map_Explanation).

Reading order: **part-specific failure modes first (leaves)**, then **detection modalities for each
leaf**, then **joint-level aggregation**, then **compound/system failure modes (root)**. Every compound
mode cites the part IDs from the catalog that feed it, and its own detection signature.

---

## 1. Detection modality reference

Every failure mode below cites one or more of these methods by code:

| Code | Modality | What it is |
|---|---|---|
| **D-TEL** | Servo telemetry (built-in, software-polled) | Reads the STS3215's own SRAM feedback registers over the bus: `Current position` (0x38), `Current speed` (0x3A), `Current load` (0x3C), `Current voltage` (0x3E), `Current temperature` (0x3F), `Servo status` (0x41, a bit-field — bit0 overvoltage/undervoltage, bit1 magnetic-encoder abnormal, bit2 overheating, bit3 overcurrent, bit5 overload), `Moving` flag (0x42), `Target position` (0x43), `Current current` (0x45) |
| **D-BUS** | Bus/communication diagnostics (software) | Per-ID ping/scan of the half-duplex chain, timeout and checksum-error counters, chain-position isolation (which IDs still answer vs. which have gone silent) |
| **D-VIS** | External vision / fiducial ground truth (software + camera) | Compares commanded or telemetry-reported pose against an independently observed pose (e.g. an ArUco marker on the end-effector or base, as LeRobot setups commonly already have a workspace camera) |
| **D-TELEOP** | Leader/follower cross-check (software) | Compares the leader arm's commanded pose stream against the follower arm's achieved pose stream in real time |
| **D-THERM** | External thermal check (added instrument) | IR thermometer or thermal camera spot-check on a bracket or servo case, independent of the servo's own internal temperature register |
| **D-ELEC** | Added electrical instrumentation | Inline current/voltage logger (e.g. an INA219-class sensor) on the DC supply rail; a multimeter continuity check during maintenance |
| **D-ACOU** | Acoustic/vibration | Listening for grinding, clicking, or buzzing during motion; an accelerometer on the end-effector if one is added |
| **D-MAN** | Manual/physical inspection | Visual inspection (cracks, warp, connector condition), a wiggle/play test by hand, a screw-torque check, re-running the README's own print-qualification gauges ([`Gauge_0`](../data/SO-ARM100/STL/Gauges/Gauge_0.STL), [`Gauge_tight_1`](../data/SO-ARM100/STL/Gauges/Gauge_tight_1.STL)) against a bracket to catch creep |
| **D-HOST** | Host/OS-level diagnostics | USB enumeration status, driver errors, disconnect/reconnect events in the host OS log |
| **D-PROC** | Procedural / maintenance routine | A checklist or scheduled task, not a sensor: pre-task checks, periodic recalibration against a stored reference pose, write-then-read-back verification after any configuration change, logging calibration drift over time for trend/predictive use |

---

## 2. Part-specific failure modes (leaves) and their detection methods

### 2a. Servo motor (STS3215) — applies identically to M1–M6

| # | Failure mode | Mechanism | Detection |
|---|---|---|---|
| M-1 | Gear train wear/stripping | Metal gear teeth shear or wear under shock load or sustained overload; backlash grows | D-TEL (`Current load` spike + growing position error at direction reversal), D-ACOU (grinding/clicking in motion), D-MAN (backlash/play wiggle test) |
| M-2 | Output horn/shaft coupling loosens | Horn screw (F1) backs out or horn spline strips → lost motion between servo shaft and bracket | D-TEL (`Current position` drifts from `Target position` with no status fault set), D-MAN (alignment-mark check, wiggle test) |
| M-3 | Magnetic encoder drift/misread | Magnet shifts on shaft, dirt/EMI corrupts the 12-bit reading → wrong reported position | D-TEL (`Servo status` bit1 "magnetic encoder abnormal" — a direct built-in fault flag), D-VIS (cross-check reported position against camera/fiducial ground truth) |
| M-4 | Winding overheat/burnout | Sustained near-stall current exceeds the ~2 A/2 s protection threshold repeatedly, or protection fails to trip → torque loss or permanent motor loss | D-TEL (`Current temperature` register + `Servo status` bit2 "overheating"), D-THERM (IR spot-check during/after a sustained hold) |
| M-5 | Driver IC / H-bridge failure | ESD, reversed polarity, or overvoltage damages the onboard driver → motor unresponsive, can pull down the shared bus rail | D-BUS (that ID stops responding while upstream IDs still answer), D-ELEC (inline current sensor still shows draw even though the bus is silent — distinguishes a shorted driver from an open one) |
| M-6 | EEPROM/firmware corruption | ID or calibration offset corrupted by a mid-write power loss or ESD → wrong motor ID, wrong zero point, bus address collision | D-PROC (write-then-read-back verification after every ID/offset write), D-BUS (post-reassembly scan audited against the expected ID/offset table) |
| M-7 | Output shaft/bushing play | Radial or axial side-load (from a misaligned printed bracket) wears the shaft bushing → wobble, positional noise | D-TEL (`Current position` noise/variance grows at a held setpoint), D-MAN (radial wiggle test, unpowered) |
| M-8 | Bus connector fatigue | Repeated flex at a high-cycle joint (wrist, gripper) fatigues the 3-pin connector → intermittent comms for this motor and everything downstream | D-BUS (per-ID timeout/checksum error counters correlated with that joint's motion), D-MAN (visual pin inspection, wiggle-while-polling test) |
| M-9 | Mechanical stall against a hard limit | Commanded or manual motion beyond the joint's travel drives the servo into a hard stop → current spike, risk of simultaneous gear (M-1) and horn (M-2) damage | D-TEL (`Current load`/`Current current` spike while `Current position` stalls despite a nonzero `Target position` — the classic stall signature; `Servo status` bit3/bit5) |

### 2b. 3D-printed structural parts — applies to P1–P14

| # | Failure mode | Mechanism | Detection |
|---|---|---|---|
| P-1 | Layer delamination / crack propagation | Fatigue from cyclic loading or a single overload at a thin cross-section or screw boss | D-MAN (raking-light visual inspection, periodic checklist), D-TEL (indirect: a sudden compliance/noise change at that link) |
| P-2 | Heat-induced warp/creep | Servo waste heat conducted into the adjacent bracket softens PLA+, bracket slowly deforms | D-MAN (re-run the README's own gauge fit-check against the bracket), D-THERM (IR check of bracket surface near the motor) |
| P-3 | Screw-hole wear/stripping | Repeated assembly/disassembly or vibration enlarges the printed bore → fastener (F1/F2) no longer clamps | D-MAN (screw-torque check, visible seam gap), D-TEL (indirect backlash test, same technique as M-1) |
| P-4 | Press-fit/snap-fit loosening | Motor pocket or snap tab loses retention after many duty cycles → free play at that joint | D-MAN (wiggle/rock test, visible gap between motor case and printed pocket) |
| P-5 | Print-defect-driven brittle fracture | Under-infill void or poor layer adhesion from the print itself; no visible warning before failure | D-MAN (pre-assembly visual + gauge-fit check before first use), D-PROC (fracture-surface inspection after any failure, to flag a bad print batch before reusing it) |
| P-6 | Impact fracture | Drop, collision, or an un-limited motion driving a link into a hard mechanical stop | D-MAN (post-collision visual inspection), D-TEL (abrupt position/load discontinuity logged concurrent with the event) |

Highest-exposure printed parts: **P10** (moving jaw — thin cantilever, takes 100% of grasp reaction
force), **P8/P9** (wrist bracket/gripper body — highest cycle count, smallest cross-section, carry M5+M6
in cantilever), **P4** (shoulder bracket — carries full arm weight and dynamic torque).

### 2c. Electronics & power (E1–E4)

| # | Part | Failure mode | Detection |
|---|---|---|---|
| E1-1 | Driver board (E1) | Half-duplex direction-control circuit fails → TX/RX contend on the shared line, every motor's traffic garbles | D-BUS (every ID on that arm returns checksum-failed/garbled responses simultaneously) |
| E1-2 | Driver board (E1) | A/B channel jumper in the wrong position → board enumerates on USB but cannot reach any servo | D-HOST (USB enumerates fine) + D-BUS (full bus scan returns zero responding IDs) |
| E1-3 | Driver board (E1) | USB-C receptacle wear or solder-joint crack, onboard regulator failure, ESD on an I/O pin, barrel-jack solder crack | D-HOST (repeated USB disconnect/reconnect in OS logs), D-MAN (visual/continuity check of the USB-C port and barrel-jack solder joints) |
| E2-1 | USB cable (E2) | Conductor fatigue at a flex point, oxidised contacts, or a host-side driver/enumeration crash | D-HOST (disconnect/reconnect events, driver errors), D-MAN (continuity/wiggle test) |
| E3-1 | Power supply (E3) | Output sags under simultaneous multi-servo stall current → brownout | D-ELEC (inline voltage/current logger shows droop under load), D-TEL (several servos report low `Current voltage` simultaneously during a shared high-load move) |
| E3-2 | Power supply (E3) | Wrong-voltage supply fitted (7.4 V vs 12 V servo variant mismatch) → overvoltage damage to **every** servo on that arm at once, since all 6 share one supply rail | D-PROC (label/voltage check before power-on), D-TEL (`Current voltage` out of expected range at power-up, `Servo status` bit0) |
| E4-1 | Bus cable (E4) | Any single connector cut, shorted, or unseated kills power **and** data to every motor chained *after* it (the bus is simultaneously the power rail and the half-duplex data line) | D-BUS (chain-position scan: every ID after a point is non-responsive, IDs before it are fine) |
| E4-2 | Bus cable (E4) | Pinch/crush at a moving joint — worst at the wrist/gripper, which flexes the cable every cycle | D-BUS (intermittent errors correlated with specific joint motion, isolated via a chain-position scan) |
| E4-3 | Bus cable (E4) | Two servos sharing one ID after a careless swap/reassembly → intermittent bus-wide collisions that look like a random "everything" fault | D-BUS (scan returns colliding/corrupted responses for one ID, or two physically different joints move together under one command) |

### 2d. Fasteners & mounting (F1–F3)

| # | Part | Failure mode | Detection |
|---|---|---|---|
| F1-1 | Horn screws | Back out under vibration → horn slips on shaft (feeds M-2) | D-MAN (periodic torque check, alignment-mark check — same as M-2), D-PROC (maintenance schedule) |
| F2-1 | Structural screws | Strip the plastic thread (feeds P-3), or wrong screw length over/under-clamps | D-MAN (wiggle test at each structural joint, visible looseness check) |
| F3-1 | Table clamp | Loosens under reaction torque at full reach → whole base shifts mid-task | D-PROC (pre-task clamp-tightness check), D-VIS (repeatable base-frame offset vs. a fixed external fiducial across a session) |

---

## 3. Joint-level aggregation

Each of the 5 arm joints + gripper inherits the same generic failure set (and the same detection
methods), applied to its specific hardware:

| Joint | Motor | Printed bracket(s) | Bus position |
|---|---|---|---|
| shoulder_pan | M1 | P1, P2 | 1st on chain (closest to driver board) |
| shoulder_lift | M2 | P3, P4 | 2nd |
| elbow_flex | M3 | P5 | 3rd |
| wrist_flex | M4 | P6, P7 | 4th |
| wrist_roll | M5 | P8 | 5th |
| gripper | M6 | P9, P10 | 6th (end of chain) |

"**Joint X loses controlled motion**" = any of {M-1…M-9 at that motor} ∪ {P-1…P-6 at that joint's
bracket(s)} ∪ {E4-1/E4-2 at that joint's bus segment} ∪ {F1-1 at that joint's horn}.

---

## 4. Compound / system failure modes (root)

| # | Compound failure mode | Traced from (part IDs) | Why it's compound | Detection signature |
|---|---|---|---|---|
| C-1 | **Single-joint motion loss** | Any one joint's {M-x, P-x, E4 segment, F1} | Simplest case — one part family at one joint; arm keeps 4-5 remaining DOF | D-BUS: a full scan shows exactly one ID failing its telemetry/motion checks while every other ID is nominal — isolate further with that joint's own leaf-level methods |
| C-2 | **Cascading bus failure** (every motor *downstream* of a fault goes dead together) | E4-1, M-5 (driver short pulls bus down), E1-1 | SO-101's bus is a single shared half-duplex daisy-chain — a fault anywhere propagates to every later motor ID, not just the one that failed | D-BUS: scan shows a *contiguous run* of IDs from some point to the end of the chain all non-responsive at once, not an isolated single ID |
| C-3 | **Whole-arm power loss** | E3-1, E3-2, E1-3 (barrel jack), F3-1 (clamp yanks cable) | All 6 servos share one supply rail; the arm goes fully limp with zero holding torque at every joint simultaneously | D-BUS/D-TEL: all 6 IDs on one arm go simultaneously non-responsive while D-HOST shows the USB connection itself still enumerated — distinguishes this from E1-1/E1-2, which also drop USB |
| C-4 | **Positional drift / silent miscalibration at the end-effector** | M-3 + M-2 + M-1 + M-6, stacked across 2+ joints | The arm is a serial kinematic chain — small independent errors at each joint (encoder drift, horn slip, backlash, lost calibration) add up link by link, so the *gripper* shows the largest error even though no single joint is "broken" | D-VIS: end-effector pose vs. external fiducial ground truth diverges gradually over many task cycles even though each joint's own D-TEL checks pass individually — this mode is invisible to internal telemetry alone |
| C-5 | **Grasp/end-effector failure** | M-1/M-2 at M6, P-1/P-6 at P10, F1-1 at the jaw pivot | Object dropped or crushed; a failure confined to the last link in the chain, triggered by exceeding stall torque or impact force | D-VIS (task-level outcome check: object dropped/crushed) + D-TEL (`Current load` spike on M6 at the moment of failure) |
| C-6 | **Thermal-overload shutdown mid-task** | M-4 (one or more joints) → that joint goes passive → arm sags under gravity → P-6 impact damage on the parts below it | Time-dependent cascade: no part is defective at the start of the task, but a sustained near-stall hold trips thermal/overcurrent protection, and the resulting *mechanical* sag then damages otherwise-healthy printed parts | D-TEL: `Current temperature` trending upward through a sustained hold, followed by `Servo status` bit2 tripping and `Current position` freezing while `Target position` keeps changing — predictive and reactive signature together |
| C-7 | **Leader–follower teleop mismatch** (dual-arm system only) | M-6 (independent calibration drift per arm) + E4-3/E4-1 (dropouts) + differing gear ratios (C001 vs C044/C046 by design) | The two arms are built with different reductions on purpose (leader is backdrivable); any asymmetric drift or bus hiccup on either arm desyncs the mapping, so the follower can diverge from operator intent while still "obeying" every individual command | D-TELEOP: real-time comparison of the leader's commanded pose stream against the follower's achieved pose stream, flagged once divergence exceeds a tolerance band |
| C-8 | **Bus/ID misconfiguration fault** (recurs after any teardown) | M-6 (ID/offset not re-flashed after swapping a servo) | Every part can be physically healthy and still present as "bus dead" (C-2) or "one motor unresponsive" purely from a setup step skipped during reassembly | D-PROC: a post-reassembly bus scan returns fewer unique IDs than expected, or an ID reports an unexpected default calibration |
| C-9 | **Structural base instability** | F3-1, P-1 at P1/P2 | A low-level mounting fault imposes unplanned loads on *every* downstream joint at once, accelerating wear across the whole chain — feeds back into C-1 and C-4 at a faster rate than normal use | D-VIS: the same repeatable base-frame-offset check as F3-1, appearing together with an accelerated drift rate across *multiple* joints' D-TEL/D-VIS checks at once |

### Overview tree

```mermaid
flowchart BT
    subgraph Parts["Part-specific failure modes"]
        Mx["Servo faults\nM-1..M-9 (M1-M6)"]
        Px["Printed-part faults\nP-1..P-6 (P1-P14)"]
        Ex["Electronics/bus faults\nE1-1..E4-3"]
        Fx["Fastener faults\nF1-1..F3-1"]
    end

    subgraph Joints["Joint-level aggregation"]
        J["Joint loses controlled motion\n(per shoulder_pan..gripper)"]
    end

    Mx --> J
    Px --> J
    Ex --> J
    Fx --> J

    J --> C1["C-1 Single-joint loss"]
    Ex --> C2["C-2 Cascading bus failure"]
    Ex --> C3["C-3 Whole-arm power loss"]
    Fx --> C3
    Mx --> C4["C-4 Positional drift at end-effector"]
    Mx --> C5["C-5 Grasp failure"]
    Px --> C5
    Fx --> C5
    Mx --> C6["C-6 Thermal shutdown -> sag -> impact"]
    Px --> C6
    Mx --> C7["C-7 Leader/follower mismatch"]
    Ex --> C7
    Mx --> C8["C-8 Bus/ID misconfiguration"]
    Fx --> C9["C-9 Base instability -> accelerated wear"]
    Px --> C9
    C9 -. feeds back into .-> C1
    C9 -. feeds back into .-> C4
```

This repo (Mermaid, renders in GitHub/VS Code/Obsidian) is the same structure as the interactive HTML
tree in [`failure_tree.html`](failure_tree.html) — open the HTML version for a collapsible, clickable
view that keeps the full part-level detail, and a detection-method child node under every failure mode,
available on demand instead of flattened into one diagram.

For diagnosing these failure modes from photos, video, audio and thermal images, see
[`DIAGNOSTIC_PROMPTS.md`](DIAGNOSTIC_PROMPTS.md).
