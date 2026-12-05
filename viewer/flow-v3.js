/* Alloyed Forces — V3 demo layer over flow.js (viewer/flow-v3.js)
 *
 * Starts empty and shows the system *working*:
 *   1. Onboarding   — each ingestion stage animates in the stage viewer: CAD renders, datasheets,
 *                     the 3D twin, then the circular failure map growing node by node
 *   2. Real-Sync    — photos stream in, missing-angle tiles pop in, then it swipes to the 3D CAD
 *                     and adds each traced cable / part one at a time (side list follows along)
 *   3. Failure Map  — tree lights up; clicking a node makes its parts flash in 3D
 *   4. Diagnose     — Alloy stage: connect → stream → cross-check → rank; tiles pop into the
 *                     Active tab while the 3D heatmap lights up issue by issue
 *   5. Forecast     — predictive-maintenance timeline (hours of use) + design feedback
 *   6. Debug        — symptom prefilled; builds a real MCAP file and sends it to Alloy
 *   7. Fleet
 * Skipping ahead never breaks: missing prerequisites fill in instantly.
 */

const sleep = ms => new Promise(r => setTimeout(r, ms));
const demo = { stash: null, ready: null, onboarded: false, synced: false, syncing: false, photosAdded: false, revealed: false, diagAnimated: false, forecastShown: false };
const MEDIA = '../data/SO-ARM100/media/';
const ALLOY_LOGO = `<span class="alloy-logo"><img src="assets/alloy-logo.png" alt="Alloy" onerror="this.parentNode.classList.add('fallback');this.remove()"></span>`;

// ---------- empty starting state ----------
state.fleet = [];
state.activeBotId = null;
state.photos = [];
state.report = null;
state.shotlist = null;
state.runHistory = [];
state.photoAnn = new Map();

// =====================================================================  DATA (scripted text)
const STL_FILES = [
  ['Base_SO101.stl', 'P1'], ['Base_motor_holder_SO101.stl', 'P2'], ['Motor_holder_SO101_Base.stl', 'P3'],
  ['Rotation_Pitch_SO101.stl', 'P4'], ['Upper_arm_SO101.stl', 'P5'], ['Under_arm_SO101.stl', 'P6'],
  ['Motor_holder_SO101_Wrist.stl', 'P7'], ['Wrist_Roll_Pitch_SO101.stl', 'P8'], ['Wrist_Roll_Follower_SO101.stl', 'P9'],
  ['Moving_Jaw_SO101.stl', 'P10'], ['WaveShare_Mounting_Plate_SO101.stl', 'P11'], ['sts3215_03a_v1.stl', 'M1–M6'],
];
const CAD_RENDERS = [
  ['so100_urdf.png', 'URDF kinematic tree'], ['SO101_Follower.webp', 'Follower assembly'], ['SO101_Leader.webp', 'Leader assembly'],
  ['Wrist_Cam_Mount_32x32_UVC_module_1.jpg', 'Wrist camera mount'], ['d435_mount_render.png', 'Depth-cam mount'], ['UVC_cam_mount_so101.jpg', 'UVC mount'],
];
const DATASHEETS = [
  { title: 'STS3215 Servo', sub: 'Feetech · datasheet', rows: [['Stall torque', '19.5 kg·cm'], ['Voltage', '6–12.6 V'], ['Max temp', '70 °C'], ['Encoder', '12-bit magnetic'], ['Bus', 'TTL half-duplex']] },
  { title: 'Bus Servo Adapter (A)', sub: 'Waveshare · manual', rows: [['Input', '6–12 V DC'], ['Mode jumper', 'A / B'], ['Host link', 'USB-C'], ['Servo IDs', 'up to 253']] },
  { title: 'Parts catalog', sub: 'SO-101 BOM · P1–P14', rows: [['P1', 'Base'], ['P3', 'Shoulder holder'], ['P5', 'Upper arm'], ['P6', 'Forearm'], ['P9', 'Wrist / gripper'], ['P10', 'Moving jaw']] },
];
const DATASHEET_LOG = ['0x38  Present_Position', '0x3A  Present_Speed', '0x3C  Present_Load', '0x3E  Present_Voltage', '0x3F  Present_Temperature', '0x45  Present_Current', 'limit  Max_Temperature 70 °C', 'limit  Min_Voltage 6.0 V'];
const JOINT_LOG = ['shoulder_pan   ±110°', 'shoulder_lift  −100° … +100°', 'elbow_flex     −97° … +97°', 'wrist_flex     ±95°', 'wrist_roll     ±157°', 'gripper        −10° … +100°'];
const SOURCE_FOR = { servo: 'STS3215 datasheet', printed: 'CAD + print settings', electronics: 'adapter manual', fastener: 'assembly guide', compound: 'cross-joint analysis' };

const CONSEQUENCE = {
  1: 'Wrist camera drops out mid-task', 2: 'Camera board shorts on its bracket', 3: 'Wrist bus cable chafes → wrist + gripper go limp',
  4: 'Power / USB plug torn off the driver board', 5: 'Servo plug fatigues → a joint goes limp', 6: 'First bump snaps the camera bracket',
  7: 'Gripper horn cracks through', 8: 'Base lifts on fast reaches', 9: 'Camera screws loosen → calibration drifts',
  11: 'Bus cable snag → whole arm drops out', 12: 'Horn screws back out → sag + backlash', 13: 'Gripper stalls on hard stop → overheats',
  14: 'Horn coupling loosens → position slop', 17: 'Brackets creep under heat', 19: 'Brittle jaw print fractures',
};
const MAINT_ACTION = {
  1: 'Clip camera USB to the bracket; pull it out of the P5 slot', 2: 'Strain-relieve the camera USB junction; Kapton the PCB window',
  3: 'Seat the wrist bus cable in its P9 clip', 4: 'Anchor USB-C + power cords to the table', 5: 'Add strain relief within 15 mm of the M6/M5/M2 plugs',
  6: 'Print a bezel / hood for the camera board', 7: 'Inspect the P10 horn under a loupe; reprint if cracked', 8: 'Add a front clamp through the base flange',
  9: 'Swap camera putty for M2 nuts', 11: 'Restrain the board→M1 loop above the table edge', 12: 'Torch-check horn centre screws (M2 first)',
  13: 'Add TPU pads to the jaws; check gripper limits', 14: 'Wiggle test + witness marks on every horn', 17: 'IR spot-check brackets after long holds',
  19: 'Ruler macro of jaw layer lines',
};
const DESIGN_FEEDBACK = [
  { fix: 'Molded cable clip + strain relief at the wrist camera', why: 'The camera USB and servo plugs fail at unsupported bends.', modes: ['E2-1', 'E1-3', 'M-8'] },
  { fix: 'Enclosed camera mount with a front bezel', why: 'Bare camera PCB on an unbraced bracket — one bump away from damage.', modes: ['P-6', 'E1-3'] },
  { fix: 'Routed cable channel through the wrist roll', why: 'Exposed loops get pinched at the wrist and snag below the table.', modes: ['E4-2', 'E4-1'] },
  { fix: 'Front clamp points in the default base mount', why: 'Rear-only clamping lets the base lift on fast reaches.', modes: ['F3-1'] },
  { fix: 'Captive nuts instead of putty for camera screws', why: 'Putty-held screws loosen under vibration.', modes: ['F2-1'] },
  { fix: 'Print jaw + horn flat, thicker horn web', why: 'Crack line starts at the horn hole; layer direction is weak.', modes: ['P-1', 'P-5'] },
];
const ALLOY_STATS = ['Connecting…', 'Streaming · 6 servos · 1.2 k samples/s', 'Cross-checking 30 hypotheses', 'Ranking'];

// =====================================================================  helpers
const PIPE_STAGES = ['1. CAD & URDF', '2. Datasheets', '3. 3D Environment', '4. Failure Map'];
const pipeCards = [...document.querySelectorAll('#ingestion-pipe .pipe-card')];
const pipeDoneSub = pipeCards.map(c => c.querySelector('.sub').innerHTML);

function svLog(text, cls = '') {
  const log = $('sv-log');
  log.insertAdjacentHTML('beforeend', `<div class="${cls}">${text}</div>`);
  while (log.children.length > 18) log.firstElementChild.remove();
}
function svStage(title, sub) {
  $('sv-title').textContent = title;
  $('sv-sub').textContent = sub;
  $('sv-dot').className = 'sv-dot on';
  $('sv-count').textContent = '';
}
const svVis = h => { $('sv-vis').innerHTML = h; };

async function waitFrameReady(id, timeout = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try {
      const w = $(id)?.contentWindow?.so101Failures;
      if (w && w.report && w.partMeshes?.size) return true;
    } catch { }
    await sleep(150);
  }
  return false;
}
function sendNow(id, msg) { try { $(id)?.contentWindow?.postMessage(msg, '*'); } catch { } }

// Failure-map clicks make the parts flash, everywhere else a calm pulse
const _postToFrame = postToFrame;
postToFrame = function (id, msg) {
  if (id === 'iframe-fm-3d' && msg.type === 'focusModeId') msg = { ...msg, flash: true };
  else if (!('flash' in msg)) msg = { ...msg, flash: false };
  _postToFrame(id, msg);
};

function resetPipe() {
  pipeCards.forEach((c, i) => {
    c.className = 'pipe-card';
    c.querySelector('.p-st').textContent = `○ ${PIPE_STAGES[i]}`;
    c.querySelector('.sub').innerHTML = '<span style="color:var(--muted)">Waiting</span>';
  });
  $('pipe-bot-label').textContent = '—';
  $('pipe-overall').textContent = 'Not started';
  $('pipe-overall').className = 'badge b-inconclusive';
}

// =====================================================================  data
async function loadStash() {
  const j = url => fetch(url, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [photos, rep, pAnn, shots, ann, treeHtml, run1, run2] = await Promise.all([
    fetch('/api/photos').then(r => r.ok ? r.json() : []).catch(() => []),
    j('inspection_report.json'), j('photo_annotations.json'), j('shotlist.json'), j('annotations.json'),
    fetch('../docs/failure_tree.html', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => ''),
    j('../reports/20261205-030520/report.json'), j('../reports/20261205-032405/report.json'),
  ]);
  demo.stash = { photos: photos || [], rep, pAnn, shots, ann, run1, run2 };
  if (treeHtml) {
    for (const [cname, cat] of [['MOTOR_MODES', 'servo'], ['PRINT_MODES', 'printed'], ['ELEC_MODES', 'electronics'], ['FASTENER_MODES', 'fastener']]) {
      for (const m of parseJsConst(treeHtml, cname)) state.treeModes.push({ id: m[0], title: m[1], mechanism: m[2], detections: m[3] || [], category: cat });
    }
    state.treeCompounds = parseJsConst(treeHtml, 'COMPOUND');
  }
  const pre = [...demo.stash.photos.map(f => `photos/${encodeURIComponent(f)}`), ...CAD_RENDERS.map(r => MEDIA + r[0])];
  for (const src of pre) { const im = new Image(); im.src = src; }
}

// =====================================================================  wrappers around flow.js
const _renderBotTiles = renderBotTiles;
renderBotTiles = function () {
  _renderBotTiles();
  if (!state.fleet.length) $('bot-tiles').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><b>No robots onboarded yet</b>Enter a model and nickname above, then ingest from CAD / datasheets / docs.</div>`;
  else $('bot-tiles').querySelector('.bot-tile')?.classList.add('pop-in');
};
const _selectBot = selectBot;
selectBot = function (id) {
  _selectBot(id);
  $('nav-bot-img').style.visibility = 'visible';
  if (state.fleet.find(x => x.id === id)?.status === 'ingesting') $('nav-bot-meta').textContent = 'Ingesting…';
};
const _renderFleetReports = renderFleetReports;
renderFleetReports = function () {
  _renderFleetReports();
  if (!state.fleet.length) $('fleet-cards').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><b>No robots in the fleet</b>Onboard a robot in step 1.</div>`;
  if (!state.runHistory.length) $('history-body').innerHTML = `<tr><td colspan="6" style="color:var(--muted);text-align:center;padding:16px">No inspection runs yet — run Real-Sync in step 2.</td></tr>`;
};

// =====================================================================  STEP 1 — stage animations
async function stageCad(fast) {
  svStage('CAD & URDF', 'Pulling official URDF, STL meshes and renders');
  svVis(`<div class="sv-grid" id="sv-renders"></div>`);
  svLog('→ fetch github: SO-ARM100 / STL / SO101', 'hl');
  for (let i = 0; i < Math.max(CAD_RENDERS.length, STL_FILES.length); i++) {
    if (CAD_RENDERS[i]) {
      $('sv-renders').insertAdjacentHTML('beforeend', `<div class="sv-render pop-in"><img src="${MEDIA}${CAD_RENDERS[i][0]}" alt=""><span>${CAD_RENDERS[i][1]}</span></div>`);
    }
    if (STL_FILES[i]) svLog(`✓ ${STL_FILES[i][0]}  <span class="dim">${STL_FILES[i][1]}</span>`, 'ok');
    $('sv-count').textContent = `${Math.min(i + 1, STL_FILES.length)} meshes`;
    await sleep(fast ? 0 : 230);
  }
  svLog('✓ so101_new_calib_camera.urdf · 6 joints', 'ok');
}

async function stageDatasheets(fast) {
  svStage('Datasheets', 'Actuator specs, telemetry registers and parts catalog');
  svVis(`<div class="sv-docs" id="sv-docs"></div>`);
  for (let d = 0; d < DATASHEETS.length; d++) {
    const ds = DATASHEETS[d];
    $('sv-docs').insertAdjacentHTML('beforeend', `<div class="sv-doc pop-in scan" id="svd-${d}"><span class="dtag">PDF</span><h4>${esc(ds.title)}</h4><div class="dsub">${esc(ds.sub)}</div>
      <div class="ln" style="width:90%"></div><div class="ln" style="width:65%"></div><table id="svt-${d}"></table></div>`);
    for (const [a, b] of ds.rows) {
      $(`svt-${d}`).insertAdjacentHTML('beforeend', `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`);
      const line = DATASHEET_LOG.shift();
      if (line) svLog(`reg ${esc(line)}`, d ? '' : 'ok');
      await sleep(fast ? 0 : 140);
    }
    $(`svd-${d}`).classList.remove('scan');
    $('sv-count').textContent = `${d + 1}/3 documents`;
  }
  svLog('✓ 14 printed parts · 6 servos · 1 driver board', 'ok');
}

async function stageTwin(fast) {
  svStage('3D Environment', 'Interactive twin, pose sliders and camera viewpoints');
  svVis(`<div class="sv-twin"><iframe id="sv-twin-frame" src="failures.html?canvas=1&cad=1" title="3D twin"></iframe></div><div class="sv-chips" id="sv-chips"></div>`);
  svLog('→ building twin from URDF', 'hl');
  const chips = ['6 joints rigged', 'Pose sliders', '4 camera viewpoints', 'Pick-to-inspect'];
  for (let i = 0; i < JOINT_LOG.length; i++) {
    svLog(`joint ${esc(JOINT_LOG[i])}`);
    if (chips[i]) $('sv-chips').insertAdjacentHTML('beforeend', `<span>✓ ${chips[i]}</span>`);
    await sleep(fast ? 0 : 380);
  }
  if (!fast) await waitFrameReady('sv-twin-frame', 3000);
  svLog('✓ twin ready · annotations.json', 'ok');
}

function miniRadial() {
  const W = 640, H = 310, cx = 320, cy = 155, rC = 62, rL = 128;
  const branches = [
    { key: 'servo', label: 'Servos', color: '#38bdf8' }, { key: 'printed', label: 'Printed', color: '#f0883e' },
    { key: 'electronics', label: 'Elec', color: '#60a5fa' }, { key: 'fastener', label: 'Fasteners', color: '#eab308' },
    { key: 'compound', label: 'Compound', color: '#a855f7' },
  ].map(b => ({ ...b, items: b.key === 'compound' ? state.treeCompounds.map(c => ({ id: c.id, title: c.title })) : state.treeModes.filter(m => m.category === b.key) }));
  const total = branches.reduce((n, b) => n + b.items.length, 0) || 1;
  const gap = 0.1, usable = Math.PI * 2 - gap * branches.length;
  let cursor = -Math.PI / 2, edges = '', nodes = '';
  const order = [];
  for (const br of branches) {
    const span = usable * (br.items.length / total), mid = cursor + span / 2;
    const bx = cx + Math.cos(mid) * rC, by = cy + Math.sin(mid) * rC;
    edges += `<line class="mr-edge" id="mre-${br.key}" x1="${cx}" y1="${cy}" x2="${bx}" y2="${by}" stroke="${br.color}" stroke-opacity=".5" stroke-width="2" stroke-dasharray="${rC}" stroke-dashoffset="${rC}"/>`;
    nodes += `<g class="mr-node" id="mrb-${br.key}"><circle cx="${bx}" cy="${by}" r="17" fill="#161b22" stroke="${br.color}" stroke-width="2"/><text x="${bx}" y="${by + 3}" text-anchor="middle" fill="#e6edf3" font-size="8" font-weight="700">${br.label}</text></g>`;
    br.items.forEach((it, i) => {
      const a = cursor + span * (i + .5) / br.items.length;
      const lx = cx + Math.cos(a) * rL, ly = cy + Math.sin(a) * rL;
      const len = Math.hypot(lx - bx, ly - by) + 4;
      const left = Math.cos(a) < -0.05, deg = a * 180 / Math.PI, rot = left ? deg + 180 : deg;
      const tx = cx + Math.cos(a) * (rL + 11), ty = cy + Math.sin(a) * (rL + 11);
      const key = `${br.key}-${i}`;
      edges += `<line class="mr-edge" id="mre-${key}" x1="${bx}" y1="${by}" x2="${lx}" y2="${ly}" stroke="${br.color}" stroke-opacity=".45" stroke-width="1.2" stroke-dasharray="${len}" stroke-dashoffset="${len}"/>`;
      nodes += `<g class="mr-node" id="mrn-${key}"><circle cx="${lx}" cy="${ly}" r="5.5" fill="${br.color}" stroke="#0e1116" stroke-width="1.2"/>
        <text x="${tx}" y="${ty}" transform="rotate(${rot} ${tx} ${ty})" dominant-baseline="central" text-anchor="${left ? 'end' : 'start'}" fill="#cbd5e1" font-size="8">${esc(it.id)}</text></g>`;
      order.push({ key, branch: br.key, it });
    });
    cursor += span + gap;
  }
  nodes += `<g class="mr-node on"><circle cx="${cx}" cy="${cy}" r="27" fill="#161b22" stroke="#f0883e" stroke-width="2.2"/><text x="${cx}" y="${cy - 1}" text-anchor="middle" fill="#fff" font-size="9.5" font-weight="700">SO-101</text><text x="${cx}" y="${cy + 10}" text-anchor="middle" fill="#8b949e" font-size="7.5" id="mr-n">0 modes</text></g>`;
  svVis(`<svg class="sv-radial" viewBox="0 0 ${W} ${H}">${edges}${nodes}</svg>`);
  return order;
}

async function stageFailureMap(fast) {
  svStage('Failure Map', 'Part → joint → compound failure tree, with how to detect each');
  await demo.ready;
  const order = miniRadial();
  const seen = new Set();
  let n = 0;
  for (const o of order) {
    if (!seen.has(o.branch)) {
      seen.add(o.branch);
      $(`mre-${o.branch}`).style.strokeDashoffset = 0;
      $(`mrb-${o.branch}`).classList.add('on');
      if (!fast) await sleep(120);
    }
    $(`mre-${o.key}`).style.strokeDashoffset = 0;
    $(`mrn-${o.key}`).classList.add('on');
    n++;
    $('mr-n').textContent = `${n} modes`;
    $('sv-count').textContent = `${n} identified`;
    svLog(`<span class="hl">${esc(o.it.id)}</span> ${esc((o.it.title || '').split('(')[0].trim())} <span class="dim">← ${SOURCE_FOR[o.branch]}</span>`);
    if (!fast) await sleep(95);
  }
  svLog(`✓ ${state.treeModes.length} modes · ${state.treeCompounds.length} compound chains`, 'ok');
}

const STAGE_ANIMS = [stageCad, stageDatasheets, stageTwin, stageFailureMap];

async function onboard({ instant = false } = {}) {
  const btn = $('ob-start');
  if (btn.disabled) return;
  const model = $('ob-model').value.trim() || 'SO-101 Follower';
  const nick = $('ob-nick').value.trim() || `${model} #${state.fleet.length + 1}`;
  const id = nick.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const img = model.toLowerCase().includes('leader') ? MEDIA + 'SO101_Leader.webp' : MEDIA + 'SO101_Follower.webp';
  let bot = state.fleet.find(b => b.id === id);
  if (!bot) {
    bot = { id, name: nick, model, img, photos: 0, status: 'ingesting', counts: { confirmed: 0, suspected: 0, inconclusive: 0, cleared: 0 }, timeline: [{ label: 'CAD Ready', conf: 0, susp: 0 }], topPriority: 'Awaiting Real-Sync photos' };
    state.fleet.unshift(bot);
  }
  selectBot(id);
  btn.disabled = true;
  resetPipe();
  $('pipe-bot-label').textContent = nick;
  $('pipe-overall').textContent = 'Ingesting…';
  $('pipe-overall').className = 'badge b-suspected';
  $('sv-log').innerHTML = '';
  if (!instant) document.querySelector('.stage-view').scrollIntoView({ behavior: 'smooth', block: 'center' });
  for (let i = 0; i < pipeCards.length; i++) {
    const c = pipeCards[i];
    c.className = 'pipe-card running';
    c.querySelector('.p-st').innerHTML = `⟳ ${esc(PIPE_STAGES[i])}…`;
    c.querySelector('.sub').innerHTML = '<span style="color:var(--accent)">Working…</span>';
    await STAGE_ANIMS[i](instant);
    c.className = 'pipe-card done';
    c.querySelector('.p-st').textContent = `✓ ${PIPE_STAGES[i]}`;
    c.querySelector('.sub').innerHTML = pipeDoneSub[i];
    if (!instant) await sleep(350);
  }
  $('sv-dot').className = 'sv-dot done';
  btn.disabled = false;
  bot.status = 'ready';
  demo.onboarded = true;
  selectBot(id);
  $('nav-bot-meta').textContent = 'CAD ready · awaiting photos';
  $('pipe-overall').textContent = 'Ready';
  $('pipe-overall').className = 'badge b-ok';
  renderFleetReports();
  $('realsync-status').textContent = `📱 ${demo.stash?.photos.length || 0} phone photos ready — click ⚡ Real-Sync`;
}
$('ob-start').onclick = () => onboard();

// =====================================================================  STEP 2 — Real-Sync
function renderPhotoStrip(newFrom = Infinity) {
  $('photo-lib-count').textContent = state.photos.length;
  $('photo-library').innerHTML =
    `<div class="upload-tile ${demo.photosAdded ? '' : 'pulse'}" id="demo-add-tile"><div><b>+ Add</b><div>photos</div></div></div>` +
    state.photos.map((f, i) => `<img class="${i >= newFrom ? 'pop-in' : ''}" src="photos/${encodeURIComponent(f)}" alt="${esc(f)}" title="${esc(f)}" onclick="window.open('photos/${encodeURIComponent(f)}','_blank')">`).join('');
  $('demo-add-tile').onclick = () => addPhotos();
}
function renderShotsEmpty() {
  $('rs-shot-count').textContent = 0;
  $('shot-tiles').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><b>No coverage gaps computed yet</b>Run ⚡ Real-Sync to find which angles are missing and render them from the 3D twin.</div>`;
}

async function addPhotos({ instant = false } = {}) {
  if (demo.photosAdded) return;
  await demo.ready;
  demo.photosAdded = true;
  const all = demo.stash.photos;
  if (instant) { state.photos = all.slice(); renderPhotoStrip(); }
  else {
    $('realsync-status').textContent = 'Uploading photos…';
    for (let i = 0; i < all.length; i++) {
      const from = state.photos.length;
      state.photos = all.slice(0, i + 1);
      renderPhotoStrip(from);
      $('photo-library').scrollLeft = $('photo-library').scrollWidth;
      await sleep(90);
    }
    $('photo-library').scrollTo({ left: 0, behavior: 'smooth' });
  }
  const bot = state.fleet.find(b => b.id === state.activeBotId);
  if (bot) { bot.photos = all.length; $('nav-bot-meta').textContent = `${all.length} photos · not yet analysed`; }
}

function addedItems() {
  const a = demo.stash?.ann || {};
  return [
    ...(a.wires || []).map(w => ({ name: w.name.split('(')[0].trim(), kind: 'CABLE', color: (w.name || '').toLowerCase().includes('usb') ? '#f0883e' : '#fb923c' })),
    ...(a.components || []).map(c => ({ name: c.name, kind: 'PART', color: '#c084fc' })),
    { name: 'C1 camera bracket', kind: 'PART', color: '#38bdf8' },
    { name: 'C2 wrist camera (32×32 UVC)', kind: 'PART', color: '#38bdf8' },
  ];
}

function applyReport() {
  const s = demo.stash;
  state.report = s.rep;
  state.shotlist = s.shots;
  state.runHistory = [s.run2, s.run1].filter(Boolean);
  if (s.pAnn?.entries) state.photoAnn = new Map(s.pAnn.entries.map(e => [e.priority_rank, e]));
  const modes = s.rep?.validated_failure_modes || [];
  const n = st => modes.filter(m => m.status === st).length;
  const counts = { confirmed: n('confirmed'), suspected: n('suspected'), inconclusive: n('inconclusive'), cleared: n('not_detected') };
  const top = modes.slice().sort((a, b) => a.priority_rank - b.priority_rank)[0];
  const bot = state.fleet.find(b => b.id === state.activeBotId);
  if (bot) {
    bot.counts = counts;
    bot.photos = state.photos.length;
    const r1 = s.run1?.counts;
    bot.timeline = [...(r1 ? [{ label: `Run 1 (${r1.images_assessed ?? '?'}p)`, conf: r1.confirmed || 0, susp: r1.suspected || 0 }] : []), { label: `Run 2 (${state.photos.length}p)`, conf: counts.confirmed, susp: counts.suspected }];
    if (top) bot.topPriority = `#1 ${top.failure_mode_id} (${(top.time_to_failure_estimate || '').split('(')[0].trim()})`;
    $('nav-bot-meta').textContent = `${state.photos.length} photos · ${counts.confirmed + counts.suspected} active`;
  }
  const topIdx = modes.indexOf(top);
  if (topIdx >= 0) { state.diagSelectedKey = `leaf:${topIdx}`; state.dashSelectedKey = `leaf:${topIdx}`; }
  const pills = document.querySelectorAll('#diag-filter-pills button');
  pills[0].textContent = `Active (${counts.confirmed + counts.suspected})`;
  pills[2].textContent = `All ${modes.length}`;
  renderDiagList();
  renderFleetReports();
  demo.synced = true;
}

function switchRsTab(tab, animate) {
  const show = tab === 'cad3d' ? $('rs-panel-cad3d') : $('rs-panel-missing');
  document.querySelectorAll('[data-rstab]').forEach(x => x.classList.toggle('on', x.dataset.rstab === tab));
  $('rs-panel-missing').classList.toggle('hidden', tab !== 'missing');
  $('rs-panel-cad3d').classList.toggle('hidden', tab !== 'cad3d');
  if (tab === 'cad3d') ensureIframe('iframe-rs-3d');
  if (animate) { show.classList.remove('swipe-in'); void show.offsetWidth; show.classList.add('swipe-in'); }
}
document.querySelectorAll('[data-rstab]').forEach(b => { b.onclick = () => switchRsTab(b.dataset.rstab, true); });

async function revealAddedOnCad(instant) {
  ensureIframe('iframe-rs-3d');
  const items = addedItems();
  const list = $('added-list');
  list.innerHTML = '';
  $('added-count').textContent = `0 / ${items.length}`;
  state.rsHighlightAdded = true;
  const hb = $('btn-highlight-added');
  hb.classList.add('on');
  hb.textContent = `✨ Highlighting Added Items (${items.length})`;
  if (instant) {
    sendNow('iframe-rs-3d', { type: 'revealAdded', count: Infinity, frame: true });
    postToFrame('iframe-rs-3d', { type: 'revealAdded', count: Infinity, frame: true });
    list.innerHTML = items.map(it => `<div class="as-item"><i style="color:${it.color};background:${it.color}"></i>${esc(it.name)}<small>${it.kind}</small></div>`).join('');
    $('added-count').textContent = `${items.length} / ${items.length}`;
    return;
  }
  await waitFrameReady('iframe-rs-3d');
  sendNow('iframe-rs-3d', { type: 'revealAdded', count: 0, frame: true });
  $('realsync-status').innerHTML = '<span class="spinner"></span>Tracing cables and extra parts onto the CAD…';
  await sleep(700);
  for (let k = 1; k <= items.length; k++) {
    const it = items[k - 1];
    sendNow('iframe-rs-3d', { type: 'revealAdded', count: k });
    list.querySelector('.new')?.classList.remove('new');
    list.insertAdjacentHTML('beforeend', `<div class="as-item new"><i style="color:${it.color};background:${it.color}"></i>${esc(it.name)}<small>${it.kind}</small></div>`);
    list.scrollTop = list.scrollHeight;
    $('added-count').textContent = `${k} / ${items.length}`;
    await sleep(430);
  }
  list.querySelector('.new')?.classList.remove('new');
  sendNow('iframe-rs-3d', { type: 'revealAdded', count: Infinity });
}

// Highlight button toggles between core CAD and everything added
$('btn-highlight-added').onclick = () => {
  state.rsHighlightAdded = !state.rsHighlightAdded;
  const btn = $('btn-highlight-added');
  btn.classList.toggle('on', state.rsHighlightAdded);
  btn.textContent = state.rsHighlightAdded ? '✨ Highlighting Added Items' : '✨ Highlight Added Over Core CAD';
  ensureIframe('iframe-rs-3d');
  postToFrame('iframe-rs-3d', state.rsHighlightAdded ? { type: 'revealAdded', count: Infinity, frame: true } : { type: 'setVizMode', vizMode: 'cad', frame: true });
};

async function realSync({ instant = false } = {}) {
  if (demo.synced || demo.syncing) return;
  demo.syncing = true;
  await demo.ready;
  if (!demo.onboarded) await onboard({ instant: true });
  const btn = $('btn-realsync');
  if (instant) {
    await addPhotos({ instant: true });
    applyReport();
    renderRealSync();
    renderPhotoStrip();
    demo.syncing = false;
    $('realsync-status').textContent = '✓ Synced';
    return;
  }
  btn.disabled = true;
  ensureIframe('iframe-rs-3d'); // warm up the 3D while photos stream
  switchRsTab('missing');
  await addPhotos();
  const status = t => { $('realsync-status').innerHTML = `<span class="spinner"></span>${esc(t)}`; };
  status(`Tagging parts in ${state.photos.length} photos…`);
  await sleep(900);
  status('Scoring failure modes against photo evidence…');
  await sleep(800);
  applyReport();

  const allShots = (state.shotlist?.batches || []).flatMap(b => b.shots.map(s => ({ ...s, batchId: b.id })));
  status(`Finding coverage gaps — rendering ${allShots.length} missing angles from the twin…`);
  $('shot-tiles').innerHTML = '';
  for (let i = 0; i < allShots.length; i++) {
    const s = allShots[i];
    $('rs-shot-count').textContent = i + 1;
    $('shot-tiles').insertAdjacentHTML('beforeend', `<div class="shot-tile pop-in"><img src="shots/${esc(s.id)}.jpg" alt="${esc(s.id)}">
      <div class="st-body"><div class="st-id">${esc(s.id)} · Batch ${esc(s.batchId)}</div><div class="st-title">${esc(s.title)}</div>
      <div class="sub detail-text" style="margin:4px 0 0;font-size:11px">${esc(s.why)}</div></div></div>`);
    await sleep(140);
  }
  await sleep(900);
  if (state.step === 2) {
    $('rs-panel-missing').classList.add('swipe-out');
    await sleep(330);
    $('rs-panel-missing').classList.remove('swipe-out');
    switchRsTab('cad3d', true);
    await revealAddedOnCad(false);
  } else await revealAddedOnCad(true);
  btn.disabled = false;
  demo.syncing = false;
  $('realsync-status').textContent = `✓ Synced: ${addedItems().length} cables + parts mapped · ${allShots.length} gaps rendered`;
}
$('btn-realsync').onclick = () => realSync();
$('sync-upload').onchange = null;

// =====================================================================  STEP 3 — failure map
async function revealTree() {
  if (demo.revealed || !state.report) return;
  demo.revealed = true;
  const full = state.report;
  const ordered = full.validated_failure_modes.slice().sort((a, b) => b.priority_rank - a.priority_rank);
  $('radial-info').innerHTML = '<span class="spinner"></span>Overlaying photo evidence on the failure tree…';
  for (let k = 0; k <= ordered.length; k++) {
    state.report = { ...full, validated_failure_modes: ordered.slice(0, k), compound_rollups: [] };
    renderRadialTree();
    await sleep(55);
  }
  state.report = full;
  renderRadialTree();
  $('radial-info').innerHTML = '👆 Click any node — its parts, cables and components <b style="color:var(--accent)">flash</b> on the 3D twin.';
}

// =====================================================================  STEP 4 — Diagnose with Alloy
function alloyStage(i) {
  document.querySelectorAll('#alloy-strip .as-step').forEach(s => {
    const k = +s.dataset.a;
    s.classList.toggle('done', k < i);
    s.classList.toggle('on', k === i);
  });
  $('alloy-stats').textContent = ALLOY_STATS[i] || '';
}

async function animateDiagnose() {
  if (demo.diagAnimated || !state.report) return;
  demo.diagAnimated = true;
  document.querySelectorAll('#diag-filter-pills button').forEach(x => x.classList.toggle('on', x.dataset.df === 'active'));
  state.diagFilter = 'active';
  state.diagSort = 'priority';
  renderDiagList();
  const cards = [...document.querySelectorAll('#diag-list .mini-card')];
  cards.forEach(c => { c.classList.add('pending'); c.classList.remove('sel'); });
  $('diag-irl-img').removeAttribute('src');
  $('diag-irl-title').textContent = 'Waiting for diagnosis…';
  $('diag-irl-thumbs').innerHTML = '';

  ensureIframe('iframe-diag-3d');
  alloyStage(0);
  await waitFrameReady('iframe-diag-3d');
  sendNow('iframe-diag-3d', { type: 'setHeatLimit', limit: 0, frame: true, flash: false });
  await sleep(700);
  alloyStage(1);
  let samples = 0;
  const tick = setInterval(() => { samples += 1180 + Math.random() * 90; $('alloy-stats').textContent = `Streaming · 6 servos · ${(samples / 1000).toFixed(1)} k samples`; }, 90);
  await sleep(1500);
  clearInterval(tick);
  alloyStage(2);
  for (let i = 0; i <= 30; i += 3) { $('alloy-stats').textContent = `Cross-checking ${i}/30 hypotheses`; await sleep(60); }
  alloyStage(3);

  const leaves = getSortedLeaves('active', 'priority');
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    c.classList.remove('pending');
    c.classList.add('alloy-in');
    if (!c.querySelector('.alloy-tag')) c.querySelector('.mc-top').insertAdjacentHTML('beforeend', '<span class="alloy-tag">ALLOY ✓</span>');
    const m = leaves[i]?.m;
    if (m) sendNow('iframe-diag-3d', { type: 'setHeatLimit', limit: m.priority_rank });
    $('alloy-stats').textContent = `Ranked ${i + 1}/${cards.length} active issues`;
    await sleep(380);
  }
  sendNow('iframe-diag-3d', { type: 'setHeatLimit', limit: Infinity });
  alloyStage(4);
  $('alloy-stats').textContent = `✓ ${cards.length} active issues · telemetry + ${state.photos.length} photos`;
  // show the #1 issue's photo evidence without leaving the heatmap
  const top = leaves[0];
  if (top) {
    state.diagSelectedKey = `leaf:${top.idx}`;
    cards[0]?.classList.add('sel');
    updateDiagIrl();
  }
}

// =====================================================================  STEP 5 — Forecast
const FC_COLS = [
  { max: 1, title: 'Within 1 hour of use', when: 'at ~2 h/day: today', c: '#ef4444' },
  { max: 5, title: '1–5 hours', when: 'this week', c: '#f97316' },
  { max: 50, title: '5–50 hours', when: 'this month', c: '#eab308' },
  { max: Infinity, title: '50+ hours', when: 'later this quarter', c: '#38bdf8' },
];

async function renderForecast(instant) {
  if (!state.report) return;
  const modes = state.report.validated_failure_modes.map((m, idx) => ({ m, idx }))
    .filter(({ m }) => m.status === 'confirmed' || m.status === 'suspected')
    .sort((a, b) => a.m.ttf_hours_min - b.m.ttf_hours_min || a.m.priority_rank - b.m.priority_rank);
  const cols = FC_COLS.map(c => ({ ...c, items: [] }));
  for (const x of modes) cols.find(c => x.m.ttf_hours_min <= c.max).items.push(x);

  $('fc-cols').innerHTML = cols.map((c, i) => `<div class="fc-col" style="--c:${c.c}"><h3>${c.title}</h3><div class="when">${c.when} · ${c.items.length} predicted</div><div id="fcc-${i}"></div></div>`).join('');
  $('fc-maint').innerHTML = ''; $('fc-design').innerHTML = '';
  const sweep = $('fc-sweep');
  sweep.style.transition = 'none'; sweep.style.left = '0'; void sweep.offsetWidth; sweep.style.transition = '';
  if (!instant) requestAnimationFrame(() => { sweep.style.left = 'calc(100% - 14px)'; });
  else sweep.style.left = 'calc(100% - 14px)';

  for (let ci = 0; ci < cols.length; ci++) {
    for (const { m, idx } of cols[ci].items) {
      const what = CONSEQUENCE[m.priority_rank] || m.failure_mode_title.split('(')[0];
      const when = (m.time_to_failure_estimate || '').split('(')[0].trim();
      $(`fcc-${ci}`).insertAdjacentHTML('beforeend', `<div class="fc-card" style="--c:${cols[ci].c}" onclick="openSubWindow('leaf:${idx}')" title="Open 3D + photo evidence">
        <div class="fc-what">${esc(what)}</div>
        <div class="fc-meta"><b>${esc(m.failure_mode_id)}</b>${esc(m.part_id.split(',').slice(0, 2).join(','))}<span class="t">≥ ${m.ttf_hours_min} h · ${esc(when)}</span></div></div>`);
      if (!instant) await sleep(150);
    }
  }

  // Maintenance plan
  const groups = [
    { title: 'Before next use', tag: 'TODAY', col: '#ef4444', test: h => h <= 1 },
    { title: 'This week', tag: 'WEEKLY', col: '#f97316', test: h => h > 1 && h <= 10 },
    { title: 'Monthly checks', tag: 'MONTHLY', col: '#eab308', test: h => h > 10 },
  ];
  for (const g of groups) {
    const items = modes.filter(({ m }) => g.test(m.ttf_hours_min) && MAINT_ACTION[m.priority_rank]);
    if (!items.length) continue;
    $('fc-maint').insertAdjacentHTML('beforeend', `<div class="mt-group"><h3>${g.title} <span style="background:${g.col}22;color:${g.col}">${g.tag}</span></h3><div id="mt-${g.tag}"></div></div>`);
    for (const { m } of items) {
      $(`mt-${g.tag}`).insertAdjacentHTML('beforeend', `<label class="mt-item"><input type="checkbox"><span>${esc(MAINT_ACTION[m.priority_rank])}</span><code>${esc(m.failure_mode_id)}</code></label>`);
      if (!instant) await sleep(70);
    }
  }

  // Design feedback, with evidence photo counts from the report
  for (const d of DESIGN_FEEDBACK) {
    const ev = new Set();
    for (const id of d.modes) for (const m of state.report.validated_failure_modes) if (m.failure_mode_id === id && m.status !== 'not_detected') (m.evidence_photos || []).forEach(p => ev.add(p));
    $('fc-design').insertAdjacentHTML('beforeend', `<div class="df-card"><b>${esc(d.fix)}</b><div class="df-why">${esc(d.why)}</div>
      <div class="df-tags">${d.modes.map(x => `<span>${x}</span>`).join('')}<em>📷 ${ev.size} evidence photos</em></div></div>`);
    if (!instant) await sleep(120);
  }
}

// =====================================================================  STEP 6 — Debug + MCAP to Alloy
const _runDebug = runDebug;
let lastDebug = null;
runDebug = async function (query) {
  if (!query.trim()) return;
  if (!demo.synced) await realSync({ instant: true });
  $('debug-result').innerHTML = `<div class="sub" style="margin:0"><span class="spinner"></span>Triaging against ${state.treeModes.length} failure modes + ${state.treeCompounds.length} compound chains…</div>`;
  await sleep(1100);
  _runDebug(query);
  $('debug-result').firstElementChild?.classList.add('pop-in');
  lastDebug = query;
  const p = $('mcap-panel');
  p.classList.remove('hidden');
  p.classList.add('pop-in');
  $('mcap-body').classList.add('hidden');
  $('mcap-build').classList.add('glow-ready');
};

// --- minimal MCAP writer (unchunked, no summary section; valid per the MCAP spec) ---
function buildMcap(channels) {
  const enc = new TextEncoder();
  const chunks = [];
  const MAGIC = new Uint8Array([0x89, 0x4d, 0x43, 0x41, 0x50, 0x30, 0x0d, 0x0a]);
  class W {
    constructor() { this.parts = []; this.n = 0; }
    raw(u8) { this.parts.push(u8); this.n += u8.length; return this; }
    u16(v) { const d = new DataView(new ArrayBuffer(2)); d.setUint16(0, v, true); return this.raw(new Uint8Array(d.buffer)); }
    u32(v) { const d = new DataView(new ArrayBuffer(4)); d.setUint32(0, v, true); return this.raw(new Uint8Array(d.buffer)); }
    u64(v) { const d = new DataView(new ArrayBuffer(8)); d.setBigUint64(0, BigInt(v), true); return this.raw(new Uint8Array(d.buffer)); }
    str(s) { const e = enc.encode(s); this.u32(e.length); return this.raw(e); }
    bytes(u8) { this.u32(u8.length); return this.raw(u8); }
    map(obj) { const w = new W(); for (const [k, v] of Object.entries(obj)) { w.str(k); w.str(String(v)); } this.u32(w.n); return this.raw(w.done()); }
    done() { const o = new Uint8Array(this.n); let i = 0; for (const p of this.parts) { o.set(p, i); i += p.length; } return o; }
  }
  const record = (op, body) => { const h = new W(); h.raw(new Uint8Array([op])).u64(body.length).raw(body); chunks.push(h.done()); };
  chunks.push(MAGIC);
  record(0x01, new W().str('').str('alloyed-forces flow-v3').done());              // Header
  channels.forEach((c, i) => {
    record(0x03, new W().u16(i + 1).str(c.schemaName).str('jsonschema').bytes(enc.encode(JSON.stringify(c.schema))).done()); // Schema
    record(0x04, new W().u16(i + 1).u16(i + 1).str(c.topic).str('json').map(c.metadata || {}).done());                    // Channel
  });
  const all = [];
  channels.forEach((c, i) => c.messages.forEach((m, seq) => all.push({ ch: i + 1, seq, t: m.t, data: m.data })));
  all.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  for (const m of all) record(0x05, new W().u16(m.ch).u32(m.seq).u64(m.t).u64(m.t).raw(enc.encode(JSON.stringify(m.data))).done()); // Message
  record(0x0f, new W().u32(0).done());                     // DataEnd (crc not computed)
  record(0x02, new W().u64(0).u64(0).u32(0).done());       // Footer (no summary)
  chunks.push(MAGIC);
  return new Blob(chunks, { type: 'application/octet-stream' });
}

function incidentChannels(query) {
  const t0 = BigInt(Date.now()) * 1000000n;
  const ns = s => t0 + BigInt(Math.round(s * 1e9));
  const DUR = 20;
  const joints = ['shoulder_pan', 'shoulder_lift', 'elbow_flex', 'wrist_flex', 'wrist_roll', 'gripper'];
  const synthetic = { source: 'flow-v3 demo', synthetic: 'true' };
  const js = [], tele = [], cam = [];
  for (let i = 0; i < DUR * 30; i++) {
    const s = i / 30;
    js.push({ t: ns(s), data: { name: joints, position: joints.map((_, k) => +(Math.sin(s * (0.6 + k * 0.15) + k) * (0.4 + k * 0.05)).toFixed(4)), velocity: joints.map((_, k) => +(Math.cos(s * (0.6 + k * 0.15) + k) * 0.3).toFixed(4)) } });
  }
  for (let i = 0; i < DUR * 10; i++) {
    const s = i / 10;
    tele.push({ t: ns(s), data: { ids: [1, 2, 3, 4, 5, 6], temperature_c: [34, 39, 37, 36, 33, 35].map(v => +(v + s * 0.05 + Math.random() * 0.4).toFixed(1)), voltage_v: +(12.05 + Math.random() * 0.1).toFixed(2), current_ma: [120, 410, 330, 180, 90, 140].map(v => Math.round(v * (0.9 + Math.random() * 0.2))) } });
  }
  const dropouts = [[6.2, 7.1], [13.4, 14.6]];
  for (let i = 0; i < DUR * 5; i++) {
    const s = i / 5, down = dropouts.some(([a, b]) => s >= a && s <= b);
    cam.push({ t: ns(s), data: { device: '/dev/video0', connected: !down, fps: down ? 0 : 30, note: down ? 'USB disconnect during elbow flex' : '' } });
  }
  const modes = state.report?.validated_failure_modes || [];
  const matched = [...document.querySelectorAll('#debug-result tbody tr')].map(tr => tr.querySelector('.b-mode')?.textContent).filter(Boolean);
  const hyps = modes.filter(m => matched.includes(m.failure_mode_id)).map(m => ({ id: m.failure_mode_id, part: m.part_id, status: m.status, severity: m.severity, risk: m.risk_score, ttf: m.time_to_failure_estimate, fix: m.recommended_action }));
  const photos = hyps.flatMap(h => (state.photoAnn.get(modes.find(m => m.failure_mode_id === h.id)?.priority_rank)?.annotated_photos || []).map(p => ({ mode: h.id, photo: p.photo, annotated: p.annotated_path, caption: p.caption })));
  const anyObj = { type: 'object' };
  return [
    { topic: '/joint_states', schemaName: 'JointState', schema: anyObj, messages: js, metadata: synthetic },
    { topic: '/servo/telemetry', schemaName: 'ServoTelemetry', schema: anyObj, messages: tele, metadata: synthetic },
    { topic: '/camera/status', schemaName: 'CameraStatus', schema: anyObj, messages: cam, metadata: synthetic },
    { topic: '/evidence/photos', schemaName: 'PhotoEvidence', schema: anyObj, messages: [{ t: ns(DUR), data: { photos } }] },
    { topic: '/diagnosis/hypotheses', schemaName: 'Diagnosis', schema: anyObj, messages: [{ t: ns(DUR), data: { robot: 'Lab Arm #1 (SO-101 Follower)', hypotheses: hyps } }] },
    { topic: '/incident/report', schemaName: 'IncidentReport', schema: anyObj, messages: [{ t: ns(0), data: { symptom: query, reported_at: new Date().toISOString() } }] },
  ];
}

const fmtBytes = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;

$('mcap-build').onclick = async () => {
  const btn = $('mcap-build');
  if (btn.disabled) return;
  btn.disabled = true;
  btn.classList.remove('glow-ready');
  const chans = incidentChannels(lastDebug || $('debug-input').value);
  const blob = buildMcap(chans);
  const slug = (lastDebug || 'incident').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32).replace(/-$/, '');
  const name = `lab-arm-1_${new Date().toISOString().slice(0, 10)}_${slug}.mcap`;
  $('mcap-name').textContent = name;
  $('mcap-body').classList.remove('hidden');
  $('mcap-dest').classList.remove('got');
  $('mcap-status').textContent = 'Waiting…';
  $('mcap-progress').style.width = '0';
  $('mcap-dl').classList.add('hidden');
  const total = chans.reduce((n, c) => n + c.messages.length, 0);
  $('mcap-topics').innerHTML = chans.map((c, i) => `<div class="mcap-topic" style="animation-delay:${i * .08}s"><code>${c.topic}</code><div class="bar"><i id="mtb-${i}"></i></div><span class="n" id="mtn-${i}">0</span></div>`).join('');
  $('mcap-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
  const STEPS = 28;
  for (let k = 1; k <= STEPS; k++) {
    let done = 0;
    chans.forEach((c, i) => {
      const f = Math.min(1, (k / STEPS) * (1 + i * 0.12));
      const n = Math.round(c.messages.length * f);
      done += n;
      $(`mtb-${i}`).style.width = `${f * 100}%`;
      $(`mtn-${i}`).textContent = n;
    });
    $('mcap-size').textContent = fmtBytes(Math.round(blob.size * done / total));
    await sleep(55);
  }
  $('mcap-size').textContent = `${fmtBytes(blob.size)} · ${total} msgs`;
  // send to Alloy
  const pkt = $('mcap-packet'), prog = $('mcap-progress');
  $('mcap-status').textContent = 'Uploading…';
  for (let p = 0; p <= 100; p += 4) {
    prog.style.width = `${p}%`;
    pkt.style.opacity = p < 100 ? 1 : 0;
    pkt.style.left = `calc(${p}% - 13px)`;
    $('mcap-status').textContent = `Uploading… ${p}%`;
    await sleep(40);
  }
  $('mcap-dest').classList.add('got');
  $('mcap-status').textContent = '✓ Received by Alloy';
  const dl = $('mcap-dl');
  if (dl.href) URL.revokeObjectURL(dl.href);
  dl.href = URL.createObjectURL(blob);
  dl.download = name;
  dl.classList.remove('hidden');
  btn.disabled = false;
};

// =====================================================================  navigation guard
const _goStep = goStep;
goStep = function (n) {
  if (n >= 2 && !demo.onboarded && !$('ob-start').disabled) onboard({ instant: true });
  if (n >= 3 && !demo.synced && !demo.syncing) {
    demo.ready.then(() => realSync({ instant: true })).then(() => {
      if (state.step === n) goStep(n);
    });
    _goStep(n);
    return;
  }
  _goStep(n);
  if (n === 3 && demo.synced) revealTree();
  if (n === 4 && demo.synced) animateDiagnose();
  if (n === 5 && demo.synced && !demo.forecastShown) { demo.forecastShown = true; renderForecast(false); }
};
window.goStep = goStep;
$('demo-reset').onclick = () => location.reload();

// =====================================================================  boot
resetPipe();
renderBotTiles();
renderPhotoStrip();
renderShotsEmpty();
renderRadialTree();
$('radial-info').textContent = 'Generic failure tree from CAD + datasheets — run Real-Sync to score it against your robot.';
$('diag-list').innerHTML = `<div class="empty-state"><b>Nothing to diagnose yet</b>Run Real-Sync first.</div>`;
$('fc-cols').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><b>No forecast yet</b>Run Real-Sync first.</div>`;
renderFleetReports();
demo.ready = loadStash().then(() => renderRadialTree());
