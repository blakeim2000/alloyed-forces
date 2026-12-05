/* Alloyed Forces — V2 cinematic demo (viewer/flow-v2.js)
 *
 * Story beats (Space / → / Next):
 *   0 intro        prefilled model name, empty tree
 *   1 learn        PDFs, CAD renders and websites pop up and fire into the tree; it grows from the root to 20 modes
 *   2 first look   photos + Alloy telemetry fire at the leaves: crossed off (OK), flagged, or unknown
 *   3 narrow down  asks for only the photos that settle the unknowns
 *   4 photos in    the new photos fire and settle every open leaf
 *   5 result       ranked list of real problems
 *
 * Keys: Space/→ next · A autoplay · R reset.  URL: ?auto=1 autoplays, ?speed=1.3 speeds everything up.
 * All scripted content lives in the DATA section below — edit there.
 */

// =====================================================================================  DATA
const GROUPS = [
  { key: 'servo', label: 'Servos', color: '#38bdf8', modes: ['M-1', 'M-3', 'M-4', 'M-5', 'M-6', 'M-8'] },
  { key: 'elec', label: 'Electronics & bus', color: '#a78bfa', modes: ['E1-2', 'E1-3', 'E2-1', 'E3-1', 'E3-2', 'E4-1', 'E4-2', 'E4-3'] },
  { key: 'print', label: 'Printed parts', color: '#f0883e', modes: ['P-1', 'P-5', 'P-6'] },
  { key: 'fast', label: 'Fasteners', color: '#eab308', modes: ['F1-1', 'F2-1', 'F3-1'] },
];

const TITLES = {
  'M-1': 'Gear train wear / stripping',
  'M-3': 'Magnetic encoder drift',
  'M-4': 'Motor winding overheat',
  'M-5': 'Servo driver IC failure',
  'M-6': 'EEPROM / firmware corruption',
  'M-8': 'Bus connector fatigue at servos',
  'E1-2': 'Driver board A/B jumper wrong',
  'E1-3': 'Camera PCB / connector fault',
  'E2-1': 'Camera USB cable fault',
  'E3-1': 'Power supply sag under load',
  'E3-2': 'Wrong-voltage power supply',
  'E4-1': 'Bus cable cut or unseated',
  'E4-2': 'Bus cable pinched at wrist',
  'E4-3': 'Duplicate servo ID on bus',
  'P-1': 'Layer crack in gripper horn',
  'P-5': 'Brittle print defect in jaw',
  'P-6': 'Camera bracket impact fracture',
  'F1-1': 'Horn screws backing out',
  'F2-1': 'Stripped screws / putty mounts',
  'F3-1': 'Base clamp loosening',
};

const MEDIA = '../data/SO-ARM100/media/';

// Scene 1 — knowledge sources; each one spawns the leaves listed
const SOURCES = [
  {
    kind: 'pdf', tag: 'PDF', title: 'STS3215 Servo Datasheet', sub: 'Feetech · 14 pages', color: '#38bdf8',
    head: 'STS3215 Serial Bus Servo', spec: [['Stall torque', '19.5 kg·cm'], ['Voltage', '6–12.6 V'], ['Max temp', '70 °C'], ['Encoder', '12-bit magnetic']],
    leaves: ['M-1', 'M-3', 'M-4', 'M-5', 'M-6'],
    caption: 'Reading the <em>servo datasheet</em> → 5 ways a servo fails',
  },
  {
    kind: 'cad', tag: 'CAD', title: 'URDF + 14 STL parts', sub: 'Official CAD release', color: '#f0883e',
    img: MEDIA + 'so100_urdf.png', mono: 'so101_new_calib.urdf',
    leaves: ['P-1', 'P-5', 'P-6'],
    caption: 'Parsing the <em>CAD + URDF</em> → which printed parts carry load',
  },
  {
    kind: 'pdf', tag: 'PDF', title: 'Bus Servo Adapter Manual', sub: 'Driver board · 6 pages', color: '#a78bfa',
    head: 'Bus Servo Adapter (A)', spec: [['Input', '6–12 V DC'], ['Mode jumper', 'A / B'], ['Bus', 'Half-duplex TTL'], ['Max IDs', '253']],
    leaves: ['E1-2', 'E3-2', 'E4-3'],
    caption: 'Reading the <em>driver board manual</em> → power + bus setup risks',
  },
  {
    kind: 'web', tag: 'WEB', title: 'Assembly guide', sub: 'Official build docs', color: '#eab308',
    url: 'huggingface.co/docs/lerobot/so101', head: 'SO-101 assembly',
    lines: ['Step 4 — fit horn screws', 'Step 7 — clamp base to table', 'Step 9 — route bus cables'],
    leaves: ['F1-1', 'F2-1', 'F3-1'],
    caption: 'Following the <em>assembly guide</em> → fasteners that work loose',
  },
  {
    kind: 'issues', tag: 'WEB', title: '112 field reports', sub: 'GitHub issues', color: '#a78bfa',
    url: 'github.com/huggingface/lerobot/issues', head: 'Issues · so101',
    lines: ['Wrist camera disconnects mid-task', 'Camera board shorts on bracket', 'Bus cable pinched at wrist roll', 'Servo plug cracked after 2 weeks'],
    leaves: ['E2-1', 'E1-3', 'E4-2', 'M-8'],
    caption: 'Mining <em>112 field reports</em> → failures other owners hit',
  },
  {
    kind: 'web', tag: 'WEB', title: 'Community forum', sub: '340 troubleshooting threads', color: '#a78bfa',
    url: 'forum · #so101-help', head: 'Troubleshooting',
    lines: ['Arm goes limp under load?', 'Servo stops responding after move', 'Which PSU for the follower?'],
    leaves: ['E3-1', 'E4-1'],
    caption: 'Scanning <em>forum threads</em> → power + wiring failures',
  },
];

// Scene 2 — first look: photos + Alloy telemetry
const PHOTOS_SHOWN = ['20261205_132719', '20261205_132723', '20261205_132732', '20261205_132756', '20261205_132808', '20261205_132814', '20261205_135241', '20261205_135531', '20261205_135703'];
const PHOTO_TOTAL = 15;

const ALLOY_ROWS = [
  { mode: 'M-6', label: 'Firmware (6 servos)', value: 'v3.10 · checksum OK', chip: 'Alloy: firmware OK' },
  { mode: 'E4-3', label: 'Bus scan', value: 'IDs 1–6 unique', chip: 'Alloy: IDs unique' },
  { mode: 'M-5', label: 'Driver error flags', value: '0 / 6', chip: 'Alloy: no driver errors' },
  { mode: 'M-3', label: 'Encoder vs command', value: 'Δ 0.2°', live: () => `Δ ${(0.15 + Math.random() * 0.12).toFixed(2)}°`, chip: 'Alloy: encoders track' },
  { mode: 'M-4', label: 'Winding temp (max)', value: '41 °C', live: () => `${(40 + Math.random() * 2).toFixed(1)} °C`, chip: 'Alloy: 41 °C ≪ 70 °C' },
  { mode: 'E3-1', label: 'Bus voltage (min)', value: '12.1 V', live: () => `${(11.95 + Math.random() * 0.2).toFixed(2)} V`, chip: 'Alloy: no brownout' },
  { mode: 'M-1', label: 'Load current profile', value: 'nominal', chip: 'Alloy: no load spikes' },
];

const PHOTO_FINDINGS = [
  { mode: 'E1-2', result: 'ok', photo: '20261205_135241', chip: 'Photo: jumper on B ✓' },
  { mode: 'E2-1', result: 'flag', photo: '20261205_132719', chip: 'USB rubbing slot edge', popup: 'annotated/01_E2-1_20261205_132719.jpg', pop: 'Camera USB runs unclipped and rubs the P5 slot rim' },
  { mode: 'E1-3', result: 'flag', photo: '20261205_135703', chip: 'Bare camera PCB exposed', popup: 'annotated/02_E1-3_20261205_135703.jpg', pop: 'Camera board has no bezel — gold contacts exposed' },
  { mode: 'E4-2', result: 'flag', photo: '20261205_132732', chip: 'Wrist cable clip bypassed', popup: 'annotated/03_E4-2_20261205_132732.jpg', pop: 'Wrist bus cable skips its clip over the roll seam' },
  { mode: 'M-8', result: 'flag', photo: '20261205_132756', chip: 'Sharp unstrained bends', popup: 'annotated/05_M-8_20261205_132756.jpg', pop: 'Servo plug takes a ~90° unstrained bend' },
  { mode: 'P-6', result: 'flag', photo: '20261205_132808', chip: 'Bracket is unbraced', popup: 'annotated/06_P-6_20261205_132808.jpg', pop: 'Camera bracket cantilevers off the wrist, unbraced' },
  { mode: 'F2-1', result: 'flag', photo: '20261205_135531', chip: 'Screws held by putty', popup: 'annotated/09_F2-1_20261205_135531.jpg', pop: 'Camera screws are capped with putty, not nuts' },
];

const UNKNOWNS = [
  { mode: 'P-1', chip: 'Jaw face not visible' },
  { mode: 'P-5', chip: 'Layer lines unclear' },
  { mode: 'F3-1', chip: 'Clamp out of frame' },
  { mode: 'F1-1', chip: 'Horn centres hidden' },
  { mode: 'E3-2', chip: 'PSU not photographed' },
  { mode: 'E4-1', chip: 'Cable below the table' },
];

// Scene 3 — the fewest photos that settle every unknown
const ASKS = [
  {
    shot: 'A2', title: 'Base, rear 3/4', why: 'Show the PSU label and where the cables leave the base.',
    received: 'photos/20261205_135241.jpg',
    results: [
      { mode: 'E3-2', result: 'ok', chip: 'PSU 12 V 5 A ✓' },
      { mode: 'E4-1', result: 'flag', chip: 'Cable dips below table', popup: 'annotated/11_E4-1_20261205_135241.jpg', pop: 'Bus cable hangs below the table edge between clamps' },
    ],
  },
  {
    shot: 'A3', title: 'Base on the table, front 3/4', why: 'How is the base clamped down?',
    received: 'photos/20261205_135712.jpg',
    results: [
      { mode: 'F3-1', result: 'flag', chip: 'Rear-only clamping', popup: 'annotated/08_F3-1_20261205_135712.jpg', pop: 'Front mounting hole empty — only the rear is clamped' },
    ],
  },
  {
    shot: 'C3', title: 'Wrist horn, close-up', why: 'Is the horn centre screw fitted?',
    received: 'photos/20261205_135407.jpg',
    results: [
      { mode: 'F1-1', result: 'flag', chip: 'Centre screw missing', popup: 'annotated/12_F1-1_20261205_135407.jpg', pop: 'Wrist horn has 4 perimeter screws but no centre screw' },
    ],
  },
  {
    shot: 'E1', title: 'Gripper jaw, raking light', why: 'Side light over the jaw and arm wall shows cracks and layer lines.',
    received: 'photos/20261205_135650.jpg',
    results: [
      { mode: 'P-1', result: 'flag', chip: 'Crack line at horn', popup: 'annotated/07_P-1_20261205_135650.jpg', pop: 'Dark radial line runs out from the gripper horn hole' },
      { mode: 'P-5', result: 'ok', chip: 'Uniform 0.2 mm layers' },
    ],
  },
];
const GENERIC_CHECKLIST = 20;

// Final ranking (priority order from the inspection report)
const RANKED = [
  { mode: 'E2-1', ttf: 'now', ttfLabel: '< 0.5 h' },
  { mode: 'E1-3', ttf: 'now', ttfLabel: 'Immediate' },
  { mode: 'E4-2', ttf: 'now', ttfLabel: 'Immediate' },
  { mode: 'M-8', ttf: 'soon', ttfLabel: 'Days' },
  { mode: 'P-6', ttf: 'soon', ttfLabel: 'Days' },
  { mode: 'P-1', ttf: 'soon', ttfLabel: 'Days' },
  { mode: 'F3-1', ttf: 'soon', ttfLabel: 'Days' },
  { mode: 'F2-1', ttf: 'soon', ttfLabel: 'Weeks' },
  { mode: 'E4-1', ttf: 'soon', ttfLabel: 'Weeks' },
  { mode: 'F1-1', ttf: 'later', ttfLabel: 'Weeks' },
];

// =====================================================================================  ENGINE
const $ = id => document.getElementById(id);
const P = new URLSearchParams(location.search);
const SPEED = +(P.get('speed') || 1);
const sleep = ms => new Promise(r => setTimeout(r, ms / SPEED));
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const html = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const frame = fn => document.hidden ? setTimeout(() => fn(performance.now()), 40) : requestAnimationFrame(fn);
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

// ---- stage scaling
function fit() {
  const s = Math.min(innerWidth / 1600, innerHeight / 900);
  const st = $('stage');
  st.style.transform = `scale(${s})`;
  st.style.left = `${(innerWidth - 1600 * s) / 2}px`;
  st.style.top = `${(innerHeight - 900 * s) / 2}px`;
}
addEventListener('resize', fit); fit();

// ---- layout
const LEAF_X = 940, ROW = 31, GAP = 18, TOP = 136, LEAF_H = 26;
const BR_X = 772, ROOT_X = 578;
const leafPos = {}, groupPos = {};
{
  let y = TOP;
  GROUPS.forEach((g, gi) => {
    const ys = [];
    g.modes.forEach(m => { leafPos[m] = { x: LEAF_X, y, cy: y + LEAF_H / 2, group: g }; ys.push(y + LEAF_H / 2); y += ROW; });
    groupPos[g.key] = { x: BR_X, y: (ys[0] + ys[ys.length - 1]) / 2 };
    if (gi < GROUPS.length - 1) y += GAP;
  });
}
const ROOT_Y = (leafPos[GROUPS[0].modes[0]].cy + leafPos[GROUPS.at(-1).modes.at(-1)].cy) / 2;

// ---- state
const st = { leaf: {}, branchOn: {}, rootOn: false, born: 0, ok: 0, flag: 0, ask: 0 };

// ---- tree DOM
const treeNodes = $('tree-nodes'), treeLayer = $('tree-layer'), fxLayer = $('fx-layer'), linkLayer = $('link-layer');
const rootEl = html(`<div class="root abs" style="left:${ROOT_X}px;top:${ROOT_Y}px"><img src="${MEDIA}SO101_Follower.webp" alt=""></div>`);
const rootLbl = html(`<div class="root-lbl abs" style="left:${ROOT_X}px;top:${ROOT_Y + 62}px">SO-101 Follower<small>Lab Arm #1</small></div>`);
treeNodes.append(rootEl, rootLbl);
const branchEl = {};
for (const g of GROUPS) {
  const p = groupPos[g.key];
  branchEl[g.key] = html(`<div class="branch abs" style="left:${p.x}px;top:${p.y}px;border-color:${g.color};color:${g.color}">${g.label}<b>0</b></div>`);
  treeNodes.append(branchEl[g.key]);
}
const leafEl = {};
for (const g of GROUPS) for (const m of g.modes) {
  const p = leafPos[m];
  leafEl[m] = html(`<div class="leaf abs" style="left:${p.x}px;top:${p.y}px"><span class="lid">${m}</span><span class="lt">${TITLES[m]}</span><span class="chip"></span></div>`);
  treeNodes.append(leafEl[m]);
}

function growEdge(d, color, dur = 600, layer = treeLayer, cls = 'edge') {
  const p = svg('path', { d, class: cls, stroke: color });
  layer.appendChild(p);
  const L = p.getTotalLength();
  p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
  p.getBoundingClientRect();
  p.style.transition = `stroke-dashoffset ${dur / SPEED}ms ease-out`;
  p.style.strokeDashoffset = 0;
  return p;
}
const curve = (x1, y1, x2, y2, k = .5) => { const dx = (x2 - x1) * k; return `C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`; };

function fire(d, color, dur = 800) {
  return new Promise(res => {
    const p = svg('path', { d, class: 'beam', stroke: color, style: `color:${color}` });
    const dot = svg('circle', { r: 5.5, class: 'beam-dot', fill: '#fff', style: `color:${color}` });
    fxLayer.append(p, dot);
    const L = p.getTotalLength(), s = Math.min(130, L * .35);
    p.setAttribute('stroke-dasharray', `${s} ${L + s + 20}`);
    const t0 = performance.now(), D = dur / SPEED;
    (function tick(now) {
      const t = Math.min(1, (now - t0) / D), e = ease(t);
      p.setAttribute('stroke-dashoffset', s - e * L);
      const pt = p.getPointAtLength(e * L);
      dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
      if (t < 1) frame(tick);
      else {
        burst(pt.x, pt.y, color);
        p.animate([{ opacity: 1 }, { opacity: 0 }], 250).onfinish = () => p.remove();
        dot.remove();
        res();
      }
    })(t0);
  });
}
function burst(x, y, color) {
  const c = svg('circle', { cx: x, cy: y, r: 4, class: 'burst', stroke: color });
  fxLayer.appendChild(c);
  c.animate([{ r: 4, opacity: 1 }, { r: 26, opacity: 0 }], { duration: 500, easing: 'ease-out' }).onfinish = () => c.remove();
}

// ---- counter
let shown = 0, target = 0, raf = 0;
function setCount(n) {
  target = n;
  clearTimeout(raf);
  const tick = () => {
    if (shown === target) return;
    shown += Math.sign(target - shown);
    $('count').textContent = shown;
    raf = setTimeout(tick, 40);
  };
  tick();
}
function refreshTallies() {
  $('t-ok').textContent = `✓ ${st.ok} ruled out`;
  $('t-flag').textContent = `⚠ ${st.flag} found`;
  $('t-ask').textContent = `? ${st.ask} unknown`;
  setCount(st.born - st.ok);
}

function setLeaf(m, result, chip) {
  const el = leafEl[m];
  const prev = st.leaf[m];
  if (prev) st[prev]--;
  st.leaf[m] = result; st[result]++;
  el.classList.remove('ok', 'flag', 'ask', 'pulse', 'dim');
  el.classList.add(result, 'hit');
  el.querySelector('.chip').textContent = (result === 'ok' ? '✓ ' : result === 'flag' ? '⚠ ' : '? ') + chip;
  setTimeout(() => el.classList.remove('hit'), 450);
  refreshTallies();
}

function caption(s) {
  const c = $('caption');
  c.style.opacity = 0;
  setTimeout(() => { c.innerHTML = s; c.style.opacity = 1; }, 180);
}
function setStep(n) {
  document.querySelectorAll('#steps span').forEach(s => {
    const k = +s.dataset.s;
    s.classList.toggle('on', k === n);
    s.classList.toggle('done', k < n);
  });
}
async function clearLeft() {
  const left = $('left');
  [...left.children].forEach(c => c.classList.add('fade-out'));
  await sleep(450);
  left.innerHTML = '';
}

async function popup(img, text, result, toLeaf) {
  const el = html(`<div class="popup ${result === 'ok' ? 'okp' : ''}" style="left:520px;top:${150}px;transform:scale(.4);opacity:0">
    <img src="${img}" alt=""><div class="pc"><b>${toLeaf}</b>${text}</div></div>`);
  $('popups').appendChild(el);
  await new Promise(r => { const im = el.querySelector('img'); if (im.complete) r(); else { im.onload = im.onerror = r; setTimeout(r, 1200); } });
  el.getBoundingClientRect(); el.style.transform = 'scale(1)'; el.style.opacity = 1;
  await sleep(1500);
  // shrink into the leaf
  const lp = leafPos[toLeaf];
  const dx = lp.x + 40 - (520 + 159), dy = lp.cy - (150 + 230);
  el.style.transform = `translate(${dx}px, ${dy}px) scale(.06)`;
  el.style.opacity = 0;
  await sleep(450);
  setTimeout(() => el.remove(), 400);
}

// =====================================================================================  BEATS
function renderIntro() {
  $('left').innerHTML = `
    <div class="intro pop" style="margin-top:150px">
      <h2>Add a robot</h2>
      <p>No data yet — just tell us what it is.</p>
      <label>Robot model</label><div class="field">SO-101 Follower</div>
      <label>Nickname</label><div class="field">Lab Arm #1</div>
      <button class="btn primary" id="intro-go">Build failure tree →</button>
    </div>`;
  $('intro-go').onclick = () => next();
}

function sourceCard(s, x, y) {
  let inner = '';
  if (s.kind === 'pdf') {
    inner = `<div class="pdfpage"><div class="h">${s.head}</div><div class="ln" style="width:92%"></div><div class="ln" style="width:70%"></div>
      <table>${s.spec.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table></div>`;
  } else if (s.kind === 'cad') {
    inner = `<div class="cadimg"><img src="${s.img}" alt=""><span class="mono">${s.mono}</span></div>`;
  } else if (s.kind === 'issues') {
    inner = `<div class="webwin"><div class="bar"><i></i><i></i><i></i><span class="url">${s.url}</span></div>
      <div class="body"><div class="h">${s.head}</div>${s.lines.map(l => `<div class="issue"><i></i>${l}</div>`).join('')}</div></div>`;
  } else {
    inner = `<div class="webwin"><div class="bar"><i></i><i></i><i></i><span class="url">${s.url}</span></div>
      <div class="body"><div class="h">${s.head}</div>${s.lines.map(l => `<div style="margin:5px 0">• ${l}</div><div class="ln" style="width:${60 + Math.random() * 35}%"></div>`).join('')}</div></div>`;
  }
  const tagCol = s.kind === 'pdf' ? 'background:#dc2626;color:#fff' : s.kind === 'cad' ? 'background:#f0883e;color:#000' : 'background:#2563eb;color:#fff';
  return html(`<div class="src pop" style="left:${x}px;top:${y}px;--scan:${s.color}66">
    <span class="ok-tick">✓</span><span class="tag" style="${tagCol}">${s.tag}</span>${inner}
    <div class="cap"><b>${s.title}</b><span>${s.sub}</span></div></div>`);
}

async function beatLearn() {
  setStep(1);
  await clearLeft();
  $('count-sub').textContent = 'found so far';
  caption('Pulling everything known about this robot…');
  const slots = [[0, 0], [238, 0], [0, 236], [238, 236], [0, 472], [238, 472]];
  for (let i = 0; i < SOURCES.length; i++) {
    const s = SOURCES[i];
    const [ox, oy] = slots[i];
    const card = sourceCard(s, ox, oy);
    $('left').appendChild(card);
    caption(s.caption);
    await sleep(500);
    card.classList.add('scan');
    const sx = 32 + ox + 222, sy = 112 + oy + 111;
    const fires = s.leaves.map((m, k) => (async () => {
      await sleep(k * 200);
      const lp = leafPos[m], g = lp.group, gp = groupPos[g.key];
      const d = `M ${sx} ${sy} ${curve(sx, sy, ROOT_X, ROOT_Y, .45)} ${curve(ROOT_X, ROOT_Y, gp.x, gp.y)} ${curve(gp.x, gp.y, LEAF_X, lp.cy)}`;
      const DUR = 1050;
      fire(d, s.color, DUR);
      // root lights up as the first beam reaches it
      await sleep(DUR * .33);
      if (!st.rootOn) {
        st.rootOn = true;
        rootEl.classList.add('on'); rootLbl.classList.add('on');
      }
      rootEl.classList.remove('ping'); void rootEl.offsetWidth; rootEl.classList.add('ping');
      if (!st.branchOn[g.key]) {
        st.branchOn[g.key] = 0;
        growEdge(`M ${ROOT_X} ${ROOT_Y} ${curve(ROOT_X, ROOT_Y, gp.x, gp.y)}`, g.color, 380);
      }
      await sleep(DUR * .3);
      branchEl[g.key].classList.add('on');
      growEdge(`M ${gp.x} ${gp.y} ${curve(gp.x, gp.y, LEAF_X, lp.cy)}`, g.color, 330);
      await sleep(DUR * .37);
      leafEl[m].classList.add('on');
      st.branchOn[g.key]++;
      branchEl[g.key].querySelector('b').textContent = st.branchOn[g.key];
      st.born++;
      setCount(st.born);
    })());
    await Promise.all(fires);
    card.classList.remove('scan');
    card.classList.add('used');
    await sleep(250);
  }
  $('count-sub').textContent = 'before anyone has looked at the robot';
  caption(`<em>${st.born} ways</em> this robot can fail — before we've seen it.`);
}

async function beatFirstLook() {
  setStep(2);
  // collapse sources to chips
  await clearLeft();
  $('tallies').style.display = '';
  $('count-sub').textContent = `of ${st.born} still possible`;
  refreshTallies();
  const left = $('left');
  left.innerHTML = `
    <div class="phead pop">📷 First walk-around · ${PHOTO_TOTAL} photos</div>
    <div class="thumbs" id="thumbs"></div>
    <div class="alloy pop" id="alloy" style="animation-delay:.3s">
      <div class="phead" style="margin-bottom:6px"><i class="live"></i>Alloy API · live telemetry</div>
      ${ALLOY_ROWS.map((r, i) => `<div class="arow" id="arow-${i}"><span>${r.label}</span><b>${r.value}</b></div>`).join('')}
    </div>`;
  caption('Snap a few phone photos. <em>Alloy</em> streams live telemetry.');
  const thumbs = $('thumbs');
  for (let i = 0; i < PHOTOS_SHOWN.length; i++) {
    const last = i === PHOTOS_SHOWN.length - 1;
    thumbs.appendChild(html(`<div class="thumb pop" id="th-${PHOTOS_SHOWN[i]}"><img src="photos/${PHOTOS_SHOWN[i]}.jpg" alt="">${last ? `<div class="more">+${PHOTO_TOTAL - PHOTOS_SHOWN.length + 1}</div>` : ''}</div>`));
    await sleep(90);
  }
  // live ticking values
  const liveTimer = setInterval(() => ALLOY_ROWS.forEach((r, i) => { if (r.live) $(`arow-${i}`).querySelector('b').textContent = r.live(); }), 700);
  await sleep(900);

  // --- Alloy telemetry rules modes out
  caption('Telemetry <em>rules out</em> anything the numbers say is healthy.');
  for (let i = 0; i < ALLOY_ROWS.length; i++) {
    const r = ALLOY_ROWS[i], row = $(`arow-${i}`);
    row.classList.add('hot');
    const sy = 112 + row.offsetTop + 16.5, sx = 32 + 460;
    const lp = leafPos[r.mode];
    await fire(`M ${sx} ${sy} ${curve(sx, sy, LEAF_X, lp.cy, .55)}`, '#22d3ee', 620);
    setLeaf(r.mode, 'ok', r.chip);
    row.classList.remove('hot'); row.classList.add('done');
    await sleep(140);
  }
  clearInterval(liveTimer);

  // --- photos: confirm / clear
  caption('Vision checks every photo against every hypothesis.');
  await sleep(500);
  for (const f of PHOTO_FINDINGS) {
    const th = $(`th-${f.photo}`) || thumbs.lastElementChild;
    th.classList.add('hot');
    const sx = 32 + th.offsetLeft + 73, sy = 112 + th.offsetTop + 48;
    const lp = leafPos[f.mode];
    if (f.result === 'flag') caption(`Found it: <em>${TITLES[f.mode].toLowerCase()}</em>.`);
    await fire(`M ${sx} ${sy} ${curve(sx, sy, LEAF_X, lp.cy, .55)}`, f.result === 'ok' ? '#10b981' : '#ef4444', 700);
    if (f.popup) {
      const p = popup(f.popup, f.pop, f.result, f.mode);
      await sleep(1700);
      setLeaf(f.mode, f.result, f.chip);
      await p;
    } else {
      setLeaf(f.mode, f.result, f.chip);
      await sleep(250);
    }
    th.classList.remove('hot');
  }

  // --- what the photos can't show
  caption('Some things just aren\'t visible yet…');
  const gx = 32 + 230, gy = 112 + 190;
  await Promise.all(UNKNOWNS.map(async (u, k) => {
    await sleep(k * 160);
    const lp = leafPos[u.mode];
    await fire(`M ${gx} ${gy} ${curve(gx, gy, LEAF_X, lp.cy, .55)}`, '#f59e0b', 750);
    setLeaf(u.mode, 'ask', u.chip);
  }));
  await sleep(300);
  caption(`<em>${st.ok} ruled out</em>, ${st.flag} confirmed, ${st.ask} still unknown.`);
}

async function beatNarrow() {
  setStep(3);
  await clearLeft();
  $('tree-layer').classList.add('dim');
  $('tree-nodes').classList.add('dim');
  for (const m in st.leaf) {
    if (st.leaf[m] === 'ask') leafEl[m].classList.add('pulse');
    else leafEl[m].classList.add('dim');
  }
  const nPhotos = ASKS.length;
  const left = $('left');
  left.innerHTML = `
    <div class="pop"><div class="ask-head">Take <em>${nPhotos} more photos</em><br>to settle the last ${st.ask}.</div>
    <div class="ask-sub">Planned from the 3D twin — only the angles that answer an open question.</div></div>`;
  caption(`Instead of a ${GENERIC_CHECKLIST}-shot checklist, it asks for <em>just ${nPhotos}</em>.`);
  await sleep(500);
  ASKS.forEach((a, i) => {
    const y = 96 + i * 146;
    a._y = y;
    const card = html(`<div class="askc pop" id="ask-${i}" style="top:${y}px;animation-delay:${i * .18}s">
      <div class="ph"><img src="shots/${a.shot}.jpg" alt=""><img class="rx" src="${a.received}" alt=""><span class="badge">TO TAKE</span></div>
      <div><div class="n">PHOTO ${i + 1} · ${a.shot}</div><div class="t">${a.title}</div><div class="w">${a.why}</div>
      <div class="settles">${a.results.map(r => `<span>${r.mode}</span>`).join('')}</div></div></div>`);
    left.appendChild(card);
  });
  left.appendChild(html(`<div class="compare pop" style="animation-delay:.9s"><s>${GENERIC_CHECKLIST}-photo generic checklist</s> → <b>${nPhotos} targeted photos · ~2 min</b></div>`));
  await sleep(900);
  for (const a of ASKS) {
    for (const r of a.results) {
      const sx = 492, sy = 112 + a._y + 68, lp = leafPos[r.mode];
      r._link = growEdge(`M ${sx} ${sy} ${curve(sx, sy, LEAF_X, lp.cy, .55)}`, '#f59e0b', 500, linkLayer, 'link');
      r._link.style.strokeDasharray = ''; // keep marching dashes once grown
      await sleep(120);
    }
  }
}

async function beatPhotosIn() {
  caption('📱 New photos arrive…');
  for (let i = 0; i < ASKS.length; i++) {
    const a = ASKS[i], card = $(`ask-${i}`);
    card.classList.add('got');
    card.querySelector('.badge').textContent = '✓ RECEIVED';
    await sleep(450);
    for (const r of a.results) {
      const sx = 492, sy = 112 + a._y + 68, lp = leafPos[r.mode];
      r._link?.remove();
      if (r.result === 'flag') caption(`Found it: <em>${TITLES[r.mode].toLowerCase()}</em>.`);
      else caption(`Cleared: <em>${TITLES[r.mode].toLowerCase()}</em>.`);
      await fire(`M ${sx} ${sy} ${curve(sx, sy, LEAF_X, lp.cy, .55)}`, r.result === 'ok' ? '#10b981' : '#ef4444', 650);
      if (r.popup) {
        const p = popup(r.popup, r.pop, r.result, r.mode);
        await sleep(1700);
        setLeaf(r.mode, r.result, r.chip);
        await p;
      } else {
        setLeaf(r.mode, r.result, r.chip);
        await sleep(300);
      }
    }
  }
  caption(`Every open question settled — <em>0 unknowns</em>.`);
}

async function beatResult() {
  setStep(4);
  await clearLeft();
  $('tree-layer').classList.remove('dim');
  $('tree-nodes').classList.remove('dim');
  for (const m in leafEl) leafEl[m].classList.remove('dim', 'pulse');
  RANKED.forEach((r, i) => {
    const el = leafEl[r.mode];
    if (!el.querySelector('.rank')) el.insertBefore(html(`<span class="rank">#${i + 1}</span>`), el.firstChild);
  });
  const total = Object.keys(leafEl).length;
  $('count-main').textContent = 'real problems to fix';
  $('count-sub').textContent = `down from ${total} possible`;
  const left = $('left');
  left.innerHTML = `
    <div class="pop"><div class="res-head">${total} possible → <span class="r">${st.flag} real problems</span></div>
    <div class="res-sub"><span class="tally ok">✓ ${st.ok} ruled out</span><span class="tally flag">⚠ ${st.flag} to fix</span><span class="tally ask">? ${st.ask} unknown</span></div></div>
    <div id="rlist"></div>`;
  caption(`From <em>${total} possibilities</em> to a ranked fix list — with photo proof for each.`);
  for (let i = 0; i < RANKED.length; i++) {
    const r = RANKED[i];
    $('rlist').appendChild(html(`<div class="rrow pop"><span class="rk">#${i + 1}</span>
      <span class="rt"><small>${r.mode}</small>${TITLES[r.mode]}</span><span class="ttf ${r.ttf}">${r.ttfLabel}</span></div>`));
    await sleep(110);
  }
}

// =====================================================================================  CONTROLLER
const BEATS = [
  { run: beatLearn, label: 'First look ▸' },
  { run: beatFirstLook, label: 'Narrow down ▸' },
  { run: beatNarrow, label: 'Photos in ▸' },
  { run: beatPhotosIn, label: 'Result ▸' },
  { run: beatResult, label: 'Restart ↺' },
];
let beat = -1, busy = false, auto = P.has('auto');

async function next() {
  if (busy) return;
  if (beat === BEATS.length - 1) return location.reload();
  busy = true;
  const btn = $('btn-next');
  btn.classList.remove('ready'); btn.disabled = true; btn.textContent = '…';
  beat++;
  await BEATS[beat].run();
  busy = false;
  btn.disabled = false; btn.textContent = BEATS[beat].label; btn.classList.add('ready');
  if (auto && beat < BEATS.length - 1) { await sleep(2600); if (auto && !busy) next(); }
}

$('btn-next').onclick = () => next();
$('btn-reset').onclick = () => location.reload();
function toggleAuto() {
  auto = !auto;
  $('btn-auto').classList.toggle('on', auto);
  $('btn-auto').textContent = auto ? '⏸ Autoplay' : '▶ Autoplay';
  if (auto && !busy) next();
}
$('btn-auto').onclick = toggleAuto;
addEventListener('keydown', e => {
  if (e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); next(); }
  else if (e.key === 'r' || e.key === 'R') location.reload();
  else if (e.key === 'a' || e.key === 'A') toggleAuto();
});

// preload every image used later so nothing pops in late on camera
[...SOURCES.filter(s => s.img).map(s => s.img), ...PHOTOS_SHOWN.map(p => `photos/${p}.jpg`),
 ...PHOTO_FINDINGS.filter(f => f.popup).map(f => f.popup),
 ...ASKS.flatMap(a => [`shots/${a.shot}.jpg`, a.received, ...a.results.filter(r => r.popup).map(r => r.popup)])]
  .forEach(src => { const i = new Image(); i.src = src; });

renderIntro();
if (auto) { $('btn-auto').classList.add('on'); $('btn-auto').textContent = '⏸ Autoplay'; setTimeout(next, 1200); }
