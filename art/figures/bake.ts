/**
 * Turns solids into the files the game loads. Every piece gets a worker: mesh it, pull the points onto the true surface,
 * thin it out, then ask the solids around it how much sky each point can see.
 */
import { writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { gzipSync } from "node:zlib";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import { mesh } from "../kit/mesh.ts";
import type { Solid, V3 } from "../kit/sdf.ts";
import { champion } from "./champion.ts";
import type { Made } from "./made.ts";

/** node art/figures/bake.ts [name]: writes public/looks/blocks/<name>.clay. LIST=1 tells where the triangles went. */
const SETS = { "champion-figure": champion } satisfies Record<string, () => Made>;
type SetName = keyof typeof SETS;

interface Skin { pos: Float32Array; nor: Float32Array; index: Uint32Array; color: Uint8Array; fx: Uint8Array }
const rest = (JOINTS: Made["joints"], name: string): V3 => {
  const out: V3 = [0, 0, 0];
  for (let j = JOINTS.find((k) => k[0] === name); j; j = JOINTS.find((k) => k[0] === j![1])) j[2].forEach((v, i) => (out[i as 0]! += v));
  return out;
};
const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

const RAYS: V3[] = Array.from({ length: 48 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 48, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

async function sculpt(set: Made, i: number): Promise<Skin> {
  const p = set.pieces[i]!, tris = p.tris, cell = p.cell ?? 0.006;
  // The mesher looks around the origin, so the piece comes to it.
  const c = p.middle, own: Solid = (x, y, z) => p.solid(x + c[0], y + c[1], z + c[2]);
  const raw = mesh(own, cell, p.reach);
  const { pos } = raw;
  if (!raw.index.length) throw new Error(`empty piece ${i} ${p.name}`);
  const e = cell * 0.35;
  const slope = (x: number, y: number, z: number): V3 => {
    const n: V3 = [own(x + e, y, z) - own(x - e, y, z), own(x, y + e, z) - own(x, y - e, z), own(x, y, z + e) - own(x, y, z - e)], l = Math.hypot(...n) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  };
  for (let v = 0; v < pos.length; v += 3) for (let k = 0; k < 2; k++) {
    const x = pos[v]!, y = pos[v + 1]!, z = pos[v + 2]!, d = Math.max(-cell / 2, Math.min(cell / 2, own(x, y, z))), n = slope(x, y, z);
    pos[v] = x - n[0] * d * 0.8;
    pos[v + 1] = y - n[1] * d * 0.8;
    pos[v + 2] = z - n[2] * d * 0.8;
  }
  await MeshoptSimplifier.ready;
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  pos.forEach((v, k) => {
    lo[k % 3] = Math.min(lo[k % 3]!, v);
    hi[k % 3] = Math.max(hi[k % 3]!, v);
  });
  const size = Math.max(...hi.map((v, k) => v - lo[k]!));
  const nor = new Float32Array(pos.length);
  for (let v = 0; v < pos.length; v += 3) nor.set(slope(pos[v]!, pos[v + 1]!, pos[v + 2]!), v);
  const w = p.bend ?? 0.25;
  // Nobody ever sees what lies inside another piece that moves with this one.
  const others = set.pieces.filter((o) => o !== p && o.joint === p.joint), buried = new Map<number, boolean>();
  const deep = (x: number, y: number, z: number) => others.some((o) => Math.max(Math.abs(x - o.middle[0]), Math.abs(y - o.middle[1]), Math.abs(z - o.middle[2])) < o.reach && o.solid(x, y, z) < -0.0025);
  const inside = (v: number) => {
    let b = buried.get(v);
    if (b === undefined) buried.set(v, (b = deep(pos[v * 3]! + c[0], pos[v * 3 + 1]! + c[1], pos[v * 3 + 2]! + c[2])));
    return b;
  };
  /** A wide triangle may have its corners in three neighbors and still show its middle. */
  const middle = (i: number, j: number, k: number) => [[2, 2, 2], [3, 3, 0], [0, 3, 3], [3, 0, 3], [4, 1, 1], [1, 4, 1], [1, 1, 4]].every(([a, b, d]) => deep(...([0, 1, 2].map((q) => (pos[i * 3 + q]! * a! + pos[j * 3 + q]! * b! + pos[k * 3 + q]! * d!) / 6 + c[q]!) as V3)));
  // Thinned to what the eye forgives first, then without the buried part to the budget.
  const seen = (list: Uint32Array) => {
    const out_: number[] = [];
    for (let k = 0; k < list.length; k += 3) if (!(inside(list[k]!) && inside(list[k + 1]!) && inside(list[k + 2]!) && middle(list[k]!, list[k + 1]!, list[k + 2]!))) out_.push(list[k]!, list[k + 1]!, list[k + 2]!);
    return new Uint32Array(out_) as Uint32Array;
  };
  const thinner = (list: Uint32Array, count: number, error: number) => MeshoptSimplifier.simplifyWithAttributes(list, pos, 3, nor, 3, [w, w, w], null, count, error / size)[0];
  let kept: Uint32Array = seen(thinner(raw.index, 0, (p.error ?? 0.0009) * 0.5));
  if (tris && kept.length > tris * 3) kept = thinner(kept, tris * 3, 0.006);
  const map = new Map<number, number>(), index = new Uint32Array(kept.length);
  kept.forEach((v, k) => {
    if (!map.has(v)) map.set(v, map.size);
    index[k] = map.get(v)!;
  });
  const n = map.size, out: Skin = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), index, color: new Uint8Array(n * 4), fx: new Uint8Array(n * 4) };
  const joint = rest(set.joints, p.joint), S = set.scale;
  const look = (at: V3) => set.around(at[0], at[1], at[2]);
  for (const [from, to] of map) {
    const at: V3 = [pos[from * 3]! + c[0], pos[from * 3 + 1]! + c[1], pos[from * 3 + 2]! + c[2]], N: V3 = [nor[from * 3]!, nor[from * 3 + 1]!, nor[from * 3 + 2]!];
    out.pos.set([(at[0] - joint[0]) * S, (at[1] - joint[1]) * S, (at[2] - joint[2]) * S], to * 3);
    out.nor.set(N, to * 3);
    const get = <T,>(v: T | ((p: V3, n: V3) => T)): T => (typeof v === "function" ? (v as (p: V3, n: V3) => T)(at, N) : v);
    let sky = 0, all = 0;
    const reach = 0.16, start = 0.004;
    for (const r of RAYS) {
      const f = r[0] * N[0] + r[1] * N[1] + r[2] * N[2];
      if (f < 0.1) continue;
      const weight = f * (0.8 + 0.2 * r[1]);
      let open = 1;
      for (let s = 0.008; s < reach; s *= 1.6) {
        const d = look([at[0] + N[0] * start + r[0] * s, at[1] + N[1] * start + r[1] * s, at[2] + N[2] * start + r[2] * s]);
        open = Math.min(open, Math.max(0, (d + s * 0.12) / (s * 0.45)) + (s / reach) ** 2 * 0.9);
        if (open <= 0) break;
      }
      all += weight;
      sky += weight * Math.max(0, Math.min(1, open));
    }
    const [r, g, b] = get(p.color);
    out.color.set([byte(r), byte(g), byte(b), Math.min(255, Math.round((sky / all) ** 1.1 * 42) * 6)], to * 4);
    out.fx.set([byte(get(p.metal ?? 0)), byte(get(p.gloss ?? 0.4)), byte(get(p.glow ?? 0)), 0], to * 4);
  }
  return out;
}

function pack(name: string, set: Made, skins: Skin[]): void {
  const chunks: Buffer[] = [];
  let size = 0, tris = 0, points = 0;
  const push = (a: Uint8Array | Uint16Array | Int8Array) => {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = size, pad = (4 - (b.length % 4)) % 4;
    chunks.push(b, Buffer.alloc(pad));
    size += b.length + pad;
    return at;
  };
  const meshes = [...new Set(set.pieces.map((p) => p.joint))].map((joint) => {
    const mine = skins.filter((_, i) => set.pieces[i]!.joint === joint), n = mine.reduce((s, m) => s + m.pos.length / 3, 0);
    if (n > 65535) throw new Error(`${joint} has too many points`);
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const m of mine) m.pos.forEach((v, i) => {
      lo[i % 3] = Math.min(lo[i % 3]!, v);
      hi[i % 3] = Math.max(hi[i % 3]!, v);
    });
    const ext = lo.map((v, i) => hi[i]! - v), pos = new Uint16Array(n * 3), nor = new Int8Array(n * 3), color = new Uint8Array(n * 4), fx = new Uint8Array(n * 4), index: number[] = [];
    let at = 0;
    for (const m of mine) {
      m.pos.forEach((v, i) => (pos[at * 3 + i] = Math.round(((v - lo[i % 3]!) / ext[i % 3]!) * 16383) * 4));
      m.nor.forEach((v, i) => (nor[at * 3 + i] = Math.round(v * 127)));
      color.set(m.color, at * 4);
      fx.set(m.fx, at * 4);
      for (const v of m.index) index.push(v + at);
      at += m.pos.length / 3;
    }
    tris += index.length / 3;
    points += n;
    return { joint, verts: n, indices: index.length, lo, ext, pos: push(pos), nor: push(nor), color: push(color), fx: push(fx), index: push(new Uint16Array(index)) };
  });
  const head = Buffer.from(JSON.stringify({ name, joints: [], meshes })), padded = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]), len = Buffer.alloc(4);
  len.writeUInt32LE(padded.length);
  const zip = gzipSync(Buffer.concat([len, padded, ...chunks]), { level: 9 });
  writeFileSync(`public/looks/blocks/${name}.clay`, zip);
  console.log(`${name}: ${tris} triangles, ${points} points, ${(zip.length / 1024).toFixed(0)} kB`);
  if (process.env.LIST) set.pieces.forEach((p, i) => console.log(`   ${p.joint} ${p.name}: ${skins[i]!.index.length / 3}`));
}

if (isMainThread) {
  const asked = process.argv.slice(2), names = (Object.keys(SETS) as SetName[]).filter((n) => !asked.length || asked.some((a) => n.includes(a)));
  const start = performance.now();
  const jobs = names.flatMap((name) => SETS[name]().pieces.map((p, i) => ({ name, i, cost: p.reach / (p.cell ?? 0.006) }))).sort((a, b) => b.cost - a.cost);
  const done = new Map<string, Skin[]>(names.map((n) => [n, []]));
  await Promise.all(Array.from({ length: Math.min(jobs.length, Number(process.env.HANDS ?? Math.max(2, availableParallelism() - 8))) }, () => new Promise<void>((finish, fail) => {
    const hand = new Worker(new URL(import.meta.url));
    const next = () => {
      const job = jobs.shift();
      if (job) return hand.postMessage(job);
      void hand.terminate();
      finish();
    };
    hand.on("message", ({ name, i, skin }: { name: string; i: number; skin: Skin }) => {
      done.get(name)![i] = skin;
      next();
    });
    hand.on("error", fail);
    next();
  })));
  for (const name of names) pack(name, SETS[name](), done.get(name)!);
  console.log(`${((performance.now() - start) / 1000).toFixed(1)} s`);
} else {
  const open = new Map<SetName, Made>();
  parentPort!.on("message", async ({ name, i }: { name: SetName; i: number }) => {
    if (!open.has(name)) open.set(name, SETS[name]());
    parentPort!.postMessage({ name, i, skin: await sculpt(open.get(name)!, i) });
  });
}
