# SO-101 follower: as-built notes (from photos 2026-12-05)

Source: 37 photos in [`docs/robot real images`](robot%20real%20images) (Galaxy Z Fold5, 3000×4000): the first 15, plus 22
taken from the shot list (`20261205_135241` … `135715`). They were compared against the
official CAD in [`data/SO-ARM100`](../data/SO-ARM100). Everything here is also pinned in the 3D viewer
(`python viewer/serve.py` → http://127.0.0.1:8765/viewer/). In the viewer, every item links back to the photos
it was read from, and items are marked **verified** / **inferred** / **unverified**.

Confidence key: **verified** = clearly visible in a photo · **inferred** = partly visible, or deduced from CAD and the
assembly guide · **unverified** = not photographed; a stock-build placeholder.

## Build summary

| Item | Finding | Confidence |
|---|---|---|
| Variant | SO-101 **follower** (Wrist_Roll_Follower gripper body + Moving_Jaw), 6× STS3215 | verified |
| Material / colour | Matte light-blue/teal PLA(+); the viewer print colour is set to match | verified |
| Wrist camera | 32×32 mm UVC module on the official **Hex-Nut Recess wrist mount** (`Optional/SO101_Wrist_Cam_Hex-Nut_Mount_32x32_UVC_Module`, identical STL to the one in `so101_new_calib_camera.urdf`). Faces forward and down over the jaws | verified |
| Pose for photo match | Photo `132728` is matched in the viewer (camera + pose saved). Wrist roll is ≈ −90°, which puts the camera on top | verified |
| Driver board | **Waveshare Bus Servo Adapter (A) V1.1** on the base plate, held by 4 silver screws. Jumper on **B** (USB ↔ servo bus). Powered from the **DC barrel jack**. The green screw terminal, second servo port and UART header are unused. White USB-C cable to the host (`135241`, `135305`, `135313`) | verified |
| Mounting | **Two black clamps**, one on each **rear** base flange. The arm sits at the table edge with the board overhanging it. The front flange holes are unused (`135241`, `135712`, `135715`) | verified |
| Camera PCB position | The PCB is on the **front** face of the mount plate, while the CAD shows it behind (`135703`) | verified |

## Layer lines / print orientation

- **Layer height: about 0.2 mm (±0.05 mm).** On the closest shots (about 0.07 mm/pixel, scaled from servo-screw heads
  and the 3-wire bus cable), layer steps on vertical walls are just barely resolvable. That fits the repo's
  recommended 0.4 mm nozzle / 0.2 mm layer. It does not fit 0.28 mm or thicker, which would show clearly.
- **Build direction per part** is computed by registering each CAD mesh against the official pre-oriented follower
  plates (Prusa, Ender and Bambu all agree). Turn on *Layer lines* in the viewer to see stripes in the inferred
  direction; it has a true-scale mode and ×5/×15 exaggeration.

  | Part | Printed height | Layers stack along… |
  |---|---|---|
  | Base | 87 mm | vertical: the base stands upright |
  | Upper arm, Under arm | ~24 mm | through the thickness: printed flat |
  | Rotation pitch | 46 mm | joint axis |
  | Motor holders (base / wrist) | 28 mm | side-on |
  | Wrist roll/pitch | 62 mm | upright |
  | Gripper body (wrist roll follower) | 65 mm | upright |
  | Moving jaw | 22 mm | through the thickness: printed flat |
  | Camera mount | as in its STL | the guide recommends tree supports and 40% infill |

- The photos agree with this for the upper and under arms: their broad faces show top-skin lines, so they were
  printed flat. The raking-light close-up `135643` shows a 45° top-skin pattern on the upper arm.
- **The moving jaw is still open:** its side face (`132834`, `132819`, `135631`) has coarse stripes running *across* the
  jaw. They are either skin pattern (matches the official orientation) or real layers (the jaw was printed on end,
  which makes it weak in bending). The macros `135631`/`135643` have **no ruler in frame**, so the layer height is
  still the ~0.2 mm estimate.

## Fasteners seen

| Location | What | Confidence |
|---|---|---|
| M6 gripper horn → moving jaw | 4× **silver** Phillips pan-head self-tappers, heads ≈4 mm (likely M2×6 from the STS3215 bag). **Horn-centre screw is fitted** (`135650`). There is a **possible hairline crack** on the horn plate; it needs a close-up | verified (crack ❓) |
| M5 wrist_roll horn | Silver Phillips | verified |
| M4 wrist_flex horn | 4× **black** Phillips (`135545`). Centre screw not visible | verified (centre ❓) |
| M3 elbow horn | 4× black Phillips (`135500`, `135531`). Centre screw not visible | verified (centre ❓) |
| M2 shoulder horn | 4× black Phillips sitting in **teardrop pockets** (`135443`). Centre screw not visible | verified (centre ❓) |
| Camera mount → gripper body | 2× **black** screws; the mount's guide calls for M3×8 + M3 hex nuts in the gripper-body recesses | verified |
| Camera PCB → mount | 4× black M2 screws through the PCB corners. The rear tips are covered with **grey putty** blobs instead of nuts (`135703`) | verified |
| Driver board → base plate | 4× silver screws | verified |

The horn screws differ in colour: black on M2–M4, silver on M5/M6. They probably came from two different screw bags,
so check that the lengths match too.

**Don't use threadlocker** on screws going into PLA: it can craze the plastic. If self-tappers loosen, use a drop of CA
or a slightly longer screw instead.

## Wiring runs

All bus cables are Feetech 3-wire (black = GND, red = V+, white = data), daisy-chained:

1. **Driver board → M1**: from the board's servo port, with a loop that sags below the table edge before going up into
   M1 *(inferred: the board end is clear in `135241`, the base end partly hidden)*.
2. **M1 → M2**: up from the base, under the rotation-pitch bracket into M2 *(inferred; shoulder sides `135328`/`135339`)*.
3. **M2 → M3**: free service loop below the shoulder, through the integrated clip on the upper-arm side, then up the
   upper-arm edge to the elbow *(verified; traced from photo 132728, ±5 mm)*.
4. **M3 → M4**: loose loop at the elbow, then along the forearm edge clips to M4 *(verified)*.
5. **M4 → M5**: short jumper across wrist_flex, in the clip on top of the wrist roll/pitch bracket *(inferred)*.
6. **M5 → M6**: open loop over the wrist into M6 on the gripper: the wrist_roll slack *(inferred)*.
7. **Camera USB (round, ~3.5 mm)**: from the 4-pin JST plus a heat-shrink junction at the camera, along the top of
   the wrist and forearm, **loose through the slot in the top of the upper arm**, then hanging free down the outside
   of the shoulder and **off the table edge** (USB 2.0). **Not clipped anywhere** *(verified)*.
8. **Power**: DC barrel jack on the board → PSU, off the table edge. The PSU itself is not photographed.
9. **USB-C**: board → host, white cable, off the table edge.

## Real-world things to deal with

- **Clamping: only the rear flanges are clamped.** This corrects an earlier note that said no clamp was visible. Two
  clamps hold the rear flanges at the table edge; the front flange holes are empty. That is fine for slow moves.
  Under fast forward reaches the front can lift, so add a third clamp or screws through the front flanges. The board
  overhangs the table edge, so keep the cables strain-relieved so they don't tug it.
- **Possible crack on the M6 horn plate** (`135650`). Take a close-up with a torch. If it is a crack, reprint or
  replace before heavy gripping.
- **Camera cable strain and snagging.**
  - The JST plug carries the cable's load. Zip-tie the cable to the mount within about 20 mm of the plug.
  - Clip the cable along the forearm and upper arm, leaving deliberate slack loops at the elbow, shoulder and wrist.
  - At its current routing it can pinch at the elbow and gets pulled by shoulder_pan.
- **No camera cover.** The lens is bare, close to the jaws, and has an unlocked focus ring.
  - Add a printed bezel or hood, or at least a lens cap when transporting.
  - Lock the focus with a dab of nail varnish once it's set.
  - The exposed PCB back can short if the glue blobs crack: consider Kapton tape.
- **Wrist-roll cable wrap.** The M5→M6 loop and the camera cable both cross wrist_roll (CAD range −157° to +163°).
  Limit roll in software, or test the full range slowly with power on and watch the loops.
- **Horn-centre screws.** M6 is confirmed. M2, M3 and M4 are still unknown: shine a torch into each centre hole. M2
  (shoulder load) matters most.
- **Stress whitening / scuffs** on the gripper body near the M6 horn and jaw root: recheck after use.
- **Power / USB**: the jumper is on B (USB control), which is correct. Still to check: the PSU voltage matches the
  servo variant (7.4 V vs 12 V), and the camera and bus USB go to separate ports or a powered hub.
- **Camera PCB on the front of the plate**: the lens sticks out further than in the CAD, so check its clearance to the
  jaws at full open and close.
- **Gripping:** the rows of small holes on the jaws are for pads. Grip tape or the TPU
  `Optional/Compliant_Gripper` will improve grasps.

## Photos still needed

Shots A1–E4 from the shot list are done (see the viewer's *Shots* tab). These are still open:

1. **E5: true underside of the base.** `135712`/`135715` show the base top and side, not the bottom. Unclamp, tip
   the arm back and shoot the bottom square-on.
2. **Ruler macros.** Repeat E1/E2 (`135631`, `135643`) with a ruler or calipers touching the surface, in raking light.
   This gives a real layer height and settles the moving-jaw print orientation.
3. **Horn centres M2/M3/M4 with a torch** shone straight into the access hole.
4. **M6 horn-plate crack**: a sharp close-up of the suspected line (`135650`), from two angles.
5. **Batch D joint readings**: the `lerobot` joint values at the moment of `135556`/`135604`/`135618`, so the
   multi-view photo-match can be locked exactly.
6. **Off-arm ends**: the PSU label (voltage/amps) and where the bus USB and camera USB plug into the host or hub.

Duplicates: `135418` and `135423` are near-identical B5 shots. Keep whichever is sharper; the other adds nothing.
