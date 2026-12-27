import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import type { Solid } from "./sdf.ts";

export interface Mesh {
  /** xyz per vertex */
  pos: Float32Array;
  nor: Float32Array;
  index: Uint32Array;
}

const B = 8;

/**
 * Turns a solid into triangles (surface nets). Only looks near the surface, so size the cell by the thinnest detail:
 * a plate 0.05 thick needs a cell of 0.02 or less. `reach` is half the search cube around the origin.
 */
export function mesh(solid: Solid, cell: number, reach = 8): Mesh {
  const blocks: [number, number, number][] = [];
  const N = Math.ceil(reach / (cell * B));
  const n = 2 ** Math.ceil(Math.log2(N * 2));
  const base = (-n / 2) * B;
  const walk = (i: number, j: number, k: number, size: number) => {
    const s = size * B * cell;
    const c = (v: number) => (base + v * B) * cell + s / 2;
    if (Math.abs(solid(c(i), c(j), c(k))) > s * 0.8661 * 1.25 + cell) return;
    if (size === 1) return void blocks.push([i, j, k]);
    const h = size / 2;
    for (let a = 0; a < 8; a++) walk(i + (a & 1) * h, j + ((a >> 1) & 1) * h, k + ((a >> 2) & 1) * h, h);
  };
  walk(0, 0, 0, n);

  const span = n * B + 2;
  const key = (x: number, y: number, z: number) => (x * span + y) * span + z;
  const verts = new Map<number, number>();
  const pos: number[] = [];
  const index: number[] = [];
  const S = B + 1;
  const grid = new Float32Array(S * S * S);
  const at = (a: number, b: number, c: number) => (a * S + b) * S + c;
  const edges: [number, number, number, number, boolean][] = [];
  for (const [bi, bj, bk] of blocks) {
    const ox = bi * B, oy = bj * B, oz = bk * B;
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) for (let c = 0; c < S; c++) grid[at(a, b, c)] = solid((base + ox + a) * cell, (base + oy + b) * cell, (base + oz + c) * cell);
    for (let a = 0; a < B; a++) for (let b = 0; b < B; b++) for (let c = 0; c < B; c++) {
      const v0 = grid[at(a, b, c)]!;
      const inside = v0 < 0;
      if (grid[at(a + 1, b, c)]! < 0 !== inside) edges.push([ox + a, oy + b, oz + c, 0, inside]);
      if (grid[at(a, b + 1, c)]! < 0 !== inside) edges.push([ox + a, oy + b, oz + c, 1, inside]);
      if (grid[at(a, b, c + 1)]! < 0 !== inside) edges.push([ox + a, oy + b, oz + c, 2, inside]);
      let sx = 0, sy = 0, sz = 0, count = 0;
      for (let e = 0; e < 12; e++) {
        const axis = e >> 2, u = e & 1, w = (e >> 1) & 1;
        const p = axis === 0 ? [0, u, w] : axis === 1 ? [u, 0, w] : [u, w, 0];
        const g0 = grid[at(a + p[0]!, b + p[1]!, c + p[2]!)]!;
        const g1 = grid[at(a + p[0]! + (axis === 0 ? 1 : 0), b + p[1]! + (axis === 1 ? 1 : 0), c + p[2]! + (axis === 2 ? 1 : 0))]!;
        if (g0 < 0 === g1 < 0) continue;
        const t = g0 / (g0 - g1);
        sx += p[0]! + (axis === 0 ? t : 0);
        sy += p[1]! + (axis === 1 ? t : 0);
        sz += p[2]! + (axis === 2 ? t : 0);
        count++;
      }
      if (!count) continue;
      verts.set(key(ox + a, oy + b, oz + c), pos.length / 3);
      pos.push((base + ox + a + sx / count) * cell, (base + oy + b + sy / count) * cell, (base + oz + c + sz / count) * cell);
    }
  }
  for (const [x, y, z, axis, inside] of edges) {
    const q = [0, 1, 2, 3].map((i) => {
      const u = i === 1 || i === 2 ? 0 : 1, w = i >= 2 ? 0 : 1;
      return verts.get(axis === 0 ? key(x, y - u, z - w) : axis === 1 ? key(x - w, y, z - u) : key(x - u, y - w, z));
    });
    if (q.some((v) => v === undefined)) continue;
    const [a, b, c, d] = q as number[];
    if (inside) index.push(a!, b!, c!, a!, c!, d!);
    else index.push(a!, c!, b!, a!, d!, c!);
  }
  const P = new Float32Array(pos);
  const nor = new Float32Array(P.length);
  const e = cell * 0.7;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i]!, y = P[i + 1]!, z = P[i + 2]!;
    let nx = solid(x + e, y, z) - solid(x - e, y, z), ny = solid(x, y + e, z) - solid(x, y - e, z), nz = solid(x, y, z + e) - solid(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1;
    nor[i] = nx /= l;
    nor[i + 1] = ny /= l;
    nor[i + 2] = nz /= l;
  }
  return { pos: P, nor, index: new Uint32Array(index) };
}

/** Fewer triangles, same look. `error` is how far the surface may move, in units. */
export async function simplify(m: Mesh, error: number, keep = 0): Promise<Mesh> {
  await MeshoptSimplifier.ready;
  let radius = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  m.pos.forEach((v, i) => {
    lo[i % 3] = Math.min(lo[i % 3]!, v);
    hi[i % 3] = Math.max(hi[i % 3]!, v);
  });
  radius = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!, 1e-6);
  const [index] = MeshoptSimplifier.simplifyWithAttributes(m.index, m.pos, 3, m.nor, 3, [0.35, 0.35, 0.35], null, Math.floor((m.index.length * keep) / 3) * 3, error / radius) as [Uint32Array, number];
  const map = new Map<number, number>();
  const pos: number[] = [], nor: number[] = [];
  const out = new Uint32Array(index.length);
  index.forEach((v, i) => {
    let k = map.get(v);
    if (k === undefined) {
      map.set(v, (k = pos.length / 3));
      pos.push(m.pos[v * 3]!, m.pos[v * 3 + 1]!, m.pos[v * 3 + 2]!);
      nor.push(m.nor[v * 3]!, m.nor[v * 3 + 1]!, m.nor[v * 3 + 2]!);
    }
    out[i] = k;
  });
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), index: out };
}
