/** Forms the plain solids of art/kit/sdf.ts do not have: lofted bodies, locks of hair, cloth folds, things that follow a surface. Meters. */
import { type Solid, type V3 } from "../kit/sdf.ts";

export type P2 = [number, number];
/** Signed distance on a flat picture, seen from the front. */
export type Flat = (x: number, y: number) => number;

const { abs, hypot, max, min, sqrt, PI, exp } = Math;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ramp = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A smooth line through [at, value...] rows, read back at any place. Never overshoots. */
export function curve(rows: number[][]): (at: number, k: number) => number {
  const n = rows.length, w = rows[0]!.length - 1;
  const slope = rows.map((_, i) => Array.from({ length: w }, (_, k) => {
    if (i === 0 || i === n - 1) return 0;
    const [a, b, c] = [rows[i - 1]!, rows[i]!, rows[i + 1]!];
    const l = (b[k + 1]! - a[k + 1]!) / (b[0]! - a[0]!), r = (c[k + 1]! - b[k + 1]!) / (c[0]! - b[0]!);
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  }));
  return (at, k) => {
    if (at <= rows[0]![0]!) return rows[0]![k + 1]!;
    if (at >= rows[n - 1]![0]!) return rows[n - 1]![k + 1]!;
    let i = 0;
    while (rows[i + 1]![0]! < at) i++;
    const a = rows[i]!, b = rows[i + 1]!, h = b[0]! - a[0]!, t = (at - a[0]!) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[k + 1]! + (t3 - 2 * t2 + t) * h * slope[i]![k]! + (3 * t2 - 2 * t3) * b[k + 1]! + (t3 - t2) * h * slope[i + 1]![k]!;
  };
}

/** Rows of [height, half width, half depth, squareness (2 is round), middle x, middle z] from low to high. */
export function loft(rows: number[][], round = 0.012): Solid {
  const N = 300, lo = rows[0]![0]!, hi = rows[rows.length - 1]![0]!, at = curve(rows);
  const T = new Float64Array((N + 1) * 7);
  const read = (y: number, k: number) => (k < rows[0]!.length - 1 ? at(y, k) : k === 2 ? 2 : 0);
  for (let i = 0; i <= N; i++) {
    const y = lerp(lo, hi, i / N), e = (hi - lo) / N;
    for (let k = 0; k < 5; k++) T[i * 7 + k] = read(y, k);
    T[i * 7 + 5] = (read(y + e, 0) - read(y - e, 0)) / (2 * e);
    T[i * 7 + 6] = (read(y + e, 1) - read(y - e, 1)) / (2 * e);
  }
  const V = [0, 0, 0, 0, 0, 0, 0];
  return (x, y, z) => {
    const f = clamp((y - lo) / (hi - lo)) * N, i = min(N - 1, f | 0), u = f - i;
    for (let k = 0; k < 7; k++) V[k] = T[i * 7 + k]! * (1 - u) + T[i * 7 + 7 + k]! * u;
    const [a, b, n, cx, cz, da, db] = V as [number, number, number, number, number, number, number];
    const px = abs(x - cx) / a, pz = abs(z - cz) / b;
    let d: number;
    if (px + pz < 1e-4) d = -min(a, b);
    else {
      const xn = px ** n, zn = pz ** n, r = (xn + zn) ** (1 / n), g = r ** (1 - n);
      const gx = (g * xn) / (px + 1e-9) / a, gz = (g * zn) / (pz + 1e-9) / b, gy = g * ((xn * da) / a + (zn * db) / b);
      d = max((r - 1) / hypot(gx, gy, gz), -min(a, b));
    }
    const e = abs(y - (lo + hi) / 2) - (hi - lo) / 2 + round;
    d += round;
    return min(max(d, e), 0) + hypot(max(d, 0), max(e, 0)) - round;
  };
}

/** Smooth join with a soft valley k wide, and what is common to two solids with a soft edge. */
export const soft = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
export const hard = (a: number, b: number, k: number) => -soft(-a, -b, k);
export const melt4 = (k: number, ...list: Solid[]): Solid => (x, y, z) => {
  let d = list[0]!(x, y, z);
  for (let i = 1; i < list.length; i++) d = soft(d, list[i]!(x, y, z), k);
  return d;
};
/** Common part of a surface and a flat outline with an evenly rounded edge. */
export const rounded = (a: number, b: number, r: number) => min(max(a + r, b + r), 0) + hypot(max(a + r, 0), max(b + r, 0)) - r;

/** Skips work far away: answers with the distance to a ball around the solid. */
export const near = (s: Solid, [cx, cy, cz]: V3, r: number, slack = 0.05): Solid => (x, y, z) => {
  const d = hypot(x - cx, y - cy, z - cz) - r;
  return d > slack ? d : s(x, y, z);
};

/* ---------- lines and flat outlines ---------- */

export const spline = (pts: V3[], t: number): V3 => {
  const f = t * (pts.length - 1), i = min(Math.floor(f), pts.length - 2), u = f - i;
  const p = (k: number) => pts[clamp(k, 0, pts.length - 1)]!;
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k]! + (c[k]! - a[k]!) * u + (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * u * u + (3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * u * u * u)) as V3;
};
/** Rounds a closed row of points into a smooth outline. */
export function loop(pts: P2[], fine = 6): P2[] {
  const n = pts.length, out: P2[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < fine; j++) {
    const u = j / fine, [a, b, c, d] = [pts[(i + n - 1) % n]!, pts[i]!, pts[(i + 1) % n]!, pts[(i + 2) % n]!];
    out.push([0, 1].map((k) => 0.5 * (2 * b[k]! + (c[k]! - a[k]!) * u + (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * u * u + (3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * u * u * u)) as P2);
  }
  return out;
}
export function flat(pts: P2[]): Flat {
  const n = pts.length, P = new Float64Array(pts.flat());
  return (x, y) => {
    let d = Infinity, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = P[i * 2]!, ay = P[i * 2 + 1]!, bx = P[j * 2]!, by = P[j * 2 + 1]!;
      const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12));
      const qx = wx - ex * t, qy = wy - ey * t, q = qx * qx + qy * qy;
      if (q < d) d = q;
      const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * sqrt(d);
  };
}
/** Distance to an open row of points. */
export function line(pts: P2[]): Flat {
  return (x, y) => {
    let d = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!, ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12));
      d = min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    }
    return sqrt(d);
  };
}

/* ---------- things that follow a surface ---------- */

/** A cord lying on a surface where the picture is zero: lips, piping, seams. */
export const cord = (surface: Solid, where: Solid, r: number, lift = 0): Solid => (x, y, z) => hypot(surface(x, y, z) - lift, where(x, y, z)) - r;
/** A patch sewn onto a surface: as thick as `lift`, with a round edge. */
export const patch = (surface: Solid, where: Solid, lift: number, r = lift * 0.8, deep = 0.02): Solid => (x, y, z) => {
  const s = surface(x, y, z);
  return max(rounded(s - lift, where(x, y, z), r), -s - deep);
};
/** Seen from the front or the back only. */
export const facing = (f: Flat, side: 1 | -1, from = 0): Solid => (x, y, z) => max(f(x, y), from - z * side);
/** Seen from the side at positive x. */
export const beside = (f: Flat, from = 0): Solid => (x, y, z) => max(f(z, y), from - x);

/* ---------- cloth ---------- */

export interface Fold { from: V3; to: V3; /** Meters outward, or inward when negative. */ by: number; wide: number; via?: V3 }
/** Presses folds into cloth. Each one is a soft ridge or valley along a line that fades at both ends. */
export function folds(s: Solid, list: Fold[]): Solid {
  const rows = list.map((f) => {
    const mid = f.via ?? ([0, 1, 2].map((k) => (f.from[k]! + f.to[k]!) / 2) as V3);
    const pts = Array.from({ length: 7 }, (_, i) => spline([f.from, mid, f.to], i / 6));
    const r = max(...pts.map((p) => hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]))) + f.wide * 2.6;
    return { ...f, mid, pts, r2: r * r };
  });
  return (x, y, z) => {
    const d = s(x, y, z);
    if (abs(d) > 0.05) return d;
    let push = 0;
    for (const f of rows) {
      if ((x - f.mid[0]) ** 2 + (y - f.mid[1]) ** 2 + (z - f.mid[2]) ** 2 > f.r2) continue;
      let best = Infinity, along = 0;
      for (let i = 0; i < 6; i++) {
        const a = f.pts[i]!, b = f.pts[i + 1]!, ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], wx = x - a[0], wy = y - a[1], wz = z - a[2];
        const t = clamp((wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez || 1e-12)), q = (wx - ex * t) ** 2 + (wy - ey * t) ** 2 + (wz - ez * t) ** 2;
        if (q < best) {
          best = q;
          along = (i + t) / 6;
        }
      }
      const fade = clamp(4 * along * (1 - along)) ** 0.6;
      push += f.by * fade * exp(-best / (f.wide * f.wide));
    }
    return d - push;
  };
}
/** Knitted ribs around an upright axis, n of them, `deep` meters from top to valley. */
export const ribs = (s: Solid, n: number, deep: number, cx = 0, cz = 0, squash = 1): Solid => (x, y, z) => {
  const d = s(x, y, z);
  if (abs(d) > 0.04) return d;
  const a = Math.atan2(x - cx, (z - cz) * squash), c = Math.cos((a * n) / 2);
  return d + deep * (1 - sqrt(abs(c)));
};

/* ---------- hair ---------- */

export interface Lock { pts: V3[]; /** Half width and half thickness along the way, 0 to 1. */ wide: (t: number) => number; thick: (t: number) => number; /** Which way the flat side looks. */ up: V3; grooves?: number; deep?: number }
export interface Strand { solid: Solid; at: (x: number, y: number, z: number) => { t: number; u: number }; middle: V3; radius: number }
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const l = hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** One sculpted lock: a flat, curved, tapering tongue with combed grooves. */
export function lock({ pts, wide, thick, up, grooves = 1.5, deep = 0.12 }: Lock): Strand {
  const S = 14, F = new Float64Array((S + 1) * 11);
  for (let i = 0; i <= S; i++) {
    const t = i / S, p = spline(pts, t), e = 0.01, T = unit(plus(spline(pts, min(1, t + e)), spline(pts, max(0, t - e)), -1));
    const side = unit(cross(up, T)), n = cross(T, side);
    F.set([...p, ...side, ...n, wide(t), thick(t)], i * 11);
  }
  const lo = [0, 1, 2].map((k) => min(...Array.from({ length: S + 1 }, (_, i) => F[i * 11 + k]!))), hi = [0, 1, 2].map((k) => max(...Array.from({ length: S + 1 }, (_, i) => F[i * 11 + k]!)));
  const middle = lo.map((v, k) => (v + hi[k]!) / 2) as V3;
  const radius = hypot(...lo.map((v, k) => (hi[k]! - v) / 2)) + max(...Array.from({ length: S + 1 }, (_, i) => max(F[i * 11 + 9]!, F[i * 11 + 10]!)));
  let T = 0, U = 0;
  const solid: Solid = (x, y, z) => {
    const far = hypot(x - middle[0], y - middle[1], z - middle[2]) - radius;
    if (far > 0.03) return far;
    let best = Infinity, bi = 0, bt = 0;
    for (let i = 0; i < S; i++) {
      const a = i * 11, b = a + 11, ex = F[b]! - F[a]!, ey = F[b + 1]! - F[a + 1]!, ez = F[b + 2]! - F[a + 2]!, wx = x - F[a]!, wy = y - F[a + 1]!, wz = z - F[a + 2]!;
      const t = clamp((wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez || 1e-12)), q = (wx - ex * t) ** 2 + (wy - ey * t) ** 2 + (wz - ez * t) ** 2;
      if (q < best) {
        best = q;
        bi = a;
        bt = t;
      }
    }
    const g = (k: number) => F[bi + k]! + (F[bi + 11 + k]! - F[bi + k]!) * bt;
    const qx = x - g(0), qy = y - g(1), qz = z - g(2), sx = g(3), sy = g(4), sz = g(5), nx = g(6), ny = g(7), nz = g(8);
    const u = qx * sx + qy * sy + qz * sz, v = qx * nx + qy * ny + qz * nz, w = g(9), h = g(10);
    T = (bi / 11 + bt) / S;
    U = u / w;
    const k0 = hypot(u / w, v / h), k1 = hypot(u / (w * w), v / (h * h));
    let d = k1 < 1e-6 ? -min(w, h) : (k0 * (k0 - 1)) / k1;
    if (abs(d) < 0.03) d += deep * h * (0.5 - 0.5 * Math.cos(U * PI * 2 * grooves)) * (1 - U * U > 0 ? 1 - U * U : 0);
    // Past the two ends only: in between the frames turn, and the rest is rounding.
    const over = (bi === 0 && bt === 0) || (bi === (S - 1) * 11 && bt === 1) ? max(0, best - u * u - v * v) : 0;
    return over > 1e-9 ? hypot(max(d, 0), sqrt(over)) : d;
  };
  return { solid, at: (x, y, z) => (solid(x, y, z), { t: T, u: U }), middle, radius };
}
/** Many locks as one solid with narrow valleys between them. */
export const comb = (list: Strand[], k = 0.006): Solid => (x, y, z) => {
  let d = Infinity;
  for (const s of list) d = d === Infinity ? s.solid(x, y, z) : soft(d, s.solid(x, y, z), k);
  return d;
};

/** Where a ray from the front (or `way`) first meets a solid: for putting things onto faces. */
export function touch(s: Solid, from: V3, way: V3): V3 {
  let t = 0;
  for (let i = 0; i < 300 && t < 3; i++) {
    const p = plus(from, way, t), d = s(...p);
    if (d < 1e-5) return p;
    t += max(d * 0.6, 1e-5);
  }
  throw new Error(`nothing to touch from ${from}`);
}
