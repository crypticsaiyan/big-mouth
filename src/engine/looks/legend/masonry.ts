import { BufferAttribute, ExtrudeGeometry, LatheGeometry, MeshStandardMaterial, Shape, Vector2, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { noise3 } from "../../gfx/sculpt";
import { picture } from "../../gfx/textures";

/** Texture repeats every 4.5 units. */
const TILE = 4.5;

export const masonry = (): MeshStandardMaterial => {
  const m = new MeshStandardMaterial({ map: picture("wall"), normalMap: picture("wall_n", true), roughness: 0.93, vertexColors: true });
  m.normalScale.set(1.6, 1.6);
  return m;
};

export interface ArcadeOptions {
  /** Distance of the inner face from the center. */
  radius: number;
  base: number;
  count: number;
  /** Half width and full height of each opening. */
  open: [half: number, height: number];
  depth: number;
  /** Height of the wall at the left and right of bay `i`, or null for a gap. */
  top(i: number): [number, number] | null;
}

/** Damp streaks and soot, darker toward the ground and in the openings. */
function age(g: BufferGeometry, base: number, tint = 1): BufferGeometry {
  const p = g.getAttribute("position");
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const streak = noise3(x * 0.9, y * 0.12, z * 0.9), blot = noise3(x * 0.25, y * 0.25, z * 0.25);
    const k = tint * (0.42 + 0.35 * streak + 0.4 * blot) * (0.55 + 0.45 * Math.min(1, (y - base + 0.4) / 3));
    c.set([k * 0.8, k * 0.79, k * 0.76], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(c, 3));
  return g;
}

/** A ring of arches around the arena, each bay with its own broken top. */
export function arcade(o: ArcadeOptions): BufferGeometry {
  const width = (Math.PI * 2 * o.radius) / o.count;
  const [half, high] = o.open;
  const spring = high - half;
  const bays: BufferGeometry[] = [];
  for (let i = 0; i < o.count; i++) {
    const top = o.top(i);
    if (!top) continue;
    const s = new Shape();
    const w = width / 2 + 0.01;
    s.moveTo(-w, 0);
    const [l, r] = top;
    if (Math.min(l, r) > high + 0.4) {
      s.lineTo(-half, 0);
      s.lineTo(-half, spring);
      s.absarc(0, spring, half, Math.PI, 0, true);
      s.lineTo(half, 0);
    }
    s.lineTo(w, 0);
    s.lineTo(w, r);
    const steps = 7;
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      const jag = Math.abs(l - r) > 0.05 ? (noise3(i * 7.3 + k * 1.9, k, 2) - 0.5) * 1.1 : 0;
      s.lineTo(w - t * w * 2, r + (l - r) * t + jag);
    }
    s.lineTo(-w, l);
    const g = new ExtrudeGeometry(s, { depth: o.depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 12 }).translate(0, 0, -o.depth);
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), uv = g.getAttribute("uv");
    const a0 = (i / o.count) * Math.PI * 2;
    for (let v = 0; v < p.count; v++) {
      const a = a0 - p.getX(v) / o.radius;
      const rad = o.radius - p.getZ(v);
      const sin = Math.sin(a), cos = Math.cos(a);
      const nx = n.getX(v), nz = n.getZ(v);
      uv.setXY(v, (uv.getX(v) + i * width) / TILE, uv.getY(v) / TILE);
      p.setXYZ(v, sin * rad, p.getY(v) + o.base, cos * rad);
      n.setXYZ(v, -cos * nx - sin * nz, n.getY(v), sin * nx - cos * nz);
    }
    bays.push(g);
  }
  return age(mergeGeometries(bays), o.base);
}

/** Steps, ledges and walls spun around the center, from [radius, height] points. */
export function terrace(points: [number, number][], seg = 96, tint = 1): BufferGeometry {
  // Every edge gets its own points, so corners stay crisp.
  const parts = points.slice(1).map(([r1, y1], i) => {
    const [r0, y0] = points[i]!;
    const g = new LatheGeometry([new Vector2(r1, y1), new Vector2(r0, y0)], seg);
    const uv = g.getAttribute("uv");
    const along = (Math.PI * 2 * Math.max(r0, r1)) / TILE;
    const len = Math.hypot(r1 - r0, y1 - y0) / TILE;
    for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getX(v) * Math.round(along), (r0 + y0) / TILE + uv.getY(v) * len);
    return g;
  });
  return age(mergeGeometries(parts), points[0]![1] - 1.5, tint);
}
