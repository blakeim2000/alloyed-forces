import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import URDFLoader from 'urdf-loader';

const URDF_URL = '../data/SO-ARM100/Simulation/SO101/so101_new_calib_camera.urdf';
const DOC_URL = 'annotations.json';

// ---------- part catalogue (IDs match docs/PARTS_CATALOG.md) ----------
const PARTS = {
  base_so101_v2: ['P1', 'Base'],
  base_motor_holder_so101_v1: ['P2', 'Base motor holder'],
  motor_holder_so101_base_v1: ['P3', 'Shoulder motor holder'],
  rotation_pitch_so101_v1: ['P4', 'Rotation pitch (shoulder bracket)'],
  upper_arm_so101_v1: ['P5', 'Upper arm'],
  under_arm_so101_v1: ['P6', 'Under arm (forearm)'],
  motor_holder_so101_wrist_v1: ['P7', 'Wrist motor holder'],
  wrist_roll_pitch_so101_v2: ['P8', 'Wrist roll/pitch bracket'],
  wrist_roll_follower_so101_v1: ['P9', 'Gripper body (wrist roll follower)'],
  moving_jaw_so101_v1: ['P10', 'Moving jaw'],
  waveshare_mounting_plate_so101_v2: ['P11', 'Driver board mounting plate'],
  wrist_camera_mount_so101_v1: ['C1', 'Wrist camera mount'],
  wrist_camera_so101_v1: ['C2', 'Wrist camera (32x32 UVC)'],
};
const SERVO_BY_LINK = {
  base_link: ['M1', 'shoulder_pan'], shoulder_link: ['M2', 'shoulder_lift'],
  upper_arm_link: ['M3', 'elbow_flex'], lower_arm_link: ['M4', 'wrist_flex'],
  wrist_link: ['M5', 'wrist_roll'], gripper_link: ['M6', 'gripper'],
};
// Print "up" (build-plate Z) per part, in each STL's own frame. Derived by registering the
// sim meshes against the official pre-oriented Prusa/Ender/Bambu follower plates (all three agree);
// the camera mount STL is already in its recommended print orientation.
const PRINT_UP = {
  base_so101_v2: [0, 0, 1], base_motor_holder_so101_v1: [0, 1, 0], motor_holder_so101_base_v1: [-1, 0, 0],
  rotation_pitch_so101_v1: [0, 0, 1], upper_arm_so101_v1: [0, 1, 0], under_arm_so101_v1: [0, -1, 0],
  motor_holder_so101_wrist_v1: [-1, 0, 0], wrist_roll_pitch_so101_v2: [-1, 0, 0],
  wrist_roll_follower_so101_v1: [1, 0, 0], moving_jaw_so101_v1: [-1, 0, 0],
  waveshare_mounting_plate_so101_v2: [0, -1, 0], wrist_camera_mount_so101_v1: [0, 0, 1],
};
const MM_UNITS = new Set(['wrist_camera_mount_so101_v1']); // STL authored in mm (URDF scales it)
const layerUniforms = { uLayerOn: { value: 0 }, uLayer: { value: 0.0002 } };
const printedMats = [];
function makePrintedMat(file) {
  const up = PRINT_UP[file];
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
  m.color = printedMat.color; // shared, so the colour picker drives every part
  if (!up) { printedMats.push(m); return m; }
  const unit = MM_UNITS.has(file) ? 1000 : 1;
  m.onBeforeCompile = sh => {
    sh.uniforms.uLayerOn = layerUniforms.uLayerOn;
    sh.uniforms.uLayer = layerUniforms.uLayer;
    sh.uniforms.uUp = { value: new THREE.Vector3(...up) };
    sh.uniforms.uUnit = { value: unit };
    sh.vertexShader = 'varying vec3 vLP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
    sh.fragmentShader = 'varying vec3 vLP;\nuniform float uLayerOn; uniform float uLayer; uniform vec3 uUp; uniform float uUnit;\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (uLayerOn > 0.5) {
        float s = dot(vLP, uUp) / (uLayer * uUnit);
        float w = fwidth(s);
        float d = min(fract(s), 1.0 - fract(s));
        float groove = 1.0 - smoothstep(0.0, 0.18 + w, d);
        groove *= 1.0 - smoothstep(0.35, 0.9, w);
        diffuseColor.rgb *= 1.0 - 0.38 * groove;
      }`);
  };
  m.customProgramCacheKey = () => 'layer' + up.join(',') + unit;
  printedMats.push(m);
  return m;
}
const JOINTS = ['shoulder_pan', 'shoulder_lift', 'elbow_flex', 'wrist_flex', 'wrist_roll', 'gripper'];
const NOTE_COLORS = { note: '#4fc3f7', wiring: '#ff8a3d', component: '#b388ff', issue: '#ff5252', verify: '#ffd54f' };

// ---------- state ----------
let doc = { version: 1, settings: {}, pose: {}, notes: [], wires: [], components: [], photoViews: {} };
let robot = null;
let mode = 'orbit';
let selected = null; // {kind, id}
let wireDraft = null; // {points: [{link, p}]}
let posedirty = true;

// ---------- three setup ----------
const wrap = document.getElementById('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(window.devicePixelRatio);
wrap.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.inset = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
wrap.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#1d2026');
const camera = new THREE.PerspectiveCamera(45, 1, 0.005, 20);
camera.position.set(0.45, 0.35, 0.45);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.15, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.15;

scene.add(new THREE.HemisphereLight('#ffffff', '#445', 1.6));
const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(1, 2, 1.5); scene.add(key);
const fill = new THREE.DirectionalLight('#aac4ff', 0.8); fill.position.set(-1.5, 0.8, -1); scene.add(fill);
const grid = new THREE.GridHelper(1, 20, '#3a3f49', '#2a2d34'); scene.add(grid);

// URDF is Z-up; three is Y-up.
const world = new THREE.Group();
world.rotation.x = -Math.PI / 2;
scene.add(world);
const wireGroup = new THREE.Group(); scene.add(wireGroup);

const printedMat = new THREE.MeshStandardMaterial({ color: '#ffd11f', roughness: 0.55, metalness: 0.0 });
const servoMat = new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.45, metalness: 0.1 });
const cameraMat = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.4 });

// ---------- load robot ----------
const manager = new THREE.LoadingManager();
const loader = new URDFLoader(manager);
const stl = new STLLoader(manager);
loader.loadMeshCb = (path, mgr, done) => {
  stl.load(path, geom => {
    geom.computeVertexNormals();
    const base = path.split('/').pop().replace(/\.stl$/i, '');
    const mesh = new THREE.Mesh(geom);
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
    if (f.startsWith('sts3215')) {
      const [id, j] = SERVO_BY_LINK[link.name] || ['M?', '?'];
      o.userData.kind = 'servo';
      o.userData.partId = id;
      o.userData.partName = `Servo ${id} (${j}) — STS3215`;
      o.material = servoMat;
    } else if (f.startsWith('wrist_camera')) {
      o.userData.kind = 'camera';
      [o.userData.partId, o.userData.partName] = PARTS[f] || ['?', f];
      o.material = f.includes('mount') ? makePrintedMat(f) : cameraMat;
    } else {
      o.userData.kind = 'printed';
      [o.userData.partId, o.userData.partName] = PARTS[f] || ['?', f];
      o.material = makePrintedMat(f);
    }
    o.castShadow = o.receiveShadow = false;
  });
  buildJointUI();
  await loadDoc();
  frameRobot();
  loadShotlist();
  loadInspectionReport();
};

function linkOf(o) {
  while (o && !o.isURDFLink) o = o.parent;
  return o;
}
function getLink(name) { return robot?.links[name]; }

// ---------- doc persistence ----------
let saveTimer = null;
const statusEl = document.getElementById('save-status');
async function loadDoc() {
  try {
    const res = await fetch(DOC_URL, { cache: 'no-store' });
    if (res.ok) doc = Object.assign(doc, await res.json());
  } catch (e) { console.warn('no annotations.json yet', e); }
  applySettings();
  setPose(doc.pose || {});
  rebuildAll();
  statusEl.textContent = 'loaded';
  refreshPhotos();
}
function scheduleSave() {
  statusEl.textContent = 'unsaved…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 500);
}
async function save() {
  const body = JSON.stringify(doc, null, 2);
  localStorage.setItem('so101-annotations', body);
  try {
    const res = await fetch('/api/annotations', { method: 'PUT', body, headers: { 'Content-Type': 'application/json' } });
    statusEl.textContent = res.ok ? `saved ${new Date().toLocaleTimeString()}` : 'save failed (kept in browser)';
  } catch { statusEl.textContent = 'offline — kept in browser storage'; }
  if (!document.getElementById('tab-json').classList.contains('hidden')) refreshJSON();
}
const uid = p => p + Math.random().toString(36).slice(2, 8);
const r4 = v => Math.round(v * 1e5) / 1e5;

// ---------- settings ----------
function applySettings() {
  const s = doc.settings || (doc.settings = {});
  if (s.printColor) { printedMat.color.set(s.printColor); el('print-color').value = s.printColor; }
  if (s.background) { scene.background.set(s.background); el('bg-color').value = s.background; }
  if (s.showCamera === false) { el('show-camera').checked = false; }
  if (s.layers != null) el('layers').checked = !!s.layers;
  if (s.layerHeight) el('layer-h').value = s.layerHeight;
  if (s.layerExaggerate) el('layer-x').value = s.layerExaggerate;
  applyVisibility();
}
function el(id) { return document.getElementById(id); }

// ---------- joints ----------
function buildJointUI() {
  const box = el('joints');
  box.innerHTML = '';
  for (const name of JOINTS) {
    const j = robot.joints[name];
    const row = document.createElement('div');
    row.className = 'joint';
    row.innerHTML = `<div class="name"><span>${name}</span><span id="jv-${name}">0°</span></div>
      <input type="range" id="j-${name}" min="${j.limit.lower}" max="${j.limit.upper}" step="0.001" value="0">`;
    box.appendChild(row);
    row.querySelector('input').addEventListener('input', e => {
      robot.setJointValue(name, parseFloat(e.target.value));
      updateJointLabel(name); posedirty = true;
    });
  }
}
function updateJointLabel(name) {
  const v = robot.joints[name].angle;
  el(`jv-${name}`).textContent = `${(v * 180 / Math.PI).toFixed(1)}°`;
  el(`j-${name}`).value = v;
}
function setPose(pose) {
  for (const name of JOINTS) {
    robot.setJointValue(name, pose[name] ?? 0);
    updateJointLabel(name);
  }
  posedirty = true;
}
function getPose() {
  return Object.fromEntries(JOINTS.map(n => [n, r4(robot.joints[n].angle)]));
}
el('pose-zero').onclick = () => setPose({});
el('pose-save').onclick = () => { doc.pose = getPose(); scheduleSave(); };

// ---------- visibility ----------
function applyVisibility() {
  if (!robot) return;
  const show = {
    printed: el('show-printed').checked, servo: el('show-servos').checked, camera: el('show-camera').checked,
  };
  robot.traverse(o => { if (o.isMesh && o.userData.kind) o.visible = show[o.userData.kind]; });
  wireGroup.visible = el('show-wires').checked;
  for (const c of Object.values(compObjs)) c.visible = el('show-components').checked;
  for (const n of Object.values(noteObjs)) n.visible = el('show-notes').checked;
  document.body.classList.toggle('nolabels', !el('show-labels').checked);
  for (const lab of document.querySelectorAll('.label3d')) lab.style.display = el('show-labels').checked ? '' : 'none';
  const xr = el('xray').checked;
  for (const m of printedMats) { m.transparent = xr; m.opacity = xr ? 0.25 : 1; m.depthWrite = !xr; m.needsUpdate = true; }
  layerUniforms.uLayerOn.value = el('layers').checked ? 1 : 0;
  layerUniforms.uLayer.value = parseFloat(el('layer-h').value) / 1000 * parseFloat(el('layer-x').value);
}
for (const id of ['layers', 'layer-h', 'layer-x']) el(id).addEventListener('change', () => {
  Object.assign(doc.settings, { layers: el('layers').checked, layerHeight: el('layer-h').value, layerExaggerate: el('layer-x').value });
  applyVisibility(); scheduleSave();
});
for (const id of ['show-printed', 'show-servos', 'show-camera', 'show-wires', 'show-components', 'show-notes', 'show-labels', 'xray'])
  el(id).addEventListener('change', () => {
    if (id === 'show-camera') { doc.settings.showCamera = el(id).checked; scheduleSave(); }
    applyVisibility();
  });
el('print-color').addEventListener('input', e => { printedMat.color.set(e.target.value); doc.settings.printColor = e.target.value; scheduleSave(); });
el('bg-color').addEventListener('input', e => { scene.background.set(e.target.value); doc.settings.background = e.target.value; scheduleSave(); });

// ---------- annotation objects ----------
const noteObjs = {}, compObjs = {}, wireObjs = {};
const labelEls = {};

function makeLabel(text, color, kind, id, num) {
  const div = document.createElement('div');
  div.className = 'label3d';
  div.style.setProperty('--c', color);
  div.innerHTML = num != null ? `<b>${num}</b>${escapeHtml(text)}` : escapeHtml(text);
  div.addEventListener('pointerdown', e => { e.stopPropagation(); select(kind, id, true); });
  labelEls[kind + id] = div;
  if (!el('show-labels').checked) div.style.display = 'none';
  return new CSS2DObject(div);
}
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function disposeObj(o) {
  o.traverse(c => {
    if (c.isCSS2DObject) c.element.remove();
    if (c.geometry) c.geometry.dispose();
  });
  o.removeFromParent();
}

function rebuildAll() {
  for (const m of [noteObjs, compObjs, wireObjs]) for (const k of Object.keys(m)) { disposeObj(m[k]); delete m[k]; }
  doc.notes.forEach((n, i) => buildNote(n, i + 1));
  doc.components.forEach(buildComponent);
  doc.wires.forEach(buildWire);
  posedirty = true;
  applyVisibility();
  renderLists();
}

function noteColor(n) { return n.color || NOTE_COLORS[n.category] || NOTE_COLORS.note; }
function buildNote(n, num) {
  const link = getLink(n.link); if (!link) return;
  const g = new THREE.Group();
  const c = noteColor(n);
  const sph = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 16, 12), new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true }));
  sph.renderOrder = 10;
  sph.userData.annot = { kind: 'note', id: n.id };
  g.add(sph);
  const lab = makeLabel(n.title, c, 'note', n.id, num);
  g.add(lab);
  g.position.fromArray(n.pos);
  link.add(g);
  noteObjs[n.id] = g;
}

function buildComponent(c) {
  const link = getLink(c.link); if (!link) return;
  const s = c.size || [0.02, 0.02, 0.01];
  let geo;
  if (c.shape === 'cylinder') { geo = new THREE.CylinderGeometry(s[0] / 2, s[0] / 2, s[2], 24); geo.rotateX(Math.PI / 2); }
  else geo = new THREE.BoxGeometry(s[0], s[1], s[2]);
  const mat = new THREE.MeshStandardMaterial({ color: c.color || '#4caf50', roughness: 0.6, transparent: true, opacity: c.opacity ?? 0.85 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.annot = { kind: 'component', id: c.id };
  mesh.userData.partName = c.name;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }));
  mesh.add(edges);
  mesh.position.fromArray(c.pos);
  mesh.rotation.set(...(c.rpy || [0, 0, 0]).map(Number), 'XYZ');
  const lab = makeLabel(c.name, c.color || '#4caf50', 'component', c.id);
  lab.position.set(0, 0, 0);
  mesh.add(lab);
  link.add(mesh);
  compObjs[c.id] = mesh;
}

function wireWorldPoints(points) {
  const out = [];
  for (const pt of points) {
    const link = getLink(pt.link); if (!link) continue;
    out.push(link.localToWorld(new THREE.Vector3().fromArray(pt.p)));
  }
  return out;
}
function buildWire(w) {
  const g = new THREE.Group();
  g.userData.wire = w;
  wireGroup.add(g);
  wireObjs[w.id] = g;
  updateWireGeometry(w);
}
function updateWireGeometry(w) {
  const g = wireObjs[w.id]; if (!g) return;
  for (const c of [...g.children]) disposeObj(c);
  const pts = wireWorldPoints(w.points);
  if (pts.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 12), w.radius || 0.0016, 8, false);
  const mat = new THREE.MeshStandardMaterial({ color: w.color || '#ff8a3d', roughness: 0.5, emissive: w.color || '#ff8a3d', emissiveIntensity: 0.15 });
  if (w.status && w.status !== 'verified') { mat.transparent = true; mat.opacity = w.status === 'unverified' ? 0.45 : 0.75; }
  const tube = new THREE.Mesh(geo, mat);
  tube.userData.annot = { kind: 'wire', id: w.id };
  tube.userData.partName = w.name;
  g.add(tube);
  const mid = curve.getPoint(0.5);
  const lab = makeLabel(w.name, w.color || '#ff8a3d', 'wire', w.id);
  lab.position.copy(mid);
  g.add(lab);
  if (selected?.kind === 'wire' && selected.id === w.id) {
    for (const p of pts) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff', depthTest: false }));
      dot.renderOrder = 11; dot.position.copy(p); g.add(dot);
    }
  }
}
function updateAllWires() { robot.updateMatrixWorld(true); for (const w of doc.wires) updateWireGeometry(w); updateDraftLine(); }

// draft wire preview
let draftObj = null;
function updateDraftLine() {
  if (draftObj) { disposeObj(draftObj); draftObj = null; }
  if (!wireDraft || !wireDraft.points.length) return;
  const pts = wireWorldPoints(wireDraft.points);
  draftObj = new THREE.Group();
  for (const p of pts) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff8a3d', depthTest: false }));
    d.renderOrder = 11; d.position.copy(p); draftObj.add(d);
  }
  if (pts.length >= 2) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    draftObj.add(new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 12, 0.0014, 6, false), new THREE.MeshBasicMaterial({ color: '#ff8a3d', transparent: true, opacity: 0.7 })));
  }
  scene.add(draftObj);
}

// ---------- picking ----------
const raycaster = new THREE.Raycaster();
function pickAt(clientX, clientY) {
  const r = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const targets = [];
  robot?.traverse(o => { if (o.isMesh && o.visible && isVisibleChain(o)) targets.push(o); });
  wireGroup.traverse(o => { if (o.isMesh && wireGroup.visible) targets.push(o); });
  const hits = raycaster.intersectObjects(targets, false);
  const h = hits.find(h => !(el('xray').checked && h.object.userData.kind === 'printed' && hits.some(o => o.object.userData.kind !== 'printed'))) || hits[0];
  if (!h) return null;
  const obj = h.object;
  const annot = obj.userData.annot || obj.parent?.userData.annot;
  const link = obj.userData.annot?.kind === 'wire' ? nearestWireLink(obj.userData.annot.id, h.point) : linkOf(obj);
  if (!link) return null;
  const local = link.worldToLocal(h.point.clone());
  return { point: h.point, link: link.name, local: local.toArray().map(r4), object: obj, annot,
    partName: obj.userData.partName, partId: obj.userData.partId };
}
function isVisibleChain(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function nearestWireLink(id, p) {
  const w = doc.wires.find(w => w.id === id); if (!w) return null;
  let best = null, bd = Infinity;
  for (const pt of w.points) {
    const l = getLink(pt.link); const wp = l.localToWorld(new THREE.Vector3().fromArray(pt.p));
    const d = wp.distanceTo(p); if (d < bd) { bd = d; best = l; }
  }
  return best;
}

const tip = el('hover-tip');
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
  onClick(pickAt(e.clientX, e.clientY));
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.buttons) { tip.classList.add('hidden'); return; }
  const h = pickAt(e.clientX, e.clientY);
  if (!h || !h.partName) { tip.classList.add('hidden'); return; }
  const r = el('stage').getBoundingClientRect();
  tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px';
  tip.textContent = `${h.partId ? h.partId + ' · ' : ''}${h.partName}  [${h.link}]`;
  tip.classList.remove('hidden');
});
renderer.domElement.addEventListener('pointerleave', () => tip.classList.add('hidden'));

function onClick(h) {
  if (mode === 'orbit') {
    if (h?.annot) select(h.annot.kind, h.annot.id, false);
    else select(null);
    return;
  }
  if (!h) return;
  if (mode === 'pin') {
    const n = { id: uid('n'), title: h.partName ? `${h.partName}` : 'Note', note: '', category: 'note', link: h.link, pos: h.local, part: h.partName || null, author: 'user', created: new Date().toISOString() };
    doc.notes.push(n); buildNote(n, doc.notes.length); renderLists(); select('note', n.id); scheduleSave();
    setMode('orbit');
  } else if (mode === 'wire') {
    if (!wireDraft) wireDraft = { points: [] };
    wireDraft.points.push({ link: h.link, p: h.local });
    updateDraftLine(); updateModeHint();
  } else if (mode === 'component') {
    const c = { id: uid('c'), name: 'New component', shape: 'box', size: [0.02, 0.02, 0.01], link: h.link, pos: h.local, rpy: [0, 0, 0], color: '#4caf50', note: '', author: 'user', created: new Date().toISOString() };
    doc.components.push(c); buildComponent(c); renderLists(); select('component', c.id); scheduleSave();
    setMode('orbit');
  }
}

// ---------- modes ----------
const HINTS = {
  orbit: 'Drag to orbit, right-drag to pan, scroll to zoom. Click a note/wire/part to select. Hover shows part names.',
  pin: 'Click on the model to drop a note there. It sticks to that link and moves with the joints.',
  wire: 'Click points along the cable route (they can span links). Enter / Finish to save, Backspace to undo, Esc to cancel.',
  component: 'Click on the model where the component sits; then set its size/offset in the editor.',
};
function setMode(m) {
  if (mode === 'wire' && m !== 'wire') { wireDraft = null; updateDraftLine(); }
  mode = m;
  for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.mode === m);
  el('wire-tools').classList.toggle('hidden', m !== 'wire');
  renderer.domElement.style.cursor = m === 'orbit' ? '' : 'crosshair';
  updateModeHint();
}
function updateModeHint() {
  el('mode-hint').textContent = HINTS[mode] + (mode === 'wire' && wireDraft ? ` (${wireDraft.points.length} pts)` : '');
}
for (const b of document.querySelectorAll('#modes button')) b.onclick = () => setMode(b.dataset.mode);
function finishWire() {
  if (!wireDraft || wireDraft.points.length < 2) return;
  const w = { id: uid('w'), name: `Wire ${doc.wires.length + 1}`, color: '#ff8a3d', radius: 0.0016, points: wireDraft.points, note: '', author: 'user', created: new Date().toISOString() };
  doc.wires.push(w); wireDraft = null; updateDraftLine();
  buildWire(w); renderLists(); select('wire', w.id); scheduleSave(); setMode('orbit');
}
el('wire-finish').onclick = finishWire;
el('wire-undo').onclick = () => { wireDraft?.points.pop(); updateDraftLine(); updateModeHint(); };
window.addEventListener('keydown', e => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.key === 'Escape') { if (mode !== 'orbit') setMode('orbit'); else select(null); }
  if (e.key === 'Enter' && mode === 'wire') finishWire();
  if (e.key === 'Backspace' && mode === 'wire') { wireDraft?.points.pop(); updateDraftLine(); updateModeHint(); }
  if (['1', '2', '3', '4'].includes(e.key)) setMode(['orbit', 'pin', 'wire', 'component'][+e.key - 1]);
  if (e.key === 'Delete' && selected) deleteSelected();
});

// ---------- lists & editor ----------
function renderLists() {
  const mk = (arr, kind, listId, countId, color) => {
    const ul = el(listId); ul.innerHTML = '';
    el(countId).textContent = arr.length || '';
    arr.forEach((it, i) => {
      const li = document.createElement('li');
      li.dataset.id = it.id;
      if (selected?.kind === kind && selected.id === it.id) li.classList.add('sel');
      const badges = [it.author === 'claude' ? '<span class="badge claude">claude</span>' : '',
        it.status && it.status !== 'verified' ? `<span class="badge unverified">${it.status}</span>` : ''].join(' ');
      li.innerHTML = `<span class="dot" style="background:${color(it)}"></span><span class="t">${kind === 'note' ? (i + 1) + '. ' : ''}${escapeHtml(it.title || it.name)} ${badges}<div class="meta">${escapeHtml(it.link || (it.points?.map(p => p.link.replace('_link', '')).filter((v, i, a) => a.indexOf(v) === i).join(' → ')) || '')}${it.category ? ' · ' + it.category : ''}</div></span>`;
      li.onclick = () => select(kind, it.id, true);
      ul.appendChild(li);
    });
  };
  mk(doc.notes, 'note', 'list-notes', 'n-notes', noteColor);
  mk(doc.wires, 'wire', 'list-wires', 'n-wires', w => w.color || '#ff8a3d');
  mk(doc.components, 'component', 'list-components', 'n-components', c => c.color || '#4caf50');
}

function findItem(kind, id) {
  const arr = { note: doc.notes, wire: doc.wires, component: doc.components }[kind];
  return arr?.find(x => x.id === id);
}
function select(kind, id, focus) {
  const prev = selected;
  selected = kind ? { kind, id } : null;
  for (const [k, div] of Object.entries(labelEls)) div.classList.toggle('sel', selected && k === selected.kind + selected.id);
  if (prev?.kind === 'wire') updateWireGeometry(findItem('wire', prev.id) || {});
  if (selected?.kind === 'wire') updateWireGeometry(findItem('wire', id));
  renderLists();
  renderEditor();
  if (focus && selected) focusOn(kind, id);
}
function focusOn(kind, id) {
  const o = { note: noteObjs, wire: wireObjs, component: compObjs }[kind][id];
  if (!o) return;
  const box = new THREE.Box3().setFromObject(o);
  const c = box.getCenter(new THREE.Vector3());
  const off = camera.position.clone().sub(controls.target);
  controls.target.copy(c);
  camera.position.copy(c).add(off);
}

function renderEditor() {
  const ed = el('editor');
  if (!selected) { ed.classList.add('hidden'); return; }
  const it = findItem(selected.kind, selected.id);
  if (!it) { ed.classList.add('hidden'); return; }
  ed.classList.remove('hidden');
  const k = selected.kind;
  const field = (label, key, type = 'text', extra = '') =>
    `<label>${label}</label><input type="${type}" data-k="${key}" value="${escapeHtml(it[key] ?? '')}" ${extra}>`;
  const vec = (label, key, scale = 1000, unit = 'mm') =>
    `<label>${label} (${unit})</label><div class="grid3">${[0, 1, 2].map(i => `<input type="number" step="0.5" data-vec="${key}" data-i="${i}" data-scale="${scale}" value="${r4((it[key] || [0, 0, 0])[i] * scale)}">`).join('')}</div>`;
  let html = `<h3>${{ note: 'Note', wire: 'Wire', component: 'Component' }[k]} <span class="meta">${it.author === 'claude' ? '<span class="badge claude">claude</span>' : ''}</span></h3>`;
  if (k === 'note') {
    html += field('Title', 'title');
    html += `<label>Category</label><select data-k="category">${Object.keys(NOTE_COLORS).map(c => `<option ${it.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>`;
    html += `<label>Note</label><textarea data-k="note">${escapeHtml(it.note)}</textarea>`;
    html += `<div class="meta">On ${escapeHtml(it.part || '')} · ${it.link}</div>`;
  } else if (k === 'wire') {
    html += field('Name', 'name');
    html += `<label>Colour</label><input type="color" data-k="color" value="${it.color || '#ff8a3d'}">`;
    html += field('Thickness (mm dia.)', 'radius', 'number', `step="0.1" data-scale="2000" value="${r4((it.radius || 0.0016) * 2000)}"`).replace(/value="[^"]*" step/, 'step');
    html += `<label>Status</label><select data-k="status">${['verified', 'inferred', 'unverified'].map(s => `<option ${((it.status || 'verified') === s) ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
    html += `<label>Note</label><textarea data-k="note">${escapeHtml(it.note)}</textarea>`;
    html += `<div class="meta">${it.points.length} points · ${it.points.map(p => p.link.replace('_link', '')).filter((v, i, a) => a.indexOf(v) === i).join(' → ')}</div>`;
    html += `<div class="row"><button id="wire-extend">Add points</button></div>`;
  } else {
    html += field('Name', 'name');
    html += `<label>Shape</label><select data-k="shape">${['box', 'cylinder'].map(s => `<option ${it.shape === s ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
    html += vec('Size x/y/z', 'size') + vec('Position (link frame)', 'pos');
    html += `<label>Rotation (deg)</label><div class="grid3">${[0, 1, 2].map(i => `<input type="number" step="5" data-vec="rpy" data-i="${i}" data-scale="${180 / Math.PI}" value="${r4((it.rpy || [0, 0, 0])[i] * 180 / Math.PI)}">`).join('')}</div>`;
    html += `<label>Colour</label><input type="color" data-k="color" value="${it.color || '#4caf50'}">`;
    html += `<label>Note</label><textarea data-k="note">${escapeHtml(it.note)}</textarea>`;
    html += `<div class="meta">Attached to ${it.link}</div>`;
  }
  if (k !== 'wire') html += `<label>Status</label><select data-k="status">${['verified', 'inferred', 'unverified'].map(s => `<option ${((it.status || 'verified') === s) ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
  if (it.photos?.length) html += `<label>Seen in photos</label><div class="row">${it.photos.map(f => `<button class="mini photo-ref" data-f="${escapeHtml(f)}">${escapeHtml(f.replace(/^20261205_|\.jpg$/g, ''))}</button>`).join('')}</div>`;
  html += `<div class="row"><button class="danger" id="ed-del">Delete</button><button id="ed-close">Close</button></div>`;
  ed.innerHTML = html;

  ed.querySelectorAll('[data-k]').forEach(inp => inp.addEventListener('input', () => {
    let v = inp.value;
    if (inp.dataset.k === 'radius') v = parseFloat(v) / 2000;
    it[inp.dataset.k] = v;
    it.edited = new Date().toISOString();
    refreshItem(k, it); scheduleSave();
  }));
  ed.querySelectorAll('[data-vec]').forEach(inp => inp.addEventListener('input', () => {
    const key = inp.dataset.vec; it[key] = it[key] || [0, 0, 0];
    it[key][+inp.dataset.i] = (parseFloat(inp.value) || 0) / parseFloat(inp.dataset.scale);
    refreshItem(k, it); scheduleSave();
  }));
  ed.querySelectorAll('.photo-ref').forEach(b => b.onclick = () => {
    el('photo-select').value = 'photos/' + b.dataset.f;
    if (!sidePhoto.dataset.on) el('photo-side').click();
    showPhoto('photos/' + b.dataset.f, b.dataset.f);
  });
  el('ed-del').onclick = deleteSelected;
  el('ed-close').onclick = () => select(null);
  const ext = el('wire-extend');
  if (ext) ext.onclick = () => {
    const pts = it.points; doc.wires = doc.wires.filter(w => w !== it); disposeObj(wireObjs[it.id]); delete wireObjs[it.id];
    setMode('wire'); wireDraft = { points: pts }; updateDraftLine(); updateModeHint(); renderLists(); select(null);
  };
}
function refreshItem(kind, it) {
  if (kind === 'note') { disposeObj(noteObjs[it.id]); delete noteObjs[it.id]; buildNote(it, doc.notes.indexOf(it) + 1); }
  if (kind === 'component') { disposeObj(compObjs[it.id]); delete compObjs[it.id]; buildComponent(it); }
  if (kind === 'wire') { updateWireGeometry(it); }
  for (const [k, div] of Object.entries(labelEls)) div.classList.toggle('sel', selected && k === selected.kind + selected.id);
  renderLists();
}
function deleteSelected() {
  if (!selected) return;
  const { kind, id } = selected;
  const key = { note: 'notes', wire: 'wires', component: 'components' }[kind];
  doc[key] = doc[key].filter(x => x.id !== id);
  select(null); rebuildAll(); scheduleSave();
}

// ---------- tabs / JSON ----------
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  el('tab-items').classList.toggle('hidden', b.dataset.tab !== 'items');
  el('tab-checks').classList.toggle('hidden', b.dataset.tab !== 'checks');
  el('tab-json').classList.toggle('hidden', b.dataset.tab !== 'json');
  el('tab-shots').classList.toggle('hidden', b.dataset.tab !== 'shots');
  if (b.dataset.tab !== 'shots' && activeShot) exitShot();
  if (b.dataset.tab === 'json') refreshJSON();
  if (b.dataset.tab === 'checks') loadInspectionReport();
};
function refreshJSON() { el('json-text').value = JSON.stringify(doc, null, 2); }
el('json-apply').onclick = () => {
  try { doc = JSON.parse(el('json-text').value); applySettings(); rebuildAll(); scheduleSave(); }
  catch (e) { alert('Invalid JSON: ' + e.message); }
};
el('json-download').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
  a.download = 'so101-annotations.json'; a.click();
};

// ---------- photo matching ----------
const overlay = el('overlay');
const sidePhoto = el('side-photo');
let currentPhoto = null;
async function refreshPhotos() {
  let files = [];
  try { files = await (await fetch('/api/photos')).json(); } catch { }
  const sel = el('photo-select');
  const keep = sel.value;
  sel.innerHTML = '<option value="">— no photo —</option>' + files.map(f => `<option value="photos/${f}">${f}${doc.photoViews?.[f] ? ' ✓' : ''}</option>`).join('');
  sel.value = keep;
}
function showPhoto(src, name) {
  currentPhoto = name || null;
  overlay.src = src || ''; sidePhoto.querySelector('img').src = src || '';
  overlay.style.display = src && !sidePhoto.dataset.on ? 'block' : 'none';
  sidePhoto.classList.toggle('hidden', !(src && sidePhoto.dataset.on));
  const v = name && doc.photoViews?.[name];
  if (v) applyView(v);
}
function applyView(v) {
  camera.position.fromArray(v.camera.position); controls.target.fromArray(v.camera.target);
  if (v.camera.fov) setFov(v.camera.fov);
  if (v.pose) setPose(v.pose);
}
el('photo-select').onchange = e => showPhoto(e.target.value, e.target.value.split('/').pop());
el('photo-opacity').oninput = e => overlay.style.opacity = e.target.value;
function setFov(f) { camera.fov = f; camera.updateProjectionMatrix(); el('fov').value = f; el('fov-val').textContent = `${f}°`; }
el('fov').oninput = e => setFov(parseFloat(e.target.value));
el('photo-save-view').onclick = () => {
  if (!currentPhoto) return alert('Pick a photo first');
  doc.photoViews = doc.photoViews || {};
  doc.photoViews[currentPhoto] = { camera: { position: camera.position.toArray().map(r4), target: controls.target.toArray().map(r4), fov: camera.fov }, pose: getPose() };
  scheduleSave(); refreshPhotos();
};
el('photo-side').onclick = () => {
  if (sidePhoto.dataset.on) delete sidePhoto.dataset.on; else sidePhoto.dataset.on = '1';
  el('photo-side').classList.toggle('on', !!sidePhoto.dataset.on);
  showPhoto(overlay.getAttribute('src'), currentPhoto);
};
const stage = el('stage');
stage.addEventListener('dragover', e => { e.preventDefault(); el('drop-hint').classList.remove('hidden'); });
stage.addEventListener('dragleave', () => el('drop-hint').classList.add('hidden'));
stage.addEventListener('drop', e => {
  e.preventDefault(); el('drop-hint').classList.add('hidden');
  const f = e.dataTransfer.files[0]; if (!f || !f.type.startsWith('image/')) return;
  showPhoto(URL.createObjectURL(f), f.name);
});

// ---------- photo shot list ----------
let shotlist = null, activeShot = null, savedView = null;
const thumbs = {};
const hiMat = new THREE.MeshStandardMaterial({ color: '#ff9800', emissive: '#ff6d00', emissiveIntensity: 0.45, roughness: 0.5 });
const hiOrig = new Map();
const allShots = () => shotlist ? shotlist.batches.flatMap(b => b.shots.map(s => ({ ...s, batch: b }))) : [];

async function loadShotlist() {
  try { shotlist = await (await fetch('shotlist.json', { cache: 'no-store' })).json(); } catch (e) { console.warn(e); return; }
  renderShotList();
}
function frameRect() {
  // phone frame (portrait 3:4) centred in the stage, as fractions + pixels
  const W = wrap.clientWidth, H = wrap.clientHeight, a = shotlist?.phone?.aspect || 0.75;
  let h = H * 0.92, w = h * a;
  if (w > W * 0.92) { w = W * 0.92; h = w / a; }
  return { x: (W - w) / 2, y: (H - h) / 2, w, h, fracH: h / H };
}
function placePhoneFrame() {
  const f = frameRect(), pf = el('phone-frame');
  Object.assign(pf.style, { left: f.x + 'px', top: f.y + 'px', width: f.w + 'px', height: f.h + 'px' });
  return f;
}
function setHighlight(ids) {
  for (const [m, mat] of hiOrig) m.material = mat;
  hiOrig.clear();
  if (!ids?.length) return;
  robot.traverse(o => { if (o.isMesh && ids.includes(o.userData.partId)) { hiOrig.set(o, o.material); o.material = hiMat; } });
}
function shotCameraPose(shot) {
  setPose(shot.batch.pose);
  robot.updateMatrixWorld(true);
  const c = shot.camera;
  let target, pos;
  if (c.orbit) {
    const t = c.orbit.target;
    target = getLink(t.link).localToWorld(new THREE.Vector3(...(t.at || [0, 0, 0])));
    const az = THREE.MathUtils.degToRad(c.orbit.az), elv = THREE.MathUtils.degToRad(c.orbit.el);
    pos = target.clone().add(new THREE.Vector3(Math.cos(elv) * Math.cos(az), Math.sin(elv), Math.cos(elv) * Math.sin(az)).multiplyScalar(c.orbit.dist));
  } else {
    const L = getLink(c.local.link);
    target = L.localToWorld(new THREE.Vector3(...c.local.at));
    const d = new THREE.Vector3(...c.local.dir).normalize().transformDirection(L.matrixWorld);
    if (Math.abs(d.y) > 0.985) d.x += 0.15, d.normalize();
    pos = target.clone().addScaledVector(d, c.local.dist);
  }
  return { target, pos };
}
function applyShot(shot) {
  if (!savedView) savedView = { pos: camera.position.clone(), target: controls.target.clone(), fov: camera.fov, pose: getPose() };
  activeShot = shot;
  document.body.classList.add('shotmode');
  for (const n of Object.values(noteObjs)) n.visible = false;
  el('phone-frame').classList.remove('hidden');
  const f = placePhoneFrame();
  const { target, pos } = shotCameraPose(shot);
  camera.position.copy(pos); controls.target.copy(target);
  const phoneFov = THREE.MathUtils.degToRad(shot.fov || 70);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(phoneFov / 2) / f.fracH));
  camera.updateProjectionMatrix();
  controls.update();
  setHighlight(shot.highlight);
  posedirty = true;
  const b = shot.batch, list = allShots(), i = list.findIndex(s => s.id === shot.id);
  el('shot-banner').classList.remove('hidden');
  el('shot-banner').innerHTML = `<div class="sb-batch">${escapeHtml(b.title)}</div>
    <div class="sb-title"><b>${shot.id}</b> ${escapeHtml(shot.title)}</div>
    <div class="sb-why">${escapeHtml(shot.why)}</div>
    <div class="sb-tips">📷 ${escapeHtml(shot.tips)}</div>
    <div class="row"><button id="sb-prev" ${i ? '' : 'disabled'}>◀ Prev</button><button id="sb-next" class="primary" ${i < list.length - 1 ? '' : 'disabled'}>Next ▶</button><button id="sb-exit">Exit</button></div>`;
  el('sb-prev').onclick = () => applyShot(list[i - 1]);
  el('sb-next').onclick = () => applyShot(list[i + 1]);
  el('sb-exit').onclick = exitShot;
  document.querySelectorAll('.shot-card').forEach(c => c.classList.toggle('sel', c.dataset.id === shot.id));
  document.querySelector(`.shot-card[data-id="${shot.id}"]`)?.scrollIntoView({ block: 'nearest' });
}
function exitShot() {
  activeShot = null;
  document.body.classList.remove('shotmode');
  el('phone-frame').classList.add('hidden');
  el('shot-banner').classList.add('hidden');
  setHighlight([]);
  if (savedView) {
    setPose(savedView.pose); camera.position.copy(savedView.pos); controls.target.copy(savedView.target);
    camera.fov = savedView.fov; camera.updateProjectionMatrix(); savedView = null;
  }
  applyVisibility();
  document.querySelectorAll('.shot-card').forEach(c => c.classList.remove('sel'));
}
async function generateThumbs() {
  const keep = activeShot;
  const btn = el('shots-gen'); btn.disabled = true;
  for (const s of allShots()) {
    applyShot(s);
    updateAllWires();
    renderer.render(scene, camera);
    const f = frameRect(), pr = renderer.getPixelRatio();
    const cv = document.createElement('canvas'); cv.width = 300; cv.height = 400;
    cv.getContext('2d').drawImage(renderer.domElement, f.x * pr, f.y * pr, f.w * pr, f.h * pr, 0, 0, 300, 400);
    thumbs[s.id] = cv.toDataURL('image/jpeg', 0.85);
    const img = document.querySelector(`.shot-card[data-id="${s.id}"] img`); if (img) img.src = thumbs[s.id];
    btn.textContent = `Rendering ${s.id}…`;
    await new Promise(r => requestAnimationFrame(r));
  }
  if (keep) applyShot(keep); else exitShot();
  btn.disabled = false; btn.textContent = 'Re-render previews';
  // keep a copy on disk (viewer/shots/<id>.jpg) for the printable checklist
  for (const [id, url] of Object.entries(thumbs))
    fetch(`/api/shot/${id}`, { method: 'PUT', body: await (await fetch(url)).blob() }).catch(() => { });
  return thumbs;
}
function renderShotList() {
  const box = el('shot-list'); if (!shotlist) return;
  const done = doc.shotsDone || {};
  const total = allShots().length, n = allShots().filter(s => done[s.id]).length;
  el('shots-progress').textContent = `${n}/${total} taken`;
  box.innerHTML = shotlist.batches.map(b => `
    <div class="batch"><h2>${escapeHtml(b.title)}</h2>
      <div class="hint">${escapeHtml(b.how)}</div>
      <div class="pose">${Object.entries(b.pose).map(([k, v]) => `<span>${k.replace('_', ' ')} <b>${Math.round(v * 180 / Math.PI)}°</b></span>`).join('')}</div>
      ${b.shots.map(s => `<div class="shot-card ${done[s.id] ? 'done' : ''}" data-id="${s.id}">
        <img src="${thumbs[s.id] || ''}" alt="">
        <div class="sc-body"><div class="sc-title"><b>${s.id}</b> ${escapeHtml(s.title)}</div>
          <div class="meta">${escapeHtml(s.why)}</div>
          <label class="sc-done"><input type="checkbox" ${done[s.id] ? 'checked' : ''}> taken</label></div>
      </div>`).join('')}
    </div>`).join('');
  box.querySelectorAll('.shot-card').forEach(c => {
    const s = allShots().find(x => x.id === c.dataset.id);
    c.addEventListener('click', e => { if (!e.target.closest('.sc-done')) applyShot(s); });
    c.querySelector('input').addEventListener('change', e => {
      doc.shotsDone = doc.shotsDone || {}; doc.shotsDone[s.id] = e.target.checked; scheduleSave(); renderShotList();
    });
  });
}
function checklistHTML() {
  const done = doc.shotsDone || {};
  const esc = escapeHtml;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SO-101 photo shot list</title>
<style>body{font:14px/1.45 system-ui,sans-serif;margin:16px;color:#111;max-width:900px}h1{font-size:20px}h2{font-size:16px;margin:22px 0 4px;border-top:2px solid #222;padding-top:10px}
.how{color:#444}.pose{font-size:12px;color:#555;margin:4px 0 8px}.pose span{margin-right:10px}.shot{display:flex;gap:12px;margin:10px 0;break-inside:avoid;border:1px solid #ddd;border-radius:8px;padding:8px}
.shot img{width:150px;height:200px;object-fit:cover;border-radius:6px;background:#1d2026;flex:none}.t{font-weight:600}.w{color:#333}.tip{color:#555;margin-top:4px}.box{font-size:18px}</style></head><body>
<h1>SO-101 photo shot list</h1><p>Frames are previews from the CAD viewer: orange = parts to capture. The frame shows the phone in portrait. Move the robot to each batch's pose once, then take its shots.</p>
${shotlist.batches.map(b => `<h2>${esc(b.title)}</h2><div class="how">${esc(b.how)}</div><div class="pose">${Object.entries(b.pose).map(([k, v]) => `<span>${k}: <b>${Math.round(v * 180 / Math.PI)}°</b></span>`).join('')}</div>
${b.shots.map(s => `<div class="shot"><img src="${thumbs[s.id] || ''}"><div><div class="t"><span class="box">${done[s.id] ? '☑' : '☐'}</span> ${s.id} · ${esc(s.title)}</div><div class="w">${esc(s.why)}</div><div class="tip">📷 ${esc(s.tips)}</div></div></div>`).join('')}`).join('')}
</body></html>`;
}
el('shots-gen').onclick = generateThumbs;
el('shots-print').onclick = async () => {
  if (Object.keys(thumbs).length < allShots().length) await generateThumbs();
  window.open(URL.createObjectURL(new Blob([checklistHTML()], { type: 'text/html' })), '_blank');
};
new ResizeObserver(() => { if (activeShot) applyShot(activeShot); }).observe(wrap);

// ---------- render loop ----------
function frameRobot() {
  robot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(robot);
  const c = box.getCenter(new THREE.Vector3());
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  const vf = THREE.MathUtils.degToRad(camera.fov / 2);
  const hf = Math.atan(Math.tan(vf) * camera.aspect);
  const d = r / Math.sin(Math.min(vf, hf)) * 1.05;
  controls.target.copy(c);
  camera.position.copy(c).add(new THREE.Vector3(0.55, 0.45, 0.7).normalize().multiplyScalar(d));
}
function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false); labelRenderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(wrap);
resize();
renderer.setAnimationLoop(() => {
  controls.update();
  if (posedirty && robot) { posedirty = false; updateAllWires(); }
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
});

// ---------- inspection report overlay ----------
let inspectionReport = null;
const statusMats = {
  confirmed: new THREE.MeshStandardMaterial({ color: '#e53935', emissive: '#b71c1c', emissiveIntensity: 0.45, roughness: 0.5 }),
  suspected: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.4, roughness: 0.5 }),
};
function highlightInspectionParts(partStatusMap) {
  for (const [m, mat] of hiOrig) m.material = mat;
  hiOrig.clear();
  if (!robot || !partStatusMap) return;
  robot.traverse(o => {
    if (!o.isMesh || !o.userData.partId) return;
    const st = partStatusMap[o.userData.partId];
    if (st && statusMats[st]) { hiOrig.set(o, o.material); o.material = statusMats[st]; }
  });
}
async function loadInspectionReport() {
  try {
    const res = await fetch('inspection_report.json', { cache: 'no-store' });
    if (!res.ok) return;
    inspectionReport = await res.json();
    renderInspectionReport();
  } catch { /* no report yet */ }
}
function renderInspectionReport() {
  const sum = el('checks-summary'), box = el('checks-list');
  if (!inspectionReport) return;
  const c = inspectionReport.counts || {};
  sum.innerHTML = `<div><b>Prompt:</b> <code>${escapeHtml(inspectionReport.prompt)}</code></div>
    <div style="margin-top:4px">Confirmed: <b style="color:#e53935">${c.confirmed ?? 0}</b> · Suspected: <b style="color:#f59e0b">${c.suspected ?? 0}</b> · Critical: <b style="color:#ef4444">${c.critical ?? 0}</b> · Immediate TTF: <b style="color:#fca5a5">${c.immediate_ttf ?? 0}</b></div>
    <div style="margin-top:4px"><a href="failures.html" style="color:#f97316;font-weight:600">⚡ Open 3D Failure Explorer (with cables) ↗</a> · <a href="../reports/latest_report.html" target="_blank" style="color:#60a5fa">HTML report ↗</a></div>`;
  const sortMode = el('checks-sort')?.value || 'priority';
  const sevOrd = { critical: 0, high: 1, medium: 2, low: 3 };
  const ttfOrd = { immediate: 0, short_term: 1, medium_term: 2, long_term: 3, unknown: 4 };
  const modes = [...(inspectionReport.validated_failure_modes || [])].sort((a, b) => {
    if (sortMode === 'severity') return (sevOrd[a.severity] ?? 9) - (sevOrd[b.severity] ?? 9) || (b.risk_score ?? 0) - (a.risk_score ?? 0);
    if (sortMode === 'ttf') return (ttfOrd[a.ttf_bucket] ?? 9) - (ttfOrd[b.ttf_bucket] ?? 9) || (a.ttf_hours_min ?? 9999) - (b.ttf_hours_min ?? 9999);
    if (sortMode === 'risk') return (b.risk_score ?? 0) - (a.risk_score ?? 0);
    return (a.priority_rank ?? 999) - (b.priority_rank ?? 999);
  });
  box.innerHTML = modes.map(m => `
    <div class="check-card st-${escapeHtml(m.status)}" data-part="${escapeHtml(m.part_id || '')}" data-status="${escapeHtml(m.status || '')}">
      <div class="cc-head">
        ${m.priority_rank ? `<span class="meta"><b>#${m.priority_rank}</b></span>` : ''}
        <span class="badge st-${escapeHtml(m.status)}">${escapeHtml(m.status)}</span>
        ${m.severity ? `<span class="badge sev-${escapeHtml(m.severity)}">${escapeHtml(m.severity)}</span>` : ''}
        <span class="badge">${escapeHtml(m.failure_mode_id)}</span>
        <b>${escapeHtml(m.part_id)} · ${escapeHtml(m.part_name || '')}</b>
      </div>
      ${m.time_to_failure_estimate ? `<div class="meta" style="color:#fde68a;margin-bottom:3px">⏱ ${escapeHtml(m.time_to_failure_estimate)}${m.risk_score ? ` · Risk ${m.risk_score}` : ''}</div>` : ''}
      <div class="cc-body">${escapeHtml(m.summary || '')}</div>
      ${(m.evidence_photos || []).length ? `<div class="row">${m.evidence_photos.map(f => `<button class="mini check-photo" data-f="${escapeHtml(f)}">${escapeHtml(f.replace(/^20261205_|\.jpg$/g, ''))}</button>`).join('')}</div>` : ''}
    </div>`).join('') || '<div class="hint">No failure modes in report.</div>';
  box.querySelectorAll('.check-card').forEach(card => {
    card.addEventListener('click', e => {
      if (e.target.closest('.check-photo')) return;
      const pids = (card.dataset.part || '').split(/[\s,/]+/).filter(Boolean);
      const st = card.dataset.status === 'confirmed' ? 'confirmed' : 'suspected';
      if (pids.length) highlightInspectionParts(Object.fromEntries(pids.map(id => [id, st])));
    });
  });
  box.querySelectorAll('.check-photo').forEach(b => b.onclick = e => {
    e.stopPropagation();
    el('photo-select').value = 'photos/' + b.dataset.f;
    if (!sidePhoto.dataset.on) el('photo-side').click();
    showPhoto('photos/' + b.dataset.f, b.dataset.f);
  });
}
el('checks-sort').onchange = renderInspectionReport;
el('checks-highlight').onclick = () => { if (inspectionReport) highlightInspectionParts(inspectionReport.part_statuses); };
el('checks-clear').onclick = () => setHighlight([]);
el('checks-reload').onclick = loadInspectionReport;

// ---------- debug / automation API ----------
window.so101 = {
  applyShot: id => applyShot(allShots().find(s => s.id === id)), exitShot, generateThumbs, checklistHTML, get thumbs() { return thumbs; },
  THREE, scene, camera, controls, get robot() { return robot; }, get doc() { return doc; },
  setPose, getPose, setFov, pickAt, rebuildAll, save, select, applyView,
  reload: async () => { await loadDoc(); },
  // world point -> {link, p} in that link's frame
  toLink(linkName, worldXYZ) { return getLink(linkName).worldToLocal(new THREE.Vector3(...worldXYZ)).toArray().map(r4); },
  linkWorld(linkName, p = [0, 0, 0]) { return getLink(linkName).localToWorld(new THREE.Vector3(...p)).toArray().map(r4); },
  partBoxes() {
    const out = [];
    robot.traverse(o => {
      if (!o.isMesh || !o.userData.partName) return;
      const l = linkOf(o);
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().copy(l.matrixWorld).invert().multiply(o.matrixWorld));
      out.push({ part: o.userData.partName, link: l.name, min: b.min.toArray().map(r4), max: b.max.toArray().map(r4) });
    });
    return out;
  },
};
