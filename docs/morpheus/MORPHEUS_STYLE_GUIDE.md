# Morpheus style guide

**Morpheus — Synchronise with Reality.** Robot hardware diagnosis that compares what a robot is *supposed* to be (spec, docs, CAD) with what it *actually* is (photos, video, logs).

Status: design direction v2 ("Red / blue"), 5 Dec 2026. Source concepts: https://claude.ai/artifact/Fx4yXLfKiquTKoyozaQPqu (page "v2 · Red / blue"). Standalone exports of the approved boards are the `morpheus-*.html` files next to this guide; open them in a browser. `MORPHEUS_BUILD_BRIEF.md` is the build brief.

---

## 1. The idea in one line

**Blue is what you've been told. Red is what is real.**

- **Blue** = data from paper: spec, presets, manuals, datasheets, CAD, web scraping. Anything Morpheus *read*.
- **Red** = data from the physical robot: photos, video frames, detections, logs, sensor data, faults. Anything Morpheus *saw*.
- The UI shifts from blue to red as the user moves from paper to the real robot. Comparisons ("spec vs seen") put the two side by side, blue on the left, red on the right.

Use the colours for this meaning only. Don't use red for generic "danger" on a blue screen, or blue for generic "info" on a red one.

## 2. Colour

Dark base everywhere. No light theme.

### Neutral (landing, shared chrome)
| Token | Hex | Use |
|---|---|---|
| `--bg` | `#07070a` | Page background |
| `--surface` | `#0d0d12` | Neutral panels |
| `--line` | `#24232c` | Neutral borders |
| `--text` | `#f3f1ee` | Primary text |
| `--text-2` | `#d8d6dc` | Tagline, secondary headings |
| `--muted` | `#9a98a3` | Labels, captions |

### Blue phase (spec, docs, scrape)
| Token | Hex | Use |
|---|---|---|
| `--blue-bg` | `#050b1f` | Page background |
| `--blue-surface` | `rgba(12,24,60,.7)` | Cards |
| `--blue-field` | `#081230` | Inputs, list rows |
| `--blue-line` | `#1f2f5c` | Borders |
| `--blue-line-2` | `#2c3f78` | Strong / dashed borders |
| `--blue-accent` | `#6f9bff` | Eyebrow labels, dots, icons |
| `--blue-focus` | `#4f86ff` | Focus ring (with `0 0 0 3px rgba(79,134,255,.25)`) |
| `--blue-text` | `#e8eeff` | Primary text |
| `--blue-text-2` | `#a9b5da` | Secondary text |
| `--blue-muted` | `#8b9ac4` | Hints |
| `--blue-placeholder` | `#6c7aa6` | Placeholder text |

### Red phase (photos, video, real-world data)
| Token | Hex | Use |
|---|---|---|
| `--red-bg` | `#12030a` | Page background |
| `--red-surface` | `rgba(60,8,16,.45)` | Cards, drop zones |
| `--red-line` | `#4a1620` | Borders |
| `--red-line-2` | `#7a2330` | Strong / dashed borders |
| `--red-accent` | `#ff6b76` | Eyebrow labels, icons |
| `--red-detect` | `#ff4d5a` | Detection boxes, callout borders |
| `--red-text` | `#fff0f0` | Primary text |
| `--red-text-2` | `#e0b3b9` | Secondary text |
| `--red-muted` | `#d29aa2` | Hints |
| `--spec-on-red` | `#8fa6e0` | Blue "spec" values shown on a red page |

### Pills (the buttons)
| Name | Fill | Shadow |
|---|---|---|
| Blue pill | `linear-gradient(180deg,#5d90ff,#1d47c9)` | `inset 0 1px 0 rgba(255,255,255,.35), 0 6px 24px rgba(52,110,255,.35)` |
| Red pill | `linear-gradient(180deg,#ff5a66,#c3121f)` | `inset 0 1px 0 rgba(255,255,255,.35), 0 6px 28px rgba(255,40,56,.45)` |

Hover: `filter: brightness(1.12)`.

### Glows
Each phase has one soft radial glow at the top of the page:
- Blue: `radial-gradient(ellipse 70% 40% at 50% 0%, rgba(52,110,255,.28), transparent 70%)`
- Red: `radial-gradient(ellipse 70% 40% at 50% 0%, rgba(255,32,48,.30), transparent 70%)`
- Landing: blue glow at 18% left plus red glow at 82% right, at about .2 opacity.

## 3. Type

| Role | Font | Weights | Notes |
|---|---|---|---|
| Display | **Unbounded** | 300, 500, 600 | Wordmark, page titles, section headings, pill labels on the landing |
| Body | **Inter** | 400, 500, 600 | All running text, form fields, buttons in the app |
| Labels / data | **JetBrains Mono** | 400, 500 | Eyebrows, status tags, counts, table headers |

Google Fonts link:
```html
<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@300;500;600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
```

Scale:
| Element | Style |
|---|---|
| Wordmark (landing) | Unbounded 600, `clamp(56px,10vw,148px)`, line-height .95, letter-spacing .04em, uppercase, gradient text `linear-gradient(90deg,#8fb0ff 0%,#f3f1ee 42%,#f3f1ee 58%,#ff8a92 100%)` |
| Wordmark (header) | Unbounded 600, 15px, letter-spacing .12em |
| Tagline | Unbounded 300, `clamp(16px,1.8vw,24px)`, letter-spacing .18em, uppercase, `--text-2` |
| Page title (H1) | Unbounded 500, `clamp(34px,4.4vw,56px)`, line-height 1.05 |
| Section heading (H2) | Unbounded 500, 16–18px |
| Eyebrow | JetBrains Mono 11px, letter-spacing .3em, uppercase, phase accent colour |
| Body | Inter 14px / 1.5; lead paragraphs 16px |
| Small / hint | Inter 12–13.5px |

## 4. Shape and spacing

- **Round.** Pills are fully rounded (`999px`). Cards 20px, inner tiles and list rows 14–16px, inputs 12px, detection boxes 6px. (This replaces the old square-corner, military look.)
- Page container: `max-width: 1200px`, padding `24px 32px 72px`.
- Gaps: 28px between page blocks, 18–24px between cards, 12–14px inside a card.
- Card: 1px phase border, phase surface fill, 22px padding.
- Side panels (`aside`): 1px stronger border with a vertical tint gradient, e.g. `linear-gradient(180deg, rgba(52,110,255,.16), rgba(52,110,255,.04))`.
- Layout wraps: main column `flex: 999 1 560px`, side panel `flex: 1 1 300px`.

## 5. Components

**Enter split pill (landing only).** Two equal halves, 190px each, no arrows, no text below. Left "Enter the" on the blue gradient (`#4f86ff → #1d47c9`), right "Real World" on the red gradient (`#ff4d5a → #c3121f`). Unbounded 14px, letter-spacing .08em. Outer glow: blue to the left, red to the right. On hover it lifts 2px and the glows grow.

**Pipeline line (every page).** Every page shows a pipeline line under the header that marks where the user is in the overall process. The pipeline has five steps in two groups: **Add robot** (01 Robot type → 02 Docs & CAD → 03 Your unit, blue) then **Scan hardware** (04 Capture → 05 Synchronise, red). Each step is a dot on one line: finished = filled with ✓, current = filled with a glow ring, future = hollow outline in its group's colour. Use a real `<ol>` inside `<nav>` with `aria-current="step"` on the current item. Later pages (tree, diagnose, history) extend the same line when they're designed.

**Page identity.** Blue and red are two separate pages, not two phases of one page. Each names itself with a large H1 (Unbounded 600, `clamp(40px,5.2vw,68px)`) and a matching outline tag in the header: the blue page is **Add robot**, the red page is **Scan hardware**.

**Primary actions.** Blue pill for blue-phase actions (Scrape the web, Save the spec). Red pill for anything that moves into or acts on the real world (going on to Scan hardware, Upload photos, Synchronise). A secondary action is an outline pill in the phase accent colour.

**Two-line pill.** A main label plus a small 12px line under it at .8 opacity, to explain the consequence ("Save the spec / come back with photos later").

**Source list row.** Dot plus title plus mono status tag ("CAD · read", "reading…"). Filled dot = done, hollow dot = in progress.

**Drop zone.** 1.5px dashed strong border, 16–22px radius, phase icon in outline stroke. Lists the accepted formats.

**Detection tile.** 4:3 photo tile; detected parts get a 2px `--red-detect` box with a mono label tag on top.

**Spec vs seen table.** Three columns: item, SPEC (blue `--spec-on-red`), SEEN (red). Differences get a red callout: "Not in the spec: … Add it to the model?"

**Inputs.** Phase field fill, 1px phase border, 12px radius; label above in 12px secondary text; focus ring in `--blue-focus`.

## 6. Pages

1. **Landing.** Only the wordmark, the tagline and the split pill, centred on `--bg` with the twin glows and faint concentric rings. One small mono eyebrow above ("Robot hardware diagnosis") is optional.
2. **Your robots** (overview, between the landing and Add robot; the landing pill leads here, and Cancel and finish buttons return here): a grid of tiles, one per stored unit (unit name, robot type, component and image counts), plus one dashed Add robot tile (the only way into Add robot; no second button). A scanned robot's tile opens Diagnose. This replaces the old robot-diag home with its Units list and register form.
3. **Add robot** (blue page, steps 01–03; robot type and unit name sit as prominent fields at the top): **01 Robot type** (enter or pick, then scrape the web), **02 Docs & CAD**, **03 Your unit** (unit name, optional tag or serial, what's different about this unit, other units of the same type), spec fields, docs & CAD with web scrape, and a "The robot, on paper" side panel. Ends with the choice: Save the spec (blue) or Show me the real robot (red).
4. **Scan hardware** (red page, steps 04 Capture and 05 Synchronise, "What is real."): photo/video drop zone plus phone QR, captured frames with detections, and a "Spec vs reality" side panel. Ends with the red **Synchronise →** pill.

5. **Diagnose**: "+ New issue" pill; a composer for description, files/logs, photo, video and voice note; a 3D fault-location view with the problem area highlighted; ranked potential causes; a blue "Help Morpheus see it" panel listing the next views to capture, ordered by how much each narrows the cause; an outcome strip at the bottom. `morpheus-diagnose-3d.html` merges Diagnose into the 3D view and is the recommended Diagnose page; `morpheus-diagnose.html` is the earlier non-3D layout, kept for reference.

The other app screens (tree, connections, 3D, history) aren't designed yet. Until they are, apply the rule from section 1: views built from docs lean blue, and views built from photos, logs and faults lean red.

### Robot type vs unit name
The robot **type** (e.g. "SO-101 arm") and the **unit name** (e.g. "bench-left") are separate fields. The user enters and scrapes the type; spec, docs and CAD belong to the type and are shared by every unit of it. Each physical unit then gets its own personal name to tell units of the same type apart; photos, logs, diagnoses and history belong to the unit. In the UI, show the unit name first with the type under it ("bench-left · SO-101 arm").

## 7. Voice

Short, plain and a little dramatic: "What you've been told." / "What is real." / "Synchronise". Explain consequences in plain words under the action. Use the Matrix references lightly; never quote the film.

## 8. Accessibility

- Text contrast at least 4.5:1 against its phase background. The listed text colours pass on their own backgrounds; check before you invent new ones.
- Colour is never the only signal: always label it too (page titles "Add robot" / "Scan hardware", SPEC / SEEN headers).
- Use real `<button>`, `<a href>`, `<label>` + `<input>`; touch targets at least 44px.

## Files
- `morpheus-tokens.css`: the tokens above as CSS custom properties, plus pill classes.
- `morpheus-landing.html`, `morpheus-your-robots.html`, `morpheus-add-robot.html`, `morpheus-scan-hardware.html`, `morpheus-diagnose.html`, `morpheus-diagnose-3d.html` (recommended Diagnose), `morpheus-font-options.html`: standalone exports of the approved v2 boards (they link to each other; fonts load from Google Fonts).
