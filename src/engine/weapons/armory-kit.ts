import { Euler, Quaternion, Vector3 } from "three";
import { G, poly, type PieceOptions, type Sculpt, type V3 } from "../gfx/sculpt";

/** Anything that takes pieces: a whole model, or a part of one that is moved as a group. */
export type Pen = Pick<Sculpt, "add">;

/** One paint: color and how it takes the light. */
export type Look = Pick<PieceOptions, "color" | "metal" | "gloss" | "glow" | "wear">;

/** The paints of one weapon. `trim` and `edge` carry the element: a fire sword has a burning edge and a red stone. */
export interface Kit {
  steel: Look;
  edge: Look;
  dark: Look;
  black: Look;
  grip: Look;
  wood: Look;
  gold: Look;
  trim: Look;
  /** The color of the element, or of the weapon when it has none. */
  tint: string;
  /** True when an element or a color word was said, so the trim glows. */
  lit: boolean;
}

export const DEG = Math.PI / 180;

/** A silhouette seen from the side: points are [z, y], pushed out `w` across X with a soft edge. */
export function side(s: Pen, pts: [number, number][], w: number, look: Look, at: V3 = [0, 0, 0], bevel = Math.min(0.018, w * 0.3)): void {
  s.add(poly(pts, Math.max(w - bevel * 2, 0.004) + bevel * 2, bevel), { ...look, at, rot: [0, -90, 0] });
}

/** The same outline, `d` larger all round. Works for any simple polygon, in either direction. */
export function grow(pts: [number, number][], d: number): [number, number][] {
  let area = 0;
  pts.forEach(([x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    area += x * y2 - x2 * y;
  });
  const out = area > 0 ? 1 : -1;
  return pts.map(([x, y], i) => {
    const [ax, ay] = pts[(i + pts.length - 1) % pts.length]!, [bx, by] = pts[(i + 1) % pts.length]!;
    const n1 = norm(y - ay, ax - x), n2 = norm(by - y, x - bx), mx = n1[0] + n2[0], my = n1[1] + n2[1], len = Math.hypot(mx, my) || 1;
    // Sharp points would shoot far out: the miter is capped at three times the offset.
    const k = Math.min(3, 1 / Math.max(0.2, (mx * n1[0] + my * n1[1]) / len)) * d * out;
    return [x + (mx / len) * k, y + (my / len) * k];
  });
}
const norm = (x: number, y: number): [number, number] => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};

/** A cylinder along Z. `d` across, `len` long, centered at `at`. */
export function tube(s: Pen, look: Look, at: V3, d: number, len: number, seg = 18, front = 0.5, back = 0.5): void {
  s.add(G.rod(front, back, seg), { ...look, at, rot: [90, 0, 0], scale: [d, len, d] });
}
/** A cylinder along Y. */
export function post(s: Pen, look: Look, at: V3, d: number, len: number, seg = 18, top = 0.5, bottom = 0.5): void {
  s.add(G.rod(top, bottom, seg), { ...look, at, scale: [d, len, d] });
}
export function block(s: Pen, look: Look, at: V3, size: V3, round = 0.16, rot?: V3): void {
  s.add(G.box(round), { ...look, at, scale: size, ...(rot && { rot }) });
}

/** Turns +Y toward `dir`, as degrees for a piece. */
export function toward(dir: V3): V3 {
  const e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...dir).normalize()));
  return [e.x / DEG, e.y / DEG, e.z / DEG];
}

/** A blade with a bright edge all round and a dark groove down the middle. Outline in [z, y]. */
export function blade(s: Pen, k: Kit, pts: [number, number][], w: number, fuller?: [number, number][], at: V3 = [0, 0, 0]): void {
  side(s, grow(pts, 0.032), w * 0.42, k.edge, at, 0.006);
  side(s, pts, w, k.steel, at);
  if (fuller) side(s, fuller, w + 0.008, k.dark, at, 0.004);
}

/** Rings of leather or tape around a handle along Y. */
export function wraps(s: Pen, look: Look, x: number, z: number, from: number, to: number, d: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const y = from + ((i + 0.5) / n) * (to - from);
    s.add(G.rod(0.5, 0.5, 12), { ...look, at: [x, y, z], rot: [0, 0, i % 2 ? 5 : -5], scale: [d, ((to - from) / n) * 0.62, d] });
  }
}
