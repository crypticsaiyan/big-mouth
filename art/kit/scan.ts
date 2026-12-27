import { readFileSync } from "node:fs";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";
import type { Mesh } from "./mesh.ts";

/** Reads what art/scan.py unpacked and thins it to about `triangles`. Scale is applied after centering on the ground. */
export async function scan(name: string, triangles: number, scale = 1): Promise<{ mesh: Mesh; uv: Float32Array }> {
  const file = readFileSync(`node_modules/.cache/scan/${name}.bin`);
  const raw = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const [n, count] = new Uint32Array(raw, 0, 2) as unknown as [number, number];
  const pos = new Float32Array(raw, 8, n * 3), nor = new Float32Array(raw, 8 + n * 12, n * 3), uv = new Float32Array(raw, 8 + n * 24, n * 2), index = new Uint32Array(raw, 8 + n * 32, count);
  await MeshoptSimplifier.ready;
  const attributes = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) attributes.set([nor[i * 3]!, nor[i * 3 + 1]!, nor[i * 3 + 2]!, uv[i * 2]!, uv[i * 2 + 1]!], i * 5);
  const [thin] = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, attributes, 5, [0.3, 0.3, 0.3, 0.6, 0.6], null, Math.min(triangles * 3, count), 0.05) as [Uint32Array, number];
  const map = new Map<number, number>();
  const P: number[] = [], N: number[] = [], U: number[] = [];
  const out = thin.map((v) => {
    let k = map.get(v);
    if (k === undefined) {
      map.set(v, (k = P.length / 3));
      P.push(pos[v * 3]! * scale, pos[v * 3 + 1]! * scale, pos[v * 3 + 2]! * scale);
      N.push(nor[v * 3]!, nor[v * 3 + 1]!, nor[v * 3 + 2]!);
      U.push(uv[v * 2]!, uv[v * 2 + 1]!);
    }
    return k;
  });
  return { mesh: { pos: new Float32Array(P), nor: new Float32Array(N), index: out }, uv: new Float32Array(U) };
}
