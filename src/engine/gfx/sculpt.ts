import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, Euler, ExtrudeGeometry,
  Group, IcosahedronGeometry, LatheGeometry, Matrix3, Matrix4, Mesh, Quaternion, Shape as Shape2, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { matter, type Matter } from "./matter";

export type V3 = [number, number, number];
export type Paint = string | ((p: Vector3, n: Vector3, out: Color) => void);

export interface PieceOptions {
  at?: V3;
  /** Degrees */
  rot?: V3;
  scale?: V3 | number;
  color: Paint;
  metal?: number;
  gloss?: number;
  glow?: number;
  /** Metal: rust. Anything else: 0 grain, 0.5 leather, 1 cloth. */
  wear?: number;
}

const tmpColor = new Color();
const vA = new Vector3(), vB = new Vector3(), vN = new Vector3();
const normalWay = new Matrix3();
const DEG = Math.PI / 180;

export const matrixOf = (at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 | number = 1) => {
  const s = typeof scale === "number" ? new Vector3(scale, scale, scale) : new Vector3(...scale);
  return new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG)), s);
};

/** What `add` reads from a source shape: every corner once, and the triangles between them. */
interface Lean {
  p: ArrayLike<number>;
  n: ArrayLike<number>;
  uv: ArrayLike<number> | null;
  /** Null when the corners simply follow each other. */
  index: ArrayLike<number> | null;
}
const leans = new WeakMap<BufferGeometry, Lean>();
/** Shapes everybody shares and nobody changes. */
const shelved = new WeakSet<BufferGeometry>();

/** Some shapes from three.js repeat every corner up to six times. Here equal ones become one, so the graphics card has a fraction to do. */
function welded(p: ArrayLike<number>, n: ArrayLike<number>): Lean {
  const seen = new Map<string, number>(), index = new Uint32Array(p.length / 3), P: number[] = [], N: number[] = [];
  for (let i = 0; i < index.length; i++) {
    const k = i * 3, key = `${Math.round(p[k]! * 1e5)},${Math.round(p[k + 1]! * 1e5)},${Math.round(p[k + 2]! * 1e5)},${Math.round(n[k]! * 500)},${Math.round(n[k + 1]! * 500)},${Math.round(n[k + 2]! * 500)}`;
    let at = seen.get(key);
    if (at === undefined) {
      seen.set(key, (at = P.length / 3));
      P.push(p[k]!, p[k + 1]!, p[k + 2]!);
      N.push(n[k]!, n[k + 1]!, n[k + 2]!);
    }
    index[i] = at;
  }
  return { p: P, n: N, uv: null, index };
}

/** Keep just the corners and triangles that a solid piece needs. */
export function solidShape(g: BufferGeometry): BufferGeometry {
  const { p, n, index } = lean(g);
  const shape = new BufferGeometry();
  shape.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
  shape.setAttribute("normal", new BufferAttribute(new Float32Array(n), 3));
  if (index) shape.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return shape;
}

function lean(g: BufferGeometry): Lean {
  const old = leans.get(g);
  if (old) return old;
  const p = g.getAttribute("position").array, n = g.getAttribute("normal").array;
  // Pieces cut from a painting bring their place on the texture sheet along.
  if (g.index || g.userData.painted) return { p, n, uv: g.userData.painted ? g.getAttribute("uv").array : null, index: g.index?.array ?? null };
  const made = welded(p, n);
  // Only shapes from the shared shelf stay as they are.
  if (shelved.has(g)) leans.set(g, made);
  return made;
}

/** The room inside a block, as seen from the block: half its size, a little less than the block because of its round corners. */
interface Solid {
  half: V3;
  back: ArrayLike<number>;
}
const solids = new WeakMap<BufferGeometry, V3>();
const block = (g: BufferGeometry, r: number, size: V3): BufferGeometry => {
  solids.set(g, size.map((v) => v / 2 - r * 0.7 - 1e-4) as V3);
  return g;
};
type Reach = [number, number, number, number, number, number];
const reach = (pos: ArrayLike<number>): Reach => {
  const out: Reach = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    const k = i % 3;
    if (pos[i]! < out[k]!) out[k] = pos[i]!;
    if (pos[i]! > out[k + 3]!) out[k + 3] = pos[i]!;
  }
  return out;
};
const meets = (a: Reach, b: Reach) => a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];

/** Collects painted pieces and bakes them into one mesh: one draw call however many pieces. */
export class Sculpt {
  private bits: { pos: Float32Array; nor: Float32Array; rgb: Float32Array; fx: [number, number, number, number]; sheet: ArrayLike<number> | null; index: Uint32Array; solid?: Solid }[] = [];
  private corners = 0;

  add(source: BufferGeometry, o: PieceOptions, parent?: Matrix4): this {
    const { p, n, uv, index: tri } = lean(source), m = matrixOf(o.at, o.rot, o.scale);
    if (parent) m.premultiply(parent);
    const e = m.elements, k = normalWay.getNormalMatrix(m).elements, flip = m.determinant() < 0, size = p.length, count = size / 3;
    const pos = new Float32Array(size), nor = new Float32Array(size), rgb = new Float32Array(size), paint = typeof o.color === "function" ? o.color : null;
    if (!paint) tmpColor.set(o.color as string);
    for (let i = 0; i < size; i += 3) {
      const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!, a = n[i]!, b = n[i + 1]!, c = n[i + 2]!;
      pos[i] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
      pos[i + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
      pos[i + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      const u = k[0]! * a + k[3]! * b + k[6]! * c, v = k[1]! * a + k[4]! * b + k[7]! * c, w = k[2]! * a + k[5]! * b + k[8]! * c, long = Math.sqrt(u * u + v * v + w * w) || 1;
      nor[i] = u / long;
      nor[i + 1] = v / long;
      nor[i + 2] = w / long;
      if (paint) paint(vA.set(pos[i]!, pos[i + 1]!, pos[i + 2]!), vN.set(nor[i]!, nor[i + 1]!, nor[i + 2]!), tmpColor);
      rgb[i] = tmpColor.r;
      rgb[i + 1] = tmpColor.g;
      rgb[i + 2] = tmpColor.b;
    }
    const index = new Uint32Array(tri ? tri.length : count);
    for (let t = 0; t < index.length; t += 3) {
      const [b, c] = flip ? [t + 2, t + 1] : [t + 1, t + 2];
      index[t] = tri ? tri[t]! : t;
      index[t + 1] = tri ? tri[b]! : b;
      index[t + 2] = tri ? tri[c]! : c;
    }
    this.bits.push({ pos, nor, rgb, fx: [o.metal ?? 0, o.gloss ?? 0, o.glow ?? 0, o.wear ?? 0], sheet: uv, index, solid: solids.has(source) ? { half: solids.get(source)!, back: m.clone().invert().elements } : undefined });
    this.corners += count;
    return this;
  }

  /** Keep the same painted pieces for the finished weapon and its parts. */
  append(part: Sculpt): void {
    this.bits.push(...part.bits);
    this.corners += part.corners;
  }

  get empty() {
    return this.corners === 0;
  }

  /** Leaves out every triangle that lies inside one of the other blocks: studs under the next brick, backs of windows in a wall. Nobody can ever see them. */
  bury(): this {
    const walls = this.bits.flatMap((b, i) => (b.solid ? [{ ...b.solid, i }] : []));
    for (const [i, bit] of this.bits.entries()) {
      const { pos, index } = bit, hidden = new Uint8Array(index.length / 3), box = reach(pos);
      for (const w of walls) {
        if (w.i === i || !meets(box, reach(this.bits[w.i]!.pos))) continue;
        const inside = new Uint8Array(pos.length / 3);
        for (let c = 0; c < inside.length; c++) {
          const x = pos[c * 3]!, y = pos[c * 3 + 1]!, z = pos[c * 3 + 2]!;
          let all = 1;
          for (let k = 0; k < 3 && all; k++) if (Math.abs(w.back[k]! * x + w.back[4 + k]! * y + w.back[8 + k]! * z + w.back[12 + k]!) > w.half[k]!) all = 0;
          inside[c] = all;
        }
        for (let t = 0; t < hidden.length; t++) if (inside[index[t * 3]!] && inside[index[t * 3 + 1]!] && inside[index[t * 3 + 2]!]) hidden[t] = 1;
      }
      if (!hidden.includes(1)) continue;
      // Only the corners that are still needed move on.
      const place = new Int32Array(pos.length / 3).fill(-1), used: number[] = [], keep: number[] = [];
      index.forEach((c, k) => {
        if (hidden[Math.floor(k / 3)]) return;
        if (place[c]! < 0) place[c] = used.push(c) - 1;
        keep.push(place[c]!);
      });
      const pack = (from: ArrayLike<number>, size: number) => Float32Array.from({ length: used.length * size }, (_, k) => from[used[Math.floor(k / size)]! * size + (k % size)]!);
      this.corners += used.length - pos.length / 3;
      Object.assign(bit, { pos: pack(pos, 3), nor: pack(bit.nor, 3), rgb: pack(bit.rgb, 3), sheet: bit.sheet && pack(bit.sheet, 2), index: Uint32Array.from(keep) });
    }
    return this;
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry(), n = this.corners, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), rgb = new Float32Array(n * 3), fx = new Float32Array(n * 4);
    const sheet = this.bits.some((b) => b.sheet) ? new Float32Array(n * 2) : null, long = this.bits.reduce((a, b) => a + b.index.length, 0), index = n > 65535 ? new Uint32Array(long) : new Uint16Array(long);
    let at = 0, to = 0;
    for (const b of this.bits) {
      pos.set(b.pos, at * 3);
      nor.set(b.nor, at * 3);
      rgb.set(b.rgb, at * 3);
      if (b.sheet) sheet!.set(b.sheet, at * 2);
      const count = b.pos.length / 3;
      for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) fx[(at + i) * 4 + k] = b.fx[k]!;
      for (let i = 0; i < b.index.length; i++) index[to++] = b.index[i]! + at;
      at += count;
    }
    const set = (name: string, a: Float32Array | Uint8Array, size: number) => g.setAttribute(name, new BufferAttribute(a, size));
    set("position", pos, 3);
    set("normal", nor, 3);
    set("color", rgb, 3);
    set("aFx", fx, 4);
    // Without this the shader reads zero, which means: no painting.
    if (sheet) set("aSheet", sheet, 2);
    set("aShade", new Uint8Array(n), 1);
    g.setIndex(new BufferAttribute(index, 1));
    g.computeBoundingSphere();
    return g;
  }

  build(material: Matter, shadow = true): Group {
    const group = new Group();
    const mesh = new Mesh(this.geometry(), material);
    mesh.castShadow = mesh.receiveShadow = shadow;
    group.add(mesh);
    return group;
  }
}

export const sharedMatter = matter();

/* ---------- Geometry vocabulary ---------- */

const cache = new Map<string, BufferGeometry>();
const once = (key: string, make: () => BufferGeometry) => {
  let g = cache.get(key);
  if (!g) {
    cache.set(key, (g = make()));
    shelved.add(g);
  }
  return g;
};

export const G = {
  ball: (seg = 20) => once(`ball${seg}`, () => new SphereGeometry(0.5, seg, Math.round(seg * 0.7))),
  gem: (d = 0) => once(`gem${d}`, () => new IcosahedronGeometry(0.5, d)),
  box: (r = 0.12, x = 1, y = 1, z = 1) => once(`box${r},${x},${y},${z}`, () => block(new RoundedBoxGeometry(x, y, z, 3, r), r, [x, y, z])),
  rod: (top = 0.5, bottom = 0.5, seg = 18) => once(`rod${top},${bottom},${seg}`, () => new CylinderGeometry(top, bottom, 1, seg, 1)),
  cone: (seg = 18) => once(`cone${seg}`, () => new ConeGeometry(0.5, 1, seg, 1)),
  pill: () => once("pill", () => new CapsuleGeometry(0.5, 1, 8, 16).scale(1, 0.5, 1)),
  capsule: (r: number, len: number) => once(`cap${r},${len}`, () => new CapsuleGeometry(r, len, 8, 16)),
  ring: (tube = 0.14) => once(`ring${tube}`, () => new TorusGeometry(0.5 - tube, tube, 10, 26)),
  arc: (tube: number, angle: number) => once(`arc${tube},${angle}`, () => new TorusGeometry(0.5 - tube, tube, 10, 26, angle)),
  dome: () => once("dome", () => lathe([[0.5, 0], [0.485, 0.13], [0.43, 0.26], [0.33, 0.38], [0.18, 0.47], [0.001, 0.5]], 22, true)),
};

/** A block for things that stand far away: every edge is one slope. The light still runs smoothly around it, with 44 triangles instead of 588. */
export const bevel = (r: number, x: number, y: number, z: number): BufferGeometry => once(`bevel${r},${x},${y},${z}`, () => {
  const half = [x / 2, y / 2, z / 2], pos: number[] = [], nor: number[] = [], idx: number[] = [];
  /** The corner on side `axis` of the block, named by its three signs. */
  const corner = (axis: number, s: readonly number[]) => axis * 8 + (s[0]! > 0 ? 1 : 0) + (s[1]! > 0 ? 2 : 0) + (s[2]! > 0 ? 4 : 0);
  for (let axis = 0; axis < 3; axis++) for (let c = 0; c < 8; c++) for (let k = 0; k < 3; k++) {
    const s = (c >> k) & 1 ? 1 : -1;
    pos.push(s * (half[k]! - (k === axis ? 0 : r)));
    nor.push(k === axis ? s : 0);
  }
  const at = (i: number) => new Vector3(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
  // The block is round enough for this: a triangle faces outward when it looks away from the middle.
  const tri = (a: number, b: number, c: number) => {
    const A = at(a), way = at(b).sub(A).cross(at(c).sub(A));
    if (way.dot(A.add(at(b)).add(at(c))) > 0) idx.push(a, b, c);
    else idx.push(a, c, b);
  };
  const quad = (a: number, b: number, c: number, d: number) => {
    tri(a, b, c);
    tri(b, d, c);
  };
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    const spot = (u: number, v: number) => { const c = [0, 0, 0]; c[axis] = s; c[(axis + 1) % 3] = u; c[(axis + 2) % 3] = v; return c; };
    quad(corner(axis, spot(-1, -1)), corner(axis, spot(1, -1)), corner(axis, spot(-1, 1)), corner(axis, spot(1, 1)));
    for (const v of r ? [-1, 1] : []) quad(corner(axis, spot(-1, v)), corner(axis, spot(1, v)), corner((axis + 2) % 3, spot(-1, v)), corner((axis + 2) % 3, spot(1, v)));
  }
  if (r) for (let c = 0; c < 8; c++) tri(c, 8 + c, 16 + c);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return block(g, r, [x, y, z]);
});

/** A round stud without the bottom, which nobody can see. */
export const stud = (seg: number): BufferGeometry => once(`stud${seg}`, () => {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), k = i * 3, next = ((i + 1) % seg) * 3;
    pos.push(x * 0.5, -0.5, z * 0.5, x * 0.47, 0.5, z * 0.47, x * 0.47, 0.5, z * 0.47);
    nor.push(x, 0, z, x, 0, z, 0, 1, 0);
    idx.push(k, next, k + 1, next, next + 1, k + 1);
    if (i > 1) idx.push(2, k - 1, k + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
});

/** Leaves out every triangle that looks away from all of these eyes, and packs the rest small. For scenery that is only ever seen from one side. */
export function trim(g: BufferGeometry, eyes: readonly Vector3[]): BufferGeometry {
  const pos = g.getAttribute("position").array, from = g.index!.array, keep: number[] = [], place = new Int32Array(pos.length / 3).fill(-1), used: number[] = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (let t = 0; t < from.length; t += 3) {
    a.fromArray(pos, from[t]! * 3);
    b.fromArray(pos, from[t + 1]! * 3).sub(a);
    c.fromArray(pos, from[t + 2]! * 3).sub(a);
    const way = b.cross(c), wall = way.dot(a);
    // The eyes are the corners of the room the camera lives in. If none is in front of a wall, no point between them is.
    if (!eyes.some((e) => way.dot(e) > wall)) continue;
    for (let k = 0; k < 3; k++) {
      const i = from[t + k]!;
      if (place[i]! < 0) place[i] = used.push(i) - 1;
      keep.push(place[i]!);
    }
  }
  const n = used.length, out = new BufferGeometry(), copy = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(name: string, to: T, size: number, wide: number, scale: number) => {
    const src = g.getAttribute(name).array;
    used.forEach((i, at) => { for (let k = 0; k < size; k++) to[at * wide + k] = scale === 1 ? src[i * size + k]! : Math.round(src[i * size + k]! * scale); });
    out.setAttribute(name, new BufferAttribute(to, wide, scale !== 1));
  };
  copy("position", new Float32Array(n * 3), 3, 3, 1);
  copy("normal", new Int8Array(n * 4), 3, 4, 127);
  // The fourth number is how solid the color is. Whole groups of four are what every graphics chip reads fastest.
  copy("color", new Uint16Array(n * 4).fill(65535), 3, 4, 65535);
  copy("aFx", new Uint8Array(n * 4), 4, 4, 255);
  out.setIndex(new BufferAttribute(n > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1));
  out.computeBoundingSphere();
  return out;
}

/** Cuts scenery that surrounds the ring into slices like a cake, so that only those in the picture are drawn. */
export function slices(g: BufferGeometry, count: number): BufferGeometry[] {
  const pos = g.getAttribute("position").array, from = g.index!.array, lists = Array.from({ length: count }, (): number[] => []);
  for (let t = 0; t < from.length; t += 3) {
    const [a, b, c] = [from[t]! * 3, from[t + 1]! * 3, from[t + 2]! * 3];
    const way = Math.atan2(pos[a]! + pos[b]! + pos[c]!, pos[a + 2]! + pos[b + 2]! + pos[c + 2]!) / (Math.PI * 2) + 1;
    lists[Math.floor(way * count) % count]!.push(from[t]!, from[t + 1]!, from[t + 2]!);
  }
  return lists.filter((l) => l.length).map((list) => {
    const used = [...new Set(list)], place = new Map(used.map((i, at) => [i, at])), out = new BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const { array, itemSize, normalized } = a as BufferAttribute, to = new (array.constructor as Float32ArrayConstructor)(used.length * itemSize);
      used.forEach((i, at) => { for (let k = 0; k < itemSize; k++) to[at * itemSize + k] = array[i * itemSize + k]!; });
      out.setAttribute(name, new BufferAttribute(to, itemSize, normalized));
    }
    const index = list.map((i) => place.get(i)!);
    out.setIndex(new BufferAttribute(used.length > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
    out.computeBoundingSphere();
    return out;
  });
}

/** Lathe from [radius, height] points. `cap` closes the bottom. */
export function lathe(points: [number, number][], seg = 22, cap = false): BufferGeometry {
  const pts = points.map(([r, y]) => new Vector2(Math.max(r, 0.0005), y));
  if (cap) pts.unshift(new Vector2(0.0005, points[0]![1]));
  return new LatheGeometry(pts, seg);
}

/** Flat silhouette from 2D points, pushed out to `depth` with a soft edge. */
export function cutout(draw: (s: Shape2) => void, depth = 0.25, bevel = 0.05): BufferGeometry {
  const shape = new Shape2();
  draw(shape);
  const g = new ExtrudeGeometry(shape, { depth: Math.max(depth - bevel * 2, 0.001), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}

export const poly = (pts: [number, number][], depth?: number, bevel?: number) =>
  cutout((s) => {
    s.moveTo(...pts[0]!);
    for (const p of pts.slice(1)) s.lineTo(...p);
    s.closePath();
  }, depth, bevel);

/** A tube through points whose thickness can change along the way: horns, tentacles, mustaches, noodles. */
export function noodle(points: V3[], radius: number | ((t: number) => number), seg = 26, sides = 10, closed = false): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed);
  const frames = curve.computeFrenetFrames(seg, closed);
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const rAt = typeof radius === "number" ? () => radius : radius;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const c = curve.getPointAt(t);
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    const r = Math.max(rAt(t), 0.001);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      vB.copy(N).multiplyScalar(-Math.cos(a)).addScaledVector(B, Math.sin(a)).normalize();
      pos.push(c.x + vB.x * r, c.y + vB.y * r, c.z + vB.z * r);
      nor.push(vB.x, vB.y, vB.z);
      if (i < seg && j < sides) {
        const a0 = i * (sides + 1) + j;
        const b0 = a0 + sides + 1;
        idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
      }
    }
  }
  if (!closed) {
    for (const end of [0, seg]) {
      const c = curve.getPointAt(end / seg);
      const T = frames.tangents[end]!.clone().multiplyScalar(end ? 1 : -1);
      const center = pos.length / 3;
      pos.push(c.x, c.y, c.z);
      nor.push(T.x, T.y, T.z);
      for (let j = 0; j < sides; j++) {
        const a0 = end * (sides + 1) + j;
        if (end) idx.push(a0, center, a0 + 1);
        else idx.push(a0, a0 + 1, center);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
}

/** Cheap value noise for rust, grime and stains. */
export function noise3(x: number, y: number, z: number): number {
  const h = (i: number, j: number, k: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(mix(h(xi, yi, zi), h(xi + 1, yi, zi), u), mix(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    mix(mix(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), mix(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
