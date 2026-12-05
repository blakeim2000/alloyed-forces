/* Alloyed Forces — demo layer over flow.js (viewer/flow-demo.js)
 *
 * Starts with an empty workspace and reveals data as the presenter clicks through:
 *   1. Onboarding   — fields prefilled; "Ingest" animates the pipeline and adds the robot
 *   2. Real-Sync    — "+ Add" streams photos in; "Real-Sync" tags, traces and renders missing shots
 *   3. Failure Map  — nodes light up as the report is scored
 *   4–5             — populated from the report once synced
 *   6. Debug        — symptom prefilled; "Diagnose" shows a short triage spinner first
 *   7. Fleet        — only the robots onboarded in this session
 * Skipping ahead never breaks: missing prerequisites are filled in instantly.
 */

const sleep = ms => new Promise(r => setTimeout(r, ms));
const demo = { stash: null, ready: null, onboarded: false, synced: false, syncing: false, photosAdded: false, revealed: false };

// ---------- empty starting state ----------
state.fleet = [];
state.activeBotId = null;
state.photos = [];
state.report = null;
state.shotlist = null;
state.runHistory = [];
state.photoAnn = new Map();

const PIPE_STAGES = [
  { label: '1. CAD & URDF', work: 'Locating URDF + STL meshes…' },
  { label: '2. Datasheets', work: 'Reading STS3215 registers…' },
  { label: '3. 3D Environment', work: 'Building interactive twin…' },
  { label: '4. Failure Map', work: 'Generating failure tree…' },
];
const pipeCards = [...document.querySelectorAll('#ingestion-pipe .pipe-card')];
const pipeDoneSub = pipeCards.map(c => c.querySelector('.sub').innerHTML);

function resetPipe() {
  pipeCards.forEach((c, i) => {
    c.className = 'pipe-card';
    c.querySelector('.p-st').textContent = `○ ${PIPE_STAGES[i].label}`;
    c.querySelector('.sub').innerHTML = '<span style="color:var(--muted)">Waiting</span>';
  });
  $('pipe-bot-label').textContent = '—';
  $('pipe-overall').textContent = 'Not started';
  $('pipe-overall').className = 'badge b-inconclusive';
}

// ---------- data (fetched up front, revealed later) ----------
async function loadStash() {
  const j = (url) => fetch(url, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [photos, rep, pAnn, shots, treeHtml, run1, run2] = await Promise.all([
    fetch('/api/photos').then(r => r.ok ? r.json() : []).catch(() => []),
    j('inspection_report.json'),
    j('photo_annotations.json'),
    j('shotlist.json'),
    fetch('../docs/failure_tree.html', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => ''),
    j('../reports/20261205-030520/report.json'),
    j('../reports/20261205-032405/report.json'),
  ]);
  demo.stash = { photos: photos || [], rep, pAnn, shots, run1, run2 };

  // The failure tree is the generic model (from CAD/datasheets), so it's available before any photos.
  if (treeHtml) {
    for (const [cname, cat] of [['MOTOR_MODES', 'servo'], ['PRINT_MODES', 'printed'], ['ELEC_MODES', 'electronics'], ['FASTENER_MODES', 'fastener']]) {
      for (const m of parseJsConst(treeHtml, cname)) {
        state.treeModes.push({ id: m[0], title: m[1], mechanism: m[2], detections: m[3] || [], category: cat });
      }
    }
    state.treeCompounds = parseJsConst(treeHtml, 'COMPOUND');
  }
  // Preload photos so they pop in instantly on camera.
  for (const f of demo.stash.photos) { const im = new Image(); im.src = `photos/${encodeURIComponent(f)}`; }
}

// ---------- wrappers around flow.js renderers ----------
const _renderBotTiles = renderBotTiles;
renderBotTiles = function () {
  _renderBotTiles();
  if (!state.fleet.length) {
    $('bot-tiles').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><b>No robots onboarded yet</b>Enter a model and nickname above, then ingest from CAD / datasheets / docs.</div>`;
  } else {
    $('bot-tiles').querySelector('.bot-tile')?.classList.add('pop-in');
  }
};

const _selectBot = selectBot;
selectBot = function (id) {
  _selectBot(id);
  $('nav-bot-img').style.visibility = 'visible';
  const b = state.fleet.find(x => x.id === id);
  if (b && b.status === 'ingesting') $('nav-bot-meta').textContent = 'Ingesting…';
};

const _renderFleetReports = renderFleetReports;
renderFleetReports = function () {
  _renderFleetReports();
  if (!state.fleet.length) {
    $('fleet-cards').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><b>No robots in the fleet</b>Onboard a robot in step 1.</div>`;
  }
  if (!state.runHistory.length) {
    $('history-body').innerHTML = `<tr><td colspan="6" style="color:var(--muted);text-align:center;padding:16px">No inspection runs yet — run Real-Sync in step 2.</td></tr>`;
  }
};

function renderPhotoStrip(newFrom = Infinity) {
  $('photo-lib-count').textContent = state.photos.length;
  $('photo-library').innerHTML =
    `<div class="upload-tile ${demo.photosAdded ? '' : 'pulse'}" id="demo-add-tile"><div><b>+ Add</b><div>photos</div></div></div>` +
    state.photos.map((f, i) =>
      `<img class="${i >= newFrom ? 'pop-in' : ''}" src="photos/${encodeURIComponent(f)}" alt="${esc(f)}" title="${esc(f)}" onclick="window.open('photos/${encodeURIComponent(f)}','_blank')">`
    ).join('');
  $('demo-add-tile').onclick = () => addPhotos();
}

function renderShotsEmpty() {
  $('rs-shot-count').textContent = 0;
  $('shot-tiles').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><b>No coverage gaps computed yet</b>Run ⚡ Real-Sync to find which angles are missing and render them from the 3D twin.</div>`;
}

// ---------- STEP 1: onboarding ----------
async function onboard({ instant = false } = {}) {
  const btn = $('ob-start');
  if (btn.disabled) return;
  const model = $('ob-model').value.trim() || 'SO-101 Follower';
  const nick = $('ob-nick').value.trim() || `${model} #${state.fleet.length + 1}`;
  const id = nick.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const img = model.toLowerCase().includes('leader')
    ? '../data/SO-ARM100/media/SO101_Leader.webp'
    : '../data/SO-ARM100/media/SO101_Follower.webp';

  let bot = state.fleet.find(b => b.id === id);
  if (!bot) {
    bot = {
      id, name: nick, model, img, photos: 0, status: 'ingesting',
      counts: { confirmed: 0, suspected: 0, inconclusive: 0, cleared: 0 },
      timeline: [{ label: 'CAD Ready', conf: 0, susp: 0 }],
      topPriority: 'Awaiting Real-Sync photos',
    };
    state.fleet.unshift(bot);
  }
  selectBot(id);

  if (!instant) {
    btn.disabled = true;
    resetPipe();
    $('pipe-overall').textContent = 'Ingesting…';
    $('pipe-overall').className = 'badge b-suspected';
    $('pipe-bot-label').textContent = nick;
    for (let i = 0; i < pipeCards.length; i++) {
      const c = pipeCards[i];
      c.className = 'pipe-card running';
      c.querySelector('.p-st').innerHTML = `<span class="spinner"></span>${esc(PIPE_STAGES[i].label)}`;
      c.querySelector('.sub').innerHTML = `<span style="color:var(--accent)">${esc(PIPE_STAGES[i].work)}</span>`;
      await sleep(850);
      c.className = 'pipe-card done';
      c.querySelector('.p-st').textContent = `✓ ${PIPE_STAGES[i].label}`;
      c.querySelector('.sub').innerHTML = pipeDoneSub[i];
    }
    btn.disabled = false;
  } else {
    pipeCards.forEach((c, i) => {
      c.className = 'pipe-card done';
      c.querySelector('.p-st').textContent = `✓ ${PIPE_STAGES[i].label}`;
      c.querySelector('.sub').innerHTML = pipeDoneSub[i];
    });
  }

  bot.status = 'ready';
  demo.onboarded = true;
  selectBot(id);
  $('nav-bot-meta').textContent = bot.photos ? $('nav-bot-meta').textContent : 'CAD ready · awaiting photos';
  $('pipe-overall').textContent = 'Ready';
  $('pipe-overall').className = 'badge b-ok';
  renderFleetReports();
  $('realsync-status').textContent = `📱 ${demo.stash?.photos.length || 0} phone photos ready — click + Add, then ⚡ Real-Sync`;
}
$('ob-start').onclick = () => onboard();

// ---------- STEP 2: real-sync ----------
async function addPhotos({ instant = false } = {}) {
  if (demo.photosAdded) return;
  await demo.ready;
  demo.photosAdded = true;
  const all = demo.stash.photos;
  if (instant) {
    state.photos = all.slice();
    renderPhotoStrip();
  } else {
    $('realsync-status').textContent = 'Uploading photos…';
    const step = 2;
    for (let i = 0; i < all.length; i += step) {
      const from = state.photos.length;
      state.photos = all.slice(0, i + step);
      renderPhotoStrip(from);
      $('photo-library').scrollLeft = $('photo-library').scrollWidth;
      await sleep(70);
    }
    $('photo-library').scrollTo({ left: 0, behavior: 'smooth' });
  }
  const bot = state.fleet.find(b => b.id === state.activeBotId);
  if (bot) { bot.photos = all.length; $('nav-bot-meta').textContent = `${all.length} photos · not yet analysed`; }
  $('realsync-status').textContent = `+${all.length} photos staged — click ⚡ Real-Sync`;
  $('btn-realsync').classList.add('pulse');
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
    bot.timeline = [
      ...(r1 ? [{ label: `Run 1 (${r1.images_assessed ?? '?'}p)`, conf: r1.confirmed || 0, susp: r1.suspected || 0 }] : []),
      { label: `Run 2 (${state.photos.length}p)`, conf: counts.confirmed, susp: counts.suspected },
    ];
    if (top) bot.topPriority = `#1 ${top.failure_mode_id} ${top.part_id} (${(top.time_to_failure_estimate || '').split('(')[0].trim()})`;
    $('nav-bot-meta').textContent = `${state.photos.length} photos · ${counts.confirmed + counts.suspected} active`;
  }

  // Default selection = highest-priority leaf
  const topIdx = modes.findIndex(m => m === top);
  if (topIdx >= 0) { state.diagSelectedKey = `leaf:${topIdx}`; state.dashSelectedKey = `leaf:${topIdx}`; }

  const pills = document.querySelectorAll('#diag-filter-pills button');
  pills[0].textContent = `Active (${counts.confirmed + counts.suspected})`;
  pills[2].textContent = `All ${modes.length}`;

  renderDiagList();
  renderDashList();
  renderFleetReports();
  demo.synced = true;
}

async function realSync({ instant = false } = {}) {
  if (demo.synced || demo.syncing) return;
  demo.syncing = true;
  await demo.ready;
  if (!demo.onboarded) await onboard({ instant: true });
  const btn = $('btn-realsync');
  btn.classList.remove('pulse');

  if (instant) {
    await addPhotos({ instant: true });
    applyReport();
    renderRealSync();
    renderPhotoStrip();
    demo.syncing = false;
    $('realsync-status').textContent = '✓ Synced: 9 cables + 8 components mapped';
    return;
  }

  btn.disabled = true;
  if (!demo.photosAdded) await addPhotos();
  btn.classList.remove('pulse');
  const status = t => { $('realsync-status').innerHTML = `<span class="spinner"></span>${esc(t)}`; };
  status(`Tagging parts in ${state.photos.length} photos…`);
  await sleep(1000);
  status('Tracing 9 cables + 8 components onto the CAD…');
  await sleep(1000);
  status(`Scoring ${state.report ? '' : 'all '}failure modes against photo evidence…`);
  await sleep(900);
  applyReport();

  // Missing pose shots pop in one at a time
  const allShots = (state.shotlist?.batches || []).flatMap(b => b.shots.map(s => ({ ...s, batchId: b.id })));
  status(`Rendering ${allShots.length} missing pose shots from the twin…`);
  document.querySelector('[data-rstab="missing"]').click();
  $('shot-tiles').innerHTML = '';
  for (let i = 0; i < allShots.length; i++) {
    const s = allShots[i];
    $('rs-shot-count').textContent = i + 1;
    $('shot-tiles').insertAdjacentHTML('beforeend', `
      <div class="shot-tile pop-in">
        <img src="shots/${esc(s.id)}.jpg" alt="${esc(s.id)}">
        <div class="st-body">
          <div class="st-id">${esc(s.id)} · Batch ${esc(s.batchId)}</div>
          <div class="st-title">${esc(s.title)}</div>
          <div class="sub detail-text" style="margin:4px 0 0;font-size:11px">${esc(s.why)}</div>
        </div>
      </div>`);
    await sleep(90);
  }
  btn.disabled = false;
  demo.syncing = false;
  $('realsync-status').textContent = `✓ Synced: 9 cables + 8 components mapped · ${allShots.length} gaps rendered`;

  // Show the traced wiring on the CAD after a beat
  await sleep(2200);
  if (state.step === 2) {
    document.querySelector('[data-rstab="cad3d"]').click();
    if (!state.rsHighlightAdded) $('btn-highlight-added').click();
  }
}
$('btn-realsync').onclick = () => realSync();
$('sync-upload').onchange = null;

// ---------- STEP 3: progressive reveal of the scored tree ----------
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
  const counts = state.fleet.find(b => b.id === state.activeBotId)?.counts;
  $('radial-info').innerHTML = counts
    ? `<b style="color:var(--critical)">${counts.confirmed} confirmed</b> · <b style="color:var(--high)">${counts.suspected} suspected</b> · <b style="color:var(--ok)">${counts.cleared} cleared</b> · ${(full.compound_rollups || []).length} compound risks — click any node to glow its 3D parts.`
    : 'Click any node on the circular tree to glow affected 3D parts.';
}

// ---------- STEP 6: triage spinner ----------
const _runDebug = runDebug;
runDebug = async function (query) {
  if (!query.trim()) return;
  if (!demo.synced) await realSync({ instant: true });
  $('debug-result').innerHTML = `<div class="sub" style="margin:0"><span class="spinner"></span>Triaging against ${state.treeModes.length} failure modes + ${state.treeCompounds.length} compound chains…</div>`;
  await sleep(1100);
  _runDebug(query);
  $('debug-result').firstElementChild?.classList.add('pop-in');
};

// ---------- navigation guard: fill in anything skipped ----------
const _goStep = goStep;
goStep = function (n) {
  if (n >= 2 && !demo.onboarded && !$('ob-start').disabled) onboard({ instant: true });
  if (n >= 3 && !demo.synced && !demo.syncing) {
    demo.ready.then(() => realSync({ instant: true })).then(() => {
      if (state.step === n) _goStep(n);
      if (n === 3) revealTree();
    });
  }
  _goStep(n);
  if (n === 3 && demo.synced) revealTree();
};
window.goStep = goStep;

$('demo-reset').onclick = () => location.reload();

// ---------- boot ----------
resetPipe();
renderBotTiles();
renderPhotoStrip();
renderShotsEmpty();
renderRadialTree();
$('radial-info').textContent = 'Generic failure tree from CAD + datasheets — run Real-Sync to score it against your robot.';
$('diag-list').innerHTML = `<div class="empty-state"><b>Nothing to diagnose yet</b>Run Real-Sync first.</div>`;
$('dash-list').innerHTML = `<div class="empty-state"><b>No problems ranked yet</b>Run Real-Sync first.</div>`;
renderFleetReports();
demo.ready = loadStash().then(() => renderRadialTree());
