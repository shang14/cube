import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gsap } from "gsap";
import {
  verts,
  edgeDefs,
  clamp01,
  edgePoint,
  planeCubeSection,
} from "./geometry.js";
import { buildConstruction, faceDefs } from "./construction.js";
import { analyzeSection, fracFromT, intRatio, mixed, toModelCoords, Frac } from "./analysis.js";

const POINT_NAMES = ["P", "Q", "R"];
// スライダーの t は分数（1/3 など）にそろえてから使う：表示・作図・受験向けの答えが同じ点を指すように
const snapT = (t) => fracFromT(t).toNumber();

const app = document.getElementById("app");
const statusEl = document.getElementById("status");
const teachStatusEl = document.getElementById("teach-status");
const captionEl = document.getElementById("teach-caption");
const teachButtons = {
  start: document.getElementById("teach-start"),
  next: document.getElementById("teach-next"),
  reset: document.getElementById("teach-reset"),
  autoPlay: document.getElementById("auto-play"),
  autoPause: document.getElementById("auto-pause"),
  autoResume: document.getElementById("auto-resume"),
  autoReplay: document.getElementById("auto-replay"),
  autoStop: document.getElementById("auto-stop"),
};
const lockPointsBtn = document.getElementById("lock-points");
const results = {
  edgeLen: document.getElementById("edge-len"),
  shape: document.getElementById("r-shape"),
  points: document.getElementById("r-points"),
  volume: document.getElementById("r-volume"),
};

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x061327, 12, 34);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(5.4, 4.4, 6.4);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
app.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 0, 0);
controls.minDistance = 3.2;
controls.maxDistance = 14;
controls.update();

scene.add(new THREE.HemisphereLight(0xcce6ff, 0x1b273f, 0.85));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
keyLight.position.set(4.5, 5.7, 5.2);
scene.add(keyLight);
const rim = new THREE.DirectionalLight(0x66b3ff, 0.5);
rim.position.set(-4.8, 2.4, -5.5);
scene.add(rim);

const root = new THREE.Group();
scene.add(root);


const cubeGeo = new THREE.BoxGeometry(2, 2, 2);
const cubeMat = new THREE.MeshPhysicalMaterial({
  color: 0x5aa8ff,
  transparent: true,
  opacity: 0.16,
  transmission: 0.45,
  roughness: 0.23,
  metalness: 0,
  thickness: 0.35,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const cubeMesh = new THREE.Mesh(cubeGeo, cubeMat);
root.add(cubeMesh);

function makeLabel(text, pos, color = "#f4f8ff", scale = 0.34) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 84, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(3,15,30,0.58)";
  ctx.fill();
  ctx.strokeStyle = "rgba(138,201,255,0.38)";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = "700 128px 'Avenir Next', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 136);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })
  );
  sprite.position.copy(pos);
  sprite.scale.setScalar(scale);
  return sprite;
}

function makePoint(color, r = 0.05) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(r, 24, 16),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.45, metalness: 0.12 })
  );
}

for (const [name, p] of Object.entries(verts)) {
  const dot = makePoint(0xffffff, 0.034);
  dot.position.copy(p);
  root.add(dot);
  root.add(makeLabel(name, p.clone().add(p.clone().normalize().multiplyScalar(0.22))));
}

const edgeGroup = new THREE.Group();
const pickableEdges = [];
for (const [name, aKey, bKey] of edgeDefs) {
  const geo = new THREE.BufferGeometry().setFromPoints([verts[aKey], verts[bKey]]);
  const mat = new THREE.LineBasicMaterial({ color: 0xe8f3ff, transparent: true, opacity: 0.9 });
  const line = new THREE.Line(geo, mat);
  line.userData.edgeName = name;
  edgeGroup.add(line);
  pickableEdges.push(line);
}
root.add(edgeGroup);

const pointColors = [0xff5f7a, 0x7bde5f, 0xffd24a];
const pointState = [
  { edge: "AB", t: 0.0 },
  { edge: "BF", t: 0.5 },
  { edge: "DH", t: 0.5 },
];
let activePoint = 0;

const userPoints = pointState.map((_, i) => {
  const m = makePoint(pointColors[i], 0.055);
  root.add(m);
  const lbl = makeLabel(POINT_NAMES[i], new THREE.Vector3(), i === 0 ? "#ff9fb0" : i === 1 ? "#aef59d" : "#ffe48a", 0.3);
  root.add(lbl);
  return { mesh: m, label: lbl };
});

const triangleLine = new THREE.Line(
  new THREE.BufferGeometry(),
  new THREE.LineBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.82 })
);
root.add(triangleLine);

const sectionMesh = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshPhysicalMaterial({
    color: 0xff8a26,
    emissive: 0xff8a26,
    emissiveIntensity: 0.32,
    transparent: true,
    opacity: 0.8,
    roughness: 0.24,
    metalness: 0.06,
    side: THREE.DoubleSide,
  })
);
root.add(sectionMesh);

const sectionEdge = new THREE.LineLoop(
  new THREE.BufferGeometry(),
  new THREE.LineBasicMaterial({ color: 0xffbf7c, transparent: true, opacity: 0.96 })
);
root.add(sectionEdge);

const sectionVertexGroup = new THREE.Group();
root.add(sectionVertexGroup);

// 切り口の頂点名（I, J, K…）：レッスン以外でも表示して、結果パネルの説明と対応させる
const sectionLabelGroup = new THREE.Group();
root.add(sectionLabelGroup);

// 教学模式：三原则作图（线段、新点、延长线、当前面高亮）
const constructionGroup = new THREE.Group();
root.add(constructionGroup);
const RULE_COLORS = { 1: 0x4fd1ff, 2: 0x7bde5f, 3: 0xc792ff };

function disposeTree(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    if (o.material) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  });
}

function clearConstruction() {
  for (const c of [...constructionGroup.children]) {
    constructionGroup.remove(c);
    disposeTree(c);
  }
}

function makeSegment(a, b, color, opacity = 1, dashed = false) {
  const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
  const mat = dashed
    ? new THREE.LineDashedMaterial({ color, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  const line = new THREE.Line(geo, mat);
  if (dashed) line.computeLineDistances();
  return line;
}

function makeFaceHighlight(fi, color, opacity) {
  const f = faceDefs[fi];
  const geo = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
  );
  const normal = new THREE.Vector3().setComponent(f.axis, f.sign);
  mesh.lookAt(normal);
  mesh.position.copy(normal.multiplyScalar(1.002));
  return mesh;
}

/** 画出作图的前 count 步（count = 0 只显示三个已知点） */
function renderConstruction(c, count) {
  clearConstruction();
  if (!c) return;
  const shown = new Set(c.points.filter((p) => p.kind === "given").map((p) => p.id));
  c.steps.slice(0, count).forEach((step, i) => {
    const current = i === count - 1;
    const color = current ? 0xffe066 : 0xffa04d;
    for (const [a, b] of step.segments) {
      constructionGroup.add(makeSegment(c.points[a].pos, c.points[b].pos, color, current ? 1 : 0.85));
    }
    for (const [a, b] of step.aux) {
      constructionGroup.add(makeSegment(a, b, current ? 0xd9b8ff : 0x9a7fc4, current ? 0.95 : 0.6, true));
    }
    for (const id of step.newPoints) shown.add(id);
    if (current) {
      constructionGroup.add(makeFaceHighlight(step.face, RULE_COLORS[step.rule], 0.2));
      if (step.fromFace !== undefined) constructionGroup.add(makeFaceHighlight(step.fromFace, 0xffffff, 0.07));
      if (step.parallelTo) {
        const [a, b] = step.parallelTo.map((id) => c.points[id].pos);
        constructionGroup.add(makeSegment(a, b, 0x7bde5f, 1));
      }
    }
  });
  for (const id of shown) {
    const p = c.points[id];
    if (p.kind === "given") continue; // 已知点用 P/Q/R 自己的标记
    const isExt = p.kind === "ext";
    const dot = makePoint(isExt ? 0xc792ff : 0x66d8ff, isExt ? 0.045 : 0.04);
    dot.position.copy(p.pos);
    constructionGroup.add(dot);
    if (p.kind !== "vertex") {
      const off = p.pos.clone().normalize().multiplyScalar(0.24);
      constructionGroup.add(makeLabel(p.label, p.pos.clone().add(off), isExt ? "#e2ccff" : "#bfeaff", 0.28));
    }
  }
}

const appState = {
  validSection: false,
  sectionPoly: [],
  sectionNormal: null,
  teaching: {
    running: false,
    step: -1,
    autoPlaying: false,
    autoPaused: false,
    autoDelayMs: 3200,
    autoTimer: null,
    construction: null,
  },
  analysis: null,
  pointsLocked: false,
};


function clearSectionVertexMarkers() {
  while (sectionVertexGroup.children.length) {
    const c = sectionVertexGroup.children.pop();
    c.geometry.dispose();
    c.material.dispose();
  }
}

function refreshTeachingVisualState() {
  const { running, step } = appState.teaching;

  if (!running) clearConstruction();
  sectionLabelGroup.visible = appState.validSection && !running; // レッスン中は作図側が点を描く

  if (!appState.validSection) {
    clearConstruction();
    triangleLine.visible = false;
    sectionEdge.visible = false;
    sectionMesh.visible = false;
    sectionVertexGroup.visible = false;
    return;
  }

  if (!running) {
    triangleLine.visible = true;
    sectionVertexGroup.visible = false;
    sectionEdge.visible = true;
    sectionMesh.visible = true;
    triangleLine.material.opacity = 0.82;
    sectionEdge.material.opacity = 0.96;
    sectionMesh.material.opacity = 0.8;
    return;
  }

  // 教学模式：step 0 = 三个已知点，1..n = 作图步骤，n+1 = 完成（显示截面）
  const last = teachStepCount() - 1;
  triangleLine.visible = false;
  sectionVertexGroup.visible = false;
  sectionEdge.visible = step >= last;
  sectionMesh.visible = step >= last;
  sectionEdge.material.opacity = 0.96;
  sectionMesh.material.opacity = 0.8;
}

function clearResults() {
  appState.analysis = null;
  results.shape.textContent = "-";
  results.points.replaceChildren();
  results.volume.replaceChildren();
}

/** 立方体の1辺の長さ（cm、正の数）。入力が変なら 6 */
function edgeLength() {
  const v = Number(results.edgeLen.value);
  return Number.isFinite(v) && v > 0 ? fracFromT(v) : new Frac(6);
}

/** 3D 上の名前（作図と同じ I, J, K…）を、分数の点に対応させる */
function labelAt(pos, c) {
  const m = toModelCoords(pos);
  const hit = c?.points.find((p) => Math.hypot(p.pos.x - m[0], p.pos.y - m[1], p.pos.z - m[2]) < 1e-4);
  return hit?.label ?? "?";
}

const li = (text) => {
  const el = document.createElement("li");
  el.textContent = text;
  return el;
};

function updateResults() {
  const a = analyzeSection(pointState.map((p) => ({ edge: p.edge, t: fracFromT(p.t) })));
  appState.analysis = a;
  if (!a) {
    clearResults();
    return;
  }
  const c = appState.teaching.construction;
  const L = edgeLength();
  const cm = (f) => `${mixed(f.mul(L))}cm`;

  results.shape.textContent = a.shape;

  // 辺の上の点：AP:PB = 1:2（AP = 2cm、PB = 4cm）
  const items = [];
  for (const p of a.polygon) {
    const name = labelAt(p.pos, c);
    if (p.vertex) {
      items.push(li(`頂点${p.vertex}を通ります`));
      continue;
    }
    const [s, e] = [p.edge[0], p.edge[1]];
    const rest = new Frac(1).sub(p.u);
    const [x, y] = intRatio(p.u, rest);
    items.push(li(`辺${p.edge}上の点${name}：${s}${name}:${name}${e} = ${x}:${y}（${s}${name} = ${cm(p.u)}、${name}${e} = ${cm(rest)}）`));
  }
  results.points.replaceChildren(...items);

  // 体積の比
  if (a.isFace) {
    results.volume.replaceChildren(li("切り口が立方体の面そのものなので、立体は2つに分かれません。"));
    return;
  }
  const [small, large] = [...a.volumes].sort((p, q) => p.vol.cmp(q.vol));
  const [x, y] = intRatio(small.vol, large.vol);
  const L3 = L.mul(L).mul(L);
  const vol = (v) => `${mixed(v.vol.mul(L3))}cm³`;
  const lines = [li(`小さい方 : 大きい方 = ${x} : ${y}`)];
  if (x === y) {
    lines.push(li(`ちょうど半分ずつで、どちらも ${vol(small)} です。`));
  } else {
    lines.push(li(`小さい方（頂点${small.vertices.join("・")}をふくむ）：${vol(small)}`));
    lines.push(li(`大きい方：${vol(large)}`));
  }
  lines.push(li(`立方体全体：${mixed(L3)}cm³`));
  results.volume.replaceChildren(...lines);
}

function renderSectionLabels() {
  for (const ch of [...sectionLabelGroup.children]) {
    sectionLabelGroup.remove(ch);
    disposeTree(ch);
  }
  const c = appState.teaching.construction;
  if (!c) return;
  for (const id of c.polygon) {
    const p = c.points[id];
    if (p.kind === "given" || p.kind === "vertex") continue;
    const dot = makePoint(0x66d8ff, 0.04);
    dot.position.copy(p.pos);
    sectionLabelGroup.add(dot);
    const off = p.pos.clone().normalize().multiplyScalar(0.24);
    sectionLabelGroup.add(makeLabel(p.label, p.pos.clone().add(off), "#bfeaff", 0.28));
  }
}

function updateSection(points) {
  const section = planeCubeSection(points[0], points[1], points[2]);
  if (!section) {
    appState.validSection = false;
    appState.sectionPoly = [];
    appState.sectionNormal = null;
    clearSectionVertexMarkers();

    sectionMesh.visible = false;
    sectionEdge.visible = false;
    sectionVertexGroup.visible = false;
    clearResults();
    statusEl.textContent = "3点が無効です：3点が一直線に並ばないように選んでください。";
    return;
  }

  const poly = section.points;
  if (poly.length < 3) {
    appState.validSection = false;
    appState.sectionPoly = [];
    appState.sectionNormal = null;
    clearSectionVertexMarkers();

    sectionMesh.visible = false;
    sectionEdge.visible = false;
    sectionVertexGroup.visible = false;
    clearResults();
    statusEl.textContent = "交点が足りないため、切り口ができません。";
    return;
  }

  appState.validSection = true;
  appState.sectionPoly = poly;
  appState.sectionNormal = section.plane.n.clone();

  const pos = [];
  for (const p of poly) pos.push(p.x, p.y, p.z);
  const indices = [];
  for (let i = 1; i < poly.length - 1; i += 1) indices.push(0, i, i + 1);

  const faceGeo = new THREE.BufferGeometry();
  faceGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  faceGeo.setIndex(indices);
  faceGeo.computeVertexNormals();
  sectionMesh.geometry.dispose();
  sectionMesh.geometry = faceGeo;

  const edgeGeo = new THREE.BufferGeometry().setFromPoints(poly);
  sectionEdge.geometry.dispose();
  sectionEdge.geometry = edgeGeo;

  clearSectionVertexMarkers();
  for (const p of poly) {
    const marker = makePoint(0x66d8ff, 0.028);
    marker.position.copy(p);
    sectionVertexGroup.add(marker);
  }

  statusEl.textContent = `切り口を更新しました：頂点の数 ${poly.length}。選択中の点 ${POINT_NAMES[activePoint]}。`;
  refreshTeachingVisualState();
}

function updateEdgeHighlight() {
  for (const line of pickableEdges) {
    const name = line.userData.edgeName;
    const mat = line.material;
    mat.color.setHex(0xe8f3ff);
    mat.opacity = 0.9;

    if (pointState.some((p) => p.edge === name)) {
      mat.color.setHex(0x8ed5ff);
      mat.opacity = 1;
    }
    if (name === pointState[activePoint].edge) {
      mat.color.setHex(0xffcc6e);
      mat.opacity = 1;
    }
  }
}

function updateSceneFromState() {
  const points = pointState.map((p, i) => {
    const pos = edgePoint(p.edge, snapT(p.t));
    userPoints[i].mesh.position.copy(pos);
    userPoints[i].label.position.copy(pos.clone().add(new THREE.Vector3(0.12, 0.12, 0.12)));
    return pos;
  });

  triangleLine.geometry.dispose();
  triangleLine.geometry = new THREE.BufferGeometry().setFromPoints([...points, points[0]]);

  updateSection(points);
  updateEdgeHighlight();
  rebuildConstruction(points);
  renderSectionLabels();
  updateResults();
  refreshTeachingVisualState();
  if (appState.teaching.running) {
    // 教学中修改了点：停在同一步（不超过新的步数）
    setTeachStep(Math.min(appState.teaching.step, teachStepCount() - 1), { moveCam: false });
  }
}

function currentPoints() {
  return pointState.map((p) => edgePoint(p.edge, snapT(p.t)));
}

function rebuildConstruction(points = currentPoints()) {
  appState.teaching.construction = appState.validSection ? buildConstruction(points) : null;
}

function teachStepCount() {
  const c = appState.teaching.construction;
  return c ? c.steps.length + 2 : 1;
}

const uiRows = [
  { edge: document.getElementById("p1-edge"), range: document.getElementById("p1-t"), num: document.getElementById("p1-tn") },
  { edge: document.getElementById("p2-edge"), range: document.getElementById("p2-t"), num: document.getElementById("p2-tn") },
  { edge: document.getElementById("p3-edge"), range: document.getElementById("p3-t"), num: document.getElementById("p3-tn") },
];
const activePointRadios = Array.from(document.querySelectorAll('input[name="active-point"]'));
const snapButtons = Array.from(document.querySelectorAll(".snaps button"));
const presetBtn = document.getElementById("preset");

function clearAutoTimer() {
  if (appState.teaching.autoTimer !== null) {
    window.clearTimeout(appState.teaching.autoTimer);
    appState.teaching.autoTimer = null;
  }
}

function setPointEditingEnabled(enabled) {
  for (const row of uiRows) {
    row.edge.disabled = !enabled;
    row.range.disabled = !enabled;
    row.num.disabled = !enabled;
  }
  for (const radio of activePointRadios) radio.disabled = !enabled;
  for (const btn of snapButtons) btn.disabled = !enabled;
  presetBtn.disabled = !enabled;
}

function updatePointEditingAvailability() {
  const enabled = !appState.pointsLocked && !appState.teaching.autoPlaying;
  setPointEditingEnabled(enabled);
  lockPointsBtn.textContent = appState.pointsLocked ? "固定中（クリックで解除）" : "決定（点の位置を固定）";
}

function updateAutoButtons() {
  const t = appState.teaching;
  teachButtons.autoPlay.disabled = t.autoPlaying;
  teachButtons.autoPause.disabled = !t.autoPlaying;
  teachButtons.autoResume.disabled = !t.autoPaused;
  teachButtons.autoReplay.disabled = false;
  teachButtons.autoStop.disabled = !(t.autoPlaying || t.autoPaused);
}

function syncUIFromState() {
  uiRows.forEach((row, i) => {
    row.edge.value = pointState[i].edge;
    row.range.value = pointState[i].t.toFixed(2);
    row.num.value = pointState[i].t.toFixed(2);
  });
}

for (const row of uiRows) {
  for (const [name, aKey, bKey] of edgeDefs) {
    const opt = document.createElement("option");
    opt.value = name;
    opt.textContent = `${name} (${aKey}→${bKey})`;
    row.edge.appendChild(opt);
  }
}

uiRows.forEach((row, i) => {
  row.edge.addEventListener("change", () => {
    onManualEdit();
    pointState[i].edge = row.edge.value;
    updateSceneFromState();
  });

  row.range.addEventListener("input", () => {
    onManualEdit();
    pointState[i].t = clamp01(Number(row.range.value));
    row.num.value = pointState[i].t.toFixed(2);
    updateSceneFromState();
  });

  row.num.addEventListener("change", () => {
    onManualEdit();
    pointState[i].t = clamp01(Number(row.num.value));
    row.range.value = pointState[i].t.toFixed(2);
    row.num.value = pointState[i].t.toFixed(2);
    updateSceneFromState();
  });
});

activePointRadios.forEach((radio) => {
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    activePoint = Number(radio.value);
    updateEdgeHighlight();
    statusEl.textContent = `選択中の点を ${POINT_NAMES[activePoint]} に切り替えました。辺をクリックすると、この点の辺を変えられます。`;
  });
});

snapButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    onManualEdit();
    pointState[activePoint].t = clamp01(Number(btn.dataset.snap));
    syncUIFromState();
    updateSceneFromState();
  });
});

presetBtn.addEventListener("click", () => {
  onManualEdit();
  pointState[0] = { edge: "AB", t: 0 };
  pointState[1] = { edge: "BF", t: 0.5 };
  pointState[2] = { edge: "DH", t: 0.5 };
  syncUIFromState();
  updateSceneFromState();
});

const raycaster = new THREE.Raycaster();
raycaster.params.Line.threshold = 0.12;
const pointer = new THREE.Vector2();

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  if (appState.pointsLocked || appState.teaching.autoPlaying) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickableEdges, false)[0];
  if (!hit) return;

  onManualEdit();
  pointState[activePoint].edge = hit.object.userData.edgeName;
  syncUIFromState();
  updateSceneFromState();
});

function moveCamera(pos, target, duration = 1.05) {
  gsap.killTweensOf(camera.position);
  gsap.killTweensOf(controls.target);
  controls.enabled = false;

  gsap.to(camera.position, {
    x: pos.x,
    y: pos.y,
    z: pos.z,
    duration,
    ease: "power2.inOut",
  });

  gsap.to(controls.target, {
    x: target.x,
    y: target.y,
    z: target.z,
    duration,
    ease: "power2.inOut",
    onUpdate: () => controls.update(),
    onComplete: () => {
      controls.enabled = true;
    },
  });
}

function pulsePoints() {
  const targets = userPoints.map((x) => x.mesh.scale);
  gsap.killTweensOf(targets);
  gsap.fromTo(
    targets,
    { x: 1, y: 1, z: 1 },
    { x: 1.3, y: 1.3, z: 1.3, duration: 0.35, yoyo: true, repeat: 1, ease: "power1.inOut" }
  );
}

const RULE_NAMES = { 1: "ルール① 同じ面の2点を結ぶ", 2: "ルール② 平行な面の切り口は平行", 3: "ルール③ 延長して交点を作る" };
const DEFAULT_CAM = new THREE.Vector3(5.4, 4.4, 6.4);

function cameraForFace(fi) {
  const f = faceDefs[fi];
  const normal = new THREE.Vector3().setComponent(f.axis, f.sign);
  root.localToWorld(normal).sub(root.getWorldPosition(new THREE.Vector3()));
  const dir = DEFAULT_CAM.clone().normalize().add(normal.multiplyScalar(0.75)).normalize();
  return dir.multiplyScalar(DEFAULT_CAM.length());
}

// 完成时：从截面法线方向（偏向默认视角一侧）看，避免截面“侧对”镜头
function cameraFacingSection() {
  const n = appState.sectionNormal;
  if (!n) return DEFAULT_CAM.clone();
  const def = DEFAULT_CAM.clone().normalize();
  const nw = n.clone().transformDirection(root.matrixWorld);
  if (nw.dot(def) < 0) nw.negate();
  return def.multiplyScalar(0.35).add(nw).normalize().multiplyScalar(DEFAULT_CAM.length());
}

function showCaption(badge, text, rule) {
  captionEl.hidden = false;
  captionEl.dataset.rule = rule ?? "";
  captionEl.innerHTML = "";
  const b = document.createElement("span");
  b.className = "caption-badge";
  b.textContent = badge;
  const t = document.createElement("span");
  t.className = "caption-text";
  t.textContent = text;
  captionEl.append(b, t);
  gsap.fromTo(captionEl, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, ease: "power2.out" });
}

function setTeachStep(step, { moveCam = true } = {}) {
  appState.teaching.running = true;
  appState.teaching.step = step;
  const c = appState.teaching.construction;
  const total = teachStepCount();
  const prefix = `作図ステップ ${step + 1}/${total}`;

  if (!c) {
    renderConstruction(null, 0);
    teachStatusEl.textContent = `${prefix}：3点が無効なため、作図できません。`;
    showCaption("無効", "この3点では切り口が決まりません。点の位置を変えてください。");
    refreshTeachingVisualState();
    return;
  }

  const label = (i) => c.points[i].label;
  const n = c.steps.length;
  let text;
  let badge;
  let rule;

  if (step === 0) {
    badge = "スタート";
    const given = c.points.filter((p) => p.kind === "given").map((p) => p.label).join("、");
    text = `切り口は ${given} の3点を通ります。「切断の3原則」を使って、切り口を順番にかいていきましょう。`;
    if (moveCam) moveCamera(DEFAULT_CAM, new THREE.Vector3(0, 0, 0), 1.0);
    pulsePoints();
  } else if (step <= n) {
    const s = c.steps[step - 1];
    rule = s.rule;
    badge = RULE_NAMES[s.rule];
    text = s.text.replace(/^[①②③]\s*/, "");
    if (moveCam) moveCamera(cameraForFace(s.face), new THREE.Vector3(0, 0, 0), 1.0);
  } else {
    badge = "完成";
    const poly = c.polygon.map(label).join("");
    const shapeName = appState.analysis?.shape ?? c.shapeName;
    text = c.complete
      ? `切り口は${shapeName}${poly}です。`
      : `${c.reason}切り口は${shapeName}${poly}です。`;
    if (moveCam) moveCamera(cameraFacingSection(), new THREE.Vector3(0, 0, 0), 1.0);
    gsap.fromTo(sectionMesh.material, { opacity: 0.1 }, { opacity: 0.8, duration: 0.75 });
  }

  renderConstruction(c, Math.min(step, n));
  teachStatusEl.textContent = `${prefix}：${text}`;
  showCaption(badge, text, rule);
  refreshTeachingVisualState();
}

function scheduleAutoAdvance() {
  clearAutoTimer();
  if (!appState.teaching.autoPlaying) return;

  appState.teaching.autoTimer = window.setTimeout(() => {
    const next = appState.teaching.step + 1;
    if (next > teachStepCount() - 1) {
      appState.teaching.autoPlaying = false;
      appState.teaching.autoPaused = false;
      updatePointEditingAvailability();
      updateAutoButtons();
      teachStatusEl.textContent = "作図ステップ：自動再生が終わりました。";
      return;
    }
    setTeachStep(next);
    scheduleAutoAdvance();
  }, appState.teaching.autoDelayMs);
}

function pauseAutoPlay(reason = "自動再生を一時停止しました。") {
  if (!appState.teaching.autoPlaying) return;
  appState.teaching.autoPlaying = false;
  appState.teaching.autoPaused = true;
  clearAutoTimer();
  updatePointEditingAvailability();
  updateAutoButtons();
  teachStatusEl.textContent = `作図ステップ：${reason}`;
}

function startAutoPlay(fromStep = 0) {
  clearAutoTimer();
  appState.teaching.autoPlaying = true;
  appState.teaching.autoPaused = false;
  updatePointEditingAvailability();
  updateAutoButtons();
  rebuildConstruction();
  setTeachStep(fromStep);
  scheduleAutoAdvance();
}

function stopAutoPlay(keepStep = true) {
  clearAutoTimer();
  appState.teaching.autoPlaying = false;
  appState.teaching.autoPaused = false;
  updatePointEditingAvailability();
  if (!keepStep) {
    appState.teaching.running = false;
    appState.teaching.step = -1;
    captionEl.hidden = true;
    refreshTeachingVisualState();
  }
  updateAutoButtons();
}

function startTeaching() {
  stopAutoPlay(true);
  rebuildConstruction();
  setTeachStep(0);
}

function nextTeachStep() {
  stopAutoPlay(true);
  if (!appState.teaching.running) {
    startTeaching();
    return;
  }
  const next = Math.min(teachStepCount() - 1, appState.teaching.step + 1);
  setTeachStep(next);
}

function resetTeaching() {
  stopAutoPlay(false);
  appState.teaching.running = false;
  appState.teaching.step = -1;
  teachStatusEl.textContent = "作図ステップ：未開始";
  captionEl.hidden = true;
  moveCamera(DEFAULT_CAM, new THREE.Vector3(0, 0, 0), 0.8);
  refreshTeachingVisualState();
}

function onManualEdit() {
  if (appState.teaching.autoPlaying) {
    pauseAutoPlay("点を動かしたので、自動再生を一時停止しました。");
  }
}

teachButtons.start.addEventListener("click", startTeaching);
teachButtons.next.addEventListener("click", nextTeachStep);
teachButtons.reset.addEventListener("click", resetTeaching);
teachButtons.autoPlay.addEventListener("click", () => startAutoPlay(0));
teachButtons.autoPause.addEventListener("click", () => pauseAutoPlay("自動再生を一時停止しました。"));
teachButtons.autoResume.addEventListener("click", () => {
  if (!appState.teaching.autoPaused) return;
  appState.teaching.autoPlaying = true;
  appState.teaching.autoPaused = false;
  updatePointEditingAvailability();
  updateAutoButtons();
  teachStatusEl.textContent = `作図ステップ ${appState.teaching.step + 1}/${teachStepCount()}：自動再生を再開します。`;
  scheduleAutoAdvance();
});
teachButtons.autoReplay.addEventListener("click", () => startAutoPlay(0));
teachButtons.autoStop.addEventListener("click", () => {
  stopAutoPlay(true);
  teachStatusEl.textContent = "作図ステップ：自動再生を止めました。";
});
results.edgeLen.addEventListener("input", updateResults);

lockPointsBtn.addEventListener("click", () => {
  appState.pointsLocked = !appState.pointsLocked;
  updatePointEditingAvailability();
  statusEl.textContent = appState.pointsLocked
    ? "点の位置を固定しました：辺をクリックしても点は動きません。"
    : "固定を解除しました：点を動かせます。";
});

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener("resize", resize);

function initUIAnimations() {
  const hud = document.querySelector(".hud");
  const panel = document.querySelector(".panel");
  const rows = gsap.utils.toArray(".row");
  const actionButtons = gsap.utils.toArray("button");

  gsap.from([hud, panel], {
    y: -14,
    opacity: 0,
    duration: 0.65,
    ease: "power2.out",
    stagger: 0.08,
  });

  gsap.from(rows, {
    x: 18,
    opacity: 0,
    duration: 0.55,
    ease: "power2.out",
    stagger: 0.06,
    delay: 0.2,
  });

  for (const btn of actionButtons) {
    btn.addEventListener("pointerenter", () => {
      if (btn.disabled) return;
      gsap.to(btn, { scale: 1.01, duration: 0.16, ease: "power1.out" });
    });
    btn.addEventListener("pointerleave", () => {
      gsap.to(btn, { scale: 1, duration: 0.16, ease: "power1.out" });
    });
  }
}

syncUIFromState();
updateSceneFromState();
refreshTeachingVisualState();
updatePointEditingAvailability();
updateAutoButtons();
initUIAnimations();

let lastTs = performance.now();
const pulse = { t: 0 };
function tick(now) {
  const dt = Math.min((now - lastTs) / 1000, 0.033);
  lastTs = now;
  pulse.t += dt;

  if (sectionMesh.visible) {
    sectionMesh.material.emissiveIntensity = 0.25 + (Math.sin(pulse.t * 2.2) + 1) * 0.12;
  }

  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
