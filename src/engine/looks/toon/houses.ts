import { BufferAttribute, PlaneGeometry, type BufferGeometry } from "three";
import { G, Sculpt } from "../../gfx/sculpt";

export const WIDE = 6.4, TALL = 13.2, DEEP = 7;
/** Where each front lies in the painting, from left to right, and the wall color for the other sides. */
const FRONTS = [
  { u: [0.004, 0.247], wall: "#d9604f", shade: "#c5503f" }, { u: [0.253, 0.497], wall: "#23897c", shade: "#1a7468" },
  { u: [0.503, 0.755], wall: "#f0ae1c", shade: "#d9970f" }, { u: [0.764, 0.998], wall: "#a56fd6", shade: "#8f5bc2" },
] as const;
const EAVE = 0.835;
const TILE = ["#e0703a", "#d2602f", "#ea8248", "#c9552a"], STONE = "#e6c3a3", STONE2 = "#d4ad8c", LEAF = ["#4f9e1f", "#6cbf2a", "#3c8418"], WOOD = "#7a4526";

/** Nothing in this town stands straight: walls swell toward the top and lean a little. */
function crooked(g: BufferGeometry, lean: number): BufferGeometry {
  const p = g.getAttribute("position"), n = g.getAttribute("normal");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), t = y / TALL, swell = 1 + 0.13 * t * t + 0.03 * Math.sin(t * 5);
    p.setXYZ(i, p.getX(i) * swell + lean * t * t, y + p.getX(i) * lean * 0.045 * t, p.getZ(i) * (1 + 0.1 * t * t));
    n.setY(i, n.getY(i) - 0.1);
  }
  return g;
}

/** The painted front, as a sheet that follows the crooked wall. */
export function front(kind: number, lean: number): BufferGeometry {
  const [u0, u1] = FRONTS[kind]!.u, g = new PlaneGeometry(WIDE, TALL, 6, 14).translate(0, TALL / 2, DEEP / 2 + 0.13);
  const uv = g.getAttribute("uv"), count = uv.count;
  for (let i = 0; i < count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), uv.getY(i) * EAVE);
  g.setAttribute("color", new BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  g.setAttribute("aFx", new BufferAttribute(new Float32Array(count * 4), 4));
  g.setAttribute("aShade", new BufferAttribute(new Float32Array(count), 1));
  return crooked(g, lean);
}

/** Everything else: side walls, corner stones, a tiled roof, awnings and flowers that stand out of the painting. */
export function shell(kind: number, lean: number): BufferGeometry {
  const s = new Sculpt(), { wall, shade } = FRONTS[kind]!, leaf = (i: number) => LEAF[i % 3]!;
  s.add(G.box(0.1, WIDE, TALL, DEEP), { at: [0, TALL / 2, 0], color: (p, _n, out) => out.set(p.y < 1.4 ? STONE2 : Math.sin(p.y * 2 + p.z) > 0.96 ? shade : wall) });
  for (const x of [-1, 1]) for (let i = 0; i < 12; i++) if ((i * 7 + kind * 3) % 5 < 3) {
    const w = 0.5 + ((i * 5) % 3) * 0.2;
    s.add(G.box(0.1, w, 0.72, w), { at: [x * (WIDE / 2 - w / 2 + 0.07), 0.9 + i * 1.05, DEEP / 2 - w / 2 + 0.07], color: i % 2 ? STONE : STONE2 });
  }
  // Side windows with shutters.
  for (const x of [-1, 1]) for (const y of [4.6, 9.2]) for (const z of [-1.4, 1.6]) {
    s.add(G.box(0.1, 0.3, 2.2, 1.6), { at: [x * WIDE * 0.5, y, z], color: STONE }).add(G.box(0.03, 0.34, 1.7, 1.1), { at: [x * WIDE * 0.5, y, z], color: "#2f7fd6", gloss: 1 });
    s.add(G.box(0.02, 0.4, 1.7, 0.1), { at: [x * WIDE * 0.5, y, z], color: WOOD }).add(G.box(0.02, 0.4, 0.1, 1.1), { at: [x * WIDE * 0.5, y + 0.1, z], color: WOOD });
    for (const k of [-1, 1]) s.add(G.box(0.05, 0.2, 2, 0.6), { at: [x * (WIDE * 0.5 + 0.12), y, z + k * 1.05], color: "#1f8a74" });
  }
  // Two slopes of fat round tiles, front and back, with a ridge.
  const rows = 6, cols = 8, rise = 3.1, half = DEEP / 2 + 0.95;
  for (const side of [1, -1]) {
    s.add(G.box(0.05, WIDE + 1.1, 0.24, Math.hypot(half, rise)), { at: [0, TALL + rise / 2 - 0.15, (side * half) / 2], rot: [side * Math.atan2(rise, half) * 57.3, 0, 0], color: "#a8431f" });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const t = (r + 0.5) / rows, x = ((c + 0.5) / cols - 0.5) * (WIDE + 1.15), color = TILE[(r * 5 + c * 3 + kind) % 4]!;
      s.add(G.rod(0.42, 0.54, 10), { at: [x, TALL + 0.12 + rise * t, side * half * (1 - t)], rot: [side * (90 - Math.atan2(rise, half) * 57.3) - (side > 0 ? 180 : 0) + 180, 0, 0], scale: [(WIDE + 1.15) / cols * 1.12, (Math.hypot(half, rise) / rows) * 1.3, 0.62], color });
    }
  }
  for (let c = 0; c < 7; c++) s.add(G.rod(0.45, 0.55, 10), { at: [((c + 0.5) / 7 - 0.5) * (WIDE + 1.2), TALL + rise + 0.1, 0], rot: [0, 0, 90], scale: [0.62, (WIDE + 1.2) / 7 * 1.12, 0.62], color: TILE[c % 4]! });
  for (const x of [-1, 1]) for (let i = 0; i < 5; i++) s.add(G.box(0.04, 0.5, rise * 0.2 + 0.05, (1 - (i + 0.4) / 5) * DEEP), { at: [x * (WIDE / 2 - 0.3), TALL + rise * (i + 0.5) * 0.2 - 0.15, 0], color: wall });
  s.add(G.box(0.12, 1.3, 3, 1.3), { at: [kind % 2 ? 1.7 : -1.7, TALL + rise * 0.9, -1.2], color: wall }).add(G.box(0.14, 1.7, 0.5, 1.7), { at: [kind % 2 ? 1.7 : -1.7, TALL + rise * 0.9 + 1.6, -1.2], color: STONE });
  // Awnings (coral and yellow house), a balcony (teal), and flowers, all in front of their painted twins.
  if (kind === 0 || kind === 2) for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 0.72, color = i % 2 ? "#fff1df" : kind ? "#8a4fc0" : "#ee6a34";
    s.add(G.box(0.06, 0.72, 0.16, 1.7), { at: [x * 0.96, 6.05, DEEP / 2 + 0.72], rot: [34, 0, 0], color }).add(G.rod(0.5, 0.5, 14), { at: [x * 0.96, 5.5, DEEP / 2 + 1.42], rot: [90, 0, 0], scale: [0.72, 0.14, 0.72], color });
  }
  if (kind === 1) {
    s.add(G.box(0.1, 5.2, 0.3, 1.2), { at: [0, 5.95, DEEP / 2 + 0.55], color: STONE }).add(G.box(0.08, 5.3, 0.26, 0.4), { at: [0, 7.15, DEEP / 2 + 1], color: STONE });
    for (let i = 0; i < 7; i++) s.add(G.rod(0.32, 0.5, 10), { at: [(i - 3) * 0.78, 6.55, DEEP / 2 + 1], scale: [0.34, 1, 0.34], color: STONE });
    ["#8a4fc0", "#ffc62a", "#ee6a34"].forEach((color, i) => s.add(G.cone(4), { at: [(i - 1) * 1.5, 5.5, DEEP / 2 + 1.2], rot: [180, 45, 0], scale: [1.2, 1.2, 0.1], color }));
  }
  const bloom = ["#ff4f9e", "#ff4f9e", "#ffd12e", "#ffffff"][kind]!, y0 = kind === 1 ? 7.3 : 7.75, z = DEEP / 2 + (kind === 1 ? 1 : 0.35);
  if (kind !== 1) s.add(G.box(0.08, 3.2, 0.5, 0.7), { at: [0, 7.35, z], color: WOOD });
  for (let i = 0; i < 26; i++) s.add(G.ball(6), { at: [((i * 0.618) % 1) * 3.6 - 1.8, y0 + ((i * 0.37) % 1) * 0.55, z + ((i * 0.71) % 1) * 0.5], rot: [i * 40, i * 70, 0], scale: [0.62, 0.3, 0.46], color: leaf(i) });
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.55, y = y0 + 0.4 + (i % 2) * 0.24;
    for (let k = 0; k < 5; k++) s.add(G.ball(6), { at: [x + Math.cos(k * 1.257) * 0.14, y + Math.sin(k * 1.257) * 0.14, z + 0.5], scale: [0.2, 0.2, 0.1], color: bloom });
    s.add(G.ball(6), { at: [x, y, z + 0.56], scale: 0.12, color: "#ffb01f" });
  }
  return crooked(s.geometry(), lean);
}
