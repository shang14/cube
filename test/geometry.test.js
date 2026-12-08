// 截面计算的回归测试。期望值用解析解（根号形式）写出，与 2026-12-08 的独立 Python 验证一致。
import { describe, expect, it } from "vitest";
import { edgePoint, planeCubeSection, polygonArea, polygonPerimeter } from "../src/geometry.js";

const S2 = Math.SQRT2;
const S3 = Math.sqrt(3);
const S5 = Math.sqrt(5);
const S6 = Math.sqrt(6);

function cut(points) {
  const [p1, p2, p3] = points.map(([edge, t]) => edgePoint(edge, t));
  const sec = planeCubeSection(p1, p2, p3);
  if (!sec) return null;
  return {
    sec,
    verts: sec.points.length,
    perimeter: polygonPerimeter(sec.points),
    area: polygonArea(sec.points, sec.plane.n),
  };
}

const cases = [
  ["默认示例 A + BF中点 + DH中点 → 菱形", [["AB", 0], ["BF", 0.5], ["DH", 0.5]], 4, 4 * S5, 2 * S6],
  ["AB/BC/CG 中点 → 正六边形", [["AB", 0.5], ["BC", 0.5], ["CG", 0.5]], 6, 6 * S2, 3 * S3],
  ["B, D, E → 正三角形", [["AB", 1], ["DA", 0], ["AE", 1]], 3, 6 * S2, 2 * S3],
  ["AB中点, BC中点, G → 梯形", [["AB", 0.5], ["BC", 0.5], ["CG", 1]], 4, 8.7148, 4.5],
  ["A, C, G → 对角矩形", [["AB", 0], ["BC", 1], ["CG", 1]], 4, 4 + 4 * S2, 4 * S2],
  ["A, AB中点, G → 含一条棱的矩形 ABGH", [["AB", 0], ["AB", 0.5], ["CG", 1]], 4, 4 + 4 * S2, 4 * S2],
  ["三点在同一面 → 截面就是该面", [["AB", 0.5], ["BC", 0.5], ["CD", 0.5]], 4, 8, 4],
  ["任意点 AB 1/3, CG 2/3, HE 1/4 → 六边形", [["AB", 1 / 3], ["CG", 2 / 3], ["HE", 0.25]], 6, 8.6437, 5.1803],
];

describe("planeCubeSection", () => {
  it.each(cases)("%s", (_name, points, nVerts, perimeter, area) => {
    const r = cut(points);
    expect(r).not.toBeNull();
    expect(r.verts).toBe(nVerts);
    expect(r.perimeter).toBeCloseTo(perimeter, 3);
    expect(r.area).toBeCloseTo(area, 3);
  });

  it.each([
    ["三点共线", [["AB", 0], ["AB", 0.5], ["AB", 1]]],
    ["两点重合（A 与 A）", [["AB", 0], ["DA", 1], ["CG", 1]]],
  ])("%s → null", (_name, points) => {
    expect(cut(points)).toBeNull();
  });

  it("截面顶点都在平面上、在立方体表面上，且按顺序排列成凸多边形", () => {
    const { sec } = cut([["AB", 1 / 3], ["CG", 2 / 3], ["HE", 0.25]]);
    const { n, d } = sec.plane;
    const pts = sec.points;
    for (const p of pts) {
      expect(Math.abs(n.dot(p) + d)).toBeLessThan(1e-9);
      const onSurface = [p.x, p.y, p.z].some((c) => Math.abs(Math.abs(c) - 1) < 1e-9);
      expect(onSurface).toBe(true);
      expect(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z))).toBeLessThanOrEqual(1 + 1e-9);
    }
    // 相邻三点的叉积方向一致 → 凸、且顺序正确
    const signs = pts.map((p, i) => {
      const a = pts[(i + 1) % pts.length].clone().sub(p);
      const b = pts[(i + 2) % pts.length].clone().sub(pts[(i + 1) % pts.length]);
      return Math.sign(a.cross(b).dot(n));
    });
    expect(new Set(signs).size).toBe(1);
  });
});

describe("edgePoint", () => {
  it("t 超出 0~1 时被截到端点", () => {
    expect(edgePoint("AB", -0.5).toArray()).toEqual(edgePoint("AB", 0).toArray());
    expect(edgePoint("AB", 1.5).toArray()).toEqual(edgePoint("AB", 1).toArray());
  });
});
