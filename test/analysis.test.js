// 受験向けの答え（形の名前・辺の比・体積比）の回帰テスト。
import { describe, expect, it } from "vitest";
import { edgeDefs } from "../src/geometry.js";
import { Frac, analyzeSection, fracFromT, intRatio, mixed, exactEdgePoint } from "../src/analysis.js";

const run = (pts) => analyzeSection(pts.map(([edge, t]) => ({ edge, t: fracFromT(t) })));
const ratio = (r) => r.volumes.map((v) => v.vol).sort((a, b) => a.cmp(b));

describe("fracFromT / intRatio / mixed", () => {
  it("t を分数に", () => {
    expect(fracFromT(0.3333).toString()).toBe("1/3");
    expect(fracFromT(0.6667).toString()).toBe("2/3");
    expect(fracFromT(0.25).toString()).toBe("1/4");
    expect(fracFromT(0.33).toString()).toBe("1/3"); // 数字欄は小数 2 桁
    expect(fracFromT(0.67).toString()).toBe("2/3");
    expect(fracFromT(0.17).toString()).toBe("1/6");
    expect(fracFromT(0.29).toString()).toBe("29/100"); // 2/7 にはしない
    expect(fracFromT(0.37).toString()).toBe("37/100");
    expect(fracFromT(1).toString()).toBe("1");
  });
  it("整数比と帯分数", () => {
    expect(intRatio(new Frac(1, 3), new Frac(2, 3))).toEqual([1n, 2n]);
    expect(intRatio(new Frac(1, 6), new Frac(5, 6))).toEqual([1n, 5n]);
    expect(mixed(new Frac(9, 2))).toBe("4と1/2");
    expect(mixed(new Frac(1, 2))).toBe("1/2");
    expect(mixed(new Frac(6))).toBe("6");
  });
});

describe("analyzeSection：形と体積比", () => {
  it.each([
    ["A + BF中点 + DH中点", [["AB", 0], ["BF", 0.5], ["DH", 0.5]], "ひし形", [1, 1]],
    ["AB/BC/CG 中点", [["AB", 0.5], ["BC", 0.5], ["CG", 0.5]], "正六角形", [1, 1]],
    ["B, D, E", [["AB", 1], ["DA", 0], ["AE", 1]], "正三角形", [1, 5]],
    ["AB中点, BC中点, G", [["AB", 0.5], ["BC", 0.5], ["CG", 1]], "等脚台形", [7, 17]],
    ["A, C, G（対角面）", [["AB", 0], ["BC", 1], ["CG", 1]], "長方形", [1, 1]],
    ["AE/BF/CG 中点（面に平行）", [["AE", 0.5], ["BF", 0.5], ["CG", 0.5]], "正方形", [1, 1]],
    ["AE/BF/CG の 1/4", [["AE", 0.25], ["BF", 0.25], ["CG", 0.25]], "正方形", [1, 3]],
    ["A + BF 1/4 + DH 1/2", [["AB", 0], ["BF", 0.25], ["DH", 0.5]], "平行四辺形", [3, 5]],
    ["AB中点, AD中点, AE中点（角を切る）", [["AB", 0.5], ["DA", 0.5], ["AE", 0.5]], "正三角形", [1, 47]],
    ["AB中点, BC中点, DH 3/4", [["AB", 0.5], ["BC", 0.5], ["DH", 0.75]], "五角形", null],
    ["AB 1/3, BC 1/2, BF 1/4（角を切る）", [["AB", 1 / 3], ["BC", 0.5], ["BF", 0.25]], "三角形", null],
  ])("%s → %s", (_name, pts, shape, vol) => {
    const r = run(pts);
    expect(r.shape).toBe(shape);
    expect(r.isFace).toBe(false);
    const [small, large] = ratio(r);
    expect(small.add(large).eq(1)).toBe(true);
    if (vol) expect(intRatio(small, large)).toEqual(vol.map(BigInt));
  });

  it("二等辺三角形：B の角を AB 1/2, BC 1/2, BF 1/4 で切る", () => {
    expect(run([["AB", 0.5], ["BC", 0.5], ["BF", 0.25]]).shape).toBe("二等辺三角形");
  });

  it.each([
    ["A, BC 1/4, EF 1/4", [["AB", 0], ["BC", 0.25], ["EF", 0.25]], "台形"],
    ["AB 1/2, BC 1, EF 0", [["AB", 0.5], ["BC", 1], ["EF", 0]], "ひし形"],
    ["AB 1/4, CD 3/4, EF 1/4（斜めの正方形）", [["AB", 0.25], ["CD", 0.75], ["EF", 0.25]], "正方形"],
    ["AB 1/4, BC 1/4, GH 1/4", [["AB", 0.25], ["BC", 0.25], ["GH", 0.25]], "六角形"],
  ])("%s → %s", (_name, pts, shape) => {
    expect(run(pts).shape).toBe(shape);
  });

  it("3 点が同じ面 → isFace、体積なし", () => {
    const r = run([["AB", 0.5], ["BC", 0.5], ["CD", 0.5]]);
    expect(r.isFace).toBe(true);
    expect(r.shape).toBe("正方形");
    expect(r.volumes).toEqual([]);
  });

  it("交点の比は辺の始点からの割合", () => {
    const r = run([["AB", 1 / 3], ["CG", 2 / 3], ["HE", 0.25]]);
    const onEdges = r.polygon.filter((p) => p.edge);
    expect(onEdges.map((p) => p.edge).sort()).toEqual(["AB", "AE", "BC", "CG", "GH", "HE"].sort());
    const ab = onEdges.find((p) => p.edge === "AB");
    expect(ab.u.toString()).toBe("1/3");
  });

  it("無効な 3 点 → null", () => {
    expect(run([["AB", 0], ["AB", 0.5], ["AB", 1]])).toBeNull();
  });
});

describe("体積：数値積分と一致", () => {
  // 格子の中点で数える（N=40 → 誤差は 1/40 程度）
  function gridVolume(r, given) {
    const P = given.map(({ edge, t }) => exactEdgePoint(edge, t).map((x) => x.toNumber()));
    const sub = (a, b) => a.map((x, i) => x - b[i]);
    const [u, v] = [sub(P[1], P[0]), sub(P[2], P[0])];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const c = n[0] * P[0][0] + n[1] * P[0][1] + n[2] * P[0][2];
    const N = 40;
    let below = 0;
    for (let i = 0; i < N; i += 1)
      for (let j = 0; j < N; j += 1)
        for (let k = 0; k < N; k += 1) {
          const x = [(i + 0.5) / N, (j + 0.5) / N, (k + 0.5) / N];
          if (n[0] * x[0] + n[1] * x[1] + n[2] * x[2] < c) below += 1;
        }
    return below / N ** 3;
  }

  it("ランダムな 40 通り", () => {
    let seed = 12345;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const ts = [0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1];
    let checked = 0;
    while (checked < 40) {
      const given = [0, 1, 2].map(() => ({
        edge: edgeDefs[Math.floor(rand() * 12)][0],
        t: fracFromT(ts[Math.floor(rand() * ts.length)]),
      }));
      const r = analyzeSection(given);
      if (!r || r.isFace) continue;
      checked += 1;
      expect(Math.abs(r.volumes[0].vol.toNumber() - gridVolume(r, given))).toBeLessThan(0.03);
    }
  });
});
