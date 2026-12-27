import { existsSync, readFileSync } from "node:fs";
import { Model } from "./model.ts";
import { scan } from "./scan.ts";
import type { V3 } from "./sdf.ts";

interface Spec {
  /** Name, parent and place of every joint. */
  joints?: [name: string, parent: string | null, at: V3][];
  /** Without joints every part is a loose object with its own name. */
  defaults?: { triangles?: number };
  parts: Record<string, { joint?: string; at?: V3; turn?: V3; triangles?: number }>;
}

/** Hangs the parts made by art/paint.py on their joints. */
export async function body(name: string): Promise<Model> {
  const cache = name.replace("/", "_");
  const spec = JSON.parse(readFileSync(`art/bodies/${name}.json`, "utf8")) as Spec;
  for (const part of Object.keys(spec.parts)) if (!existsSync(`node_modules/.cache/scan/${cache}_${part}.bin`)) delete spec.parts[part];
  const model = new Model(name);
  for (const [joint, parent, at] of spec.joints ?? Object.keys(spec.parts).map((n, i) => [n, null, [i * 2.4, 0, 0]] as [string, null, V3])) model.joint(joint, parent, at);
  for (const [part, { joint = part, at = [0, 0, 0], turn = [0, 0, 0], triangles = spec.defaults?.triangles ?? 2600 }] of Object.entries(spec.parts)) {
    const { mesh, uv } = await scan(`${cache}_${part}`, triangles);
    const [a, b, c] = turn.map((d) => (d * Math.PI) / 180) as V3;
    const spin = (v: Float32Array, move: readonly number[]) => {
      for (let i = 0; i < v.length; i += 3) {
        let [x, y, z] = [v[i]!, v[i + 1]!, v[i + 2]!];
        [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
        [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
        [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
        v.set([x + move[0]!, y + move[1]!, z + move[2]!], i);
      }
    };
    spin(mesh.pos, at);
    spin(mesh.nor, [0, 0, 0]);
    model.addMesh(joint, mesh, uv);
  }
  return model;
}
