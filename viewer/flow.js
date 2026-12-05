/* Alloyed Forces — Hackathon Demo Flow Controller (viewer/flow.js) */

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = id => document.getElementById(id);

const SEV_ORD = { critical: 0, high: 1, medium: 2, low: 3 };
const TTF_ORD = { immediate: 0, short_term: 1, medium_term: 2, long_term: 3, unknown: 4 };
const STATUS_COL = { confirmed: '#ef4444', suspected: '#f97316', inconclusive: '#64748b', not_detected: '#10b981' };
const CALLOUT_COL = { critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#38bdf8', cleared: '#10b981', info: '#93c5fd' };

const state = {
  step: 1,
  activeBotId: 'so101-follower-01',
  fleet: [
    {
      id: 'so101-follower-01',
      name: 'SO-101 Follower #1',
      model: 'SO-101 Follower',
      img: '../data/SO-ARM100/media/SO101_Follower.webp',
      photos: 37,
      status: 'ready',
      counts: { confirmed: 7, suspected: 8, inconclusive: 12, cleared: 3 },
      timeline: [{ label: 'Run 1 (15p)', conf: 0, susp: 1 }, { label: 'Run 2 (37p)', conf: 7, susp: 8 }],
      topPriority: '#1 E2-1 Unclipped USB (<0.5h)',
    },
    {
      id: 'so101-leader-01',
      name: 'SO-101 Leader #1',
      model: 'SO-101 Leader',
      img: '../data/SO-ARM100/media/SO101_Leader.webp',
      photos: 0,
      status: 'awaiting_sync',
      counts: { confirmed: 0, suspected: 0, inconclusive: 0, cleared: 0 },
      timeline: [{ label: 'CAD Ready', conf: 0, susp: 0 }],
      topPriority: 'Awaiting Real-Sync photos',
    },
  ],
  photos: [],
  report: null,
  photoAnn: new Map(), // priority_rank -> manifest entry
  annotations: null,
  shotlist: null,
  treeModes: [],
  treeCompounds: [],
  runHistory: [],

  // Step states
  rsHighlightAdded: false,
  radialSelectedId: null,
  diagSort: 'priority',
  diagFilter: 'active',
  diagSelectedKey: 'leaf:0',
  diagShowAnn: true,
  diagPhotoIdx: 0,

  dashSelectedKey: 'leaf:0',
  dashShowAnn: true,
  dashPhotoIdx: 0,

  swKey: null,
  swShowAnn: true,
  swPhotoIdx: 0,
};

// ---------- iframe messaging helpers ----------
function ensureIframe(id, srcOverride) {
  const f = $(id);
  if (!f) return null;
  const target = srcOverride || f.dataset.src;
  if (target && !f.getAttribute('src')) {
    f.setAttribute('src', target);
  }
  return f;
}

function postToFrame(id, msg) {
  const f = $(id);
  if (!f) return;
  const send = () => {
    try { f.contentWindow?.postMessage(msg, '*'); } catch { }
  };
  if (f.dataset.loaded === '1') {
    send();
  } else {
    f.addEventListener('load', () => { f.dataset.loaded = '1'; setTimeout(send, 350); }, { once: true });
  }
}

document.querySelectorAll('iframe').forEach(f => {
  f.addEventListener('load', () => { f.dataset.loaded = '1'; });
});

// ---------- global details toggle ----------
$('toggle-details').onchange = e => {
  document.body.classList.toggle('show-details', e.target.checked);
};

// ---------- step navigation ----------
function goStep(n) {
  state.step = n;
  document.querySelectorAll('.step-section').forEach(s => s.classList.toggle('active', s.id === `step-${n}`));
  document.querySelectorAll('.step-btn').forEach(b => {
    const s = +b.dataset.step;
    b.classList.toggle('active', s === n);
    b.classList.toggle('done', s < n);
  });

  if (n === 3) {
    ensureIframe('iframe-fm-3d');
  } else if (n === 4) {
    ensureIframe('iframe-diag-3d');
    selectDiag(state.diagSelectedKey);
  } else if (n === 5) {
    ensureIframe('iframe-dash-3d');
    selectDash(state.dashSelectedKey);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.goStep = goStep;
document.querySelectorAll('.step-btn').forEach(b => { b.onclick = () => goStep(+b.dataset.step); });

// ---------- photo helper for any failure mode ----------
function photoItemsForKey(key) {
  if (!state.report || !key) return [];
  const collectForLeaf = fm => {
    const annEntry = state.photoAnn.get(fm.priority_rank);
    const annList = annEntry?.annotated_photos || [];
    const seen = new Set(annList.map(a => a.photo));
    const items = annList.map(a => ({ ...a, isAnnotated: true }));
    for (const p of fm.evidence_photos || []) {
      if (!seen.has(p)) items.push({ photo: p, annotated_path: null, caption: '', callouts: [], isAnnotated: false });
    }
    return items;
  };

  if (key.startsWith('leaf:')) {
    const fm = state.report.validated_failure_modes[+key.split(':')[1]];
    return fm ? collectForLeaf(fm) : [];
  }
  if (key.startsWith('compound:')) {
    const cid = key.split(':')[1];
    const cp = (state.report.compound_rollups || []).find(c => c.compound_id === cid);
    if (!cp) return [];
    const out = [], seen = new Set();
    for (const tr of cp.triggered_by || []) {
      const m = state.report.validated_failure_modes.find(x => x.failure_mode_id === tr.failure_mode_id && x.part_id === tr.part_id);
      if (!m) continue;
      for (const it of collectForLeaf(m)) {
        const k = it.annotated_path || it.photo;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(it);
      }
    }
    return out;
  }
  return [];
}

function renderIrlPanel({ key, imgId, titleId, toggleId, thumbsId, notesId, showAnn, photoIdx, onSelectIdx }) {
  const items = photoItemsForKey(key);
  const imgEl = $(imgId);
  const titleEl = $(titleId);
  const togEl = $(toggleId);
  const thumbsEl = $(thumbsId);
  const notesEl = notesId ? $(notesId) : null;

  if (!items.length) {
    imgEl.removeAttribute('src');
    imgEl.alt = 'Telemetry / unphotographed mode — no IRL photo';
    titleEl.textContent = 'No IRL photo (telemetry / unphotographed)';
    if (togEl) togEl.classList.add('hidden');
    if (thumbsEl) thumbsEl.innerHTML = '';
    if (notesEl) notesEl.innerHTML = '';
    return;
  }

  const idx = Math.max(0, Math.min(items.length - 1, photoIdx));
  const pi = items[idx];
  const hasAnn = !!pi.annotated_path;
  const useAnn = hasAnn && showAnn;
  imgEl.src = useAnn ? pi.annotated_path : `photos/${encodeURIComponent(pi.photo)}`;
  titleEl.textContent = `${hasAnn ? '★ ' : ''}${pi.photo} (${idx + 1}/${items.length})`;
  if (togEl) {
    togEl.classList.toggle('hidden', !hasAnn);
    togEl.classList.toggle('on', useAnn);
    togEl.textContent = useAnn ? 'Annotated' : 'Original';
  }
  if (notesEl) {
    const callHtml = (pi.callouts || []).map((c, i) =>
      `<div style="margin:3px 0;padding-left:7px;border-left:3px solid ${CALLOUT_COL[c.color_role] || '#60a5fa'}"><b>${i + 1}. ${esc(c.label)}</b> <span style="color:var(--muted)">${esc(c.detail)}</span></div>`
    ).join('');
    notesEl.innerHTML = (pi.caption ? `<div style="margin-bottom:4px;color:#e2e8f0">${esc(pi.caption)}</div>` : '') + callHtml;
  }
  if (thumbsEl) {
    thumbsEl.innerHTML = items.map((it, i) =>
      `<img src="${it.annotated_path && showAnn ? it.annotated_path : `photos/${encodeURIComponent(it.photo)}`}" class="${i === idx ? 'sel' : ''}" data-i="${i}" title="${esc(it.photo)}">`
    ).join('');
    thumbsEl.querySelectorAll('img').forEach(im => { im.onclick = () => onSelectIdx(+im.dataset.i); });
  }
}

// ---------- STEP 1: ONBOARDING ----------
function renderBotTiles() {
  $('bot-tiles').innerHTML = state.fleet.map(b => `
    <div class="bot-tile ${b.id === state.activeBotId ? 'sel' : ''}" data-bot="${esc(b.id)}">
      <img class="bt-img" src="${esc(b.img)}" alt="${esc(b.name)}">
      <div class="bt-foot">
        <div>
          <b>${esc(b.name)}</b>
          <div class="bt-sub">${esc(b.model)}</div>
        </div>
        <span class="badge ${b.status === 'ready' ? 'b-ok' : 'b-inconclusive'}">${b.status === 'ready' ? 'Ready' : 'New'}</span>
      </div>
    </div>`).join('');
  $('bot-tiles').querySelectorAll('.bot-tile').forEach(tile => {
    tile.onclick = () => selectBot(tile.dataset.bot);
  });
}

function selectBot(id) {
  const b = state.fleet.find(x => x.id === id);
  if (!b) return;
  state.activeBotId = id;
  $('nav-bot-name').textContent = b.name;
  $('nav-bot-img').src = b.img;
  $('nav-bot-meta').textContent = b.photos ? `${b.photos} photos · ${b.counts.confirmed + b.counts.suspected} active` : 'Awaiting Real-Sync';
  $('pipe-bot-label').textContent = b.name;
  $('pipe-overall').textContent = b.status === 'ready' ? 'Ready' : 'Ingested';
  $('pipe-overall').className = `badge ${b.status === 'ready' ? 'b-ok' : 'b-suspected'}`;
  renderBotTiles();
}

$('ob-start').onclick = async () => {
  const model = $('ob-model').value.trim() || 'SO-101 Follower';
  const nick = $('ob-nick').value.trim() || `${model} #${state.fleet.length + 1}`;
  const id = nick.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const img = model.toLowerCase().includes('leader')
    ? '../data/SO-ARM100/media/SO101_Leader.webp'
    : '../data/SO-ARM100/media/SO101_Follower.webp';

  if (!state.fleet.some(b => b.id === id)) {
    state.fleet.unshift({
      id, name: nick, model, img, photos: 0, status: 'ingesting',
      counts: { confirmed: 0, suspected: 0, inconclusive: 0, cleared: 0 },
      timeline: [{ label: 'CAD Ready', conf: 0, susp: 0 }],
      topPriority: 'Ready for Real-Sync',
    });
  }
  selectBot(id);
  $('pipe-overall').textContent = 'Ingesting…';
  $('pipe-overall').className = 'badge b-suspected';

  const cards = [...document.querySelectorAll('#ingestion-pipe .pipe-card')];
  const labels = ['1. CAD & URDF', '2. Datasheets', '3. 3D Environment', '4. Failure Map'];
  cards.forEach((c, i) => { c.className = 'pipe-card'; c.querySelector('.p-st').textContent = `○ ${labels[i]}`; });
  for (let i = 0; i < cards.length; i++) {
    cards[i].className = 'pipe-card running';
    cards[i].querySelector('.p-st').textContent = `⟳ ${labels[i]}…`;
    await new Promise(r => setTimeout(r, 340));
    cards[i].className = 'pipe-card done';
    cards[i].querySelector('.p-st').textContent = `✓ ${labels[i]}`;
  }
  const bot = state.fleet.find(b => b.id === id);
  if (bot) bot.status = 'ready';
  selectBot(id);
  renderFleetReports();
};

// ---------- STEP 2: REAL-SYNC ----------
function renderRealSync() {
  const strip = $('photo-library');
  $('photo-lib-count').textContent = state.photos.length;
  strip.innerHTML = `<label class="upload-tile" for="sync-upload"><div><b>+ Add</b><div>photos</div></div></label>` +
    state.photos.map(f => `<img src="photos/${encodeURIComponent(f)}" alt="${esc(f)}" title="${esc(f)}" loading="lazy" onclick="window.open('photos/${encodeURIComponent(f)}','_blank')">`).join('');

  if (!state.shotlist) return;
  const allShots = state.shotlist.batches.flatMap(b => b.shots.map(s => ({ ...s, batchId: b.id, batchTitle: b.title })));
  $('rs-shot-count').textContent = allShots.length;
  $('shot-tiles').innerHTML = allShots.map(s => `
    <div class="shot-tile">
      <img src="shots/${esc(s.id)}.jpg" alt="${esc(s.id)}" loading="lazy">
      <div class="st-body">
        <div class="st-id">${esc(s.id)} · Batch ${esc(s.batchId)}</div>
        <div class="st-title">${esc(s.title)}</div>
        <div class="sub detail-text" style="margin:4px 0 0;font-size:11px">${esc(s.why)}</div>
      </div>
    </div>`).join('');
}

document.querySelectorAll('[data-rstab]').forEach(btn => {
  btn.onclick = () => {
    const tab = btn.dataset.rstab;
    document.querySelectorAll('[data-rstab]').forEach(x => x.classList.toggle('on', x === btn));
    $('rs-panel-missing').classList.toggle('hidden', tab !== 'missing');
    $('rs-panel-cad3d').classList.toggle('hidden', tab !== 'cad3d');
    if (tab === 'cad3d') ensureIframe('iframe-rs-3d');
  };
});

$('btn-highlight-added').onclick = () => {
  state.rsHighlightAdded = !state.rsHighlightAdded;
  const btn = $('btn-highlight-added');
  btn.classList.toggle('on', state.rsHighlightAdded);
  btn.textContent = state.rsHighlightAdded ? '✨ Highlighting Added Items (9 cables + 8 parts)' : '✨ Highlight Added Over Core CAD';
  ensureIframe('iframe-rs-3d');
  postToFrame('iframe-rs-3d', { type: 'setVizMode', vizMode: state.rsHighlightAdded ? 'added' : 'cad', frame: true });
};

$('sync-upload').onchange = e => {
  const n = e.target.files.length;
  if (n) $('realsync-status').textContent = `+${n} new photo(s) staged — click Real-Sync`;
};

$('btn-realsync').onclick = async () => {
  const btn = $('btn-realsync');
  btn.disabled = true;
  $('realsync-status').textContent = 'Syncing photos → tracing cables & components…';
  await new Promise(r => setTimeout(r, 650));
  btn.disabled = false;
  $('realsync-status').textContent = '✓ Synced: 9 cables + 8 components mapped';
  // Flip to 3D CAD preview and highlight added items for maximum demo wow!
  document.querySelector('[data-rstab="cad3d"]').click();
  if (!state.rsHighlightAdded) $('btn-highlight-added').click();
};

// ---------- STEP 3: CIRCULAR RADIAL FAILURE TREE + 3D GLOW ----------
function parseJsConst(html, name) {
  const m = html.match(new RegExp(`const\\s+${name}\\s*=\\s*(\\[[\\s\\S]*?\\n\\]);`));
  if (!m) return [];
  const raw = m[1]
    .replace(/\/\/[^\n]*/g, '')
    .replace(/([\{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":')
    .replace(/,\s*([\]\}])/g, '$1');
  try { return JSON.parse(raw); } catch { return []; }
}

function renderRadialTree() {
  const svg = $('radial-svg');
  const cx = 350, cy = 330;
  const rCat = 128, rLeaf = 248;

  const statusByMode = new Map();
  for (const m of state.report?.validated_failure_modes || []) {
    const prev = statusByMode.get(m.failure_mode_id);
    if (!prev || (m.risk_score ?? 0) > (prev.risk_score ?? 0)) statusByMode.set(m.failure_mode_id, m);
  }
  const activeComp = new Map((state.report?.compound_rollups || []).map(c => [c.compound_id, c]));

  const branches = [
    { key: 'servo', label: 'Servos', color: '#38bdf8', items: state.treeModes.filter(m => m.category === 'servo') },
    { key: 'printed', label: 'Printed', color: '#f0883e', items: state.treeModes.filter(m => m.category === 'printed') },
    { key: 'electronics', label: 'Elec & Bus', color: '#60a5fa', items: state.treeModes.filter(m => m.category === 'electronics') },
    { key: 'fastener', label: 'Fasteners', color: '#eab308', items: state.treeModes.filter(m => m.category === 'fastener') },
    {
      key: 'compound', label: 'Compound', color: '#a855f7',
      items: state.treeCompounds.map(c => ({ id: c.id, title: c.title, isCompound: true })),
    },
  ];

  const totalItems = branches.reduce((n, b) => n + b.items.length, 0) || 1;
  let cursor = -Math.PI / 2;
  const gap = 0.08;
  const usable = Math.PI * 2 - gap * branches.length;

  let edgesHtml = '';
  let nodesHtml = '';

  // Subtle concentric guide rings
  edgesHtml += `<circle cx="${cx}" cy="${cy}" r="${rCat}" fill="none" stroke="#222834" stroke-dasharray="4 4"/>`;
  edgesHtml += `<circle cx="${cx}" cy="${cy}" r="${rLeaf}" fill="none" stroke="#222834" stroke-dasharray="3 5"/>`;

  for (const br of branches) {
    const span = usable * (br.items.length / totalItems);
    const midA = cursor + span / 2;
    const bx = cx + Math.cos(midA) * rCat;
    const by = cy + Math.sin(midA) * rCat;

    // Hub -> Category spoke
    edgesHtml += `<line x1="${cx}" y1="${cy}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${br.color}" stroke-opacity="0.45" stroke-width="2"/>`;

    // Category hub pill
    nodesHtml += `<g class="rad-cat">
      <circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="22" fill="#161b22" stroke="${br.color}" stroke-width="2"/>
      <text x="${bx.toFixed(1)}" y="${(by + 3.5).toFixed(1)}" text-anchor="middle" fill="#e6edf3" font-size="9.5" font-weight="700">${esc(br.label)}</text>
    </g>`;

    br.items.forEach((it, i) => {
      const a = br.items.length === 1 ? midA : cursor + (span * (i + 0.5)) / br.items.length;
      const lx = cx + Math.cos(a) * rLeaf;
      const ly = cy + Math.sin(a) * rLeaf;
      const ctrlR = (rCat + rLeaf) / 2;
      const mx = cx + Math.cos((midA + a) / 2) * ctrlR;
      const my = cy + Math.sin((midA + a) / 2) * ctrlR;

      let fill = '#64748b';
      let liveStatus = 'inconclusive';
      if (it.isCompound) {
        const hit = activeComp.get(it.id);
        fill = hit ? (hit.risk_level === 'critical' ? '#ef4444' : hit.risk_level === 'high' ? '#f97316' : '#a855f7') : '#3b4252';
        liveStatus = hit ? hit.risk_level : 'nominal';
      } else {
        const live = statusByMode.get(it.id);
        if (live) {
          fill = STATUS_COL[live.status] || '#64748b';
          liveStatus = live.status;
        }
      }

      edgesHtml += `<path d="M ${bx.toFixed(1)} ${by.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)}" fill="none" stroke="${fill}" stroke-opacity="0.55" stroke-width="1.5"/>`;

      const deg = (a * 180) / Math.PI;
      const leftHalf = Math.cos(a) < -0.05;
      const rot = leftHalf ? deg + 180 : deg;
      const tx = cx + Math.cos(a) * (rLeaf + 15);
      const ty = cy + Math.sin(a) * (rLeaf + 15);
      const anchor = leftHalf ? 'end' : 'start';
      const selCls = state.radialSelectedId === it.id ? ' sel' : '';

      nodesHtml += `<g class="rad-node${selCls}" data-mode="${esc(it.id)}" data-title="${esc(it.title)}" data-status="${esc(liveStatus)}">
        <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="${liveStatus === 'confirmed' ? 9 : 7.5}" fill="${fill}" stroke="#0e1116" stroke-width="1.5"/>
        <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" transform="rotate(${rot.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)})" dominant-baseline="central" text-anchor="${anchor}" fill="${liveStatus === 'confirmed' ? '#fff' : '#cbd5e1'}" font-size="10" font-weight="${liveStatus === 'confirmed' || liveStatus === 'suspected' ? '700' : '500'}">${esc(it.id)}</text>
      </g>`;
    });

    cursor += span + gap;
  }

  // Center robot hub
  nodesHtml += `<g id="rad-center" style="cursor:pointer">
    <circle cx="${cx}" cy="${cy}" r="36" fill="#161b22" stroke="#f0883e" stroke-width="2.5"/>
    <text x="${cx}" y="${cy - 3}" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">SO-101</text>
    <text x="${cx}" y="${cy + 12}" text-anchor="middle" fill="#8b949e" font-size="9">27 + 9 modes</text>
  </g>`;

  svg.innerHTML = edgesHtml + nodesHtml;

  svg.querySelectorAll('.rad-node').forEach(g => {
    g.onclick = () => {
      const id = g.dataset.mode;
      state.radialSelectedId = id;
      renderRadialTree();
      ensureIframe('iframe-fm-3d');
      postToFrame('iframe-fm-3d', { type: 'focusModeId', modeId: id });
      const live = statusByMode.get(id) || activeComp.get(id);
      $('radial-info').innerHTML = `
        <span class="badge ${id.startsWith('C-') ? 'b-compound' : 'b-mode'}">${esc(id)}</span>
        <b>${esc(g.dataset.title)}</b>
        ${live?.status ? `<span class="badge b-${esc(live.status)}">${esc(live.status === 'not_detected' ? 'cleared' : live.status)}</span>` : ''}
        ${live?.part_id ? `<code>${esc(live.part_id)}</code>` : ''}
        ${live?.time_to_failure_estimate ? `<span style="color:#fde68a;margin-left:auto">⏱ ${esc(live.time_to_failure_estimate)}</span>` : ''}`;
    };
  });
  $('rad-center').onclick = () => {
    state.radialSelectedId = null;
    renderRadialTree();
    postToFrame('iframe-fm-3d', { type: 'resetView' });
    $('radial-info').textContent = 'Showing whole robot — click any mode on the circular tree to glow its 3D parts.';
  };
}

$('fm-reset-3d').onclick = () => {
  state.radialSelectedId = null;
  renderRadialTree();
  postToFrame('iframe-fm-3d', { type: 'resetView' });
};

// ---------- STEP 4: UN-SQUISHED DIAGNOSE ----------
function getSortedLeaves(filterMode, sortMode) {
  if (!state.report) return [];
  let items = state.report.validated_failure_modes.map((m, idx) => ({ m, idx }));
  if (filterMode === 'active') items = items.filter(({ m }) => m.status === 'confirmed' || m.status === 'suspected');
  else if (filterMode === 'soon') items = items.filter(({ m }) => m.ttf_bucket === 'immediate' || m.ttf_bucket === 'short_term');

  items.sort((a, b) => {
    const A = a.m, B = b.m;
    if (sortMode === 'ttf') return (TTF_ORD[A.ttf_bucket] ?? 9) - (TTF_ORD[B.ttf_bucket] ?? 9) || A.ttf_hours_min - B.ttf_hours_min || B.risk_score - A.risk_score;
    if (sortMode === 'severity') return (SEV_ORD[A.severity] ?? 9) - (SEV_ORD[B.severity] ?? 9) || B.severity_score - A.severity_score || B.risk_score - A.risk_score;
    return A.priority_rank - B.priority_rank;
  });
  return items;
}

function renderDiagList() {
  const box = $('diag-list');
  if (!state.report) return;
  if (state.diagFilter === 'compound') {
    box.innerHTML = (state.report.compound_rollups || []).map(cp => {
      const key = `compound:${cp.compound_id}`;
      return `<div class="mini-card ${state.diagSelectedKey === key ? 'sel' : ''} sev-border-${cp.risk_level === 'critical' ? 'critical' : 'high'}" data-key="${esc(key)}">
        <div class="mc-top">
          <span class="badge b-compound">${esc(cp.compound_id)}</span>
          <span class="badge sev-${cp.risk_level === 'critical' ? 'critical' : 'high'}">${esc(cp.risk_level)}</span>
        </div>
        <div class="mc-title">${esc(cp.title)}</div>
        <div class="sub detail-text" style="margin:4px 0 0;font-size:11px">${esc(cp.why)}</div>
      </div>`;
    }).join('');
  } else {
    const list = getSortedLeaves(state.diagFilter, state.diagSort);
    box.innerHTML = list.map(({ m, idx }) => {
      const key = `leaf:${idx}`;
      return `<div class="mini-card ${state.diagSelectedKey === key ? 'sel' : ''} sev-border-${esc(m.severity)}" data-key="${esc(key)}">
        <div class="mc-top">
          <b style="color:#93c5fd;font-size:11px">#${m.priority_rank}</b>
          <span class="badge b-mode">${esc(m.failure_mode_id)}</span>
          <span class="badge b-${esc(m.status)}">${esc(m.status === 'not_detected' ? 'cleared' : m.status)}</span>
          <span class="badge sev-${esc(m.severity)}">${esc(m.severity)}</span>
        </div>
        <div class="mc-title">${esc(m.part_id)} · ${esc(m.failure_mode_title.split('(')[0].trim())}</div>
        <div class="mc-ttf">⏱ ${esc(m.time_to_failure_estimate)}</div>
        <div class="sub detail-text" style="margin:4px 0 0;font-size:11px">${esc(m.summary)}</div>
      </div>`;
    }).join('');
  }
  box.querySelectorAll('.mini-card').forEach(c => { c.onclick = () => selectDiag(c.dataset.key); });
}

function selectDiag(key) {
  state.diagSelectedKey = key;
  state.diagPhotoIdx = 0;
  renderDiagList();
  postToFrame('iframe-diag-3d', { type: 'focusFailure', key });
  updateDiagIrl();
}

function updateDiagIrl() {
  renderIrlPanel({
    key: state.diagSelectedKey,
    imgId: 'diag-irl-img',
    titleId: 'diag-irl-title',
    toggleId: 'diag-ann-toggle',
    thumbsId: 'diag-irl-thumbs',
    notesId: 'diag-irl-notes',
    showAnn: state.diagShowAnn,
    photoIdx: state.diagPhotoIdx,
    onSelectIdx: i => { state.diagPhotoIdx = i; updateDiagIrl(); },
  });
}

document.querySelectorAll('#diag-sort-pills button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('#diag-sort-pills button').forEach(x => x.classList.toggle('on', x === b));
    state.diagSort = b.dataset.dsort;
    renderDiagList();
  };
});
document.querySelectorAll('#diag-filter-pills button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('#diag-filter-pills button').forEach(x => x.classList.toggle('on', x === b));
    state.diagFilter = b.dataset.df;
    renderDiagList();
  };
});
$('diag-ann-toggle').onclick = () => { state.diagShowAnn = !state.diagShowAnn; updateDiagIrl(); };
$('diag-zoom-btn').onclick = () => openSubWindow(state.diagSelectedKey);
$('diag-irl-wrap').onclick = () => openSubWindow(state.diagSelectedKey);

// ---------- STEP 5: TOP LIKELY PROBLEMS (SIDE-BY-SIDE 3D + IRL) ----------
function renderDashList() {
  if (!state.report) return;
  const limit = +$('dash-top-n').value;
  const sortMode = $('dash-sort').value;
  const list = getSortedLeaves('all', sortMode).slice(0, limit);

  $('dash-list').innerHTML = list.map(({ m, idx }) => {
    const key = `leaf:${idx}`;
    return `<div class="mini-card ${state.dashSelectedKey === key ? 'sel' : ''} sev-border-${esc(m.severity)}" data-key="${esc(key)}">
      <div class="mc-top">
        <b style="color:#93c5fd;font-size:12px">#${m.priority_rank}</b>
        <span class="badge b-mode">${esc(m.failure_mode_id)}</span>
        <span class="badge b-${esc(m.status)}">${esc(m.status === 'not_detected' ? 'cleared' : m.status)}</span>
        <span class="badge sev-${esc(m.severity)}">${esc(m.severity)}</span>
        <span style="margin-left:auto;font-size:11px;color:var(--muted)">Risk <b>${m.risk_score}</b></span>
      </div>
      <div class="mc-title">${esc(m.part_id)} · ${esc(m.failure_mode_title)}</div>
      <div class="mc-ttf">⏱ ${esc(m.time_to_failure_estimate)}</div>
      <div class="dash-fix-bar">→ ${esc(m.recommended_action.split('.')[0])}.</div>
    </div>`;
  }).join('');

  $('dash-list').querySelectorAll('.mini-card').forEach(c => { c.onclick = () => selectDash(c.dataset.key); });
}

function selectDash(key) {
  state.dashSelectedKey = key;
  state.dashPhotoIdx = 0;
  renderDashList();
  postToFrame('iframe-dash-3d', { type: 'focusFailure', key });
  updateDashIrl();
}

function updateDashIrl() {
  renderIrlPanel({
    key: state.dashSelectedKey,
    imgId: 'dash-irl-img',
    titleId: 'dash-irl-title',
    toggleId: 'dash-ann-toggle',
    thumbsId: 'dash-irl-thumbs',
    notesId: null,
    showAnn: state.dashShowAnn,
    photoIdx: state.dashPhotoIdx,
    onSelectIdx: i => { state.dashPhotoIdx = i; updateDashIrl(); },
  });
}

$('dash-top-n').onchange = renderDashList;
$('dash-sort').onchange = () => {
  renderDashList();
  const top = getSortedLeaves('all', $('dash-sort').value)[0];
  if (top) selectDash(`leaf:${top.idx}`);
};
$('dash-ann-toggle').onclick = () => { state.dashShowAnn = !state.dashShowAnn; updateDashIrl(); };
$('dash-zoom-btn').onclick = () => openSubWindow(state.dashSelectedKey);
$('dash-irl-wrap').onclick = () => openSubWindow(state.dashSelectedKey);

// ---------- STEP 6: I HAVE THIS PROBLEM + OVERLAY SUB-WINDOW ----------
const DEBUG_PLAYBOOKS = [
  { keys: ['camera', 'usb', 'disconnect', 'video', 'uvc', 'jst', 'lens'], triage: 'Camera USB drop / exposed module', modes: ['E2-1', 'E1-3', 'F2-1', 'P-6'], check: 'Check OS USB disconnect logs while flexing elbow + inspect C2 JST pins (P4)' },
  { keys: ['limp', 'dead', 'stopped', 'no motion', 'wrist', 'bus', 'unresponsive'], triage: 'Cascading or single-joint bus loss (C-2 / C-1)', modes: ['E4-2', 'E4-1', 'M-8', 'E1-3', 'E1-2'], check: 'Run D-BUS ping across IDs 1–6 to isolate first dead servo + inspect connector (P4)' },
  { keys: ['jaw', 'grip', 'grasp', 'slip', 'drop', 'crack', 'horn'], triage: 'Gripper grasp loss / jaw crack (C-5)', modes: ['P-1', 'M-9', 'F1-1', 'M-2'], check: 'Raking-light check on P10 M6 horn web (135650) + grasp test video (V6)' },
  { keys: ['base', 'rock', 'lift', 'tip', 'clamp', 'table'], triage: 'Base instability under reach torque (C-9)', modes: ['F3-1', 'E1-3', 'E4-1'], check: 'Bolt/clamp unused front base flange holes + fast-reach base check (V8)' },
  { keys: ['sag', 'hot', 'heat', 'thermal', 'overheat', 'hold', 'warp'], triage: 'Thermal shutdown or PLA heat creep (C-6)', modes: ['M-4', 'P-2', 'E3-1'], check: 'Poll STS3215 Current_temperature (0x3F) during 2-min hold + IR spot-check (T0)' },
];

function runDebug(query) {
  const low = query.trim().toLowerCase();
  if (!low) return;
  const pb = DEBUG_PLAYBOOKS.find(p => p.keys.some(k => low.includes(k))) || {
    triage: 'General observational triage',
    modes: ['E2-1', 'E4-2', 'E1-3', 'P-1', 'F3-1'],
    check: 'Record whole-arm reproduction video (V0) + run D-BUS scan (IDs 1–6)',
  };

  const matched = [];
  for (const mid of pb.modes) {
    (state.report?.validated_failure_modes || []).forEach((m, idx) => {
      if (m.failure_mode_id === mid) matched.push({ m, idx });
    });
  }
  matched.sort((a, b) => b.m.risk_score - a.m.risk_score);

  $('debug-result').innerHTML = `
    <div style="background:var(--panel2);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:8px;padding:12px">
      <div class="row" style="justify-content:space-between;margin-bottom:8px">
        <b>${esc(pb.triage)}</b>
        <span style="font-size:12px;color:#93c5fd">Next check: ${esc(pb.check)}</span>
      </div>
      <table>
        <thead><tr><th>Mode</th><th>Part</th><th>Status</th><th>TTF</th><th>Fix</th><th></th></tr></thead>
        <tbody>
          ${matched.slice(0, 5).map(({ m, idx }) => `<tr>
            <td><span class="badge b-mode">${esc(m.failure_mode_id)}</span></td>
            <td><code>${esc(m.part_id)}</code></td>
            <td><span class="badge b-${esc(m.status)}">${esc(m.status === 'not_detected' ? 'cleared' : m.status)}</span></td>
            <td style="color:#fde68a;font-size:11.5px">${esc(m.time_to_failure_estimate)}</td>
            <td style="font-size:12px">${esc(m.recommended_action.split('.')[0])}.</td>
            <td><button class="mini primary" onclick="openSubWindow('leaf:${idx}')">3D + IRL</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

$('debug-ask').onclick = () => runDebug($('debug-input').value);
$('debug-input').addEventListener('keydown', e => { if (e.key === 'Enter') runDebug($('debug-input').value); });
document.querySelectorAll('#debug-chips .chip-btn').forEach(b => {
  b.onclick = () => { $('debug-input').value = b.dataset.q; runDebug(b.dataset.q); };
});

// ---------- FLOATING 3D + IRL SUB-WINDOW MODAL ----------
function openSubWindow(key) {
  if (!state.report || !key) return;
  state.swKey = key;
  state.swPhotoIdx = 0;
  state.swShowAnn = true;

  let fm = null;
  if (key.startsWith('leaf:')) fm = state.report.validated_failure_modes[+key.split(':')[1]];
  else if (key.startsWith('compound:')) {
    const cp = (state.report.compound_rollups || []).find(c => c.compound_id === key.split(':')[1]);
    if (cp) fm = { failure_mode_id: cp.compound_id, status: 'confirmed', severity: cp.risk_level === 'critical' ? 'critical' : 'high', failure_mode_title: cp.title, time_to_failure_estimate: `Max Risk ${cp.max_risk_score}` };
  }
  if (!fm) return;

  $('sw-mode').textContent = fm.failure_mode_id;
  $('sw-status').textContent = fm.status === 'not_detected' ? 'cleared' : fm.status;
  $('sw-status').className = `badge b-${fm.status}`;
  $('sw-sev').textContent = fm.severity;
  $('sw-sev').className = `badge sev-${fm.severity}`;
  $('sw-title').textContent = `${fm.part_id ? fm.part_id + ' · ' : ''}${fm.failure_mode_title}`;
  $('sw-ttf').textContent = fm.time_to_failure_estimate ? `⏱ ${fm.time_to_failure_estimate}` : '';

  $('subwin-modal').classList.remove('hidden');

  const f = $('iframe-sw-3d');
  const src = `failures.html?canvas=1#select=${encodeURIComponent(key)}`;
  if (!f.getAttribute('src')) {
    f.setAttribute('src', src);
  } else {
    postToFrame('iframe-sw-3d', { type: 'focusFailure', key });
  }
  updateSubWinIrl();
}
window.openSubWindow = openSubWindow;

function updateSubWinIrl() {
  const items = photoItemsForKey(state.swKey);
  const cur = items[state.swPhotoIdx];
  $('sw-raw-link').href = cur ? `../docs/robot real images/${encodeURIComponent(cur.photo)}` : '#';
  renderIrlPanel({
    key: state.swKey,
    imgId: 'sw-irl-img',
    titleId: 'sw-irl-title',
    toggleId: 'sw-ann-toggle',
    thumbsId: 'sw-irl-thumbs',
    notesId: 'sw-irl-callouts',
    showAnn: state.swShowAnn,
    photoIdx: state.swPhotoIdx,
    onSelectIdx: i => { state.swPhotoIdx = i; updateSubWinIrl(); },
  });
}

function closeSubWindow() { $('subwin-modal').classList.add('hidden'); }
$('sw-close').onclick = closeSubWindow;
$('sw-ann-toggle').onclick = () => { state.swShowAnn = !state.swShowAnn; updateSubWinIrl(); };
$('subwin-modal').addEventListener('click', e => { if (e.target === $('subwin-modal')) closeSubWindow(); });
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeSubWindow(); });

// ---------- STEP 7: FLEET CARDS WITH PER-ROBOT VIZ ----------
function renderFleetReports() {
  $('fleet-cards').innerHTML = state.fleet.map(b => {
    const c = b.counts || { confirmed: 0, suspected: 0, inconclusive: 0, cleared: 0 };
    const total = Math.max(1, c.confirmed + c.suspected + c.inconclusive + c.cleared);
    const tl = b.timeline || [];
    const maxY = Math.max(4, ...tl.map(t => t.conf + t.susp));
    const bars = tl.map((t, i) => {
      const x = 20 + i * 90;
      const hConf = Math.round((t.conf / maxY) * 48);
      const hSusp = Math.round((t.susp / maxY) * 48);
      return `
        <rect x="${x}" y="${58 - hConf - hSusp}" width="26" height="${hSusp}" rx="3" fill="#f97316"/>
        <rect x="${x}" y="${58 - hConf}" width="26" height="${hConf}" rx="3" fill="#ef4444"/>
        <text x="${x + 13}" y="72" text-anchor="middle" fill="#8b949e" font-size="9">${esc(t.label)}</text>
        <text x="${x + 13}" y="${Math.max(10, 54 - hConf - hSusp)}" text-anchor="middle" fill="#e6edf3" font-size="9.5" font-weight="700">${t.conf + t.susp}</text>`;
    }).join('');

    return `<div class="fleet-card">
      <div class="fc-top">
        <img src="${esc(b.img)}" alt="${esc(b.name)}">
        <div>
          <div class="row" style="justify-content:space-between">
            <b>${esc(b.name)}</b>
            <span class="badge ${b.status === 'ready' ? 'b-ok' : 'b-inconclusive'}">${b.status === 'ready' ? 'Active' : 'No sync'}</span>
          </div>
          <div class="sub" style="margin:2px 0 6px;font-size:11.5px">${esc(b.model)} · ${b.photos} photos</div>
          <div class="health-bar" title="Confirmed / Suspected / Inconclusive / Cleared">
            <div class="hb-seg" style="width:${(c.confirmed / total) * 100}%;background:var(--critical)"></div>
            <div class="hb-seg" style="width:${(c.suspected / total) * 100}%;background:var(--high)"></div>
            <div class="hb-seg" style="width:${(c.inconclusive / total) * 100}%;background:#475569"></div>
            <div class="hb-seg" style="width:${(c.cleared / total) * 100}%;background:var(--ok)"></div>
          </div>
          <div style="font-size:11px;color:var(--muted)">
            <b style="color:var(--critical)">${c.confirmed}</b> conf · <b style="color:var(--high)">${c.suspected}</b> susp · <b style="color:var(--ok)">${c.cleared}</b> cleared
          </div>
        </div>
      </div>
      <div class="fc-viz">
        <div class="row" style="justify-content:space-between;align-items:center">
          <svg width="210" height="78" viewBox="0 0 210 78">${bars}</svg>
          <div style="text-align:right;font-size:11.5px">
            <div style="color:var(--muted)">Top risk</div>
            <div style="color:#fde68a;font-weight:600;margin:2px 0 6px">${esc(b.topPriority)}</div>
            <button class="mini primary" onclick="selectBot('${esc(b.id)}');goStep(5)">Inspect →</button>
          </div>
        </div>
      </div>
    </div>`;
  }).join('');

  $('history-body').innerHTML = state.runHistory.map(r => `<tr>
    <td><code>${esc(r.run_id)}</code></td>
    <td>${esc(r.prompt)}</td>
    <td>${r.counts.images_assessed}/${r.counts.images_tagged}</td>
    <td><b style="color:var(--critical)">${r.counts.confirmed}</b></td>
    <td><b style="color:var(--high)">${r.counts.suspected}</b></td>
    <td><a href="../reports/${esc(r.run_id)}/report.html" target="_blank">Open ↗</a></td>
  </tr>`).join('');
}

// ---------- bootstrap ----------
async function init() {
  const [photos, rep, pAnn, ann, shots, treeHtml, run1, run2] = await Promise.all([
    fetch('/api/photos').then(r => r.ok ? r.json() : []).catch(() => []),
    fetch('inspection_report.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch('photo_annotations.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch('annotations.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch('shotlist.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch('../docs/failure_tree.html', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => ''),
    fetch('../reports/20261205-030520/report.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch('../reports/20261205-032405/report.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
  ]);

  state.photos = photos;
  state.report = rep;
  state.annotations = ann;
  state.shotlist = shots;
  state.runHistory = [run2, run1].filter(Boolean);
  if (pAnn?.entries) state.photoAnn = new Map(pAnn.entries.map(e => [e.priority_rank, e]));

  if (treeHtml) {
    for (const [cname, cat] of [['MOTOR_MODES', 'servo'], ['PRINT_MODES', 'printed'], ['ELEC_MODES', 'electronics'], ['FASTENER_MODES', 'fastener']]) {
      for (const m of parseJsConst(treeHtml, cname)) {
        state.treeModes.push({ id: m[0], title: m[1], mechanism: m[2], detections: m[3] || [], category: cat });
      }
    }
    state.treeCompounds = parseJsConst(treeHtml, 'COMPOUND');
  }

  renderBotTiles();
  selectBot('so101-follower-01');
  renderRealSync();
  renderRadialTree();
  renderDiagList();
  renderDashList();
  renderFleetReports();
}

if (!window.FLOW_DEMO) init();
