# SO-101 observational diagnosis prompts

A prompt tree that lets an agent find a fault on an SO-101 arm from real-world evidence: photos, video,
audio, thermal images, the operator's description, and any logs that already exist. It starts broad
("something is wrong") and narrows to a specific failure ID from
[`FAILURE_MODE_TREE.md`](FAILURE_MODE_TREE.md). At every step the agent either uses what is already
available or asks for the single cheapest capture that best separates its leading hypotheses.

Source of truth: [`prompts/diagnostic_prompts.yaml`](../prompts/diagnostic_prompts.yaml). It contains:

| Section | What it is |
|---|---|
| `preamble` | System prompt for every node: robot facts (joints, bus order, gear ratios), and the diagnostic rules (cite evidence, don't infer from absence, ask for the cheapest discriminating capture, weight recent changes, stay safe) |
| `output_contract` | The JSON every node returns: observations, ranked hypotheses by failure ID, evidence requests, next nodes, verdict |
| `evidence_catalog` | 20 standard captures (`P0`–`P5` photos, `V0`–`V9` videos, `A0` audio, `T0` thermal, `O0` operator report, `L0` existing logs), each with exact capture instructions and what it can tell apart |
| `reference_assets` | Files in this repo the agent can compare against: reference photos, per-part STLs, the URDF joint limits |
| `nodes` | 36 prompts in four levels |

## The four levels

| Level | Purpose | Nodes |
|---|---|---|
| **L0 triage** | Inventory whatever evidence exists, compare against the reference image, classify the symptom into S1–S9, request `O0`/`P0`/`V0` if too little to go on | `L0.triage` |
| **L1 symptom** | One per symptom class: decide what *pattern* the fault has before guessing a cause | `no_motion`, `wrong_position`, `sound`, `visible_damage`, `grasp`, `heat_or_give_up`, `erratic`, `base`, `no_power_or_link` |
| **L2 localize** | Narrow to a joint, a printed part, or a point on the power/data path | `chain_pattern` (which joints are dead and what the pattern means: C-1/C-2/C-3), `joint_localize`, `structure_localize`, `electrical_path` |
| **L3 diagnose** | "Figure out what's wrong": confirm or rule out specific failure IDs, with look-alikes to rule out, the follow-up checks if vision alone is not enough, and the fix | 22 leaves (table below) |

```mermaid
flowchart LR
    T[L0 triage] --> S1[no motion] & S2[wrong position] & S3[sound] & S4[visible damage] & S5[grasp] & S6[heat / gives up] & S7[erratic] & S8[base moves] & S9[no power / link]
    S1 --> CP[L2 chain pattern] & JL[L2 joint localize]
    S3 --> SL[L2 structure localize]
    S4 --> SL & JL & EP[L2 electrical path]
    S5 --> JL
    S9 --> CP
    S1 & S2 & S3 & S5 & S6 & S7 & S8 & S9 & CP & JL & SL & EP --> L3[(22 L3 diagnosis leaves)]
```

## Diagnosis leaves and what observation can establish

"Confirm" means photos/video/audio alone can settle it. "Suspect" means observation can only make it
the leading hypothesis; the node then lists the telemetry or bench check (D-codes from
`FAILURE_MODE_TREE.md`) that confirms it.

| Leaf | Failure IDs | Observation can | Key evidence |
|---|---|---|---|
| `L3.crack_delam` | P-1 | confirm | `P2` raking-light photos: stress whitening, cracks at bosses and corners |
| `L3.fracture_forensics` | P-1, P-5, P-6 | confirm | `P5` fracture surface: fatigue origin vs fresh impact vs voids/poor fusion |
| `L3.heat_creep` | P-2 | suspect | `P1` servo tilted/sunk in pocket, glossy bowed walls; `T0` hot servo |
| `L3.loose_structural_joint` | P-3, F2-1 | confirm | `P1` proud/missing screws; `V2` seam opens under load |
| `L3.motor_pocket_loose` | P-4 | confirm | `V2` servo case moves relative to its holder |
| `L3.gear_wear` | M-1 | suspect | `A0` grinding/clicking vs healthy baseline; `V2` free play with horn tight |
| `L3.horn_slip` | M-2, F1-1 | confirm | `P1` broken alignment mark, screw proud; `V2` horn moves vs bracket |
| `L3.encoder_mismatch` | M-3 | suspect | `V1` jumps with no command change, after ruling out horn slip |
| `L3.overheat` | M-4, C-6 | suspect | `V7` sag/drop after minutes of holding; `T0` hottest servo; `V9` LED |
| `L3.shaft_play` | M-7 | suspect | `V2` horn tilts relative to a still servo case under sideways push |
| `L3.hard_stop_stall` | M-9 | confirm | `V1` link pressing into a part/table; `A0` whine; angle vs URDF limits |
| `L3.connector` | E4-1, M-8, C-2 | suspect | `P4` unseated/bent/cracked plug at the first dead joint |
| `L3.cable_pinch` | E4-2, E4-1 | confirm | `V4` cable trapped or pulled taut at a joint; `P4` crushed insulation |
| `L3.id_mismatch` | E4-3, C-8, M-6 | suspect | `V1` commanded joint ≠ joint that moved; `O0` recent servo swap |
| `L3.board_jumper` | E1-2 | confirm | `P3` Waveshare jumpers not on B (USB) |
| `L3.board_damage` | E1-3, E2-1 | suspect | `P3` loose USB-C/barrel jack, cracked solder, damaged cable |
| `L3.psu_mismatch` | E3-2, E3-1, C-3 | confirm | `P3` supply label vs servo label (5 V for 7.4 V servos, 12 V for 12 V variant); `V0` dropouts on multi-joint moves |
| `L3.accuracy_drift` | C-4 | confirm | `V3` 10 repeats onto a marker: bias vs scatter, error direction → joint |
| `L3.grasp` | C-5 | confirm | `V6` jaw won't close / slips / flexes / springs open |
| `L3.teleop_mismatch` | C-7 | confirm | `V5` side-by-side: constant offset vs lag vs jumps per joint |
| `L3.base_mount` | F3-1, C-9 | confirm | `V8` base lifts/slides; `P0` clamp placement |
| `L3.telemetry_handoff` | M-5, M-6, E1-1 | none | No visible signature: emits an ordered telemetry/bench checklist |

`L2.chain_pattern` also identifies C-1/C-2/C-3 directly from which joints are limp: one joint → C-1,
a contiguous run to the end of the chain → C-2 (look at the connector into the first dead joint),
all six → C-3.

## How an agent walks it

1. Start at `L0.triage` with whatever exists, even a single photo and one sentence from the operator.
2. Each call = `preamble` + node `prompt` (placeholders filled) + `output_contract`, with the artifacts
   listed in the node's `consumes` attached if they exist.
3. If the reply has `evidence_requests`, show the human the matching `evidence_catalog` capture
   instructions, collect the files, and re-run the same node with them.
4. Otherwise follow `next_nodes` (chosen from the node's `routes`). Several can be followed when
   hypotheses are close; carry all outputs forward as `prior_findings`.
5. Stop at an L3 node with `verdict: confirmed`. For `suspected`, run its `confirm_with` checks.
   If every path is exhausted, go to `L3.telemetry_handoff`.

### Example walk

Operator: *"Wrist and gripper stopped responding after I was moving the arm around by hand."* One
overview photo.

1. `L0.triage` → S1 (partial motion). Requests `V1` per-joint sweep and `V2` hand-load test.
2. `L1.no_motion` → M1–M4 move; wrist_roll and gripper are limp → contiguous downstream run.
3. `L2.chain_pattern` → C-2 cascading bus failure, break at the input to M5. Requests `P4` of the
   M4→M5 cable, both ends.
4. `L3.connector` → photo shows the plug at M5 backed half out of its socket → `E4-1` confirmed
   (also C-2). Fix: reseat, add strain relief. Confirm with a bus scan.
