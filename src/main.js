import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gsap } from "gsap";

const app = document.getElementById("app");
const statusEl = document.getElementById("status");
const teachStatusEl = document.getElementById("teach-status");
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
const metrics = {
  verts: document.getElementById("m-verts"),
  perimeter: document.getElementById("m-perimeter"),
  area: document.getElementById("m-area"),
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

const verts = {
  A: new THREE.Vector3(-1, -1, -1),
  B: new THREE.Vector3(1, -1, -1),
  C: new THREE.Vector3(1, 1, -1),
  D: new THREE.Vector3(-1, 1, -1),
  E: new THREE.Vector3(-1, -1, 1),
  F: new THREE.Vector3(1, -1, 1),
  G: new THREE.Vector3(1, 1, 1),
  H: new THREE.Vector3(-1, 1, 1),
};

const edgeDefs = [
  ["AB", "A", "B"],
  ["BC", "B", "C"],
  ["CD", "C", "D"],
  ["DA", "D", "A"],
  ["EF", "E", "F"],
  ["FG", "F", "G"],
  ["GH", "G", "H"],
  ["HE", "H", "E"],
  ["AE", "A", "E"],
  ["BF", "B", "F"],
  ["CG", "C", "G"],
  ["DH", "D", "H"],
];

const edgeMap = Object.fromEntries(
  edgeDefs.map(([name, a, b]) => [name, { name, a: verts[a].clone(), b: verts[b].clone(), aKey: a, bKey: b }])
);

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
  ctx.font = "700 128px 'Avenir Next', 'PingFang SC', sans-serif";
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
  const lbl = makeLabel(`P${i + 1}`, new THREE.Vector3(), i === 0 ? "#ff9fb0" : i === 1 ? "#aef59d" : "#ffe48a", 0.3);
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

const appState = {
  validSection: false,
  sectionPoly: [],
  sectionNormal: null,
  teaching: {
    running: false,
    step: -1,
    autoPlaying: false,
    autoPaused: false,
    autoDelayMs: 2200,
    autoTimer: null,
  },
  pointsLocked: false,
};

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

function edgePoint(edgeName, t) {
  const e = edgeMap[edgeName];
  return e.a.clone().lerp(e.b, clamp01(t));
}

function buildPlane(p1, p2, p3) {
  const n = p2.clone().sub(p1).cross(p3.clone().sub(p1));
  if (n.lengthSq() < 1e-8) return null;
  n.normalize();
  const d = -n.dot(p1);
  return { n, d };
}

function dedupePoints(points, eps = 1e-5) {
  const out = [];
  for (const p of points) {
    if (!out.some((q) => q.distanceToSquared(p) < eps * eps)) out.push(p);
  }
  return out;
}

function orderedPolygon(points, normal) {
  const c = points.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / points.length);
  const ref = Math.abs(normal.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(ref, normal).normalize();
  const v = new THREE.Vector3().crossVectors(normal, u).normalize();

  return points
    .map((p) => {
      const r = p.clone().sub(c);
      return { p, a: Math.atan2(r.dot(v), r.dot(u)) };
    })
    .sort((m, n) => m.a - n.a)
    .map((x) => x.p);
}

function planeCubeSection(p1, p2, p3) {
  const plane = buildPlane(p1, p2, p3);
  if (!plane) return null;

  const hits = [];
  for (const [, aKey, bKey] of edgeDefs) {
    const a = verts[aKey];
    const b = verts[bKey];
    const dir = b.clone().sub(a);
    const denom = plane.n.dot(dir);
    const fA = plane.n.dot(a) + plane.d;

    if (Math.abs(denom) < 1e-9) {
      if (Math.abs(fA) < 1e-7) hits.push(a.clone(), b.clone());
      continue;
    }

    const u = -fA / denom;
    if (u >= -1e-7 && u <= 1 + 1e-7) hits.push(a.clone().add(dir.multiplyScalar(clamp01(u))));
  }

  const unique = dedupePoints(hits);
  if (unique.length < 3) return null;
  const ordered = orderedPolygon(unique, plane.n);
  return { points: ordered, plane };
}

function polygonPerimeter(poly) {
  let p = 0;
  for (let i = 0; i < poly.length; i += 1) {
    p += poly[i].distanceTo(poly[(i + 1) % poly.length]);
  }
  return p;
}

function polygonArea(poly, normal) {
  const sum = new THREE.Vector3();
  for (let i = 0; i < poly.length; i += 1) {
    sum.add(poly[i].clone().cross(poly[(i + 1) % poly.length]));
  }
  return Math.abs(sum.dot(normal)) * 0.5;
}

function clearSectionVertexMarkers() {
  while (sectionVertexGroup.children.length) {
    const c = sectionVertexGroup.children.pop();
    c.geometry.dispose();
    c.material.dispose();
  }
}

function refreshTeachingVisualState() {
  const { running, step } = appState.teaching;

  if (!appState.validSection) {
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

  triangleLine.visible = step >= 1;
  sectionVertexGroup.visible = step >= 2;
  sectionEdge.visible = step >= 3;
  sectionMesh.visible = step >= 3;

  triangleLine.material.opacity = step >= 1 ? 0.82 : 0;
  sectionEdge.material.opacity = step >= 3 ? 0.96 : 0;
  sectionMesh.material.opacity = step >= 3 ? 0.8 : 0;
}

function updateMetrics(poly, normal) {
  metrics.verts.textContent = String(poly.length);
  metrics.perimeter.textContent = polygonPerimeter(poly).toFixed(4);
  metrics.area.textContent = polygonArea(poly, normal).toFixed(4);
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
    metrics.verts.textContent = "-";
    metrics.perimeter.textContent = "-";
    metrics.area.textContent = "-";
    statusEl.textContent = "三点无效：请确保三点不共线且能形成截面。";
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
    metrics.verts.textContent = "-";
    metrics.perimeter.textContent = "-";
    metrics.area.textContent = "-";
    statusEl.textContent = "交点不足，无法形成截面。";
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

  updateMetrics(poly, section.plane.n);
  statusEl.textContent = `切面已更新：截面顶点数 ${poly.length}。当前活动点 P${activePoint + 1}。`;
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
    const pos = edgePoint(p.edge, p.t);
    userPoints[i].mesh.position.copy(pos);
    userPoints[i].label.position.copy(pos.clone().add(new THREE.Vector3(0.12, 0.12, 0.12)));
    return pos;
  });

  triangleLine.geometry.dispose();
  triangleLine.geometry = new THREE.BufferGeometry().setFromPoints([...points, points[0]]);

  updateSection(points);
  updateEdgeHighlight();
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
  lockPointsBtn.textContent = appState.pointsLocked ? "已锁定（点击解锁点位）" : "选好（锁定点位）";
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
    statusEl.textContent = `已切换活动点到 P${activePoint + 1}。点击边即可修改该点所在边。`;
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

function setTeachStep(step) {
  appState.teaching.running = true;
  appState.teaching.step = step;

  if (step === 0) {
    teachStatusEl.textContent = "教学步骤 1/4：选择三点 P1、P2、P3。";
    moveCamera(new THREE.Vector3(6.2, 5.2, 6.4), new THREE.Vector3(0, 0, 0), 1.2);
    pulsePoints();
  } else if (step === 1) {
    teachStatusEl.textContent = "教学步骤 2/4：三点确定一个平面（先看三角形框架）。";
    moveCamera(new THREE.Vector3(4.6, 3.8, 5.0), new THREE.Vector3(0.2, 0, 0.15), 1.0);
    gsap.fromTo(triangleLine.material, { opacity: 0.05 }, { opacity: 0.82, duration: 0.7 });
  } else if (step === 2) {
    teachStatusEl.textContent = "教学步骤 3/4：观察平面与立方体各边的交点。";
    moveCamera(new THREE.Vector3(3.7, 3.1, 4.2), new THREE.Vector3(0.18, 0.12, 0.15), 1.0);
    gsap.fromTo(sectionVertexGroup.scale, { x: 0.7, y: 0.7, z: 0.7 }, { x: 1, y: 1, z: 1, duration: 0.5 });
  } else if (step === 3) {
    teachStatusEl.textContent = "教学步骤 4/4：得到并高亮完整截面。";
    moveCamera(new THREE.Vector3(5.4, 4.4, 6.4), new THREE.Vector3(0, 0, 0), 1.0);
    gsap.fromTo(sectionMesh.material, { opacity: 0.1 }, { opacity: 0.8, duration: 0.75 });
  }

  refreshTeachingVisualState();
}

function scheduleAutoAdvance() {
  clearAutoTimer();
  if (!appState.teaching.autoPlaying) return;

  appState.teaching.autoTimer = window.setTimeout(() => {
    const next = appState.teaching.step + 1;
    if (next > 3) {
      appState.teaching.autoPlaying = false;
      appState.teaching.autoPaused = false;
      updatePointEditingAvailability();
      updateAutoButtons();
      teachStatusEl.textContent = "教学步骤：自动播放完成。";
      return;
    }
    setTeachStep(next);
    scheduleAutoAdvance();
  }, appState.teaching.autoDelayMs);
}

function pauseAutoPlay(reason = "已暂停自动播放。") {
  if (!appState.teaching.autoPlaying) return;
  appState.teaching.autoPlaying = false;
  appState.teaching.autoPaused = true;
  clearAutoTimer();
  updatePointEditingAvailability();
  updateAutoButtons();
  teachStatusEl.textContent = `教学步骤：${reason}`;
}

function startAutoPlay(fromStep = 0) {
  clearAutoTimer();
  appState.teaching.autoPlaying = true;
  appState.teaching.autoPaused = false;
  updatePointEditingAvailability();
  updateAutoButtons();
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
    refreshTeachingVisualState();
  }
  updateAutoButtons();
}

function startTeaching() {
  stopAutoPlay(true);
  setTeachStep(0);
}

function nextTeachStep() {
  stopAutoPlay(true);
  if (!appState.teaching.running) {
    setTeachStep(0);
    return;
  }
  const next = Math.min(3, appState.teaching.step + 1);
  setTeachStep(next);
}

function resetTeaching() {
  stopAutoPlay(false);
  appState.teaching.running = false;
  appState.teaching.step = -1;
  teachStatusEl.textContent = "教学步骤：未开始";
  moveCamera(new THREE.Vector3(5.4, 4.4, 6.4), new THREE.Vector3(0, 0, 0), 0.8);
  refreshTeachingVisualState();
}

function onManualEdit() {
  if (appState.teaching.autoPlaying) {
    pauseAutoPlay("你已手动修改点位，自动播放已暂停。");
  }
}

teachButtons.start.addEventListener("click", startTeaching);
teachButtons.next.addEventListener("click", nextTeachStep);
teachButtons.reset.addEventListener("click", resetTeaching);
teachButtons.autoPlay.addEventListener("click", () => startAutoPlay(0));
teachButtons.autoPause.addEventListener("click", () => pauseAutoPlay("手动暂停自动播放。"));
teachButtons.autoResume.addEventListener("click", () => {
  if (!appState.teaching.autoPaused) return;
  appState.teaching.autoPlaying = true;
  appState.teaching.autoPaused = false;
  updatePointEditingAvailability();
  updateAutoButtons();
  teachStatusEl.textContent = `教学步骤 ${appState.teaching.step + 1}/4：自动播放继续。`;
  scheduleAutoAdvance();
});
teachButtons.autoReplay.addEventListener("click", () => startAutoPlay(0));
teachButtons.autoStop.addEventListener("click", () => {
  stopAutoPlay(true);
  teachStatusEl.textContent = "教学步骤：已停止自动播放。";
});
lockPointsBtn.addEventListener("click", () => {
  appState.pointsLocked = !appState.pointsLocked;
  updatePointEditingAvailability();
  statusEl.textContent = appState.pointsLocked
    ? "点位已锁定：左键点击边不会再修改点。"
    : "点位已解锁：可以继续编辑点位。";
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
