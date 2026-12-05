import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import URDFLoader from 'urdf-loader';

const URDF_URL = '../data/SO-ARM100/Simulation/SO101/so101_new_calib_camera.urdf';
const ANN_URL = 'annotations.json';
const REPORT_URL = 'inspection_report.json';
const PHOTO_ANN_URL = 'photo_annotations.json';

// Canonical URDF STL -> part catalog IDs (matches viewer/app.js & docs/PARTS_CATALOG.md)
const PARTS = {
  base_so101_v2: ['P1', 'Base'],
  base_motor_holder_so101_v1: ['P2', 'Base motor holder'],
  motor_holder_so101_base_v1: ['P3', 'Shoulder motor holder'],
  rotation_pitch_so101_v1: ['P4', 'Rotation pitch'],
  upper_arm_so101_v1: ['P5', 'Upper arm'],
  under_arm_so101_v1: ['P6', 'Under arm'],
  motor_holder_so101_wrist_v1: ['P7', 'Wrist motor holder'],
  wrist_roll_pitch_so101_v2: ['P8', 'Wrist roll/pitch'],
  wrist_roll_follower_so101_v1: ['P9', 'Gripper body'],
  moving_jaw_so101_v1: ['P10', 'Moving jaw'],
  waveshare_mounting_plate_so101_v2: ['P11', 'Driver board plate'],
  wrist_camera_mount_so101_v1: ['C1', 'Wrist camera mount'],
  wrist_camera_so101_v1: ['C2', 'Wrist camera (32x32 UVC)'],
};
const SERVO_BY_LINK = {
  base_link: ['M1', 'Servo M1 (shoulder_pan)'],
  shoulder_link: ['M2', 'Servo M2 (shoulder_lift)'],
  upper_arm_link: ['M3', 'Servo M3 (elbow_flex)'],
  lower_arm_link: ['M4', 'Servo M4 (wrist_flex)'],
  wrist_link: ['M5', 'Servo M5 (wrist_roll)'],
  gripper_link: ['M6', 'Servo M6 (gripper)'],
};
const JOINTS = ['shoulder_pan', 'shoulder_lift', 'elbow_flex', 'wrist_flex', 'wrist_roll', 'gripper'];

const SEV_COLORS = { critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#38bdf8' };
const TTF_COLORS = { immediate: '#ef4444', short_term: '#f97316', medium_term: '#3b82f6', long_term: '#10b981', unknown: '#64748b' };
const SEV_ORD = { critical: 0, high: 1, medium: 2, low: 3 };
const TTF_ORD = { immediate: 0, short_term: 1, medium_term: 2, long_term: 3, unknown: 4 };
const ST_ORD = { confirmed: 0, suspected: 1, inconclusive: 2, not_detected: 3 };

const el = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const URL_PARAMS = new URLSearchParams(location.search);
const IS_CANVAS_ONLY = URL_PARAMS.get('canvas') === '1';
const START_CAD_MODE = URL_PARAMS.get('cad') === '1';
if (IS_CANVAS_ONLY) document.body.classList.add('canvas-only');

// ---------- state ----------
let robot = null;
let doc = { pose: {}, wires: [], components: [], notes: [] };
let report = null;
let photoAnnotations = new Map(); // priority_rank -> manifest entry
let showAnnotatedPhoto = true;
let activePhotoItems = []; // [{ photo, annotated_path?, caption?, callouts?, isAnnotated }]
let activePhotoIndex = 0;
let activePhotoContextTitle = '';
let vizMode = START_CAD_MODE ? 'cad' : 'severity'; // 'severity' | 'ttf' | 'cad' | 'added'
let activeTab = 'leaf'; // 'leaf' | 'compound'
let statusFilter = 'active';
let searchQuery = '';
let selectedKey = null; // e.g. 'leaf:0' or 'compound:C-1'
let pickedEntity = null; // { kind: 'part'|'wire'|'component', id, label }
let poseDirty = true;

// 3D entity registries
const partMeshes = new Map();     // partId -> [THREE.Mesh]
const wireMeshes = new Map();     // wireId -> { group, tube, wire, baseColor, baseRadius }
const compMeshes = new Map();     // compId -> { mesh, comp, baseColor }
const labelGroup = new THREE.Group();
const wireGroup = new THREE.Group();
const highlightedMats = [];       // materials currently pulsing
// Demo hooks (driven by postMessage from flow-v3): progressive reveal + flashing
let addedRevealCount = Infinity;  // 'added' mode: show only the first N added items (wires → components → C1/C2)
let heatLimit = Infinity;         // heatmap mode: only failures with priority_rank <= N count
let flashMode = false;            // strong blink instead of the soft pulse

// Smooth camera tween
let camTween = null;

// ---------- Three.js setup ----------
const wrap = el('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
wrap.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.inset = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
wrap.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#14171f');
const camera = new THREE.PerspectiveCamera(45, 1, 0.005, 20);
camera.position.set(0.45, 0.35, 0.45);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.14, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.14;
controls.addEventListener('start', () => { camTween = null; });

scene.add(new THREE.HemisphereLight('#ffffff', '#3a4256', 1.65));
const keyLight = new THREE.DirectionalLight('#ffffff', 2.0);
keyLight.position.set(1.2, 2.2, 1.5);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight('#9ec5ff', 0.9);
fillLight.position.set(-1.5, 0.9, -1.2);
scene.add(fillLight);
scene.add(new THREE.GridHelper(1, 20, '#303646', '#1e222d'));

const world = new THREE.Group();
world.rotation.x = -Math.PI / 2; // URDF Z-up -> Three Y-up
scene.add(world);
scene.add(wireGroup);
scene.add(labelGroup);

function linkOf(o) { while (o && !o.isURDFLink) o = o.parent; return o; }
function getLink(name) { return robot?.links[name]; }

// ---------- mapping failure modes -> 3D parts, cables, and extra components ----------
function parsePartTokens(str) {
  return String(str || '').split(/[\s,/]+/).map(s => s.trim()).filter(Boolean);
}

function classifyWire(w) {
  const n = (w.name || '').toLowerCase();
  const id = w.id;
  if (n.includes('camera usb')) return { id, role: 'camera_usb', code: 'E2', joints: ['C2', 'P9', 'P8', 'P6', 'P5', 'P3'] };
  if (n.includes('usb-c')) return { id, role: 'board_usbc', code: 'E2', joints: ['E1', 'P11'] };
  if (n.includes('power') || n.includes('dc barrel')) return { id, role: 'dc_power', code: 'E3', joints: ['E1', 'E3', 'P11'] };
  if (n.includes('board') && n.includes('m1')) return { id, role: 'bus_b_m1', code: 'E4', joints: ['E1', 'M1', 'P1'] };
  if (n.includes('m1') && n.includes('m2')) return { id, role: 'bus_m1_m2', code: 'E4', joints: ['M1', 'M2', 'P3', 'P4'] };
  if (n.includes('m2') && n.includes('m3')) return { id, role: 'bus_m2_m3', code: 'E4', joints: ['M2', 'M3', 'P3', 'P5'] };
  if (n.includes('m3') && n.includes('m4')) return { id, role: 'bus_m3_m4', code: 'E4', joints: ['M3', 'M4', 'P6'] };
  if (n.includes('m4') && n.includes('m5')) return { id, role: 'bus_m4_m5', code: 'E4', joints: ['M4', 'M5', 'P7', 'P8'] };
  if (n.includes('m5') && n.includes('m6')) return { id, role: 'bus_m5_m6', code: 'E4', joints: ['M5', 'M6', 'P8', 'P9'] };
  return { id, role: 'other', code: 'E4', joints: [] };
}

function classifyComponent(c) {
  const n = (c.name || '').toLowerCase();
  if (n.includes('waveshare') || n.includes('driver board')) return { id: c.id, role: 'driver_board', code: 'E1' };
  if (n.includes('jst') || n.includes('heat-shrink')) return { id: c.id, role: 'cam_jst', code: 'C2' };
  if (n.includes('glue') || n.includes('putty')) return { id: c.id, role: 'putty_blob', code: 'F2' };
  if (n.includes('clamp')) return { id: c.id, role: 'table_clamp', code: 'F3' };
  return { id: c.id, role: 'other', code: '' };
}

function resolveTargetsForFailure(fm) {
  const parts = new Set();
  const wires = new Set();
  const comps = new Set();

  const tokens = parsePartTokens(fm.part_id);
  const fmid = (fm.failure_mode_id || '').toUpperCase();
  const text = `${fm.failure_mode_title || ''} ${fm.part_name || ''} ${fm.summary || ''}`.toLowerCase();

  for (const t of tokens) {
    if (partMeshes.has(t)) parts.add(t);
  }

  const wireInfos = (doc.wires || []).map(classifyWire);
  const compInfos = (doc.components || []).map(classifyComponent);

  const addWiresByRole = roles => wireInfos.filter(w => roles.includes(w.role)).forEach(w => wires.add(w.id));
  const addCompsByRole = roles => compInfos.filter(c => roles.includes(c.role)).forEach(c => comps.add(c.id));

  // Camera USB / camera JST / bare PCB
  if (fmid === 'E2-1' || (fmid === 'E1-3' && tokens.includes('C2'))) {
    addWiresByRole(['camera_usb']);
    addCompsByRole(['cam_jst']);
    parts.add('C2');
  }
  // Driver board (Waveshare) + overhanging USB-C & DC barrel jack
  if (tokens.includes('E1') || tokens.includes('P11') || fmid === 'E1-1' || fmid === 'E1-2') {
    addCompsByRole(['driver_board']);
    parts.add('P11');
    if (fmid === 'E1-3') addWiresByRole(['board_usbc', 'dc_power', 'bus_b_m1']);
    if (fmid === 'E1-1' || fmid === 'E1-2') addWiresByRole(['board_usbc', 'bus_b_m1']);
  }
  // Power supply (E3-1 / E3-2)
  if (fmid === 'E3-1' || fmid === 'E3-2' || tokens.includes('E3')) {
    addWiresByRole(['dc_power', 'bus_b_m1', 'bus_m1_m2', 'bus_m2_m3', 'bus_m3_m4', 'bus_m4_m5', 'bus_m5_m6']);
    addCompsByRole(['driver_board']);
    ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'].forEach(m => { if (partMeshes.has(m)) parts.add(m); });
  }
  // Bus cable pinch/snag/duplicate ID (E4-1, E4-2, E4-3) & connector fatigue (M-8)
  if (fmid === 'E4-2') {
    addWiresByRole(['bus_m5_m6', 'bus_m4_m5', 'bus_m3_m4', 'bus_m2_m3']);
  } else if (fmid === 'E4-1') {
    addWiresByRole(['bus_b_m1', 'bus_m2_m3', 'bus_m5_m6']);
  } else if (fmid === 'E4-3') {
    addWiresByRole(['bus_b_m1', 'bus_m1_m2', 'bus_m2_m3', 'bus_m3_m4', 'bus_m4_m5', 'bus_m5_m6']);
  } else if (fmid === 'M-8') {
    addWiresByRole(['bus_m5_m6', 'bus_m4_m5', 'bus_m2_m3']);
  }
  // Putty blobs / camera mount fasteners (F2-1)
  if (fmid === 'F2-1' || text.includes('putty') || text.includes('glue')) {
    addCompsByRole(['putty_blob']);
  }
  // Table clamps (F3-1)
  if (fmid === 'F3-1' || text.includes('table clamp') || text.includes('c-clamp')) {
    addCompsByRole(['table_clamp']);
    parts.add('P1');
  }
  // Cantilevered camera impact (P-6 on C1/C2)
  if (fmid === 'P-6' && (tokens.includes('C1') || tokens.includes('C2'))) {
    addCompsByRole(['cam_jst']);
  }

  return { parts: [...parts], wires: [...wires], comps: [...comps] };
}

function resolveTargetsForCompound(comp) {
  const parts = new Set(), wires = new Set(), comps = new Set();
  for (const trig of comp.triggered_by || []) {
    const match = (report?.validated_failure_modes || []).find(
      m => m.failure_mode_id === trig.failure_mode_id && m.part_id === trig.part_id
    );
    const t = resolveTargetsForFailure(match || trig);
    t.parts.forEach(x => parts.add(x));
    t.wires.forEach(x => wires.add(x));
    t.comps.forEach(x => comps.add(x));
  }
  return { parts: [...parts], wires: [...wires], comps: [...comps] };
}

// ---------- build 3D wires & components ----------
function wireWorldPoints(points) {
  const out = [];
  for (const pt of points || []) {
    const link = getLink(pt.link);
    if (!link) continue;
    out.push(link.localToWorld(new THREE.Vector3().fromArray(pt.p)));
  }
  return out;
}

function buildWires() {
  for (const [, entry] of wireMeshes) {
    entry.group.traverse(c => { if (c.geometry) c.geometry.dispose(); });
    entry.group.removeFromParent();
  }
  wireMeshes.clear();
  for (const w of doc.wires || []) {
    const g = new THREE.Group();
    wireGroup.add(g);
    wireMeshes.set(w.id, { group: g, tube: null, wire: w, baseColor: w.color || '#ff8a3d', baseRadius: w.radius || 0.0016 });
  }
  updateWireGeometries();
}

function updateWireGeometries(activeWireSet = null) {
  if (!robot) return;
  robot.updateMatrixWorld(true);
  for (const [id, entry] of wireMeshes) {
    if (entry.tube) {
      entry.tube.geometry.dispose();
      entry.tube.removeFromParent();
      entry.tube = null;
    }
    const pts = wireWorldPoints(entry.wire.points);
    if (pts.length < 2) continue;
    const isActive = activeWireSet && activeWireSet.has(id);
    const radius = isActive ? entry.baseRadius * 1.95 : entry.baseRadius * 1.15;
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, Math.max(28, pts.length * 14), radius, 10, false);
    const mat = new THREE.MeshStandardMaterial({
      color: entry.baseColor,
      roughness: 0.4,
      metalness: 0.05,
    });
    const tube = new THREE.Mesh(geo, mat);
    tube.userData.pick = { kind: 'wire', id, label: entry.wire.name };
    entry.group.add(tube);
    entry.tube = tube;
    entry.midPoint = curve.getPoint(0.5);
  }
}

function buildComponents() {
  for (const [, entry] of compMeshes) {
    entry.mesh.geometry.dispose();
    entry.mesh.removeFromParent();
  }
  compMeshes.clear();
  for (const c of doc.components || []) {
    const link = getLink(c.link);
    if (!link) continue;
    const s = c.size || [0.02, 0.02, 0.01];
    let geo;
    if (c.shape === 'cylinder') {
      geo = new THREE.CylinderGeometry(s[0] / 2, s[0] / 2, s[2], 24);
      geo.rotateX(Math.PI / 2);
    } else {
      geo = new THREE.BoxGeometry(s[0], s[1], s[2]);
    }
    const mat = new THREE.MeshStandardMaterial({
      color: c.color || '#4caf50',
      roughness: 0.5,
      transparent: true,
      opacity: c.opacity ?? 0.9,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.fromArray(c.pos || [0, 0, 0]);
    mesh.rotation.set(...(c.rpy || [0, 0, 0]).map(Number), 'XYZ');
    mesh.userData.pick = { kind: 'component', id: c.id, label: c.name };
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.25 })
    );
    mesh.add(edges);
    link.add(mesh);
    compMeshes.set(c.id, { mesh, comp: c, baseColor: c.color || '#4caf50' });
  }
}

// ---------- entity -> worst active failure mode lookup ----------
function failuresForEntity(kind, id) {
  if (!report) return [];
  return (report.validated_failure_modes || []).filter(fm => {
    if (!selectedKey && fm.priority_rank > heatLimit) return false;
    const t = fm._targets;
    if (!t) return false;
    if (kind === 'part') return t.parts.includes(id);
    if (kind === 'wire') return t.wires.includes(id);
    if (kind === 'component') return t.comps.includes(id);
    return false;
  });
}

function worstActiveFailure(list) {
  const active = list.filter(x => x.status === 'confirmed' || x.status === 'suspected');
  const pool = active.length ? active : list;
  if (!pool.length) return null;
  if (vizMode === 'ttf') {
    return [...pool].sort((a, b) => (TTF_ORD[a.ttf_bucket] ?? 9) - (TTF_ORD[b.ttf_bucket] ?? 9) || a.ttf_hours_min - b.ttf_hours_min || b.risk_score - a.risk_score)[0];
  }
  return [...pool].sort((a, b) => (ST_ORD[a.status] ?? 9) - (ST_ORD[b.status] ?? 9) || (SEV_ORD[a.severity] ?? 9) - (SEV_ORD[b.severity] ?? 9) || b.risk_score - a.risk_score)[0];
}

function colorForFailure(fm) {
  if (!fm) return null;
  if (fm.status === 'not_detected') return '#10b981';
  if (vizMode === 'ttf') return TTF_COLORS[fm.ttf_bucket] || '#64748b';
  if (fm.status === 'inconclusive') return '#64748b';
  return SEV_COLORS[fm.severity] || '#eab308';
}

// ---------- apply 3D styling (whole-robot heatmap OR focused failure mode) ----------
function clearLabels() {
  for (const c of [...labelGroup.children]) {
    if (c.isCSS2DObject) c.element.remove();
    c.removeFromParent();
  }
}

function addLabel(worldPos, badge, text, color, onClick) {
  const div = document.createElement('div');
  div.className = 'label3d';
  div.style.setProperty('--c', color);
  div.innerHTML = `<b>${esc(badge)}</b>${esc(text)}`;
  if (onClick) div.addEventListener('pointerdown', e => { e.stopPropagation(); onClick(); });
  const obj = new CSS2DObject(div);
  obj.position.copy(worldPos);
  labelGroup.add(obj);
}

function meshWorldCenter(obj) {
  const b = new THREE.Box3().setFromObject(obj);
  return b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3());
}

function applyVisualState() {
  if (!robot || !report) return;
  highlightedMats.length = 0;
  clearLabels();

  const ghostEnabled = el('opt-ghost').checked;
  let focusTargets = null;
  let focusColor = '#ef4444';
  let focusTitle = '';

  // Special Real-Sync CAD & "Highlight Added Over Core CAD" modes
  if (!selectedKey && (vizMode === 'cad' || vizMode === 'added')) {
    const highlightAdded = vizMode === 'added';
    const allWireIds = new Set(wireMeshes.keys());
    updateWireGeometries(highlightAdded ? allWireIds : null);
    robot.updateMatrixWorld(true);
    // reveal order: wires, components, then camera parts C1/C2
    const revealOrder = [...[...wireMeshes.keys()].map(k => 'w:' + k), ...[...compMeshes.keys()].map(k => 'c:' + k), 'p:C1', 'p:C2'];
    const shown = k => !highlightAdded || revealOrder.indexOf(k) < addedRevealCount;
    for (const [wid, entry] of wireMeshes) if (entry.tube) entry.tube.visible = shown('w:' + wid);
    for (const [cid, entry] of compMeshes) entry.mesh.visible = shown('c:' + cid);
    const basePrintColor = new THREE.Color(doc.settings?.printColor || '#3fc1d6');

    for (const [pid, meshes] of partMeshes) {
      const isAddedCam = pid === 'C1' || pid === 'C2';
      for (const m of meshes) {
        m.visible = !isAddedCam || shown('p:' + pid);
        const isServo = m.userData.kind === 'servo';
        const defaultCol = isServo ? new THREE.Color('#23262e') : pid === 'C2' ? new THREE.Color('#2b303a') : basePrintColor;
        if (highlightAdded && !isAddedCam) {
          m.material.color.copy(defaultCol).lerp(new THREE.Color('#2a2f3a'), 0.72);
          m.material.emissive.set('#000000');
          m.material.emissiveIntensity = 0;
          m.material.transparent = true;
          m.material.opacity = 0.2;
          m.material.depthWrite = false;
        } else if (highlightAdded && isAddedCam) {
          m.material.color.set('#38bdf8');
          m.material.emissive.set('#38bdf8');
          m.material.emissiveIntensity = 0.45;
          m.material.transparent = false;
          m.material.opacity = 1;
          m.material.depthWrite = true;
          highlightedMats.push(m.material);
        } else {
          m.material.color.copy(defaultCol);
          m.material.emissive.set('#000000');
          m.material.emissiveIntensity = 0;
          m.material.transparent = false;
          m.material.opacity = 1;
          m.material.depthWrite = true;
        }
        m.material.needsUpdate = true;
      }
      if (highlightAdded && isAddedCam && meshes[0] && shown('p:' + pid)) {
        addLabel(meshWorldCenter(meshes[0]), 'ADDED', `${pid} ${meshes[0].userData.partName}`, '#38bdf8');
      }
    }

    for (const [wid, entry] of wireMeshes) {
      if (!entry.tube) continue;
      const mat = entry.tube.material;
      mat.transparent = false;
      mat.opacity = 1;
      if (highlightAdded) {
        const isUsb = (entry.wire.name || '').toLowerCase().includes('usb');
        const col = isUsb ? '#f0883e' : '#fb923c';
        mat.color.set(col);
        mat.emissive.set(col);
        mat.emissiveIntensity = 0.65;
        highlightedMats.push(mat);
        if (entry.midPoint && shown('w:' + wid)) addLabel(entry.midPoint, 'CABLE', entry.wire.name.split('(')[0].trim(), col);
      } else {
        mat.color.set(entry.baseColor);
        mat.emissive.set(entry.baseColor);
        mat.emissiveIntensity = 0.12;
      }
      mat.needsUpdate = true;
    }

    for (const [cid, entry] of compMeshes) {
      const mat = entry.mesh.material;
      mat.transparent = false;
      mat.opacity = 0.95;
      if (highlightAdded) {
        mat.color.set('#a855f7');
        mat.emissive.set('#a855f7');
        mat.emissiveIntensity = 0.55;
        highlightedMats.push(mat);
        const name = entry.comp.name || '';
        if (shown('c:' + cid) && !name.includes('blob 2') && !name.includes('blob 3') && !name.includes('blob 4')) {
          addLabel(meshWorldCenter(entry.mesh), 'ADDED', name.replace('blob 1', 'putty blobs (4x)'), '#c084fc');
        }
      } else {
        mat.color.set(entry.baseColor);
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
      mat.needsUpdate = true;
    }
    return;
  }

  for (const [, meshes] of partMeshes) for (const m of meshes) m.visible = true;
  for (const [, entry] of compMeshes) entry.mesh.visible = true;

  if (selectedKey) {
    if (selectedKey.startsWith('leaf:')) {
      const fm = report.validated_failure_modes[+selectedKey.split(':')[1]];
      if (fm) {
        focusTargets = fm._targets;
        focusColor = colorForFailure(fm) || '#f97316';
        focusTitle = `${fm.failure_mode_id}`;
      }
    } else if (selectedKey.startsWith('compound:')) {
      const cid = selectedKey.split(':')[1];
      const cp = (report.compound_rollups || []).find(c => c.compound_id === cid);
      if (cp) {
        focusTargets = cp._targets;
        focusColor = cp.risk_level === 'critical' ? '#ef4444' : cp.risk_level === 'high' ? '#f97316' : '#a855f7';
        focusTitle = cp.compound_id;
      }
    }
  }

  const activeWires = focusTargets ? new Set(focusTargets.wires) : null;
  updateWireGeometries(activeWires);
  robot.updateMatrixWorld(true);

  const focusBox = new THREE.Box3();
  const basePrintColor = new THREE.Color(doc.settings?.printColor || '#3fc1d6');

  // 1. Style URDF printed parts & servos
  for (const [pid, meshes] of partMeshes) {
    const isFocused = focusTargets ? focusTargets.parts.includes(pid) : false;
    const fms = failuresForEntity('part', pid);
    const worst = worstActiveFailure(fms);
    const activeOnly = fms.filter(x => x.status === 'confirmed' || x.status === 'suspected');

    for (const m of meshes) {
      const isServo = m.userData.kind === 'servo';
      const defaultCol = isServo ? new THREE.Color('#23262e') : m.userData.kind === 'camera' && pid === 'C2' ? new THREE.Color('#2b303a') : basePrintColor;

      if (focusTargets) {
        if (isFocused) {
          m.material.color.set(focusColor);
          m.material.emissive.set(focusColor);
          m.material.emissiveIntensity = 0.42;
          m.material.transparent = false;
          m.material.opacity = 1;
          m.material.depthWrite = true;
          highlightedMats.push(m.material);
          focusBox.expandByObject(m);
        } else {
          m.material.color.copy(defaultCol).lerp(new THREE.Color('#2a2f3a'), ghostEnabled ? 0.72 : 0.2);
          m.material.emissive.set('#000000');
          m.material.emissiveIntensity = 0;
          m.material.transparent = ghostEnabled;
          m.material.opacity = ghostEnabled ? 0.16 : 0.9;
          m.material.depthWrite = !ghostEnabled;
        }
      } else {
        // Whole-robot heatmap mode
        m.material.transparent = false;
        m.material.opacity = 1;
        m.material.depthWrite = true;
        if (activeOnly.length) {
          const col = colorForFailure(worst);
          m.material.color.set(col);
          m.material.emissive.set(col);
          m.material.emissiveIntensity = worst.severity === 'critical' || worst.ttf_bucket === 'immediate' ? 0.35 : 0.2;
          if (worst.severity === 'critical' || worst.ttf_bucket === 'immediate') highlightedMats.push(m.material);
        } else if (worst && worst.status === 'not_detected') {
          m.material.color.copy(defaultCol).lerp(new THREE.Color('#10b981'), 0.28);
          m.material.emissive.set('#064e3b');
          m.material.emissiveIntensity = 0.08;
        } else {
          m.material.color.copy(defaultCol).lerp(new THREE.Color('#475569'), 0.35);
          m.material.emissive.set('#000000');
          m.material.emissiveIntensity = 0;
        }
      }
      m.material.needsUpdate = true;
    }

    if (focusTargets && isFocused && meshes[0]) {
      addLabel(meshWorldCenter(meshes[0]), pid, meshes[0].userData.partName || pid, focusColor, () => pick3DEntity('part', pid, `${pid} · ${meshes[0].userData.partName}`));
    }
  }

  // 2. Style traced 3D cables
  for (const [wid, entry] of wireMeshes) {
    if (!entry.tube) continue;
    const mat = entry.tube.material;
    const isFocused = focusTargets ? focusTargets.wires.includes(wid) : false;
    const fms = failuresForEntity('wire', wid);
    const worst = worstActiveFailure(fms);
    const activeOnly = fms.filter(x => x.status === 'confirmed' || x.status === 'suspected');

    if (focusTargets) {
      if (isFocused) {
        mat.color.set(focusColor);
        mat.emissive.set(focusColor);
        mat.emissiveIntensity = 0.65;
        mat.transparent = false;
        mat.opacity = 1;
        highlightedMats.push(mat);
        focusBox.expandByObject(entry.tube);
        if (entry.midPoint) {
          addLabel(entry.midPoint, 'CABLE', entry.wire.name, focusColor, () => pick3DEntity('wire', wid, entry.wire.name));
        }
      } else {
        mat.color.set('#394050');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
        mat.transparent = ghostEnabled;
        mat.opacity = ghostEnabled ? 0.14 : 0.6;
      }
    } else {
      mat.transparent = false;
      mat.opacity = 1;
      if (activeOnly.length) {
        const col = colorForFailure(worst);
        mat.color.set(col);
        mat.emissive.set(col);
        mat.emissiveIntensity = 0.55;
        if (worst.severity === 'critical' || worst.ttf_bucket === 'immediate') highlightedMats.push(mat);
      } else {
        mat.color.set(entry.baseColor);
        mat.emissive.set(entry.baseColor);
        mat.emissiveIntensity = 0.1;
      }
    }
    mat.needsUpdate = true;
  }

  // 3. Style extra 3D components (Waveshare board, clamps, JST junction, 4 putty blobs)
  for (const [cid, entry] of compMeshes) {
    const mat = entry.mesh.material;
    const isFocused = focusTargets ? focusTargets.comps.includes(cid) : false;
    const fms = failuresForEntity('component', cid);
    const worst = worstActiveFailure(fms);
    const activeOnly = fms.filter(x => x.status === 'confirmed' || x.status === 'suspected');

    if (focusTargets) {
      if (isFocused) {
        mat.color.set(focusColor);
        mat.emissive.set(focusColor);
        mat.emissiveIntensity = 0.55;
        mat.transparent = false;
        mat.opacity = 1;
        highlightedMats.push(mat);
        focusBox.expandByObject(entry.mesh);
        addLabel(meshWorldCenter(entry.mesh), 'ITEM', entry.comp.name, focusColor, () => pick3DEntity('component', cid, entry.comp.name));
      } else {
        mat.color.set('#373d4a');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
        mat.transparent = ghostEnabled;
        mat.opacity = ghostEnabled ? 0.14 : 0.7;
      }
    } else {
      mat.transparent = false;
      mat.opacity = 0.92;
      if (activeOnly.length) {
        const col = colorForFailure(worst);
        mat.color.set(col);
        mat.emissive.set(col);
        mat.emissiveIntensity = 0.45;
        if (worst.severity === 'critical' || worst.ttf_bucket === 'immediate') highlightedMats.push(mat);
      } else {
        mat.color.set(entry.baseColor);
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    }
    mat.needsUpdate = true;
  }

  // In whole-robot heatmap mode, show top 5 critical/confirmed 3D labels
  if (!focusTargets) {
    const topHot = Number.isFinite(heatLimit)
      ? (report.validated_failure_modes || []).filter(m => (m.status === 'confirmed' || m.status === 'suspected') && m.priority_rank <= heatLimit).slice(-6)
      : (report.validated_failure_modes || []).filter(m => m.status === 'confirmed').slice(0, 6);
    const placed = new Set();
    for (const fm of topHot) {
      const t = fm._targets;
      let pos = null;
      if (t.comps.length && compMeshes.has(t.comps[0])) pos = meshWorldCenter(compMeshes.get(t.comps[0]).mesh);
      else if (t.wires.length && wireMeshes.get(t.wires[0])?.midPoint) pos = wireMeshes.get(t.wires[0]).midPoint.clone();
      else if (t.parts.length && partMeshes.get(t.parts[0])?.[0]) pos = meshWorldCenter(partMeshes.get(t.parts[0])[0]);
      if (!pos) continue;
      const bucket = `${Math.round(pos.x * 20)},${Math.round(pos.y * 20)},${Math.round(pos.z * 20)}`;
      if (placed.has(bucket)) continue;
      placed.add(bucket);
      const idx = report.validated_failure_modes.indexOf(fm);
      addLabel(pos, `#${fm.priority_rank} ${fm.failure_mode_id}`, fm.part_id, colorForFailure(fm) || '#ef4444', () => selectFailure(`leaf:${idx}`));
    }
  } else if (el('opt-autofocus').checked && !focusBox.isEmpty()) {
    tweenCameraToBox(focusBox);
  }
}

function tweenCameraToBox(box) {
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 0.045);
  const dist = Math.min(0.85, Math.max(0.18, radius * 2.9));
  const dir = camera.position.clone().sub(controls.target);
  if (dir.lengthSq() < 1e-5) dir.set(0.6, 0.45, 0.7);
  dir.normalize();
  camTween = {
    t: 0,
    startPos: camera.position.clone(),
    endPos: center.clone().addScaledVector(dir, dist),
    startTarget: controls.target.clone(),
    endTarget: center,
  };
}

function frameWholeRobot() {
  if (!robot) return;
  robot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(robot);
  for (const [, e] of wireMeshes) if (e.tube) box.expandByObject(e.tube);
  for (const [, e] of compMeshes) box.expandByObject(e.mesh);
  const c = box.getCenter(new THREE.Vector3());
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  const d = Math.max(0.45, r * 2.4);
  camTween = {
    t: 0,
    startPos: camera.position.clone(),
    endPos: c.clone().add(new THREE.Vector3(0.55, 0.42, 0.72).normalize().multiplyScalar(d)),
    startTarget: controls.target.clone(),
    endTarget: c,
  };
}

// ---------- UI rendering ----------
function renderLegend() {
  const box = el('legend-box');
  if (vizMode === 'ttf') {
    box.innerHTML = `
      <span><i class="dot" style="background:#ef4444"></i>Immediate (&lt;1h)</span>
      <span><i class="dot" style="background:#f97316"></i>Short-term (2–30h)</span>
      <span><i class="dot" style="background:#3b82f6"></i>Medium (30–250h)</span>
      <span><i class="dot" style="background:#10b981"></i>Long / Cleared</span>`;
  } else {
    box.innerHTML = `
      <span><i class="dot" style="background:#ef4444"></i>Critical severity</span>
      <span><i class="dot" style="background:#f97316"></i>High severity</span>
      <span><i class="dot" style="background:#eab308"></i>Medium severity</span>
      <span><i class="dot" style="background:#10b981"></i>Cleared / intact</span>`;
  }
}

function getFilteredLeaves() {
  let list = (report?.validated_failure_modes || []).map((m, idx) => ({ m, idx }));
  if (pickedEntity) {
    list = list.filter(({ m }) => {
      const t = m._targets;
      if (!t) return false;
      if (pickedEntity.kind === 'part') return t.parts.includes(pickedEntity.id);
      if (pickedEntity.kind === 'wire') return t.wires.includes(pickedEntity.id);
      if (pickedEntity.kind === 'component') return t.comps.includes(pickedEntity.id);
      return false;
    });
  } else if (statusFilter === 'active') {
    list = list.filter(({ m }) => m.status === 'confirmed' || m.status === 'suspected');
  } else if (statusFilter === 'soon') {
    list = list.filter(({ m }) => m.ttf_bucket === 'immediate' || m.ttf_bucket === 'short_term');
  } else if (statusFilter === 'cables') {
    list = list.filter(({ m }) => (m._targets?.wires.length || 0) > 0 || (m._targets?.comps.length || 0) > 0 || m.failure_mode_id.startsWith('E') || m.failure_mode_id === 'M-8');
  } else if (statusFilter === 'cleared') {
    list = list.filter(({ m }) => m.status === 'not_detected');
  }

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    list = list.filter(({ m }) => `${m.failure_mode_id} ${m.failure_mode_title} ${m.part_id} ${m.part_name} ${m.summary} ${m.time_to_failure_estimate}`.toLowerCase().includes(q));
  }

  const sortMode = el('sort-select').value;
  list.sort((a, b) => {
    const A = a.m, B = b.m;
    if (sortMode === 'severity') return (SEV_ORD[A.severity] ?? 9) - (SEV_ORD[B.severity] ?? 9) || B.severity_score - A.severity_score || B.risk_score - A.risk_score;
    if (sortMode === 'ttf') return (TTF_ORD[A.ttf_bucket] ?? 9) - (TTF_ORD[B.ttf_bucket] ?? 9) || A.ttf_hours_min - B.ttf_hours_min || B.risk_score - A.risk_score;
    if (sortMode === 'risk') return B.risk_score - A.risk_score || A.ttf_hours_min - B.ttf_hours_min;
    if (sortMode === 'status') return (ST_ORD[A.status] ?? 9) - (ST_ORD[B.status] ?? 9) || B.risk_score - A.risk_score;
    return A.priority_rank - B.priority_rank;
  });
  return list;
}

function renderList() {
  const box = el('fm-list');
  if (!report) return;

  if (activeTab === 'compound') {
    const comps = report.compound_rollups || [];
    box.innerHTML = comps.map(cp => {
      const key = `compound:${cp.compound_id}`;
      const t = cp._targets || { parts: [], wires: [], comps: [] };
      return `<div class="fm-card ${selectedKey === key ? 'sel' : ''} sev-border-${cp.risk_level === 'critical' ? 'critical' : cp.risk_level === 'high' ? 'high' : 'medium'}" data-key="${esc(key)}">
        <div class="head">
          <span class="badge b-compound">${esc(cp.compound_id)}</span>
          <span class="badge sev-${cp.risk_level === 'critical' ? 'critical' : cp.risk_level === 'high' ? 'high' : 'medium'}">${esc(cp.risk_level)}</span>
          <span class="risk">Max Risk <b>${cp.max_risk_score}</b></span>
        </div>
        <div class="title">${esc(cp.title)}</div>
        <div class="parts-line">3D highlights: ${t.parts.length} parts · ${t.wires.length} cables · ${t.comps.length} components</div>
        <div class="summary">${esc(cp.why)}</div>
      </div>`;
    }).join('') || '<div class="sub">No active compound failure modes.</div>';
  } else {
    const items = getFilteredLeaves();
    box.innerHTML = items.map(({ m, idx }) => {
      const key = `leaf:${idx}`;
      const t = m._targets || { parts: [], wires: [], comps: [] };
      const wireNames = t.wires.map(id => wireMeshes.get(id)?.wire.name.split('(')[0].trim()).filter(Boolean);
      const compCount = t.comps.length;
      const annEntry = photoAnnotations.get(m.priority_rank);
      const annCount = annEntry?.annotated_photos?.length || 0;
      const highlightMeta = [
        t.parts.length ? `${t.parts.join(', ')}` : '',
        wireNames.length ? `⚡ ${wireNames.length} cable${wireNames.length > 1 ? 's' : ''}` : '',
        compCount ? `◆ ${compCount} item${compCount > 1 ? 's' : ''}` : '',
        annCount ? `📷 ${annCount} annotated` : '',
      ].filter(Boolean).join(' · ');

      return `<div class="fm-card ${selectedKey === key ? 'sel' : ''} sev-border-${esc(m.severity)}" data-key="${esc(key)}">
        <div class="head">
          <span class="rank">#${m.priority_rank}</span>
          <span class="badge b-${esc(m.status)}">${esc(m.status === 'not_detected' ? 'cleared' : m.status)}</span>
          <span class="badge sev-${esc(m.severity)}">${esc(m.severity)}</span>
          <span class="badge b-mode">${esc(m.failure_mode_id)}</span>
          <span class="risk">Risk <b>${m.risk_score}</b></span>
        </div>
        <div class="title">${esc(m.failure_mode_title)}</div>
        <div class="ttf-pill">⏱ ${esc(m.time_to_failure_estimate)}</div>
        <div class="parts-line">${esc(highlightMeta || m.part_id)}</div>
        <div class="summary">${esc(m.summary)}</div>
      </div>`;
    }).join('') || '<div class="sub">No failure modes match this filter.</div>';
  }

  box.querySelectorAll('.fm-card').forEach(card => {
    card.onclick = () => selectFailure(selectedKey === card.dataset.key ? null : card.dataset.key);
  });
}

function renderFocusBanner() {
  const banner = el('focus-banner');
  const drawer = el('photo-drawer');
  if (!selectedKey || !report) {
    banner.classList.add('hidden');
    drawer.classList.add('hidden');
    return;
  }

  let item = null, targets = null, photoItems = [], color = '#ef4444';
  if (selectedKey.startsWith('leaf:')) {
    item = report.validated_failure_modes[+selectedKey.split(':')[1]];
    if (!item) return;
    targets = item._targets;
    photoItems = buildPhotoItemsForLeaf(item);
    activePhotoContextTitle = `#${item.priority_rank} ${item.failure_mode_id} · ${item.failure_mode_title}`;
    color = colorForFailure(item) || '#f97316';
    banner.style.borderLeftColor = color;
    banner.innerHTML = `
      <div class="fb-head">
        <span class="badge b-mode">${esc(item.failure_mode_id)}</span>
        <span class="badge b-${esc(item.status)}">${esc(item.status === 'not_detected' ? 'cleared' : item.status)}</span>
        <span class="badge sev-${esc(item.severity)}">${esc(item.severity)} (${item.severity_score}/10)</span>
        <span style="margin-left:auto;font-size:11px;color:#93c5fd">Rank #${item.priority_rank} · Risk <b>${item.risk_score}</b></span>
        <button class="mini" id="fb-close">✕</button>
      </div>
      <div class="fb-title">${esc(item.failure_mode_title)}</div>
      <div class="ttf-pill">⏱ ${esc(item.time_to_failure_estimate)}</div>
      <div class="fb-body">${esc(item.summary)}</div>
      ${item.ttf_rationale ? `<div class="fb-body" style="color:var(--muted)"><b>TTF basis:</b> ${esc(item.ttf_rationale)}</div>` : ''}
      <div class="fb-fix"><b>Recommended fix:</b> ${esc(item.recommended_action)}</div>
      <div class="fb-targets">${renderTargetChips(targets)}</div>`;
  } else if (selectedKey.startsWith('compound:')) {
    const cid = selectedKey.split(':')[1];
    item = (report.compound_rollups || []).find(c => c.compound_id === cid);
    if (!item) return;
    targets = item._targets;
    color = '#8b5cf6';
    banner.style.borderLeftColor = color;
    activePhotoContextTitle = `${item.compound_id} · ${item.title}`;
    const seen = new Set();
    for (const tr of item.triggered_by || []) {
      const m = report.validated_failure_modes.find(x => x.failure_mode_id === tr.failure_mode_id && x.part_id === tr.part_id);
      if (!m) continue;
      for (const pi of buildPhotoItemsForLeaf(m)) {
        const key = `${pi.annotated_path || pi.photo}`;
        if (seen.has(key)) continue;
        seen.add(key);
        photoItems.push(pi);
      }
    }
    banner.innerHTML = `
      <div class="fb-head">
        <span class="badge b-compound">${esc(item.compound_id)}</span>
        <span class="badge sev-${item.risk_level === 'critical' ? 'critical' : item.risk_level === 'high' ? 'high' : 'medium'}">${esc(item.risk_level)} risk</span>
        <span style="margin-left:auto;font-size:11px;color:#c4b5fd">Max Leaf Risk <b>${item.max_risk_score}</b></span>
        <button class="mini" id="fb-close">✕</button>
      </div>
      <div class="fb-title">${esc(item.title)}</div>
      <div class="fb-body">${esc(item.why)}</div>
      <div class="fb-body" style="color:var(--muted)"><b>Triggered by:</b> ${(item.triggered_by || []).map(t => `${esc(t.failure_mode_id)} on ${esc(t.part_id)} (${esc(t.status)})`).join(' · ')}</div>
      <div class="fb-targets">${renderTargetChips(targets)}</div>`;
  }

  banner.classList.remove('hidden');
  el('fb-close').onclick = () => selectFailure(null);

  if (photoItems.length) {
    activePhotoItems = photoItems;
    activePhotoIndex = 0;
    drawer.classList.remove('hidden');
    showEvidencePhoto(0);
  } else {
    activePhotoItems = [];
    drawer.classList.add('hidden');
  }
}

function renderTargetChips(t) {
  if (!t) return '';
  const chips = [];
  for (const pid of t.parts) {
    const mesh = partMeshes.get(pid)?.[0];
    chips.push(`<span class="chip part">Part: ${esc(pid)}${mesh?.userData.partName ? ' · ' + esc(mesh.userData.partName) : ''}</span>`);
  }
  for (const wid of t.wires) {
    const w = wireMeshes.get(wid)?.wire;
    if (w) chips.push(`<span class="chip wire">Cable: ${esc(w.name)}</span>`);
  }
  for (const cid of t.comps) {
    const c = compMeshes.get(cid)?.comp;
    if (c) chips.push(`<span class="chip comp">Item: ${esc(c.name)}</span>`);
  }
  return chips.join('') || '<span class="chip">No direct 3D mesh (telemetry / off-arm power)</span>';
}

function buildPhotoItemsForLeaf(fm) {
  const annEntry = photoAnnotations.get(fm.priority_rank);
  const annList = annEntry?.annotated_photos || [];
  const annByPhoto = new Map(annList.map(a => [a.photo, a]));
  const items = [];
  // Put the 1-2 annotated IRL key photos FIRST
  for (const a of annList) {
    items.push({ ...a, isAnnotated: true });
  }
  // Then include remaining raw evidence photos
  for (const fname of fm.evidence_photos || []) {
    if (!annByPhoto.has(fname)) {
      items.push({ photo: fname, annotated_path: null, caption: '', callouts: [], isAnnotated: false });
    }
  }
  return items;
}

const CALLOUT_BORDER = { critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#38bdf8', cleared: '#10b981', info: '#93c5fd' };

function photoSrcFor(pi, useAnnotated) {
  if (useAnnotated && pi.annotated_path) return pi.annotated_path;
  return 'photos/' + encodeURIComponent(pi.photo);
}

function showEvidencePhoto(index) {
  if (!activePhotoItems.length) return;
  activePhotoIndex = Math.max(0, Math.min(activePhotoItems.length - 1, index));
  const pi = activePhotoItems[activePhotoIndex];
  const hasAnn = !!pi.annotated_path;
  const useAnn = hasAnn && showAnnotatedPhoto;

  el('pd-title').textContent = `IRL ${hasAnn ? '★ ' : ''}(${activePhotoIndex + 1}/${activePhotoItems.length}): ${pi.photo}`;
  const tog = el('pd-toggle-ann');
  tog.classList.toggle('hidden', !hasAnn);
  tog.classList.toggle('on', useAnn);
  tog.textContent = useAnn ? 'Annotated' : 'Original';

  const main = el('pd-main');
  main.src = photoSrcFor(pi, useAnn);
  main.onclick = () => openLightbox();

  const capEl = el('pd-caption');
  if (pi.caption) { capEl.textContent = pi.caption; capEl.classList.remove('hidden'); }
  else capEl.classList.add('hidden');

  const callEl = el('pd-callouts');
  if (pi.callouts?.length) {
    callEl.innerHTML = pi.callouts.map((c, i) =>
      `<li style="border-left-color:${CALLOUT_BORDER[c.color_role] || '#60a5fa'}"><b>${i + 1}. ${esc(c.label)}</b> — ${esc(c.detail)}</li>`
    ).join('');
    callEl.classList.remove('hidden');
  } else {
    callEl.classList.add('hidden');
  }

  const strip = el('pd-strip');
  strip.innerHTML = activePhotoItems.map((it, i) => `
    <div class="pd-thumb ${i === activePhotoIndex ? 'sel' : ''}" data-i="${i}" title="${esc(it.photo)}${it.isAnnotated ? ' (Annotated IRL key view)' : ''}">
      <img src="${photoSrcFor(it, it.isAnnotated && showAnnotatedPhoto)}" alt="${esc(it.photo)}">
      ${it.isAnnotated ? '<span class="star">★</span>' : ''}
    </div>`).join('');
  strip.querySelectorAll('.pd-thumb').forEach(th => { th.onclick = () => showEvidencePhoto(+th.dataset.i); });

  if (!el('lightbox').classList.contains('hidden')) renderLightbox();
}

function openLightbox() {
  if (!activePhotoItems.length) return;
  el('lightbox').classList.remove('hidden');
  renderLightbox();
}
function closeLightbox() { el('lightbox').classList.add('hidden'); }
function renderLightbox() {
  const pi = activePhotoItems[activePhotoIndex];
  if (!pi) return;
  const hasAnn = !!pi.annotated_path;
  const useAnn = hasAnn && showAnnotatedPhoto;
  el('lb-img').src = photoSrcFor(pi, useAnn);
  const tog = el('lb-toggle-ann');
  tog.classList.toggle('hidden', !hasAnn);
  tog.classList.toggle('on', useAnn);
  tog.textContent = useAnn ? 'Showing: Annotated (click for Original)' : 'Showing: Original (click for Annotated)';
  el('lb-prev').disabled = activePhotoIndex <= 0;
  el('lb-next').disabled = activePhotoIndex >= activePhotoItems.length - 1;
  el('lb-open-raw').onclick = () => window.open('../docs/robot real images/' + encodeURIComponent(pi.photo), '_blank');
  el('lb-side').innerHTML = `
    <h3>${esc(activePhotoContextTitle)}</h3>
    <div class="sub">Photo ${activePhotoIndex + 1} of ${activePhotoItems.length} · <code>${esc(pi.photo)}</code></div>
    ${pi.caption ? `<p style="font-size:12.5px;color:#e2e8f0;margin:10px 0">${esc(pi.caption)}</p>` : ''}
    ${pi.callouts?.length ? `<h2 style="margin-top:12px">IRL Callouts</h2><ul class="pd-callouts">${pi.callouts.map((c, i) =>
      `<li style="border-left-color:${CALLOUT_BORDER[c.color_role] || '#60a5fa'}"><b>${i + 1}. ${esc(c.label)}</b><div style="margin-top:2px">${esc(c.detail)}</div></li>`
    ).join('')}</ul>` : '<div class="sub" style="margin-top:10px">Raw supporting evidence photo (select a ★ starred photo for annotated IRL callouts).</div>'}`;
}

function selectFailure(key) {
  selectedKey = key;
  renderList();
  renderFocusBanner();
  applyVisualState();
  if (key) {
    document.querySelector(`.fm-card[data-key="${key}"]`)?.scrollIntoView({ block: 'nearest' });
  }
}

function pick3DEntity(kind, id, label) {
  pickedEntity = { kind, id, label };
  activeTab = 'leaf';
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'leaf'));
  el('picked-pill').classList.remove('hidden');
  el('picked-text').textContent = `3D filter: ${label}`;
  renderList();
  const matches = getFilteredLeaves();
  if (matches.length) selectFailure(`leaf:${matches[0].idx}`);
}

// ---------- raycast picking & hover ----------
const raycaster = new THREE.Raycaster();
const tip = el('hover-tip');

function pickAt(clientX, clientY) {
  const r = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const targets = [];
  if (wireGroup.visible) wireGroup.traverse(o => { if (o.isMesh && o.userData.pick) targets.push(o); });
  if (el('opt-comps').checked) for (const [, e] of compMeshes) targets.push(e.mesh);
  robot?.traverse(o => { if (o.isMesh && o.userData.pick) targets.push(o); });
  const hits = raycaster.intersectObjects(targets, false);
  return hits[0]?.object?.userData?.pick || null;
}

let downXY = null;
renderer.domElement.addEventListener('pointerdown', e => { downXY = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downXY || Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]) > 5) return;
  const hit = pickAt(e.clientX, e.clientY);
  if (hit) pick3DEntity(hit.kind, hit.id, hit.label);
  else selectFailure(null);
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.buttons) { tip.classList.add('hidden'); return; }
  const hit = pickAt(e.clientX, e.clientY);
  if (!hit) { tip.classList.add('hidden'); renderer.domElement.style.cursor = ''; return; }
  renderer.domElement.style.cursor = 'pointer';
  const fms = failuresForEntity(hit.kind, hit.id);
  const active = fms.filter(x => x.status === 'confirmed' || x.status === 'suspected');
  const worst = worstActiveFailure(fms);
  const r = el('stage').getBoundingClientRect();
  tip.style.left = Math.min(r.width - 260, e.clientX - r.left) + 'px';
  tip.style.top = Math.min(r.height - 90, e.clientY - r.top) + 'px';
  tip.innerHTML = `<b>${esc(hit.label)}</b>
    <div class="ht-sub">${active.length ? `${active.length} active failure mode${active.length > 1 ? 's' : ''} · worst: ${esc(worst.failure_mode_id)} (${esc(worst.severity)}, ${esc(worst.time_to_failure_estimate)})` : fms.length ? `${fms.length} tracked mode(s) · ${esc(worst?.status || 'cleared')}` : 'No mapped failure modes'}</div>`;
  tip.classList.remove('hidden');
});
renderer.domElement.addEventListener('pointerleave', () => tip.classList.add('hidden'));

// ---------- pose controls ----------
function buildJointUI() {
  const box = el('joints');
  box.innerHTML = '';
  for (const name of JOINTS) {
    const j = robot.joints[name];
    const row = document.createElement('div');
    row.className = 'joint-row';
    row.innerHTML = `<div class="jn"><span>${name}</span><span id="jv-${name}">0°</span></div>
      <input type="range" id="j-${name}" min="${j.limit.lower}" max="${j.limit.upper}" step="0.01" value="0">`;
    box.appendChild(row);
    row.querySelector('input').addEventListener('input', e => {
      robot.setJointValue(name, parseFloat(e.target.value));
      el(`jv-${name}`).textContent = `${(parseFloat(e.target.value) * 180 / Math.PI).toFixed(0)}°`;
      poseDirty = true;
    });
  }
}

function setPose(pose) {
  if (!robot) return;
  for (const name of JOINTS) {
    const v = pose[name] ?? 0;
    robot.setJointValue(name, v);
    const inp = el(`j-${name}`);
    if (inp) inp.value = v;
    const lbl = el(`jv-${name}`);
    if (lbl) lbl.textContent = `${(v * 180 / Math.PI).toFixed(0)}°`;
  }
  poseDirty = true;
}

el('pose-asbuilt').onclick = () => { setPose(doc.pose || {}); setPoseBtn('pose-asbuilt'); };
el('pose-upright').onclick = () => { setPose({ shoulder_pan: 0, shoulder_lift: 0, elbow_flex: 0, wrist_flex: 0, wrist_roll: -1.57, gripper: 0.1 }); setPoseBtn('pose-upright'); };
el('pose-zero').onclick = () => { setPose({}); setPoseBtn('pose-zero'); };
function setPoseBtn(id) { ['pose-asbuilt', 'pose-upright', 'pose-zero'].forEach(k => el(k).classList.toggle('on', k === id)); }

// ---------- UI bindings ----------
document.querySelectorAll('#viz-modes button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#viz-modes button').forEach(x => x.classList.toggle('on', x === b));
  vizMode = b.dataset.viz;
  renderLegend();
  renderFocusBanner();
  applyVisualState();
});
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  activeTab = b.dataset.tab;
  renderList();
});
document.querySelectorAll('#status-filters button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#status-filters button').forEach(x => x.classList.toggle('on', x === b));
  statusFilter = b.dataset.f;
  renderList();
});
el('sort-select').onchange = renderList;
el('search-input').oninput = e => { searchQuery = e.target.value.trim(); renderList(); };
el('btn-clear-sel').onclick = () => { selectFailure(null); frameWholeRobot(); };
el('btn-reset-cam').onclick = frameWholeRobot;
el('pd-close').onclick = () => el('photo-drawer').classList.add('hidden');
el('pd-expand').onclick = openLightbox;
el('pd-toggle-ann').onclick = () => { showAnnotatedPhoto = !showAnnotatedPhoto; showEvidencePhoto(activePhotoIndex); };
el('lb-toggle-ann').onclick = () => { showAnnotatedPhoto = !showAnnotatedPhoto; showEvidencePhoto(activePhotoIndex); };
el('lb-prev').onclick = () => showEvidencePhoto(activePhotoIndex - 1);
el('lb-next').onclick = () => showEvidencePhoto(activePhotoIndex + 1);
el('lb-close').onclick = closeLightbox;
el('lightbox').addEventListener('click', e => { if (e.target === el('lightbox')) closeLightbox(); });
window.addEventListener('keydown', e => {
  if (el('lightbox').classList.contains('hidden')) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') showEvidencePhoto(activePhotoIndex - 1);
  if (e.key === 'ArrowRight') showEvidencePhoto(activePhotoIndex + 1);
});
el('picked-clear').onclick = () => { pickedEntity = null; el('picked-pill').classList.add('hidden'); renderList(); };
el('opt-ghost').onchange = applyVisualState;
el('opt-cables').onchange = e => { wireGroup.visible = e.target.checked; };
el('opt-comps').onchange = e => { for (const [, c] of compMeshes) c.mesh.visible = e.target.checked; };
el('opt-labels').onchange = e => { document.body.classList.toggle('nolabels', !e.target.checked); };

// ---------- load URDF, annotations, and inspection report ----------
const manager = new THREE.LoadingManager();
const loader = new URDFLoader(manager);
const stl = new STLLoader(manager);

loader.loadMeshCb = (path, mgr, done) => {
  stl.load(path, geom => {
    geom.computeVertexNormals();
    const base = path.split('/').pop().replace(/\.stl$/i, '');
    const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.05 }));
    mesh.userData.partFile = base;
    done(mesh);
  }, undefined, err => done(null, err));
};

loader.load(URDF_URL, r => { robot = r; world.add(r); });

manager.onLoad = async () => {
  if (!robot) return;
  robot.traverse(o => {
    if (!o.isMesh) return;
    const link = linkOf(o);
    const f = o.userData.partFile;
    let pid, pname, kind;
    if (f.startsWith('sts3215')) {
      [pid, pname] = SERVO_BY_LINK[link.name] || ['M?', 'Servo'];
      kind = 'servo';
    } else if (f.startsWith('wrist_camera')) {
      [pid, pname] = PARTS[f] || ['C?', f];
      kind = 'camera';
    } else {
      [pid, pname] = PARTS[f] || ['P?', f];
      kind = 'printed';
    }
    o.userData.partId = pid;
    o.userData.partName = pname;
    o.userData.kind = kind;
    o.userData.pick = { kind: 'part', id: pid, label: `${pid} · ${pname}` };
    if (!partMeshes.has(pid)) partMeshes.set(pid, []);
    partMeshes.get(pid).push(o);
  });

  buildJointUI();

  try {
    doc = await (await fetch(ANN_URL, { cache: 'no-store' })).json();
  } catch (e) { console.warn('Failed to load annotations.json', e); }

  try {
    report = await (await fetch(REPORT_URL, { cache: 'no-store' })).json();
  } catch (e) { console.warn('Failed to load inspection_report.json', e); }

  try {
    const paRes = await fetch(PHOTO_ANN_URL, { cache: 'no-store' });
    if (paRes.ok) {
      const paDoc = await paRes.json();
      photoAnnotations = new Map((paDoc.entries || []).map(e => [e.priority_rank, e]));
    }
  } catch (e) { console.warn('No photo_annotations.json yet', e); }

  setPose(doc.pose || {});
  buildComponents();
  buildWires();

  if (report) {
    // Pre-compute 3D targets (parts + cables + components) for every failure mode & compound mode
    for (const fm of report.validated_failure_modes || []) fm._targets = resolveTargetsForFailure(fm);
    for (const cp of report.compound_rollups || []) cp._targets = resolveTargetsForCompound(cp);

    const c = report.counts || {};
    el('k-conf').textContent = c.confirmed ?? 0;
    el('k-susp').textContent = c.suspected ?? 0;
    el('k-imm').textContent = c.immediate_ttf ?? 0;
    el('k-clr').textContent = c.cleared ?? 0;
    el('cnt-leaf').textContent = `(${(report.validated_failure_modes || []).length})`;
    el('cnt-comp').textContent = `(${(report.compound_rollups || []).length})`;
  }

  renderLegend();
  renderList();
  applyVisualState();
  frameWholeRobot();
  applyHashSelection();
};

function applyHashSelection() {
  const m = location.hash.match(/select=([^&]+)/);
  if (m && report) {
    const key = decodeURIComponent(m[1]);
    if (key.startsWith('leaf:')) {
      statusFilter = 'all';
      document.querySelectorAll('#status-filters button').forEach(b => b.classList.toggle('on', b.dataset.f === 'all'));
      selectFailure(key);
    } else if (key.startsWith('compound:')) {
      activeTab = 'compound';
      document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === 'compound'));
      selectFailure(key);
    }
  }
}
window.addEventListener('hashchange', applyHashSelection);

function focusByModeId(modeId) {
  if (!report) return;
  if (!modeId) { selectFailure(null); frameWholeRobot(); return; }
  // Compound mode?
  const comp = (report.compound_rollups || []).find(c => c.compound_id === modeId);
  if (comp) { selectFailure(`compound:${comp.compound_id}`); return; }
  // Leaf mode: choose highest-risk entry for that failure_mode_id
  let bestIdx = -1, bestScore = -1;
  (report.validated_failure_modes || []).forEach((fm, idx) => {
    if (fm.failure_mode_id === modeId && (fm.risk_score ?? 0) > bestScore) {
      bestScore = fm.risk_score ?? 0;
      bestIdx = idx;
    }
  });
  if (bestIdx >= 0) {
    selectFailure(`leaf:${bestIdx}`);
  } else {
    selectFailure(null);
    frameWholeRobot();
  }
}

window.addEventListener('message', ev => {
  const msg = ev.data;
  if (!msg || typeof msg !== 'object') return;
  if ('flash' in msg) flashMode = !!msg.flash;
  if (msg.type === 'focusFailure') {
    selectFailure(msg.key || null);
    if (!msg.key) frameWholeRobot();
  } else if (msg.type === 'focusModeId') {
    focusByModeId(msg.modeId);
  } else if (msg.type === 'setVizMode') {
    vizMode = msg.vizMode || 'severity';
    selectedKey = null;
    applyVisualState();
    if (msg.frame !== false) frameWholeRobot();
  } else if (msg.type === 'resetView') {
    selectFailure(null);
    frameWholeRobot();
  } else if (msg.type === 'revealAdded') {
    vizMode = 'added';
    selectedKey = null;
    addedRevealCount = msg.count ?? Infinity;
    applyVisualState();
    if (msg.frame) frameWholeRobot();
  } else if (msg.type === 'setHeatLimit') {
    heatLimit = msg.limit ?? Infinity;
    vizMode = 'severity';
    selectedKey = null;
    applyVisualState();
    if (msg.frame) frameWholeRobot();
  }
});

// ---------- render loop ----------
function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  labelRenderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(wrap);
resize();

renderer.setAnimationLoop(time => {
  if (camTween) {
    camTween.t = Math.min(1, camTween.t + 0.065);
    const e = 1 - Math.pow(1 - camTween.t, 3);
    camera.position.lerpVectors(camTween.startPos, camTween.endPos, e);
    controls.target.lerpVectors(camTween.startTarget, camTween.endTarget, e);
    if (camTween.t >= 1) camTween = null;
  }
  controls.update();

  if (poseDirty && robot) {
    poseDirty = false;
    applyVisualState();
  }

  if (flashMode && highlightedMats.length) {
    const blink = 0.05 + 1.15 * Math.pow(0.5 + 0.5 * Math.sin(time * 0.011), 2);
    for (const mat of highlightedMats) mat.emissiveIntensity = blink;
  } else if (el('opt-pulse').checked && highlightedMats.length) {
    const pulse = 0.25 + 0.32 * (0.5 + 0.5 * Math.sin(time * 0.005));
    for (const mat of highlightedMats) mat.emissiveIntensity = pulse;
  }

  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
});

window.so101Failures = {
  selectFailure,
  frameWholeRobot,
  get report() { return report; },
  get doc() { return doc; },
  get partMeshes() { return partMeshes; },
  get wireMeshes() { return wireMeshes; },
  get compMeshes() { return compMeshes; },
};
