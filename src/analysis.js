// 受験向けの答え：切り口の形の名前、交点が辺を分ける比、切ったあとの 2 つの立体の体積比。
// 小数だと「正六角形か」「1:2 か」の判定がぶれるので、分数（BigInt）で厳密に計算する。
// 座標は 1 辺 1 の立方体 [0,1]^3：A(0,0,0) B(1,0,0) C(1,1,0) D(0,1,0) E(0,0,1) F(1,0,1) G(1,1,1) H(0,1,1)
// （geometry.js の verts を (v+1)/2 にしたもの）。
import { edgeDefs } from "./geometry.js";

// ---------- 分数 ----------
const babs = (x) => (x < 0n ? -x : x);
function bgcd(a, b) {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export class Frac {
  constructor(n, d = 1n) {
    n = BigInt(n);
    d = BigInt(d);
    if (d === 0n) throw new Error("division by zero");
    if (d < 0n) [n, d] = [-n, -d];
    const g = bgcd(n, d) || 1n;
    this.n = n / g;
    this.d = d / g;
  }
  static of(x) {
    return x instanceof Frac ? x : new Frac(x);
  }
  add(o) {
    o = Frac.of(o);
    return new Frac(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o) {
    o = Frac.of(o);
    return new Frac(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o) {
    o = Frac.of(o);
    return new Frac(this.n * o.n, this.d * o.d);
  }
  div(o) {
    o = Frac.of(o);
    return new Frac(this.n * o.d, this.d * o.n);
  }
  neg() {
    return new Frac(-this.n, this.d);
  }
  sign() {
    return this.n > 0n ? 1 : this.n < 0n ? -1 : 0;
  }
  isZero() {
    return this.n === 0n;
  }
  eq(o) {
    o = Frac.of(o);
    return this.n === o.n && this.d === o.d;
  }
  cmp(o) {
    return this.sub(o).sign();
  }
  toNumber() {
    return Number(this.n) / Number(this.d);
  }
  toString() {
    return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`;
  }
}

const ZERO = new Frac(0);
const ONE = new Frac(1);

// 受験でよく出る分母（7, 9, 11 は外す：0.29 が 2/7 になったりしないように）
const NICE_DENOMS = [1, 2, 3, 4, 5, 6, 8, 10, 12];

/**
 * スライダー / 数字欄の t を分数にする。数字欄は小数 2 桁で表示されるので、
 * 小数 2 桁に丸めて一致するよくある分数があればそれ（0.33 / 0.3333 → 1/3）、なければ 1/100 単位。
 */
export function fracFromT(t) {
  const hundredths = Math.round(t * 100);
  for (const d of NICE_DENOMS) {
    const n = Math.round(t * d);
    if (Math.abs(t - n / d) < 2e-3 || Math.round((n / d) * 100) === hundredths) return new Frac(n, d);
  }
  return new Frac(hundredths, 100);
}

// ---------- ベクトル（分数） ----------
const vsub = (a, b) => a.map((x, i) => x.sub(b[i]));
const vadd = (a, b) => a.map((x, i) => x.add(b[i]));
const vscale = (a, k) => a.map((x) => x.mul(k));
const vdot = (a, b) => a.reduce((s, x, i) => s.add(x.mul(b[i])), ZERO);
const vcross = (a, b) => [
  a[1].mul(b[2]).sub(a[2].mul(b[1])),
  a[2].mul(b[0]).sub(a[0].mul(b[2])),
  a[0].mul(b[1]).sub(a[1].mul(b[0])),
];
const vzero = (a) => a.every((x) => x.isZero());
const veq = (a, b) => a.every((x, i) => x.eq(b[i]));

const UNIT = {
  A: [0, 0, 0],
  B: [1, 0, 0],
  C: [1, 1, 0],
  D: [0, 1, 0],
  E: [0, 0, 1],
  F: [1, 0, 1],
  G: [1, 1, 1],
  H: [0, 1, 1],
};
export const unitVerts = Object.fromEntries(Object.entries(UNIT).map(([k, v]) => [k, v.map((x) => new Frac(x))]));
const edgeByName = Object.fromEntries(edgeDefs.map(([name, a, b]) => [name, { name, a, b }]));

/** 辺 edgeName 上で a から割合 t（分数）の点 */
export function exactEdgePoint(edgeName, t) {
  const { a, b } = edgeByName[edgeName];
  const A = unitVerts[a];
  return vadd(A, vscale(vsub(unitVerts[b], A), t));
}

/** geometry.js の座標（-1..1、three.js の Vector3 と同じ並び）に直す：表示用 */
export const toModelCoords = (p) => p.map((x) => x.toNumber() * 2 - 1);

// ---------- 形の名前 ----------
function classify(poly) {
  const k = poly.length;
  const sides = poly.map((p, i) => vsub(poly[(i + 1) % k], p));
  const len2 = sides.map((s) => vdot(s, s));
  const allEqual = len2.every((l) => l.eq(len2[0]));
  const parallel = (u, v) => vzero(vcross(u, v));
  const perpendicular = (u, v) => vdot(u, v).isZero();

  if (k === 3) {
    if (allEqual) return "正三角形";
    const right = sides.some((s, i) => perpendicular(s, sides[(i + 1) % 3]));
    const iso = len2[0].eq(len2[1]) || len2[1].eq(len2[2]) || len2[2].eq(len2[0]);
    if (right && iso) return "直角二等辺三角形";
    if (right) return "直角三角形";
    if (iso) return "二等辺三角形";
    return "三角形";
  }
  if (k === 4) {
    const p02 = parallel(sides[0], sides[2]);
    const p13 = parallel(sides[1], sides[3]);
    const right = perpendicular(sides[0], sides[1]);
    if (p02 && p13) {
      if (allEqual) return right ? "正方形" : "ひし形";
      return right ? "長方形" : "平行四辺形";
    }
    if (p02 || p13) {
      const [l1, l2] = p02 ? [len2[1], len2[3]] : [len2[0], len2[2]];
      return l1.eq(l2) ? "等脚台形" : "台形";
    }
    return "四角形";
  }
  if (k === 6) {
    const dots = sides.map((s, i) => vdot(s, sides[(i + 1) % k]));
    if (allEqual && dots.every((d) => d.eq(dots[0]))) return "正六角形";
    return "六角形";
  }
  if (k === 5) return "五角形";
  return `${k}角形`;
}

// ---------- 体積 ----------
// 単位立方体のうち n·x ≤ c の部分の体積（包除原理）：
//   V = 1/(k! Π a_i) Σ_{S⊆{1..k}} (-1)^|S| max(0, c' - Σ_{i∈S} a_i)^k
// （n_i < 0 の軸は x_i → 1 - x_i で裏返して a_i = |n_i| > 0 にする。n_i = 0 の軸は長さ 1 で掛かるだけ）
function volumeBelow(n, c) {
  let cc = c;
  const a = [];
  for (const ni of n) {
    if (ni.sign() < 0) {
      cc = cc.sub(ni);
      a.push(ni.neg());
    } else if (ni.sign() > 0) {
      a.push(ni);
    }
  }
  const k = a.length;
  let sum = ZERO;
  for (let mask = 0; mask < 1 << k; mask += 1) {
    let s = cc;
    let bits = 0;
    for (let i = 0; i < k; i += 1) {
      if (mask & (1 << i)) {
        s = s.sub(a[i]);
        bits += 1;
      }
    }
    if (s.sign() <= 0) continue;
    let p = ONE;
    for (let i = 0; i < k; i += 1) p = p.mul(s);
    sum = bits % 2 ? sum.sub(p) : sum.add(p);
  }
  let denom = ONE;
  for (let i = 1; i <= k; i += 1) denom = denom.mul(i);
  for (const ai of a) denom = denom.mul(ai);
  return sum.div(denom);
}

/** 分数の組を最も簡単な整数比に（例 1/3 : 2/3 → 1 : 2） */
export function intRatio(...fs) {
  let l = 1n;
  for (const f of fs) l = (l * f.d) / bgcd(l, f.d);
  const ints = fs.map((f) => (f.n * l) / f.d);
  const g = ints.reduce((acc, x) => bgcd(acc, x), 0n) || 1n;
  return ints.map((x) => x / g);
}

/** 帯分数で表示（例 9/2 → "4と1/2"） */
export function mixed(f) {
  f = Frac.of(f);
  if (f.d === 1n) return `${f.n}`;
  const neg = f.n < 0n;
  const n = babs(f.n);
  const whole = n / f.d;
  const rest = `${n % f.d}/${f.d}`;
  return `${neg ? "-" : ""}${whole ? `${whole}と${rest}` : rest}`;
}

/**
 * @param {{edge: string, t: Frac}[]} given 3 点（辺と、辺の始点からの割合）
 * @returns {null | {
 *   shape: string,
 *   polygon: {pos: Frac[], edge?: string, u?: Frac, vertex?: string}[],   // 順番どおり（u = 辺の始点からの割合）
 *   isFace: boolean,                     // 切り口が面そのもの（立体は切れない）
 *   volumes: { vol: Frac, vertices: string[] }[],  // 2 つの立体（1 辺 1 のとき）。isFace なら空
 * }}
 */
export function analyzeSection(given) {
  const P = given.map(({ edge, t }) => exactEdgePoint(edge, t));
  const n = vcross(vsub(P[1], P[0]), vsub(P[2], P[0]));
  if (vzero(n)) return null;
  const c = vdot(n, P[0]); // 平面：n·x = c
  const f = (x) => vdot(n, x).sub(c);

  // 平面と 12 本の辺の交点（厳密）
  const hits = [];
  const addHit = (h) => {
    if (!hits.some((q) => veq(q.pos, h.pos))) hits.push(h);
  };
  for (const [name, a, b] of edgeDefs) {
    const A = unitVerts[a];
    const B = unitVerts[b];
    const fa = f(A);
    const fb = f(B);
    if (fa.isZero()) addHit({ pos: A, vertex: a });
    if (fb.isZero()) addHit({ pos: B, vertex: b });
    if (fa.sign() * fb.sign() < 0) {
      const u = fa.div(fa.sub(fb));
      addHit({ pos: vadd(A, vscale(vsub(B, A), u)), edge: name, u });
    }
  }
  if (hits.length < 3) return null;

  // 順番：平面上で中心からの角度（並べるだけなので小数でよい）
  const num = (p) => p.map((x) => x.toNumber());
  const nf = num(n);
  const ctr = [0, 1, 2].map((i) => hits.reduce((s, h) => s + h.pos[i].toNumber(), 0) / hits.length);
  const ref = Math.abs(nf[2]) < 0.9 * Math.hypot(...nf) ? [0, 0, 1] : [0, 1, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const u = cross(ref, nf);
  const v = cross(nf, u);
  const polygon = hits
    .map((h) => {
      const r = num(h.pos).map((x, i) => x - ctr[i]);
      return { h, ang: Math.atan2(dot(r, v), dot(r, u)) };
    })
    .sort((p, q) => p.ang - q.ang)
    .map((x) => x.h);

  const side = Object.fromEntries(Object.entries(unitVerts).map(([k, x]) => [k, f(x).sign()]));
  // 4 頂点が平面上にあり、残り 4 頂点が同じ側 → 切り口は面そのもの（対角面ならば両側に分かれる）
  const signs = Object.values(side);
  const isFace = signs.filter((s) => s === 0).length === 4 && (signs.every((s) => s >= 0) || signs.every((s) => s <= 0));

  let volumes = [];
  if (!isFace) {
    const below = volumeBelow(n, c);
    volumes = [
      { vol: below, vertices: Object.keys(side).filter((k) => side[k] < 0) },
      { vol: ONE.sub(below), vertices: Object.keys(side).filter((k) => side[k] > 0) },
    ];
  }

  return { shape: classify(polygon.map((p) => p.pos)), polygon, isFace, volumes };
}
