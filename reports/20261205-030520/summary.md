# SO-101 Visual Failure Mode Inspection Report

- **Run ID:** `20261205-030520`
- **Generated:** `2026-12-05T03:06:09.139782+00:00`
- **Prompt:** `"look for cracks in this image"`
- **Failure Mode Source:** `docs/failure_tree.html`
- **Targeted Modes:** `P-1` (Layer delamination / crack propagation), `P-5` (Print-defect brittle fracture), `P-6` (Impact fracture), `E1-3` (Driver board — connector/regulator fault)
- **Images Assessed:** 14 / 15 tagged images

## Summary Counts

| Confirmed | Suspected | Inconclusive | Cleared |
|---:|---:|---:|---:|
| **0** | **1** | 3 | 9 |

## Executive Summary

Across all 14 inspected SO-101 photos, no confirmed open cracks, layer delamination splits (P-1), print-defect brittle fractures (P-5), or impact fractures (P-6) were detected on any sharply imaged structural link; P3, P5, P6, P8, P9, C1, and exposed M2-M6 servo housings passed cleanly. One corroborated suspected P-1 anomaly remains on the P10 Moving jaw: five independent close-ups (132756, 132808, 132814, 132819, 132829) show persistent matte, chalky whitish discoloration/scuffing along the cantilever jaw-root fillet/clevis arch directly above M6 and adjacent to the 4-screw horn boss (with the M6 horn-centre screw unverified), but no open fissure is visible, requiring a dry wipe and raking-light macro (E1/C4) to separate early PLA stress-whitening from cosmetic abrasion. Direct visual verification also resolved and filtered a part-ID swap in 20261205_132808.jpg where P10's foreground M6 U-bracket was misattributed to P9, confirming P9 is uncracked across all angles. Inspection remains incomplete for E1-3 (the driver board and P11 were not photographed), base components (P1, P2, M1), P4, P7, and the robot's right-side surfaces, which should be closed via Batch A, B, and E follow-up captures.

## Validated Failure Modes

| Mode | Part | Status | Confidence | Evidence Photos | Finding & Validation |
|---|---|---|---|---|---|
| `P-1` Layer delamination / crack propagation | `P10` Moving jaw | **SUSPECTED** | medium | `20261205_132756.jpg`, `20261205_132808.jpg`, `20261205_132814.jpg`, `20261205_132819.jpg`, `20261205_132829.jpg` | Persistent localized chalky whitish discoloration/scuffing appears along the cantilever jaw-root fillet/clevis arch directly above the black M6 servo housing and adjacent to the 4-screw horn boss, consistent with possible early PLA stress-whitening (or cosmetic scuffing); no open crack or layer delamination split is visible. **Action:** Dry-wipe the jaw root with a microfiber cloth to rule out dust/transfer scuffs, then perform a low-angle raking-light macro inspection (shot E1 / D-MAN) and gentle flex check after cyclic gripping; also check Shot C4 to confirm and install the M6 horn-centre screw so bending load is not carried solely by the 4 perimeter horn screws. |
| `E1-3` Driver board — connector/regulator fault | `C2` 32x32 UVC camera module (PCB/JST connector analog) | **INCONCLUSIVE** | medium | `20261205_132734.jpg`, `20261205_132738.jpg`, `20261205_132808.jpg`, `20261205_132814.jpg`, `20261205_132819.jpg` | Front PCB and lens housing are intact with no cracks, and the rear 4-pin JST housing shows no gross break, but rear JST pin solder joints cannot be resolved closely enough to clear hairline solder-joint cracks under direct cable tension. **Action:** Capture Shot E3 (side-on macro of rear PCB/JST header) and add mechanical strain relief (zip-tie/clip to C1) so the unclipped USB cable does not load the 4-pin JST solder joints. |
| `E1-3` Driver board — connector/regulator fault | `E1 / P11` Servo driver board and driver mounting plate | **INCONCLUSIVE** | low | — | Driver board and mounting plate (P11) were not photographed in any of the 14 images, so E1-3 USB-C/barrel-jack solder-joint cracks and regulator faults cannot be evaluated. **Action:** Capture Shots A1 and A2 (back of base, square-on and rear 3/4) to visually inspect the USB-C receptacle, barrel jack, onboard regulator, and solder joints, and perform a continuity/wiggle test if disconnects occur. |
| `P-1` Layer delamination / crack propagation | `P7` Wrist motor holder | **INCONCLUSIVE** | medium | `20261205_132728.jpg`, `20261205_132732.jpg`, `20261205_132834.jpg` | Small exposed pocket surfaces of P7 appear intact, but heavy occlusion by adjacent wrist brackets, servos, and wiring prevents clearing P7 for P-1, P-5, or P-6 cracks. **Action:** Capture Shot B4 (wrist right side) with the USB and bus cables held clear to inspect P7's motor-mount bosses and thin flanges. |
| `P-1` Layer delamination / crack propagation | `C1` Wrist camera mount (Hex-Nut Recess, 32x32 UVC) | **CLEARED (Not Detected)** | high | `20261205_132734.jpg`, `20261205_132738.jpg`, `20261205_132808.jpg`, `20261205_132814.jpg`, `20261205_132819.jpg`, `20261205_132829.jpg`, `20261205_132834.jpg` | Camera mount plate, M2 corner bosses, 90-degree mounting neck, and M3 attachment flange are intact with no cracks, delamination, or P-5/P-6 fractures. **Action:** No structural crack action needed; inspect the four rear adhesive/putty blobs via Shot E3 (consider replacing with M2 nuts) and add USB cable strain relief to C1. |
| `P-1` Layer delamination / crack propagation | `P3` Shoulder motor holder (Motor_holder_SO101_Base) | **CLEARED (Not Detected)** | high | `20261205_132719.jpg`, `20261205_132723.jpg`, `20261205_132728.jpg` | Visible diamond-lattice walls and M2 motor housing flanges are clean and uncracked with no delamination or P-5/P-6 fractures. **Action:** No crack remediation required on visible left/top faces; capture Shot B2 to inspect the opposite right-side mounting flange. |
| `P-1` Layer delamination / crack propagation | `P5` Upper arm | **CLEARED (Not Detected)** | high | `20261205_132719.jpg`, `20261205_132723.jpg`, `20261205_132728.jpg`, `20261205_132732.jpg` | Upper arm link, diamond ventilation webs, cable-slot arch, integrated clip, and visible screw bosses are intact with no cracks, delamination, stress-whitening, or P-5/P-6 fractures. **Action:** No crack remediation required; optionally clip/strain-relieve the loose camera USB cable passing through the top slot and capture Shot E2/B3 for right-side and raking-light layer verification. |
| `P-1` Layer delamination / crack propagation | `P6` Under arm | **CLEARED (Not Detected)** | high | `20261205_132719.jpg`, `20261205_132723.jpg`, `20261205_132728.jpg`, `20261205_132732.jpg`, `20261205_132834.jpg` | Under arm beam, diamond/square cutout struts, elbow horn boss, and cable clips are intact with no visible cracks, delamination splits, or P-5/P-6 fractures. **Action:** No crack remediation required on visible faces; capture Shot B3/B4 to inspect the opposite right-side wall and elbow/wrist horn centres (C2/C3). |
| `P-1` Layer delamination / crack propagation | `P8` Wrist roll/pitch | **CLEARED (Not Detected)** | high | `20261205_132723.jpg`, `20261205_132728.jpg`, `20261205_132732.jpg`, `20261205_132734.jpg`, `20261205_132738.jpg`, `20261205_132744.jpg`, `20261205_132808.jpg`, `20261205_132814.jpg`, `20261205_132834.jpg` | Visible U-bracket cheeks, curved arch, diagonal/diamond ventilation struts, 4-counterbore wrist lobe, cable clip, and M5 pocket walls are intact with no P-1, P-5, or P-6 cracks or delamination. **Action:** No crack remediation required on visible faces; capture Shot B4 to verify the unphotographed right side and underside around M4/M5. |
| `P-1` Layer delamination / crack propagation | `P9` Wrist_Roll_Follower gripper body | **CLEARED (Not Detected)** | high | `20261205_132734.jpg`, `20261205_132738.jpg`, `20261205_132744.jpg`, `20261205_132752.jpg`, `20261205_132756.jpg`, `20261205_132814.jpg`, `20261205_132819.jpg`, `20261205_132829.jpg`, `20261205_132834.jpg` | Fixed gripper body and jaw are structurally intact across all sharp multi-angle views, with no cracks, layer delamination, stress-whitening, or P-5/P-6 fractures. **Action:** No crack remediation required; include side screw bosses and wrist flange in routine periodic visual checks. |
| `P-5` Print-defect brittle fracture | `P10` Moving jaw | **CLEARED (Not Detected)** | high | `20261205_132734.jpg`, `20261205_132738.jpg`, `20261205_132744.jpg`, `20261205_132752.jpg`, `20261205_132756.jpg`, `20261205_132814.jpg`, `20261205_132819.jpg`, `20261205_132829.jpg`, `20261205_132834.jpg` | No print-defect brittle fracture, missing chunks, or open under-infill voids were observed on P10 across all sharp views. **Action:** No brittle fracture detected; use Shot E1 with a ruler and raking light to confirm print orientation of the jaw stripes for bending strength. |
| `P-6` Impact fracture | `M6 (and visible M2-M5)` Feetech STS3215 servo housings | **CLEARED (Not Detected)** | high | `20261205_132728.jpg`, `20261205_132738.jpg`, `20261205_132744.jpg`, `20261205_132752.jpg`, `20261205_132756.jpg`, `20261205_132808.jpg`, `20261205_132814.jpg`, `20261205_132819.jpg`, `20261205_132829.jpg`, `20261205_132834.jpg` | Exposed servo housings (principally M6, plus visible faces of M2, M3, M4, and M5) show no impact cracks, chipped mounting tabs, or split seams. **Action:** No casing repair required; verify M2-M6 horn-centre retention screws via Batch C (C1-C4) and inspect enclosed faces only during disassembly. |
| `P-6` Impact fracture | `P10` Moving jaw | **CLEARED (Not Detected)** | high | `20261205_132734.jpg`, `20261205_132738.jpg`, `20261205_132744.jpg`, `20261205_132752.jpg`, `20261205_132756.jpg`, `20261205_132814.jpg`, `20261205_132819.jpg`, `20261205_132829.jpg`, `20261205_132834.jpg` | No chipped jaw tips, crushed contact faces, or impact fractures were detected on P10. **Action:** No action required for impact fracture; continue routine post-collision checks if hard stops are struck. |

## Compound / System Failure Roll-Up (`failure_tree.html` §3)

### `C-1` — Single-joint motion loss *(risk: moderate)*
- **Mechanism:** Simplest case: one part family fails at one joint. Arm keeps the other 4-5 DOF.
- **Affected parts:** `P10`
- **Triggered by:** `P-1` on `P10` (suspected)
- **Verification checks:** D-BUS: Full scan shows exactly one ID failing its checks while every other ID is nominal — isolate further with that joint's own leaf-level methods

### `C-5` — Grasp / end-effector failure *(risk: moderate)*
- **Mechanism:** Failure confined to the last link, triggered by exceeding stall torque or impact force while gripping.
- **Affected parts:** `P10`
- **Triggered by:** `P-1` on `P10` (suspected)
- **Verification checks:** D-VIS: Task-level outcome check: object dropped or crushed · D-TEL: Current load spike on M6 at the moment of failure

## False Positives & Artifacts Filtered During Validation

- **20261205_132808.jpg (P9):** Part-ID swap misattribution: the raw agent flagged suspected P-1 stress-whitening on P9 around the foreground M6 servo U-bracket and right retaining-screw tab. Direct visual cross-checking against 20261205_132814.jpg, 20261205_132819.jpg, and 20261205_132829.jpg confirms the foreground U-bracket straddling M6 (with the centerline pinhole row) is P10 (Moving jaw), while P9 (fixed gripper body attached to C1) lies behind it and is completely free of cracks or stress-whitening across 9 sharp close-ups. The genuine whitish arch patch was reassigned to (P-1, P10).
- **20261205_132808.jpg (P10):** The minor whitish edge roughness on the bottom-right outer clevis ear beside the M6 idler retaining screw was visually verified as localized FDM overhang/print-edge scuffing rather than an open crack or delamination split; no fissure appears across corroborating angles (20261205_132814.jpg, 20261205_132819.jpg, 20261205_132829.jpg).
- **20261205_132734.jpg (P8):** Minor sawtooth stepping along the lower rim of the M5 servo pocket (also visible in 20261205_132738.jpg) was confirmed to be normal FDM overhang perimeter geometry rather than a crack, delamination split, or impact fracture.
- **20261205_132728.jpg (C1):** Four pale white/grey patches at the rear corners of the camera mount (soft-focus in 20261205_132728.jpg, sharply resolved in 20261205_132734.jpg and 20261205_132738.jpg) are intentional adhesive/putty retention blobs over M2 screw tips, not PLA stress-whitening or fractured bosses.

## Coverage Gaps & Recommended Follow-Up Captures

- **Gap:** Driver board (E1) and Driver mounting plate (P11) are absent from all 14 photos; USB-C receptacle, barrel jack, onboard regulator, and solder joints cannot be evaluated for E1-3.
- **Gap:** Base motor holder (P2) and table clamp (F3) are absent from all 14 photos; Base (P1) and shoulder_pan servo (M1) appear only as cropped, out-of-focus background slivers (20261205_132719.jpg, 20261205_132723.jpg, 20261205_132819.jpg).
- **Gap:** Rotation pitch (P4) is cropped at the extreme right frame edge in 20261205_132719.jpg and 20261205_132728.jpg, leaving its primary shoulder bosses and opposite walls uninspected.
- **Gap:** Wrist motor holder (P7) is mostly occluded behind P6, P8, M4/M5, and harness wiring in 20261205_132728.jpg, 20261205_132732.jpg, and 20261205_132834.jpg.
- **Gap:** Robot right-side faces and undersides of the shoulder, elbow, and wrist assemblies (P3, P4, P5, P6, P8, M2-M5), as well as the horn-centre screw recesses (M1-M6), were not photographed.
- **Gap:** All 14 photos were captured under diffuse overhead indoor lighting rather than low-angle raking light (D-MAN / P2 protocol), limiting sensitivity to zero-gap hairline cracks and preventing definitive separation of early PLA stress-whitening from cosmetic scuffs on P10.
- **Gap:** Camera mount (C1) rear hex-nut recesses are covered by four adhesive/putty blobs, and the 32x32 UVC camera module (C2) rear 4-pin JST pin solder joints are too small/occluded in top-down shots (20261205_132734.jpg, 20261205_132738.jpg) to clear hairline solder-joint cracks.
- **Capture:** Shot E1 (Moving jaw broad face and root, raking light + ruler, 2x zoom at ~12 cm) and Shot C4 (M6 horn centre, 2x zoom with flash): wipe the P10 jaw-root arch with a dry microfiber cloth first, then capture low-angle raking light (P2/D-MAN protocol) to distinguish early PLA stress-whitening (P-1) from cosmetic abrasion, verify print orientation of the jaw stripes, and confirm whether the M6 horn-centre screw is fitted.
- **Capture:** Shots A1, A2, A3, and E5 (Base back square-on, rear 3/4 cable exits, front 3/4 clamp, and base underside): required to inspect the driver board (E1) USB-C receptacle, barrel jack, and solder joints for E1-3 and to clear P1, P2, P11, and M1 for P-1/P-5/P-6 cracks.
- **Capture:** Shots B1 and B2 (Shoulder left and right sides in upright pose, ~30 cm): captures unobstructed views of Rotation pitch (P4), the unphotographed right side of P3, M1, and M2.
- **Capture:** Shots B3 and B4 (Elbow and wrist right side in upright pose, ~20-26 cm): captures the unphotographed right side of P5, P6, P8, M3-M5, and an unobstructed view of Wrist motor holder (P7) with cables held aside.
- **Capture:** Shot E3 (Camera rear, side-on macro at ~10 cm, 2x zoom, raking light): resolves the 4-pin JST header solder joints on C2 (E1-3 analog) and inspects C1's adhesive-covered hex-nut recesses for cracks or loosening; pair with adding cable strain relief to the unclipped camera USB lead.
- **Capture:** Shots E2 (Upper-arm side wall macro + ruler, raking light) and C1-C3 (M2, M3, M4 horn centres with flash): verifies print layer height on P5 and checks high-load shoulder/elbow/wrist horn-centre retention screws and surrounding boss rims.

## Per-Part Inspection Matrix

| Part ID | Name | Joint | Photos | Status |
|---|---|---|---:|---|
| `P1` | Base (Base_SO101) | `shoulder_pan` | 4 | INCONCLUSIVE |
| `P2` | Base motor holder (Base_motor_holder_SO101) | `shoulder_pan` | 0 | Not photographed |
| `P3` | Shoulder motor holder (Motor_holder_SO101_Base) | `shoulder_lift` | 4 | CLEARED (Not Detected) |
| `P4` | Rotation pitch / shoulder bracket (Rotation_Pitch_SO101) | `shoulder_lift` | 3 | INCONCLUSIVE |
| `P5` | Upper arm (Upper_arm_SO101) | `elbow_flex` | 7 | CLEARED (Not Detected) |
| `P6` | Under arm / forearm (Under_arm_SO101) | `wrist_flex` | 10 | CLEARED (Not Detected) |
| `P7` | Wrist motor holder (Motor_holder_SO101_Wrist) | `wrist_flex` | 3 | INCONCLUSIVE |
| `P8` | Wrist roll/pitch bracket (Wrist_Roll_Pitch_SO101) | `wrist_roll` | 15 | CLEARED (Not Detected) |
| `P9` | Gripper body (Wrist_Roll_Follower_SO101) | `gripper` | 15 | CLEARED (Not Detected) |
| `P10` | Moving jaw (Moving_Jaw_SO101) | `gripper` | 11 | SUSPECTED |
| `P11` | Driver board mounting plate | `shoulder_pan` | 0 | Not photographed |
| `C1` | Wrist camera mount (Hex-Nut Recess) | `gripper` | 12 | CLEARED (Not Detected) |
| `C2` | Wrist camera PCB & lens (32x32 UVC) | `gripper` | 11 | INCONCLUSIVE |
| `M1` | Servo M1 (shoulder_pan, STS3215) | `shoulder_pan` | 2 | INCONCLUSIVE |
| `M2` | Servo M2 (shoulder_lift, STS3215) | `shoulder_lift` | 4 | CLEARED (Not Detected) |
| `M3` | Servo M3 (elbow_flex, STS3215) | `elbow_flex` | 6 | INCONCLUSIVE |
| `M4` | Servo M4 (wrist_flex, STS3215) | `wrist_flex` | 6 | INCONCLUSIVE |
| `M5` | Servo M5 (wrist_roll, STS3215) | `wrist_roll` | 12 | INCONCLUSIVE |
| `M6` | Servo M6 (gripper, STS3215) | `gripper` | 12 | CLEARED (Not Detected) |
| `E1` | Servo driver board (Waveshare/Seeed) | `base` | 0 | Not photographed |
| `E2` | USB-C / camera USB cable | `bus` | 12 | INCONCLUSIVE |
| `E3` | DC power supply & barrel jack | `base` | 0 | Not photographed |
| `E4` | 3-pin Feetech servo bus cables | `bus` | 15 | INCONCLUSIVE |
| `F1` | Horn / output-shaft screws | `all` | 14 | INCONCLUSIVE |
| `F2` | Structural printed-part screws | `all` | 8 | INCONCLUSIVE |
| `F3` | Table clamp(s) | `base` | 0 | Not photographed |

## Per-Image Assessment Log

### `20261205_132719.jpg`
- **Parts inspected:** `P5`, `P3`, `P6`, `P4`, `P1`, `P8`, `P9`
- **Image quality:** Sharp foreground focus across P5 (upper arm), P3 (shoulder motor holder), M2, and the upper/elbow portion of P6 (under arm), with ~0.2 mm FDM layer lines and top-skin infill lines clearly resolvable. Moderate indoor lighting creates mild specular highlights on rounded corners and M3 screw heads and shadows inside clevis pockets. P4, P1, P8, and P9 lie at the right or bottom frame edges with partial cropping/occlusion and softer focus.
- **`P-1` on `P4`** [inconclusive, medium]: The visible portion of the side wall and circular boss shows no cracks or fractures, but much of P4 extends off the right edge of the frame and into shadow around M1, preventing full clearance for P-1, P-5, or P-6. *(location: Far upper-right edge of frame, right of P3)*
- **`P-1` on `P1`** [inconclusive, low]: Only a small edge of the base is visible at the top-right corner of the frame, heavily cropped and partially occluded, so cracks or fractures (P-1, P-5, P-6) cannot be evaluated. *(location: Extreme top-right edge of frame behind P4)*
- **`P-1` on `P8`** [inconclusive, low]: Only the edge of the wrist roll/pitch link is visible right at the bottom border of the frame with softer focus and partial occlusion by wiring; no gross break is seen, but fine cracks or delamination (P-1, P-5, P-6) cannot be reliably cleared. *(location: Bottom-center-right edge of frame below P6)*
- **`P-1` on `P9`** [inconclusive, low]: Only a cropped edge of the gripper body appears at the bottom border of the image in softer focus, making crack, delamination, or fracture inspection (P-1, P-5, P-6) inconclusive. *(location: Bottom-center-right border of frame)*

### `20261205_132723.jpg`
- **Parts inspected:** `P5`, `P6`, `P3`, `P8`, `P9`, `P1`
- **Image quality:** Good indoor lighting with sharp focus across primary foreground parts P5 (upper arm), P6 (forearm/elbow horn), P8 (wrist bracket), and the visible face of P3 (shoulder holder). Normal ~0.2 mm FDM layer lines and top-skin infill lines are clearly resolvable. Depth-of-field softens toward the bottom-center (P9 gripper body) and far top-right edge (P1 base, heavily cropped). Standard diffuse lighting (not dedicated raking light) produces minor specular sheen on rounded blue/teal PLA edges.
- **`P-1` on `P9`** [inconclusive, low]: While no gross fracture is visible on the exposed side wall, the gripper body sits outside the primary focal plane (soft focus) and is partially cropped at the bottom edge of the frame, preventing reliable detection or clearance of hairline cracks or jaw-root stress-whitening. *(location: Bottom-center edge hanging below P8 toward the table surface)*
- **`P-1` on `P1`** [inconclusive, low]: Only a small, out-of-focus edge sliver of the base housing is visible at the far top-right border, insufficient to confirm or rule out P-1, P-5, or P-6 failures. *(location: Far top-right corner/edge behind and right of P3)*

### `20261205_132728.jpg`
- **Parts inspected:** `P5`, `P6`, `P3`, `P4`, `P7`, `P8`, `P9`, `C1`, `C2`, `M2`, `M3`, `M4`, `M5`, `M6`
- **Image quality:** Diffuse overhead lighting over a light wood-grain table with good exposure and high detail across the central arm (P5, P6, P3, P8, M2, M3, M4). Moderate sensor/JPEG grain and normal 0.2 mm FDM layer lines + 45-deg top-skin infill are clearly visible and distinguishable from cracks. Depth-of-field falls off toward the bottom-left foreground (C1, C2, P9 are noticeably soft), C1's bottom edge is clipped at the lower border, and P4 is mostly cropped at the right border.
- **`P-1, P-5, P-6` on `C1`** [inconclusive, medium]: No gross fracture or split is visible on the upper portion of the blue plate, but the bottom-left foreground is softened by depth-of-field blur, the bottom edge of C1 is cropped at the frame border, and the screw/nut recesses are covered by glue blobs. *(location: Bottom-left foreground edge, x=11%-23%, y=89%-100%)*
- **`E1-3` on `C2`** [inconclusive, medium]: The camera PCB rear, 4-pin JST connector, heat-shrink junction, and four corner glue blobs show no gross break or dislodgement, but shallow depth-of-field blur prevents reliable inspection for hairline PCB cracks, solder-joint cracks at the JST pins, or micro-cracks in the glue blobs. *(location: Bottom-left foreground inside C1, x=13%-20%, y=90%-99%)*
- **`P-1, P-5, P-6` on `P9`** [inconclusive, medium]: Visible neck and rear walls around the M6 servo pocket show no obvious crack, but the part is slightly soft-focus and the high-stress gripper jaws/jaw roots are occluded underneath. *(location: Lower-left between wrist and camera mount, x=11%-20%, y=83%-92%)*
- **`P-1, P-5, P-6` on `P7`** [inconclusive, low]: Only a small portion of the left diamond-cutout wall is visible (looking intact), while most of P7 is occluded behind P6, P8, M4, and the black USB cable. *(location: Lower-left wrist joint, x=12%-22%, y=65%-82%)*
- **`P-1, P-5, P-6` on `P4, M5`** [inconclusive, low]: P4 is mostly cropped off the right frame edge (visible 3-hole tab edge appears intact) and M5 is almost completely hidden inside P7/P8. *(location: P4 at far right edge x=93%-99%, y=13%-38%; M5 inside wrist x=13%-19%, y=74%-81%)*

### `20261205_132732.jpg`
- **Parts inspected:** `P5`, `P6`, `P7`, `P8`, `P9`, `P10`, `C1`
- **Image quality:** Sharp, well-lit top-down close-up in focus across P5, P6, P7, P8, and the upper portion of P9, with 0.2 mm FDM layer lines and top-skin infill clearly resolvable. P10 (moving jaw) and C1 (wrist camera mount) are cropped at the bottom-left/bottom-center edge of the frame, and portions of P7/M4/M3 are partially occluded by adjacent links and cables.
- **`P-1` on `P10`** [inconclusive, low]: Only the proximal edge near the M6 horn is visible at the bottom-left border (appearing intact), while the jaw arm, root transitions, and tip are cropped out of frame. *(location: Bottom-left edge of frame extending downward from the M6 silver-screw horn)*
- **`P-1` on `C1`** [inconclusive, low]: The camera mount is cut off at the bottom edge of the frame; only a sliver of the mounting edge near the USB cable termination is visible, making full crack inspection impossible. *(location: Bottom-center edge of frame where the black USB cable meets its connector/strain relief)*

### `20261205_132734.jpg`
- **Parts inspected:** `C1`, `C2`, `P9`, `P10`, `P8`, `P6`, `M6`, `M5`
- **Image quality:** High-resolution close top view in even indoor lighting with sharp focus across the camera mount (C1), rear camera PCB (C2), gripper body (P9), moving jaw horn area (P10), and wrist roll/pitch housing (P8). P6 (under arm) is cropped to a tiny sliver at the top-right edge, and the front/underside surfaces of C2, P9, and P10 are occluded from this camera angle.
- **`E1-3` on `C2`** [inconclusive, medium]: The exposed rear PCB solder mask, visible SMD pads, and white 4-pin JST housing appear intact with no visible cracks or burn marks, but the JST pin solder joints are partially occluded/small and the front face of the PCB is hidden behind the mount plate while the unstrained USB cable pulls directly on the plug. *(location: Lower-center foreground, visible through the rectangular rear window of C1 (black PCB with white 4-pin JST connector and 4-wire cable exit).)*
- **`P-6` on `P6`** [inconclusive, low]: Only a tiny blue edge sliver of P6 is visible right at the top frame boundary, partially occluded by wiring, making it impossible to verify whether cracks or impact damage exist on the body of the link. *(location: Very top edge of the frame (top-right behind the black USB cable and red/white/black servo wires).)*

### `20261205_132738.jpg`
- **Parts inspected:** `C1`, `C2`, `P9`, `P10`, `P8`, `P6`, `M6`, `M5`
- **Image quality:** Sharp, well-lit close-up top view in good focus on C1, C2, P9, P10, P8, and M6/M5, with minor specular glare on silver screw heads and black servo casings. P6 is clipped at the top edge of the frame, and C2's JST pin solder joints are partially occluded/too small to resolve hairline cracks.
- **`E1-3` on `C2`** [inconclusive, medium]: The visible rear face of the black PCB, the white 4-pin JST plug, the four colored leads, and the black heat-shrink USB junction show no obvious fracture or broken housing, but the JST pin solder joints and front side of the PCB are too small/occluded in this top-down view to rule out hairline solder-joint cracks. *(location: Center of the C1 square cutout in the lower-right foreground)*
- **`P-1 / P-5 / P-6` on `P6`** [inconclusive, low]: P6 is clipped at the extreme top border of the image and largely out of frame/occluded by P8 and the servo wire loop, preventing reliable crack inspection. *(location: Extreme top edge of the frame above P8)*

### `20261205_132744.jpg`
- **Parts inspected:** `P8`, `P9`, `P10`, `C1`, `C2`, `P6`, `M6`, `M5`, `M4`
- **Image quality:** Sharp, well-lit low side view of the wrist and gripper resting on a wood-grain surface. Primary foreground parts P8, P9, P10, and M6 are in clear focus with visible 0.2 mm FDM layer lines. C1 (camera mount) and C2 (32x32 UVC camera PCB) are seen edge-on at mid-left so their flat faces, hex-nut recess, and solder joints cannot be inspected. P6 (under arm) and M4/M5 are only partially visible near frame edges/recesses. The driver board (relevant to E1-3) is outside the frame and not visible in this image.
- **`P-1` on `C1`** [inconclusive, low]: C1 is seen strictly edge-on at mid-left; while the visible outer edge shows no gross break, the hex-nut recess, fastener seat, and broad printed faces cannot be inspected. *(location: mid-left edge protruding outward from P9 toward the white keyboard)*
- **`P-1` on `P6`** [inconclusive, low]: Only a small partial section of P6 is visible at the bottom-left edge of the frame; no cracks are seen in the visible strip, but the majority of the part is cut off. *(location: bottom-left/bottom-center edge next to M4 below P8)*

### `20261205_132752.jpg`
- **Parts inspected:** `P9`, `P10`, `C1`, `C2`, `P8`, `M6`, `M5`
- **Image quality:** Sharp focus and good exposure on the foreground gripper (P9, P10), M6 servo/horn, and C2 camera lens/PCB, with moderate ISO grain visible on dark plastic and the wooden desk background. Partial occlusion affects C1 (underside/attachment hidden by hand and C2 PCB), while P8 and M5 are cropped at the bottom frame edge. No servo driver board is in frame (E1-3 driver-board connector checks are not applicable to this view). A loose curved hair on the wooden desk to the right of P9 is a background artifact, not a part defect.
- **`P-1` on `C1`** [inconclusive, medium]: The exposed outer left edge of the blue printed mount under the C2 PCB shows no visible cracks, but the hex-nut recess, mounting screw/glue joints, and attachment arm to P9 are occluded by the C2 PCB, hand, and M6 servo. *(location: Far left edge beneath C2 PCB and partially behind thumb (x=5-23%, y=62-77%))*
- **`P-1` on `P8`** [inconclusive, low]: Only small cropped edges of the blue P8 bracket are visible at the bottom edge of the frame, partially obscured by the hand and M5-to-M6 service loop, preventing crack assessment. *(location: Bottom frame edge below M5 and service loop (x=28-35%, y=95-100%; x=56-59%, y=98-100%))*
- **`P-6` on `M5`** [inconclusive, low]: Only the upper edge of the M5 servo housing and silver horn coupling appear at the bottom margin behind the wire loop; the rest of the casing is out of frame. *(location: Bottom center beneath P9 flange (x=39-57%, y=84-98%))*

### `20261205_132756.jpg`
- **Parts inspected:** `P9`, `P10`, `C1`, `C2`, `P8`, `M6`
- **Image quality:** Close-up, well-lit indoor hand-held side view in sharp focus across the primary foreground parts (P10 moving jaw, P9 gripper body, and M6 servo). Mild smartphone ISO grain is visible on flat surfaces. C1 (camera mount) and C2 (UVC camera PCB/lens) are mostly occluded behind P10 and M6, and P8 (wrist roll/pitch) is nearly out of frame at the bottom edge.
- **`P-1` on `P10`** [suspected, medium]: Faint whitish scuffs/discoloration along the lower perimeter of the 4-screw horn boss and the adjacent corner of the jaw root (consistent with possible early PLA stress-whitening or handling wear); no open crack or layer split is visible. *(location: Center-left foreground, around the 4 silver Phillips pan-head M6 horn screws and the lower jaw root corner of P10 above the M6 servo bearing ring and connector.)*
- **`P-1` on `C1`** [inconclusive, low]: Only the outer cyan side arm of C1 is partially visible; while that small exposed edge shows no obvious fracture, most of the mount—including the hex-nut recess and screw/adhesive joints—is occluded behind P10 and M6. *(location: Far left behind the M6 servo and P10 jaw base (angled cyan bracket arm).)*
- **`E1-3` on `C2`** [inconclusive, low]: Only a corner of the camera PCB and the side edge of the lens barrel are visible behind P10/M6; the USB/wire connector and solder joints on C2 are occluded, and the main driver board itself is not visible in this image. *(location: Mid-left behind P10 jaw base and above the M6 servo (cream/tan PCB corner and dark circular lens barrel edge).)*
- **`P-1` on `P8`** [inconclusive, low]: Only a small sliver at the top edge of P8 is visible at the bottom border of the photo, insufficient to clear or detect cracks or delamination. *(location: Bottom-center frame edge, directly beneath the silver M5 bearing/horn collar and behind the white/red/black servo wire loop.)*

### `20261205_132808.jpg`
- **Parts inspected:** `P9`, `P10`, `P8`, `C1`, `C2`, `M6`, `M5`
- **Image quality:** Sharp, high-detail foreground focus on P9, C1, C2, M6, and upper P8 under diffuse indoor lighting with no motion blur. Non-horn-side camera angle occludes the M6 horn interface, P10 jaw root, C2 rear PCB glue/solder joints, M5 body, and lower P8 (cropped at bottom frame edge).
- **`P-1` on `P9`** [suspected, medium]: Small localized white scuffs/stress-whitening specks on the blue PLA face above and left of the M6 bearing ring, plus localized whitish discoloration and slight edge roughness on the thin printed tab around the bottom-right silver retaining screw. *(location: Center-right around the M6 servo U-bracket: outer left wall beside the left silver bearing ring, front-left arch above M6, and the thin blue screw tab around the bottom-right silver screw above the servo wires.)*
- **`P-1` on `P10`** [inconclusive, low]: Only the outer tip and rear edge of P10 are visible behind P9; the jaw root, pivot, and horn-side body are occluded. *(location: Top-right behind P9's fixed jaw, with the jaw tip resting against the wooden table.)*
- **`P-6` on `M5`** [inconclusive, low]: M5 is largely occluded inside the P8 shell, with only small dark housing faces visible through the hexagonal cutouts. *(location: Bottom-center recessed inside P8's hexagonal cutouts.)*

### `20261205_132814.jpg`
- **Parts inspected:** `P9`, `P10`, `P8`, `C1`, `C2`, `M6`, `M5`
- **Image quality:** Sharp focus and even upper-left lighting across primary foreground parts (P9, P10, C1, C2, M6). P8 is partially cropped at the bottom-left and M5 is almost entirely outside the bottom frame edge. The rear face/solder pads of the C2 PCB and the interior of the M6 horn-centre spline recess are occluded by camera angle.
- **`P-1` on `P10`** [suspected, medium]: Localized pale/whitish scuffing and mottled discoloration on the light-blue PLA around the perimeter of the M6 horn boss (especially near the 7-11 o'clock horn screws) and along the jaw root shoulder above M6. No open crack, split, or separated layer is visible along the jaw beam or tip. *(location: Center-right to lower-center; circular M6 horn screw-boss ring around the 4 silver Phillips screws and the flat shoulder/bevel at the jaw root just above the black M6 servo housing.)*
- **`E1-3` on `C2`** [inconclusive, medium]: Visible PCB edge, black lens housing, and white 4-pin JST plastic shell appear intact without cracks, but the front PCB components, rear solder pads (occluded by angle and glue blobs), and splice joints inside the heat-shrink cannot be visually cleared from this view. *(location: Middle-left mounted on C1, showing the gold-edged PCB edge-on, black knurled lens barrel, white 4-pin JST connector, and black heat-shrink USB splice below.)*
- **`P-6` on `M5`** [inconclusive, low]: Only a narrow sliver of the black servo edge, metallic rim, and red LED reflection is visible at the bottom border, insufficient to inspect the housing for cracks. *(location: Extreme bottom-left frame edge below P8.)*

### `20261205_132819.jpg`
- **Parts inspected:** `P9`, `P10`, `C1`, `C2`, `M6`, `P8`, `P1`
- **Image quality:** Well-lit indoor hand-held front view with sharp focus across primary foreground parts (P9, P10, C1, C2, M6). Rear of C2 is occluded by C1; P8 is partially occluded by fingers at bottom-center; P1 is out-of-focus at the bottom-right background edge. Minor specular highlights and surface dust are present on the teal PLA.
- **`P-1` on `P10`** [suspected, medium]: Localized whitish, chalky discoloration/scuff patches on the teal PLA along the jaw root and lower stem just above the black M6 servo pocket. No hairline split or layer separation is visible at this resolution. *(location: Center-right foreground, on the outer teal PLA surface of the moving jaw root directly above the black M6 servo housing and right of the 4-screw horn boss.)*
- **`E1-3` on `C2`** [inconclusive, medium]: This square-on front view blocks the rear solder joints, glue blobs, and cable connector on the back of C2, and the main motor/USB-C driver board is not present in the image. *(location: Left foreground (rear of C2 occluded behind C1) and bottom-left (camera cable exiting downward); main driver board is out of frame.)*
- **`P-1` on `P8`** [inconclusive, low]: Only a small partial section of the upper P8 bracket and M5 edge is visible; the remainder is occluded by the photographer's fingers and cut off by the bottom frame edge. *(location: Bottom-center behind the hand and below the M6 servo pocket.)*
- **`P-6` on `P1`** [inconclusive, low]: Edge-of-frame, heavily occluded by the hand, and severely out of focus in the background. *(location: Bottom-right background edge behind the hand.)*

### `20261205_132829.jpg`
- **Parts inspected:** `P9`, `P10`, `C1`, `C2`, `M6`, `P8`, `P6`, `P5`, `M5`, `M4`
- **Image quality:** High-resolution handheld photo under bright indoor hackathon lighting. Foreground primary parts (P9, P10, C1, C2, M6) are sharply in focus with clear 0.2 mm FDM layer detail, though the rear faces of C1/C2, internal servo pockets, and driver board are occluded. Background arm links and servos (P8, P6, P5, M5, M4) fall behind the focal plane with noticeable depth-of-field blur and partial occlusion behind P9 and the user's hand.
- **`P-1` on `P8`** [inconclusive, low]: Only part of the blue clevis bracket and adjacent black M5 servo edge are visible behind P9 and the servo cable; while no gross structural break is seen on the exposed blue face, high-stress horn bosses and the opposite side are occluded and slightly soft-focus. *(location: center-left, partially behind P9 and just above the thumb)*
- **`P-1` on `P6`** [inconclusive, low]: P6, P5, and edge-visible servos M5 and M4 lie behind the focal plane and are largely occluded by the hand and P9/P8, making hairline crack or layer-delamination detection impossible from this frame. *(location: lower-center to left-of-center behind the thumb, heavily blurred in background depth of field)*
- **`E1-3` on `P5`** [inconclusive, low]: P5 is only barely visible at the out-of-focus rear edge behind P6, and the main driver board (E1-3) and rear C2 PCB solder joints are not visible in this image. *(location: not visible (off-frame / occluded behind C1-C2))*

### `20261205_132834.jpg`
- **Parts inspected:** `P9`, `P10`, `C1`, `C2`, `P8`, `P7`, `P6`, `P5`, `M6`, `M5`, `M4`, `M3`
- **Image quality:** Well-lit overhead handheld photo against a light wood desk. Foreground wrist/gripper parts (P9, P10, C1, C2, M6, P8, M5, upper P6) are in sharp focus with good contrast for resolving ~0.2 mm layer lines and surface detail. Lower-left elbow region (lower P6, P5, M4, M3) falls off slightly in depth-of-field focus and is cropped at the frame edge; P7 and C2's rear PCB connector pads are partially occluded from this top-down camera angle.
- **`E1-3` on `C2`** [inconclusive, medium]: Visible green/brown PCB edges, black M12 lens barrel, and the downstream black heat-shrink cable junction show no visible cracks or impact fractures (P-6 not detected on visible housing), but the rear PCB solder joints and 4-pin connector interface are edge-on/occluded behind C1 and the main driver board is not in frame. *(location: Upper-center, mounted onto the right face of C1 with black USB cable extending downward toward the forearm.)*
- **`P-1` on `P7`** [inconclusive, medium]: Visible outer edges show no obvious fracture, but most of P7's load-bearing walls and screw bosses are occluded by P8, M5, and cables in this top-down view. *(location: Center-left wrist-flex region, largely tucked behind P8, M5, and routed cables.)*
- **`P-6` on `P5`** [inconclusive, low]: Only a small edge-of-frame portion of P5 is visible at the bottom-left boundary with noticeable depth-of-field softness, preventing reliable crack detection. *(location: Very bottom-left edge of the frame around M3.)*
- **`P-6` on `M4`** [inconclusive, low]: Only partially visible at the lower-left with softer focus and shadowing from surrounding parts and cables. *(location: Lower-left region inside the forearm/elbow bend.)*
- **`P-6` on `M3`** [inconclusive, low]: Barely visible at the bottom-left frame edge and out of the primary focus plane. *(location: Bottom-left frame border inside P5.)*
