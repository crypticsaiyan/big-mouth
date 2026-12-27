import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";
import { DYES, TONES } from "../../../../../shared/outfit";
import { fold } from "./folds";
import { swatch } from "./swatches";
import type { Piece } from "../../../gfx/clay";

export type Point = [number, number, number];
type Ring = [y: number, halfWidth: number, depth: number, x?: number, z?: number, shade?: number, slope?: number];
type Knot = [...Point, radius: number];
type Surface = (x: number, y: number, z: number) => Point;
const power = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p);
const TAU = Math.PI * 2;
const loops = new Map<number, number[]>();

function section(n: number, p: number) {
  const key = n * 1000 + p;
  let ring = loops.get(key);
  if (!ring) {
    ring = [];
    for (let i = 0; i < n; i++) ring.push(power(Math.sin(i * TAU / n), p), power(Math.cos(i * TAU / n), p));
    loops.set(key, ring);
  }
  return ring;
}

// One area-weighted normal per vertex. Work in the packed buffers so the first
// outfit does not allocate a Vector3 or visit the attribute API per triangle.
function surface(xyz: number[], index: number[]) {
  const p = new Float32Array(xyz), normal = new Float32Array(p.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3;
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (let j = i; j < i + 3; j++) {
      const k = index[j]! * 3;
      normal[k]! += x;
      normal[k + 1]! += y;
      normal[k + 2]! += z;
    }
  }
  for (let i = 0; i < p.length; i += 3) {
    const x = normal[i]!, y = normal[i + 1]!, z = normal[i + 2]!;
    const scale = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    normal[i] = x * scale;
    normal[i + 1] = y * scale;
    normal[i + 2] = z * scale;
    p[i]! *= 0.001;
    p[i + 1]! *= 0.001;
    p[i + 2]! *= 0.001;
  }
  return { position: new BufferAttribute(p, 3), normal: new BufferAttribute(normal, 3) };
}

/** A single indexed mesh per bone. Shapes are modelled in mm. The palette keeps
 * swatches separate so the closet can recolor a cut without resculpting it. */
export class Cast {
  private xyz: number[] = [];
  private index: number[] = [];
  private fx: number[] = [];
  private shade: number[] = [];
  private colors: string[] = [];
  private start = 0;

  mark() { return this.xyz.length; }

  warp(from: number, f: Surface) {
    const p = this.xyz;
    for (let i = from; i < p.length; i += 3) [p[i], p[i + 1], p[i + 2]] = f(p[i]!, p[i + 1]!, p[i + 2]!);
  }

  mirror(from: number) {
    this.warp(from, (x, y, z) => [-x, y, z]);
    const ids = this.index;
    for (let i = ids.length - 3; i >= 0 && ids[i]! >= from / 3; i -= 3) [ids[i], ids[i + 1]] = [ids[i + 1]!, ids[i]!];
  }

  // Collapse the eye around its curved ink outline. Tuck the iris under the lid.
  closedEyes() {
    const lid = new Cast();
    let i = 0;
    lid.xyz = this.xyz.slice();
    lid.warp(0, (x, y, z) => {
      const u = Math.abs(x) - 108;
      return [x, 0.15 * y + 0.0023 * u * u - 4, this.colors[i++] === ink ? z + 27 : z - 7];
    });
    return lid;
  }

  blush() {
    for (let i = 0; i < this.colors.length; i++) {
      const x = Math.abs(this.xyz[3 * i]!), y = this.xyz[3 * i + 1]!, z = this.xyz[3 * i + 2]!;
      const tint = Math.exp(-(((x - 187) / 66) ** 2 + ((y - 176) / 45) ** 2));
      if (z > 0 && tint > 0.02) this.colors[i] = "skin" + Math.round(10 * tint);
    }
  }

  private begin() { this.start = this.xyz.length / 3; }

  // The swatch prefix marks metal (*), gloss (+), emission (!) or dye protection (=).
  private vertex(n: number, c: string, x: number, y: number, z: number, shade: number) {
    const i = this.xyz.length / 3;
    this.xyz.push(x, y, z);
    this.colors.push(c);
    this.shade.push(Math.round(shade * 255));
    this.fx.push(c.startsWith("*") ? 255 : 0, c.startsWith("+") ? 210 : 48, c.startsWith("!") ? 170 : 0, 0);
    if (i - this.start < n) return;
    const j = (i - this.start) % n ? i - 1 : i + n - 1;
    this.index.push(j - n, i - n, i, j - n, i, j);
  }

  private caps(n: number) {
    const a = this.start, b = this.xyz.length / 3 - n;
    for (let i = 1; i < n - 1; i++) this.index.push(a, a + i + 1, a + i, b, b + i, b + i + 1);
  }

  loft(c: string, rings: Ring[], n = 16, powerXZ = 0.78) {
    this.begin();
    const ring = section(n, powerXZ);
    for (const [y, w, d, x = 0, z = 0, shade = 0, slope = 0] of rings) {
      for (let i = 0; i < n; i++) {
        const u = ring[i * 2]!, v = ring[i * 2 + 1]!;
        this.vertex(n, c, x + w * u, y + slope * v, z + d * v, shade);
      }
    }
    this.caps(n);
  }

  // A woven grid has sharp color boundaries. Adjacent checks share positions
  // and skin weights so the pattern cannot disappear inside a moving skirt.
  weave(cols: number, rows: number, at: (i: number, j: number) => Point, color: (i: number, j: number) => string) {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const c = color(i, j), start = this.xyz.length / 3;
      this.begin();
      this.vertex(4, c, ...at(i, j), 0);
      this.vertex(4, c, ...at(i + 1, j), 0);
      this.vertex(4, c, ...at(i, j + 1), 0);
      this.vertex(4, c, ...at(i + 1, j + 1), 0);
      this.index.push(start, start + 1, start + 3, start, start + 3, start + 2);
    }
  }

  oval(c: string, x: number, y: number, z: number, w: number, h: number, d: number, p = 1, n = 12, rows = 6) {
    this.begin();
    const ring = section(n, p);
    for (let k = 0; k <= rows; k++) {
      const a = (k / rows - 0.5) * 3.12, u = power(Math.cos(a), p), v = power(Math.sin(a), p);
      for (let i = 0; i < n; i++) {
        this.vertex(n, c, x + w * u * ring[2 * i]!, y + h * v, z + d * u * ring[2 * i + 1]!, 0.16 * Math.max(0, -v));
      }
    }
    this.caps(n);
  }

  pad(c: string, x: number, y: number, z: number, w: number, h: number, d: number, p = 0.38) {
    this.oval(c, x, y, z, w, h, d, p, 10, 4);
  }

  /** Transport a cross section along a tapered tuft, finger or welt. */
  sweep(c: string, knots: Knot[], n = 8, flat = 1, guide: Point = [0, 0, 1]) {
    // Smooth the long, broad locks while keeping narrow seams crisp.
    if (n >= 12 && knots.length > 2) {
      const smooth: Knot[] = [];
      for (let i = 0; i < knots.length - 1; i++) {
        const a = knots[i]!, b = knots[i + 1]!, left = knots[i - 1] ?? a, right = knots[i + 2] ?? b;
        smooth.push(a, a.map((v, k) => (9 * (v + b[k]!) - left[k]! - right[k]!) / 16) as Knot);
      }
      knots = [...smooth, knots.at(-1)!];
    }
    this.begin();
    const ring = section(n, 1);
    const axis = new Vector3(...guide), side = new Vector3(), t = new Vector3();
    for (let k = 0; k < knots.length; k++) {
      const [x, y, z, r] = knots[k]!, a = knots[Math.max(0, k - 1)]!, b = knots[Math.min(knots.length - 1, k + 1)]!;
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      side.crossVectors(t, axis);
      if (side.lengthSq() < 0.001) side.crossVectors(t, axis.set(1, 0, 0));
      side.normalize();
      axis.crossVectors(side, t).normalize();
      for (let j = 0; j < n; j++) {
        const u = r * ring[j * 2]!, v = r * ring[j * 2 + 1]! * flat;
        this.vertex(n, c, x + side.x * u + axis.x * v, y + side.y * u + axis.y * v, z + side.z * u + axis.z * v, k ? 0.04 : 0.32);
      }
    }
    this.caps(n);
  }

  // A raised enamel star with its top point along +Y.
  star(c: string, x: number, y: number, z: number, r: number, d: number) {
    const m = this.mark();
    this.loft(c, [[-d * 1.2, 1, 1], [-d, r * 0.91, r * 0.91], [0, r, r], [d, r * 0.9, r * 0.9], [d * 1.2, 1, 1]], 10, 1);
    let i = 0;
    this.warp(m, (u, v, w) => {
      const k = i++ % 2 ? 0.52 : 1;
      return [x + u * k, y + w * k, z - v];
    });
  }

  /** `stiff` is for bodies that are not built like a player: no elbows and knees that bend. */
  finish(joint: string, open?: Cast, stiff = false) {
    const base = new BufferGeometry();
    const mesh = surface(this.xyz, this.index);
    base.setAttribute("position", mesh.position);
    base.setAttribute("normal", mesh.normal);
    base.setAttribute("aFx", new BufferAttribute(new Uint8Array(this.fx), 4, true));
    base.setAttribute("aShade", new BufferAttribute(new Uint8Array(this.shade), 1, true));
    base.setIndex(this.index);
    if (open) {
      const target = surface(open.xyz, this.index);
      base.morphAttributes.position = [target.position];
      base.morphAttributes.normal = [target.normal];
    }
    if (!stiff) fold(base, joint);
    base.computeBoundingSphere();
    const swatches = [...new Set(this.colors)], palette = new Map(swatches.map((c, i) => [c, i]));
    const ids = new Uint8Array(this.colors.length);
    for (let i = 0; i < ids.length; i++) ids[i] = palette.get(this.colors[i]!)!;
    return (dye: number, tone: number): Piece => {
      const hsl = { h: 0, s: 0, l: 0 };
      const colors = swatches.map(key => {
        const fixed = key.includes("="), name = key.replace(/^[!*+=]+/, "");
        if (name.startsWith("skin")) {
          const t = Number(name.slice(4)) / 10;
          return new Color(TONES[tone]).multiply(new Color(1 + 0.13 * t, 1 - 0.48 * t, 1 - 0.27 * t));
        }
        const color = new Color(name);
        if (!fixed && DYES[dye]) {
          color.getHSL(hsl);
          color.setHSL(hsl.h + DYES[dye]!, hsl.s, hsl.l);
        }
        return color;
      });
      const geometry = base.clone(), rgb = new Float32Array(ids.length * 3);
      for (let i = 0; i < ids.length; i++) colors[ids[i]!]!.toArray(rgb, 3 * i);
      geometry.setAttribute("color", new BufferAttribute(rgb, 3));
      return { joint, geometry };
    };
  }
}

export const ink = "=#19142e", milk = "=#fff9f2", orange = swatch("loudmouth", "top"), mango = "#ffba2b", ocean = "#21e1fb";
export const sides = ["L", "R"] as const;
export type Cut = ReturnType<Cast["finish"]>[];
