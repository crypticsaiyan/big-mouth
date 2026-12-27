import { gzipSync } from "node:zlib";
import { mesh, simplify, type Mesh } from "./mesh.ts";
import type { Solid, V3 } from "./sdf.ts";

export type Rgb = [number, number, number];
/** Look of a point: p in joint space, n the surface direction. */
export type Look<T> = T | ((p: V3, n: V3) => T);
export interface Paint {
  /** Hex, or red/green/blue 0 to 1 as you would pick them on screen. */
  color: Look<string | Rgb>;
  /** 0 or 1. Metal reflects the sky, so give it bright colors: steel #8d8a84, gold #c79a4b. */
  metal?: Look<number>;
  /** 0 dull, 1 mirror. */
  gloss?: Look<number>;
  /** 0 to 1, gives off its own light. */
  glow?: Look<number>;
  /** Metal: how much rust eats in. Anything else: 0 skin or stone grain, 0.5 leather, 1 woven cloth. */
  wear?: Look<number>;
}
export interface PieceOptions {
  /** Grid size in units. Default 0.03. Use a third of the thinnest wall. */
  cell?: number;
  /** How far simplification may move the surface. Default is a quarter of a cell. */
  error?: number;
  reach?: number;
}
interface Part {
  joint: string;
  mesh: Mesh;
  /** color rgb + occlusion, then metal gloss glow wear */
  color: Uint8Array;
  fx: Uint8Array;
  /** Texture position, for painted or scanned parts. */
  uv?: Float32Array;
}

export const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
export const blend = (a: string | Rgb, b: string | Rgb, t: number): Rgb => {
  const x = typeof a === "string" ? hex(a) : a, y = typeof b === "string" ? hex(b) : b;
  const k = Math.min(1, Math.max(0, t));
  return [0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * k) as Rgb;
};
const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

/** A jointed body made of painted clay. `save` returns the file the game loads. */
export class Model {
  private joints: { name: string; parent: string | null; at: V3 }[] = [];
  private ready: Part[] = [];
  private jobs: { joint: string; solid: Solid; paint: Paint; o: PieceOptions }[] = [];

  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  /** Position is relative to the parent joint. Joints turn around their own origin. */
  joint(name: string, parent: string | null, at: V3): this {
    this.joints.push({ name, parent, at });
    return this;
  }

  /** The solid is placed in the joint's own space. */
  add(joint: string, solid: Solid, paint: Paint, o: PieceOptions = {}): this {
    this.jobs.push({ joint, solid, paint, o });
    return this;
  }

  /** A finished mesh with its own texture layout, such as a scan. */
  addMesh(joint: string, mesh: Mesh, uv: Float32Array): this {
    const n = mesh.pos.length / 3;
    this.ready.push({ joint, mesh, uv, color: new Uint8Array(n * 4).fill(255), fx: new Uint8Array(n * 4) });
    return this;
  }

  private world(joint: string): V3 {
    const p: V3 = [0, 0, 0];
    for (let j = this.joints.find((k) => k.name === joint); j; j = this.joints.find((k) => k.name === j!.parent)) j.at.forEach((v, i) => (p[i as 0]! += v));
    return p;
  }

  async save(log = true): Promise<Buffer> {
    const parts: Part[] = [...this.ready];
    for (const { joint, solid, paint, o } of this.jobs) {
      if (!this.joints.some((j) => j.name === joint)) throw new Error(`${this.name}: no joint ${joint}`);
      const cell = o.cell ?? 0.03;
      const m = await simplify(mesh(solid, cell, o.reach ?? 5), o.error ?? cell / 4);
      if (!m.index.length) throw new Error(`${this.name}: an empty piece on ${joint} (cell ${cell})`);
      const n = m.pos.length / 3;
      const color = new Uint8Array(n * 4), fx = new Uint8Array(n * 4);
      const get = <T,>(l: Look<T> | undefined, d: T, p: V3, w: V3): T => (typeof l === "function" ? (l as (p: V3, n: V3) => T)(p, w) : (l ?? d));
      for (let i = 0; i < n; i++) {
        const p = [...m.pos.subarray(i * 3, i * 3 + 3)] as V3, w = [...m.nor.subarray(i * 3, i * 3 + 3)] as V3;
        const c = get(paint.color, "#888888", p, w);
        (typeof c === "string" ? hex(c) : c).forEach((v, k) => (color[i * 4 + k] = byte(v)));
        color[i * 4 + 3] = 255;
        [get(paint.metal, 0, p, w), get(paint.gloss, 0.3, p, w), get(paint.glow, 0, p, w), get(paint.wear, 0, p, w)].forEach((v, k) => (fx[i * 4 + k] = byte(v)));
      }
      parts.push({ joint, mesh: m, color, fx });
    }
    this.shade(parts);
    return this.pack(parts, log);
  }

  /** Bakes soft contact shadow: how much of the sky each point can see, using a voxel copy of the whole body at rest. */
  private shade(parts: Part[]) {
    const V = 0.05, reach = 1.1;
    const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
    const place = parts.map((p) => this.world(p.joint));
    parts.forEach((p, k) => p.mesh.pos.forEach((v, i) => {
      const a = (i % 3) as 0, w = v + place[k]![a]!;
      lo[a] = Math.min(lo[a]!, w);
      hi[a] = Math.max(hi[a]!, w);
    }));
    const dim = lo.map((v, i) => Math.ceil((hi[i]! - v) / V) + 3) as V3;
    const solid = new Uint8Array(dim[0] * dim[1] * dim[2]);
    const cellOf = (x: number, y: number, z: number) => {
      const i = Math.floor((x - lo[0]) / V) + 1, j = Math.floor((y - lo[1]) / V) + 1, k = Math.floor((z - lo[2]) / V) + 1;
      return i < 0 || j < 0 || k < 0 || i >= dim[0] || j >= dim[1] || k >= dim[2] ? -1 : (i * dim[1] + j) * dim[2] + k;
    };
    parts.forEach((p, k) => {
      const { pos, index } = p.mesh, o = place[k]!;
      const g = (v: number, a: number) => pos[v * 3 + a]! + o[a]!;
      for (let t = 0; t < index.length; t += 3) {
        const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!];
        const len = Math.max(Math.hypot(g(a, 0) - g(b, 0), g(a, 1) - g(b, 1), g(a, 2) - g(b, 2)), Math.hypot(g(a, 0) - g(c, 0), g(a, 1) - g(c, 1), g(a, 2) - g(c, 2)), Math.hypot(g(c, 0) - g(b, 0), g(c, 1) - g(b, 1), g(c, 2) - g(b, 2)));
        const s = Math.ceil(len / (V * 0.7));
        for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) {
          const u = i / (s || 1), w = j / (s || 1), q = 1 - u - w;
          const id = cellOf(g(a, 0) * q + g(b, 0) * u + g(c, 0) * w, g(a, 1) * q + g(b, 1) * u + g(c, 1) * w, g(a, 2) * q + g(b, 2) * u + g(c, 2) * w);
          if (id >= 0) solid[id] = 1;
        }
      }
    });
    const rays: V3[] = Array.from({ length: 40 }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / 40, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
    parts.forEach((p, k) => {
      const { pos, nor } = p.mesh, o = place[k]!;
      for (let i = 0; i < pos.length; i += 3) {
        let sky = 0, all = 0;
        for (const [rx, ry, rz] of rays) {
          const d = rx * nor[i]! + ry * nor[i + 1]! + rz * nor[i + 2]!;
          if (d < 0.08) continue;
          // Light mostly comes from above.
          const w = d * (0.75 + 0.25 * ry);
          all += w;
          let open = 1;
          for (let s = V * 1.9; s < reach; s += V * 0.9) {
            const id = cellOf(pos[i]! + o[0] + nor[i]! * V + rx * s, pos[i + 1]! + o[1] + nor[i + 1]! * V + ry * s, pos[i + 2]! + o[2] + nor[i + 2]! * V + rz * s);
            if (id >= 0 && solid[id]) {
              open = s / reach;
              break;
            }
          }
          sky += w * open;
        }
        p.color[(i / 3) * 4 + 3] = byte(all ? sky / all : 1);
      }
    });
  }

  private pack(parts: Part[], log: boolean): Buffer {
    const chunks: Buffer[] = [];
    let size = 0;
    const push = (a: Uint8Array | Uint16Array | Uint32Array | Int8Array | Float32Array) => {
      const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
      const start = size;
      const pad = (4 - (b.length % 4)) % 4;
      chunks.push(b, Buffer.alloc(pad));
      size += b.length + pad;
      return start;
    };
    let tris = 0, verts = 0;
    // One mesh per joint: fewer draw calls.
    const meshes = this.joints.flatMap(({ name }) => {
      const mine = parts.filter((p) => p.joint === name);
      if (!mine.length) return [];
      const n = mine.reduce((s, p) => s + p.mesh.pos.length / 3, 0);
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const p of mine) p.mesh.pos.forEach((v, i) => {
        lo[i % 3] = Math.min(lo[i % 3]!, v);
        hi[i % 3] = Math.max(hi[i % 3]!, v);
      });
      const ext = lo.map((v, i) => Math.max(hi[i]! - v, 1e-6));
      const pos = new Uint16Array(n * 3), nor = new Int8Array(n * 3), color = new Uint8Array(n * 4), fx = new Uint8Array(n * 4);
      const uv = mine.some((p) => p.uv) ? new Float32Array(n * 2) : null;
      const index: number[] = [];
      let at = 0;
      for (const p of mine) {
        p.mesh.pos.forEach((v, i) => (pos[at * 3 + i] = Math.round(((v - lo[i % 3]!) / ext[i % 3]!) * 65535)));
        p.mesh.nor.forEach((v, i) => (nor[at * 3 + i] = Math.round(v * 127)));
        color.set(p.color, at * 4);
        fx.set(p.fx, at * 4);
        if (uv && p.uv) uv.set(p.uv, at * 2);
        for (const v of p.mesh.index) index.push(v + at);
        at += p.mesh.pos.length / 3;
      }
      tris += index.length / 3;
      verts += n;
      return [{ joint: name, verts: n, indices: index.length, lo, ext, pos: push(pos), nor: push(nor), color: push(color), fx: push(fx), uv: uv ? push(uv) : undefined, index: push(n > 65535 ? new Uint32Array(index) : new Uint16Array(index)) }];
    });
    const head = Buffer.from(JSON.stringify({ name: this.name, joints: this.joints, meshes }));
    const padded = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]);
    const len = Buffer.alloc(4);
    len.writeUInt32LE(padded.length);
    const file = gzipSync(Buffer.concat([len, padded, ...chunks]), { level: 9 });
    if (log) console.log(`${this.name}: ${meshes.length} meshes, ${tris} triangles, ${verts} points, ${(file.length / 1024).toFixed(0)} KB`);
    return file;
  }
}
