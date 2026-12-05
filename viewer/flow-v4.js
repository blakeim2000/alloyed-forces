/* Morpheus — V4 demo layer (viewer/flow-v4.js), loaded after flow.js + flow-v3.js.
 *
 * Same live-system demo as V3, re-themed as "Morpheus":
 *   - Onboarding (and Real-Sync until you act) run in a blue "simulation" theme: the robot as designed.
 *   - Real-Sync is a red pill. Clicking it plays a red "reality" transition, switches the whole app to
 *     the real-world theme, then runs the V3 Real-Sync sequence (photos → missing shots → CAD reveal).
 *   - Jumping past Real-Sync without the pill switches to reality instantly.
 */

const PHASE = { real: false };

function enterReality({ from = null, animate = true } = {}) {
  if (PHASE.real) return Promise.resolve();
  PHASE.real = true;
  const fx = $('reality-fx');
  const swap = () => { document.body.classList.remove('phase-sim'); document.body.classList.add('phase-real'); };
  if (!animate) { swap(); return Promise.resolve(); }
  if (from) {
    const r = from.getBoundingClientRect();
    fx.style.setProperty('--x', `${r.left + r.width / 2}px`);
    fx.style.setProperty('--y', `${r.top + r.height / 2}px`);
  }
  fx.classList.remove('go'); void fx.offsetWidth; fx.classList.add('go');
  return new Promise(res => {
    setTimeout(swap, 480);              // theme flips while the screen is red
    setTimeout(res, 900);
    setTimeout(() => fx.classList.remove('go'), 1600);
  });
}

// Red pill → reality → V3 Real-Sync
const _realSyncV3 = realSync;
realSync = async function (opts = {}) {
  if (!opts.instant && !PHASE.real) await enterReality({ from: $('btn-realsync') });
  else if (opts.instant) enterReality({ animate: false });
  await _realSyncV3(opts);
  $('btn-realsync').innerHTML = '<i class="pill-shine"></i>✓ Reality synced';
};
$('btn-realsync').onclick = () => realSync();

// "+ Add" photos is reality too
const _addPhotosV3 = addPhotos;
addPhotos = async function (opts = {}) {
  if (!opts.instant && !PHASE.real) await enterReality({ from: $('demo-add-tile') });
  return _addPhotosV3(opts);
};

// Onboarding copy points at the pill
const _onboardV3 = onboard;
onboard = async function (opts = {}) {
  await _onboardV3(opts);
  if (!PHASE.real) $('realsync-status').textContent = `📱 ${demo.stash?.photos.length || 0} real photos waiting — take the red pill to bring them in`;
};
$('ob-start').onclick = () => onboard();

// Skipping ahead past Real-Sync means reality, without the cinematic
const _goStepV3 = goStep;
goStep = function (n) {
  if (n >= 3 && !PHASE.real) enterReality({ animate: false });
  _goStepV3(n);
};
window.goStep = goStep;

// ---------------------------------------------------------------- Fleet: the rest of the team's robots
// Demo data: other robots in the workspace, onboarded by teammates. They join the fleet page with a pop-in.
const OTHER_ROBOTS = [
  { id: 'teleop-leader', name: 'Teleop Leader', model: 'SO-101 Leader', img: MEDIA + 'SO101_Leader.webp', photos: 12, status: 'ready',
    counts: { confirmed: 1, suspected: 3, inconclusive: 9, cleared: 12 },
    timeline: [{ label: 'Run 1 (12p)', conf: 1, susp: 3 }], topPriority: '#1 M-8 Bus connector fatigue (days)' },
  { id: 'lab-arm-2', name: 'Lab Arm #2', model: 'SO-101 Follower', img: MEDIA + 'SO101_Follower.webp', photos: 24, status: 'ready',
    counts: { confirmed: 3, suspected: 4, inconclusive: 10, cleared: 8 },
    timeline: [{ label: 'Run 1 (9p)', conf: 1, susp: 2 }, { label: 'Run 2 (24p)', conf: 3, susp: 4 }], topPriority: '#1 F3-1 Base clamp loosening (hours)' },
  { id: 'kitting-cell-a', name: 'Kitting Cell A', model: 'SO-100 Follower', img: MEDIA + 'Leader_And_Follower_SO100.jpg', photos: 31, status: 'ready',
    counts: { confirmed: 0, suspected: 2, inconclusive: 6, cleared: 19 },
    timeline: [{ label: 'Run 1 (18p)', conf: 1, susp: 3 }, { label: 'Run 2 (31p)', conf: 0, susp: 2 }], topPriority: 'Healthy · re-check in 3 days' },
  { id: 'demo-booth-arm', name: 'Demo Booth Arm', model: 'SO-101 Follower', img: MEDIA + 'SO101_Follower.webp', photos: 0, status: 'awaiting_sync',
    counts: { confirmed: 0, suspected: 0, inconclusive: 0, cleared: 0 },
    timeline: [{ label: 'CAD Ready', conf: 0, susp: 0 }], topPriority: 'Awaiting Real-Sync photos' },
];

function renderFleetSummary() {
  const f = state.fleet;
  const active = f.reduce((n, b) => n + b.counts.confirmed + b.counts.suspected, 0);
  const attention = f.filter(b => b.counts.confirmed > 0).length;
  const waiting = f.filter(b => b.status !== 'ready').length;
  const photos = f.reduce((n, b) => n + (b.photos || 0), 0);
  $('fleet-summary').innerHTML = f.length ? `
    <div class="fs-tile"><small>Robots</small><b>${f.length}</b><span>${waiting} awaiting sync</span></div>
    <div class="fs-tile"><small>Need attention</small><b style="color:var(--critical)">${attention}</b><span>with confirmed issues</span></div>
    <div class="fs-tile"><small>Active issues</small><b style="color:var(--high)">${active}</b><span>confirmed + suspected</span></div>
    <div class="fs-tile"><small>Photos analysed</small><b>${photos}</b><span>across the fleet</span></div>` : '';
}

const _renderFleetV3 = renderFleetReports;
renderFleetReports = function () {
  _renderFleetV3();
  renderFleetSummary();
  // mark the robot you onboarded in this session
  const cards = $('fleet-cards').querySelectorAll('.fleet-card');
  state.fleet.forEach((b, i) => cards[i]?.classList.toggle('you', b.id === state.activeBotId));
};

let fleetFilled = false;
async function fillFleet() {
  if (fleetFilled) return;
  fleetFilled = true;
  for (const b of OTHER_ROBOTS) {
    if (state.fleet.some(x => x.id === b.id)) continue;
    state.fleet.push(structuredClone(b));
    renderFleetReports();
    $('fleet-cards').querySelector('.fleet-card:last-child')?.classList.add('pop-in');
    await new Promise(r => setTimeout(r, 260));
  }
  renderBotTiles();
}

const _goStepV4 = goStep;
goStep = function (n) {
  _goStepV4(n);
  if (n === 7) fillFleet();
};
window.goStep = goStep;
