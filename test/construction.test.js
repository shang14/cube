// “切割三原则”作图步骤的回归测试。
import { describe, expect, it } from "vitest";
import { edgeDefs, edgePoint } from "../src/geometry.js";
import { buildConstruction } from "../src/construction.js";

const build = (pts) => buildConstruction(pts.map(([e, t]) => edgePoint(e, t)));
const labels = (c, ids) => ids.map((id) => c.points[id].label).join("");

// 点 p 在线段 [a,b] 上
function onSegment(p, [a, b]) {
  const ab = b.clone().sub(a);
  const ap = p.clone().sub(a);
  return ab.clone().cross(ap).length() < 1e-6 && ap.dot(ab) > -1e-6 && ap.dot(ab) < ab.lengthSq() + 1e-6;
}

// 截面的每条边都被某条作出的线段覆盖
function coversPolygon(c) {
  const segs = c.steps.flatMap((s) => s.segments).map(([a, b]) => [c.points[a].pos, c.points[b].pos]);
  const poly = c.polygon.map((id) => c.points[id].pos);
  return poly.every((p, i) => {
    const q = poly[(i + 1) % poly.length];
    return segs.some((s) => onSegment(p, s) && onSegment(q, s));
  });
}

describe("buildConstruction：典型题", () => {
  it.each([
    ["A + BF中点 + DH中点 → 菱形", [["AB", 0], ["BF", 0.5], ["DH", 0.5]], [1, 1, 2, 1], "AP2GP3"],
    ["AB/BC/CG 中点 → 正六边形（需要 ③）", [["AB", 0.5], ["BC", 0.5], ["CG", 0.5]], [1, 1, 3, 2, 2, 1], "P1P2P3IJK"],
    ["AB中点, BC中点, G → 梯形", [["AB", 0.5], ["BC", 0.5], ["CG", 1]], [1, 1, 2, 1], "P1P2GE"],
    ["AB中点, BC中点, DH 3/4 → 五边形", [["AB", 0.5], ["BC", 0.5], ["DH", 0.75]], [1, 3, 1, 2, 1], "P1P2IP3J"],
  ])("%s", (_name, pts, rules, polygon) => {
    const c = build(pts);
    expect(c.complete).toBe(true);
    expect(c.steps.map((s) => s.rule)).toEqual(rules);
    expect(labels(c, c.polygon)).toBe(polygon);
    expect(coversPolygon(c)).toBe(true);
  });

  it("③ 的延长线交点在立方体外，且在棱的延长线上", () => {
    const c = build([["AB", 0.5], ["BC", 0.5], ["CG", 0.5]]);
    const step = c.steps.find((s) => s.rule === 3);
    const x = c.points[step.newPoints[0]];
    expect(x.kind).toBe("ext");
    expect(x.label).toBe("X");
    expect(Math.max(...x.pos.toArray().map(Math.abs))).toBeGreaterThan(1);
    expect(step.aux.length).toBeGreaterThanOrEqual(2);
  });

  it("三点同面 → 一步，切口就是该面", () => {
    const c = build([["AB", 0.5], ["BC", 0.5], ["CD", 0.5]]);
    expect(c.complete).toBe(true);
    expect(c.steps).toHaveLength(1);
    expect(c.shapeName).toBe("正方形");
  });

  it("任意两点都不同面 → 无法开始，给出说明", () => {
    const c = build([["AB", 1 / 3], ["CG", 2 / 3], ["HE", 0.25]]);
    expect(c.complete).toBe(false);
    expect(c.steps).toHaveLength(0);
    expect(c.reason).toMatch(/補助線/);
    expect(c.polygon).toHaveLength(6);
  });

  it("无效三点 → null", () => {
    expect(build([["AB", 0], ["AB", 0.5], ["AB", 1]])).toBeNull();
  });
});

describe("buildConstruction：全部组合", () => {
  it("只要有两点同面就能作完，并且作出的线段覆盖整个截面", () => {
    const ts = [0, 1 / 3, 0.5, 1];
    let total = 0;
    let noStart = 0;
    const failures = [];
    for (const [e1] of edgeDefs)
      for (const [e2] of edgeDefs)
        for (const [e3] of edgeDefs)
          for (const t1 of ts)
            for (const t2 of ts)
              for (const t3 of ts) {
                const c = build([[e1, t1], [e2, t2], [e3, t3]]);
                if (!c) continue;
                total += 1;
                if (!c.complete && c.steps.length === 0) {
                  noStart += 1;
                  continue;
                }
                if (!c.complete || !coversPolygon(c)) failures.push([e1, t1, e2, t2, e3, t3]);
              }
    expect(failures.slice(0, 5)).toEqual([]);
    expect(total).toBeGreaterThan(50000);
    expect(noStart / total).toBeLessThan(0.02);
  });
});
