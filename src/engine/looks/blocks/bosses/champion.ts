import { BufferAttribute, BufferGeometry } from "three";
import type { Body } from "../../../actors/body";
import { loadClay, type Clay } from "../../../gfx/clay";
import { matter } from "../../../gfx/matter";

type V3 = [number, number, number];
const JOINTS: Clay["joints"] = ([
  ["hips", null, [0, 3.6, 0]], ["torso", "hips", [0, 0.2, 0]], ["head", "torso", [0, 1.8, 0.1]], ["jaw", "head", [0, 0.36, 0]], ["cloth", "hips", [0, 0.2, -0.6]],
  ["armL", "torso", [-1.2, 1.3, 0]], ["armR", "torso", [1.2, 1.3, 0]], ["padL", "armL", [-0.04, 0.14, 0]], ["padR", "armR", [0.04, 0.14, 0]], ["foreL", "armL", [-0.02, -0.98, 0]], ["foreR", "armR", [0.02, -0.98, 0]],
  ["legL", null, [-0.42, 3.12, 0]], ["legR", null, [0.42, 3.12, 0]], ["shinL", "legL", [0, -1.07, 0.03]], ["shinR", "legR", [0, -1.07, 0.03]], ["footL", "shinL", [0, -1.69, 0]], ["footR", "shinR", [0, -1.69, 0]],
] as [string, string | null, V3][]).map(([name, parent, at]) => ({ name, parent, at }));

function mirrored(g: BufferGeometry): BufferGeometry {
  const out = new BufferGeometry();
  for (const name of ["color", "aFx", "aShade"]) out.setAttribute(name, g.getAttribute(name));
  for (const name of ["position", "normal"]) {
    const from = g.getAttribute(name), to = (from.array as Float32Array | Int8Array).slice();
    for (let i = 0; i < to.length; i += 3) to[i] = -to[i]!;
    out.setAttribute(name, new BufferAttribute(to, 3, from.normalized));
  }
  const turned = (g.getIndex()!.array as Uint16Array).slice();
  for (let i = 0; i < turned.length; i += 3) [turned[i + 1], turned[i + 2]] = [turned[i + 2]!, turned[i + 1]!];
  out.setIndex(new BufferAttribute(turned, 1));
  out.computeBoundingSphere();
  return out;
}

/** The lion is sculpted ahead of time by art/figures/champion.ts. The file holds the right arm and leg only. */
export async function boss(): Promise<Body> {
  const { parts } = await loadClay("champion-figure"), paint = matter();
  const left = parts.filter((p) => p.joint.endsWith("R")).map((p) => ({ joint: p.joint.replace(/R$/, "L"), geometry: mirrored(p.geometry) }));
  return { clay: { joints: JOINTS, parts: [...parts, ...left] }, skin: [paint], paint: () => paint };
}
