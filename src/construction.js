// “切割三原则”作图步骤生成（纯几何，不碰 DOM / 场景）。
//
//   ① 同一面上的两点直接相连
//   ② 平行的两个面上，切线互相平行
//   ③ 把切线和棱都延长，交点也在切面上；它同时在相邻面的平面上，再与该面上的点相连
//
// 做法：按面传播。维护“已知点”（切面上的点，包括棱延长线上的辅助点）和“已作出的面”，
// 每轮按 ①→②→③ 的优先级找一步能做的，直到截面的每条边都作出来。
import * as THREE from "three";
import { verts, edgeDefs, planeCubeSection } from "./geometry.js";

const EPS = 1e-6;

// 6 个面：axis = 0/1/2 (x/y/z)，sign = ±1 表示该面在 coord[axis] = sign 上。
export const faceDefs = [
  { name: "ABCD", axis: 2, sign: -1 },
  { name: "EFGH", axis: 2, sign: 1 },
  { name: "ABFE", axis: 1, sign: -1 },
  { name: "DCGH", axis: 1, sign: 1 },
  { name: "ADHE", axis: 0, sign: -1 },
  { name: "BCGF", axis: 0, sign: 1 },
];

const inFacePlane = (p, f) => Math.abs(p.getComponent(f.axis) - f.sign) < EPS;
const oppositeFace = (fi) => faceDefs.findIndex((g, gi) => gi !== fi && g.axis === faceDefs[fi].axis);

// 每条棱属于哪两个面
const edgeFaces = Object.fromEntries(
  edgeDefs.map(([name, a, b]) => [
    name,
    faceDefs.map((f, i) => i).filter((i) => inFacePlane(verts[a], faceDefs[i]) && inFacePlane(verts[b], faceDefs[i])),
  ])
);
const faceEdges = faceDefs.map((_, fi) => edgeDefs.filter(([name]) => edgeFaces[name].includes(fi)));

const SECTION_LABELS = ["I", "J", "K", "L", "M", "N", "S", "T", "U", "V"];
const EXT_LABELS = ["X", "Y", "Z", "W", "Q", "R"];

const SHAPE_NAMES = { 3: "三角形", 4: "四角形", 5: "五角形", 6: "六角形" };

/** 点在立方体的哪个顶点 / 哪条棱上（都不在则 null） */
export function locateOnCube(p) {
  for (const [name, v] of Object.entries(verts)) {
    if (v.distanceTo(p) < EPS) return { vertex: name };
  }
  for (const [name, a, b] of edgeDefs) {
    const A = verts[a];
    const dir = verts[b].clone().sub(A);
    const u = p.clone().sub(A).dot(dir) / dir.lengthSq();
    if (u > -EPS && u < 1 + EPS && A.clone().addScaledVector(dir, u).distanceTo(p) < EPS) return { edge: name };
  }
  return null;
}

/** 面内直线（过 P、方向 dir）裁剪到正方形面上，返回两端点；不相交或只碰到一点则 null */
function clipToFace(P, dir, f) {
  let t0 = -Infinity;
  let t1 = Infinity;
  for (let ax = 0; ax < 3; ax += 1) {
    if (ax === f.axis) continue;
    const p = P.getComponent(ax);
    const d = dir.getComponent(ax);
    if (Math.abs(d) < 1e-12) {
      if (Math.abs(p) > 1 + EPS) return null;
      continue;
    }
    const ta = (-1 - p) / d;
    const tb = (1 - p) / d;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
  }
  if ((t1 - t0) * dir.length() < EPS) return null;
  return [P.clone().addScaledVector(dir, t0), P.clone().addScaledVector(dir, t1)];
}

/** 两条空间直线（已知共面）的交点；平行则 null */
function intersectLines(P, d, Q, e) {
  const w = Q.clone().sub(P);
  const dxe = d.clone().cross(e);
  const denom = dxe.lengthSq();
  if (denom < 1e-12) return null;
  const s = w.clone().cross(e).dot(dxe) / denom;
  return P.clone().addScaledVector(d, s);
}

/**
 * 生成作图步骤。
 * @param {THREE.Vector3[]} given 三个已知点（在棱上）
 * @param {string[]} [givenLabels] 显示用名字，默认 P1/P2/P3；与顶点重合时改用顶点名
 * @returns {null | {
 *   complete: boolean,           // 是否只靠三原则作完
 *   reason?: string,             // complete=false 时的说明
 *   points: {id, label, pos, kind}[],   // kind: given | vertex | section | ext
 *   steps: {rule, face, text, segments, newPoints, aux}[],
 *   polygon: number[],           // 截面顶点（按顺序）的 point id
 *   shapeName: string,
 * }}
 */
export function buildConstruction(given, givenLabels = ["P1", "P2", "P3"]) {
  const section = planeCubeSection(given[0], given[1], given[2]);
  if (!section) return null;
  const { n, d } = section.plane;

  const points = [];
  let sectionLabelIdx = 0;
  let extLabelIdx = 0;

  function addPoint(pos, kind, label) {
    const existing = points.find((p) => p.pos.distanceTo(pos) < EPS);
    if (existing) return { point: existing, isNew: false };
    const loc = kind === "ext" ? null : locateOnCube(pos);
    if (loc?.vertex && kind !== "given") {
      kind = "vertex";
      label = loc.vertex;
    }
    if (!label) {
      label = kind === "ext" ? EXT_LABELS[extLabelIdx++] ?? `X${extLabelIdx}` : SECTION_LABELS[sectionLabelIdx++] ?? `I${sectionLabelIdx}`;
    }
    const point = { id: points.length, label, pos: pos.clone(), kind, loc };
    points.push(point);
    return { point, isNew: true };
  }

  given.forEach((pos, i) => {
    const loc = locateOnCube(pos);
    addPoint(pos, "given", loc?.vertex ?? givenLabels[i]);
  });

  const known = new Set(points.map((p) => p.id)); // 已作出的点
  const sectionPts = section.points;
  const shapeName = SHAPE_NAMES[sectionPts.length] ?? `${sectionPts.length}角形`;
  // 截面顶点在 points 里的 id（作图结束后再取，这样新点按出现顺序命名）
  const polygonIds = () => sectionPts.map((q) => addPoint(q, "section").point.id);

  // 特殊情况：切面就是某个面
  const planeFace = faceDefs.findIndex(
    (f) => Math.abs(Math.abs(n.getComponent(f.axis)) - 1) < EPS && Math.abs(f.sign * n.getComponent(f.axis) + d) < EPS
  );
  if (planeFace >= 0) {
    const polygon = polygonIds().map((id) => points[id]);
    return {
      complete: true,
      points,
      steps: [
        {
          rule: 1,
          face: planeFace,
          text: `3点がすべて面${faceDefs[planeFace].name}上にあるので、切り口はこの面そのもの（正方形）です。`,
          segments: polygon.map((p, i) => [p.id, polygon[(i + 1) % polygon.length].id]),
          newPoints: polygon.filter((p) => !known.has(p.id)).map((p) => p.id),
          aux: [],
        },
      ],
      polygon: polygon.map((p) => p.id),
      shapeName: "正方形",
    };
  }

  // 截面真正经过（有一段长度）的面：至少含两个截面顶点
  const targetFaces = new Set(
    faceDefs.map((f, i) => i).filter((i) => sectionPts.filter((q) => inFacePlane(q, faceDefs[i])).length >= 2)
  );
  const resolved = new Map(); // faceIndex -> { a, b (point ids), dir }
  const steps = [];

  const knownIn = (fi) => [...known].map((id) => points[id]).filter((p) => inFacePlane(p.pos, faceDefs[fi]));
  const onCubeKnownIn = (fi) => knownIn(fi).filter((p) => p.kind !== "ext");

  /** 在面 fi 上作出过 P、方向 dir 的切线，返回 { segment, newPts } */
  function resolveFace(fi, P, dir) {
    const clip = clipToFace(P, dir, faceDefs[fi]);
    if (!clip) throw new Error(`face ${faceDefs[fi].name}: line misses face`);
    const [a, b] = clip.map((q) => addPoint(q, "section").point);
    const newPts = [a, b].filter((p) => !known.has(p.id));
    for (const p of newPts) known.add(p.id);
    // 这条线如果正好是一条棱，那么它也是相邻面的切线
    for (const gi of targetFaces) {
      if (!resolved.has(gi) && inFacePlane(a.pos, faceDefs[gi]) && inFacePlane(b.pos, faceDefs[gi])) {
        resolved.set(gi, { a: a.id, b: b.id, dir: dir.clone() });
      }
    }
    return { segment: [a.id, b.id], newPts };
  }

  const whereText = (p) =>
    p.loc?.vertex ? `頂点${p.loc.vertex}` : p.loc?.edge ? `辺${p.loc.edge}上の点${p.label}` : `点${p.label}`;
  const newPtsText = (newPts) => (newPts.length ? `${newPts.map(whereText).join("、")}が求まります。` : "");

  function tryRule1() {
    for (const fi of targetFaces) {
      if (resolved.has(fi)) continue;
      const pts = knownIn(fi);
      if (pts.length < 2) continue;
      // 优先用面上的点（非延长线上的点），两点尽量远
      const sorted = [...pts].sort((p, q) => (p.kind === "ext") - (q.kind === "ext"));
      let best = null;
      for (let i = 0; i < sorted.length; i += 1) {
        for (let j = i + 1; j < sorted.length; j += 1) {
          const score = (sorted[i].kind === "ext") + (sorted[j].kind === "ext");
          const dist = sorted[i].pos.distanceTo(sorted[j].pos);
          if (dist < EPS) continue;
          if (!best || score < best.score || (score === best.score && dist > best.dist)) {
            best = { p: sorted[i], q: sorted[j], score, dist };
          }
        }
      }
      if (!best) continue;
      const { p, q } = best;
      const { segment, newPts } = resolveFace(fi, p.pos, q.pos.clone().sub(p.pos));
      const usesExt = best.score > 0;
      const fname = faceDefs[fi].name;
      steps.push({
        rule: usesExt ? 3 : 1,
        face: fi,
        text: usesExt
          ? `③ ${p.label}と${q.label}はどちらも面${fname}を広げた平面上にあるので、${p.label}と${q.label}を結びます。${newPtsText(newPts)}`
          : `① ${p.label}と${q.label}は同じ面${fname}上にあるので、そのまま結びます。${newPtsText(newPts)}`,
        segments: [segment],
        newPoints: newPts.map((x) => x.id),
        aux: usesExt ? auxToSegment([p, q], segment) : [],
      });
      return true;
    }
    return false;
  }

  function tryRule2() {
    for (const fi of targetFaces) {
      if (resolved.has(fi)) continue;
      const oi = oppositeFace(fi);
      const ref = resolved.get(oi);
      if (!ref) continue;
      const pts = onCubeKnownIn(fi);
      if (!pts.length) continue;
      const Q = pts[0];
      const { segment, newPts } = resolveFace(fi, Q.pos, ref.dir);
      const refName = points[ref.a].label + points[ref.b].label;
      steps.push({
        rule: 2,
        face: fi,
        text: `② 面${faceDefs[fi].name}と面${faceDefs[oi].name}は平行なので、${Q.label}を通り${refName}に平行な線を引きます。${newPtsText(newPts)}`,
        segments: [segment],
        newPoints: newPts.map((x) => x.id),
        aux: [],
        parallelTo: [ref.a, ref.b],
      });
      return true;
    }
    return false;
  }

  // 虚线：从已作出的线段延长到 ext 点
  function auxToSegment(pts, segment) {
    const out = [];
    for (const p of pts) {
      if (p.kind !== "ext") continue;
      const [a, b] = segment.map((id) => points[id].pos);
      const near = a.distanceTo(p.pos) < b.distanceTo(p.pos) ? a : b;
      out.push([near.clone(), p.pos.clone()]);
    }
    return out;
  }

  function tryRule3() {
    let best = null;
    for (const [fi, line] of resolved) {
      const A = points[line.a].pos;
      for (const [ename, va, vb] of faceEdges[fi]) {
        const gi = edgeFaces[ename].find((x) => x !== fi);
        if (!targetFaces.has(gi) || resolved.has(gi)) continue;
        const E0 = verts[va];
        const E1 = verts[vb];
        const X = intersectLines(A, line.dir, E0, E1.clone().sub(E0));
        if (!X) continue;
        if (Math.max(Math.abs(X.x), Math.abs(X.y), Math.abs(X.z)) < 1 + EPS) continue; // 在棱上，不是延长线
        if ([...known].some((id) => points[id].pos.distanceTo(X) < EPS)) continue;
        const hasAnchor = onCubeKnownIn(gi).length > 0;
        const far = X.length();
        if (!best || hasAnchor > best.hasAnchor || (hasAnchor === best.hasAnchor && far < best.far)) {
          best = { fi, gi, ename, va, vb, X, hasAnchor, far, line };
        }
      }
    }
    if (!best) return false;

    const { fi, gi, ename, va, vb, X, line } = best;
    const { point: xp } = addPoint(X, "ext");
    known.add(xp.id);
    const segA = points[line.a];
    const segB = points[line.b];
    const nearSeg = segA.pos.distanceTo(X) < segB.pos.distanceTo(X) ? segA : segB;
    const nearV = verts[va].distanceTo(X) < verts[vb].distanceTo(X) ? va : vb;
    const aux = [
      [nearSeg.pos.clone(), X.clone()],
      [verts[nearV].clone(), X.clone()],
    ];
    const gname = faceDefs[gi].name;
    let text = `③ ${segA.label}${segB.label}を延長し、辺${ename}の延長線との交点を${xp.label}とします。${xp.label}は面${gname}を広げた平面上の点です。`;
    const segments = [];
    let newPoints = [xp.id];

    const anchors = onCubeKnownIn(gi);
    if (anchors.length) {
      const Q = anchors.sort((p, q) => q.pos.distanceTo(X) - p.pos.distanceTo(X))[0];
      const { segment, newPts } = resolveFace(gi, X, Q.pos.clone().sub(X));
      text += `この面で${xp.label}と${Q.label}を結びます。${newPtsText(newPts)}`;
      segments.push(segment);
      newPoints = newPoints.concat(newPts.map((p) => p.id));
      aux.push(...auxToSegment([xp], segment));
    }
    steps.push({ rule: 3, face: gi, fromFace: fi, text, segments, newPoints, aux });
    return true;
  }

  const allDone = () => [...targetFaces].every((fi) => resolved.has(fi));

  for (let iter = 0; iter < 40 && !allDone(); iter += 1) {
    if (tryRule1() || tryRule2() || tryRule3()) continue;
    break;
  }

  const complete = allDone();
  return {
    complete,
    reason: complete
      ? undefined
      : steps.length === 0
        ? "3点のどの2点も同じ面上にないため、3原則だけでは作図を始められません（補助線が必要です）。"
        : "残りの部分は3原則だけでは作図できません（補助線が必要です）。",
    points,
    steps,
    polygon: polygonIds(),
    shapeName,
  };
}
