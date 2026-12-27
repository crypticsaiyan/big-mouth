/**
 * Digital clay. A solid is a function: distance to its surface, negative inside.
 * Units are game units (Sir Rustalot is 5.7 tall). Angles are degrees. Y is up, Z is the front.
 */
export type Solid = (x: number, y: number, z: number) => number;
export type V3 = [number, number, number];

const { abs, max, min, sqrt, hypot, sin, cos, PI, atan2, sign } = Math;
const D = PI / 180;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- solids, centered on the origin ---------- */

export const ball = (r: number): Solid => (x, y, z) => hypot(x, y, z) - r;
/** Half sizes. */
export const egg = (a: number, b: number, c: number): Solid => (x, y, z) => {
  const k0 = hypot(x / a, y / b, z / c);
  const k1 = hypot(x / (a * a), y / (b * b), z / (c * c));
  return k1 < 1e-6 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
/** Half sizes, with rounded edges of radius r inside them. */
export const box = (a: number, b: number, c: number, r = 0.02): Solid => (x, y, z) => {
  const qx = abs(x) - a + r, qy = abs(y) - b + r, qz = abs(z) - c + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
};
/** Upright, half height h. */
export const rod = (r: number, h: number, round = 0.01): Solid => (x, y, z) => {
  const dx = hypot(x, z) - r + round, dy = abs(y) - h + round;
  return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - round;
};
/** Flat ring around the Y axis. */
export const ring = (R: number, r: number): Solid => (x, y, z) => hypot(hypot(x, z) - R, y) - r;
/** From a to b, radius going from ra to rb. Limbs, horns, handles. */
export const limb = (a: V3, b: V3, ra: number, rb = ra): Solid => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const l = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp((px * bx + py * by + pz * bz) / l, 0, 1);
    return hypot(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
  };
};
/** Through many points, thickness may change along the way. Chains of straps, tentacles, folds. */
export const rope = (points: V3[], radius: number | ((t: number) => number), steps = 24): Solid => {
  const at = (t: number): V3 => {
    const f = t * (points.length - 1), i = min(Math.floor(f), points.length - 2), u = f - i;
    const p = (k: number) => points[clamp(k, 0, points.length - 1)]!;
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    return [0, 1, 2].map((k) => 0.5 * (2 * b[k]! + (c[k]! - a[k]!) * u + (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * u * u + (3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * u * u * u)) as V3;
  };
  const r = typeof radius === "number" ? () => radius : radius;
  const parts = Array.from({ length: steps }, (_, i) => limb(at(i / steps), at((i + 1) / steps), r(i / steps), r((i + 1) / steps)));
  return join(...parts);
};
/** Everything on the far side of a plane through `at` facing `n` is empty. */
export const half = (n: V3, d = 0): Solid => {
  const l = hypot(...n);
  return (x, y, z) => (x * n[0] + y * n[1] + z * n[2]) / l - d;
};

type P2 = [number, number];
/** Signed distance to a closed outline. */
const outline = (pts: P2[]) => (x: number, y: number) => {
  let d = Infinity, s = 1;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i]!, [bx, by] = pts[j]!;
    const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9), 0, 1);
    d = min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * sqrt(d);
};
/** A flat outline in XY pushed out to half depth h along Z. Blades, emblems. */
export const slab = (pts: P2[], h: number, round = 0.01): Solid => {
  const f = outline(pts);
  return (x, y, z) => {
    const a = f(x, y) + round, b = abs(z) - h + round;
    return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - round;
  };
};
/** A closed outline of [radius, height] spun around the Y axis. */
export const spin = (pts: P2[], round = 0): Solid => {
  const f = outline(pts);
  return (x, y, z) => f(hypot(x, z), y) - round;
};
/** An open line of [radius, height] spun around the Y axis, t thick: helmets, bowls, cuffs. */
export const bowl = (pts: P2[], t: number): Solid => (x, y, z) => {
  const r = hypot(x, z);
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!;
    const ex = bx - ax, ey = by - ay, wx = r - ax, wy = y - ay;
    const k = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9), 0, 1);
    d = min(d, hypot(wx - ex * k, wy - ey * k));
  }
  return d - t / 2;
};

/* ---------- combining ---------- */

export const join = (...s: Solid[]): Solid => (x, y, z) => {
  let d = Infinity;
  for (const f of s) d = min(d, f(x, y, z));
  return d;
};
/** Melts solids together over about k units. */
export const melt = (k: number, ...s: Solid[]): Solid => (x, y, z) => {
  let d = s[0]!(x, y, z);
  for (let i = 1; i < s.length; i++) {
    const e = s[i]!(x, y, z);
    const h = max(k - abs(d - e), 0) / k;
    d = min(d, e) - h * h * k * 0.25;
  }
  return d;
};
export const cut = (s: Solid, ...tools: Solid[]): Solid => (x, y, z) => {
  let d = s(x, y, z);
  for (const f of tools) d = max(d, -f(x, y, z));
  return d;
};
export const both = (...s: Solid[]): Solid => (x, y, z) => {
  let d = -Infinity;
  for (const f of s) d = max(d, f(x, y, z));
  return d;
};
/** Hollow it out, leaving a skin t thick centered on the old surface. This is how plates are made: shell a body, then cut it. */
export const shell = (s: Solid, t: number): Solid => (x, y, z) => abs(s(x, y, z)) - t / 2;
export const grow = (s: Solid, r: number): Solid => (x, y, z) => s(x, y, z) - r;

/* ---------- moving ---------- */

/** Rotation is XYZ in degrees, applied before the move. */
export const put = (s: Solid, at: V3, rot: V3 = [0, 0, 0], scale = 1): Solid => {
  const [a, b, c] = rot.map((v) => v * D) as V3;
  const A = cos(a), B = sin(a), C = cos(b), E = sin(b), F = cos(c), G = sin(c);
  // Same matrix as three.js Euler XYZ, used backward (transposed).
  const m = [C * F, -C * G, E, A * G + B * F * E, A * F - B * G * E, -B * C, B * G - A * F * E, B * F + A * G * E, A * C];
  return (x, y, z) => {
    const px = x - at[0], py = y - at[1], pz = z - at[2];
    return s((m[0]! * px + m[3]! * py + m[6]! * pz) / scale, (m[1]! * px + m[4]! * py + m[7]! * pz) / scale, (m[2]! * px + m[5]! * py + m[8]! * pz) / scale) * scale;
  };
};
/** Uneven scale. Distances get rough, so keep it mild (0.5 to 2). */
export const stretch = (s: Solid, k: V3): Solid => {
  const m = min(...k);
  return (x, y, z) => s(x / k[0], y / k[1], z / k[2]) * m;
};
/** What is at +X also appears at -X. */
export const mirror = (s: Solid): Solid => (x, y, z) => s(abs(x), y, z);
export const flipX = (s: Solid): Solid => (x, y, z) => s(-x, y, z);
/** n copies around the Y axis of something placed near +Z. */
export const around = (s: Solid, n: number, turn = 0): Solid => {
  const step = (2 * PI) / n;
  return (x, y, z) => {
    const r = hypot(x, z);
    let a = atan2(x, z) - turn * D;
    a -= Math.round(a / step) * step;
    return s(sin(a) * r, y, cos(a) * r);
  };
};
/** Curves space around the Y axis, so a flat slab at z = R wraps a cylinder of radius R. */
export const wrap = (s: Solid, R: number): Solid => (x, y, z) => s(atan2(x, z) * R, y, hypot(x, z));

/* ---------- surface character ---------- */

const hash = (i: number, j: number, k: number) => {
  const s = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth value noise, 0 to 1. */
export const noise = (x: number, y: number, z: number): number => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  return mix(
    mix(mix(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), mix(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
    mix(mix(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), mix(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
};
export const fbm = (x: number, y: number, z: number, octaves = 4): number => {
  let a = 0.5, s = 0;
  for (let i = 0; i < octaves; i++, a /= 2, x = x * 2.03 + 11, y = y * 2.03 + 7, z = z * 2.03 + 3) s += a * noise(x, y, z);
  return s;
};
/** Push the surface by up to about `amount`. Beaten metal: size 1.5, amount 0.04. */
export const dent = (s: Solid, amount: number, size = 2, seed = 0): Solid => (x, y, z) => s(x, y, z) + (fbm(x * size + seed, y * size + seed * 1.7, z * size, 3) - 0.45) * 2 * amount;
export const push = (s: Solid, by: (x: number, y: number, z: number) => number): Solid => (x, y, z) => s(x, y, z) - by(x, y, z);
/** Bites taken out of an edge or surface, for old blades and torn cloth. */
export const chew = (s: Solid, size: number, amount: number, seed = 0): Solid => (x, y, z) => s(x, y, z) + max(0, fbm(x / size + seed, y / size, z / size + seed, 3) - 0.56) * amount * 6;
export { sign, clamp };
