// 纯几何计算：不依赖场景、DOM，可在 Node 里直接测试（见 test/geometry.test.js）。
// 坐标约定见 CLAUDE.md：边长 2，中心在原点。
import * as THREE from "three";

export const verts = {
  A: new THREE.Vector3(-1, -1, -1),
  B: new THREE.Vector3(1, -1, -1),
  C: new THREE.Vector3(1, 1, -1),
  D: new THREE.Vector3(-1, 1, -1),
  E: new THREE.Vector3(-1, -1, 1),
  F: new THREE.Vector3(1, -1, 1),
  G: new THREE.Vector3(1, 1, 1),
  H: new THREE.Vector3(-1, 1, 1),
};

export const edgeDefs = [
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

export const edgeMap = Object.fromEntries(
  edgeDefs.map(([name, a, b]) => [name, { name, a: verts[a].clone(), b: verts[b].clone(), aKey: a, bKey: b }])
);

export function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

export function edgePoint(edgeName, t) {
  const e = edgeMap[edgeName];
  return e.a.clone().lerp(e.b, clamp01(t));
}

export function buildPlane(p1, p2, p3) {
  const n = p2.clone().sub(p1).cross(p3.clone().sub(p1));
  if (n.lengthSq() < 1e-8) return null;
  n.normalize();
  const d = -n.dot(p1);
  return { n, d };
}

export function dedupePoints(points, eps = 1e-5) {
  const out = [];
  for (const p of points) {
    if (!out.some((q) => q.distanceToSquared(p) < eps * eps)) out.push(p);
  }
  return out;
}

export function orderedPolygon(points, normal) {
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

export function planeCubeSection(p1, p2, p3) {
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

export function polygonPerimeter(poly) {
  let p = 0;
  for (let i = 0; i < poly.length; i += 1) {
    p += poly[i].distanceTo(poly[(i + 1) % poly.length]);
  }
  return p;
}

export function polygonArea(poly, normal) {
  const sum = new THREE.Vector3();
  for (let i = 0; i < poly.length; i += 1) {
    sum.add(poly[i].clone().cross(poly[(i + 1) % poly.length]));
  }
  return Math.abs(sum.dot(normal)) * 0.5;
}
