import { BufferAttribute, MathUtils, Vector3, type BufferGeometry } from "three";
import type { Clay } from "../../../gfx/clay";
import type { Point } from "./mesh";

export const JOINTS: Clay["joints"] = ([
  ["hips", null, [0, 0.94, 0]], ["body", "hips", [0, 0.06, 0]], ["hood", "body", [0, 0.555, 0]], ["eyes", "hood", [0, 0.27, 0]], ["mouth", "hood", [0, 0.12, 0.2]],
  ["armL", "body", [-0.415, 0.44, 0]], ["armR", "body", [0.415, 0.44, 0]], ["foreL", "armL", [0, -0.3, 0]], ["foreR", "armR", [0, -0.3, 0]], ["handL", "foreL", [0, -0.27, 0]], ["handR", "foreR", [0, -0.27, 0]],
  ["legL", null, [-0.155, 0.9, 0]], ["legR", null, [0.155, 0.9, 0]], ["shinL", "legL", [0, -0.42, 0]], ["shinR", "legR", [0, -0.42, 0]], ["footL", "shinL", [0, -0.38, 0]], ["footR", "shinR", [0, -0.38, 0]],
] as [string, string | null, Point][]).map(([name, parent, at]) => ({ name, parent, at }));

const rest = new Map<string, Vector3>();
for (const { name, at, parent } of JOINTS) {
  const origin = new Vector3(...at);
  if (parent) origin.add(rest.get(parent)!);
  rest.set(name, origin);
}

const id = (name: string) => JOINTS.findIndex(j => j.name === name);
const hips = id("hips"), body = id("body"), left = id("legL"), right = id("legR");

// The patterns always hang from the same skeleton. Bake each seam once.
// Shoes, fists and faces stay rigid. Only the cloth crosses a hinge.
export function fold(g: BufferGeometry, joint: string) {
  const arm = joint.startsWith("arm"), leg = joint.startsWith("leg");
  if (!arm && !leg && joint !== "body" && joint !== "hips") return;
  const origin = rest.get(joint)!, own = id(joint);
  const lower = arm || leg ? id((arm ? "fore" : "shin") + joint.slice(-1)) : hips;
  const p = g.getAttribute("position"), ids = new Uint16Array(p.count * 4), weights = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + origin.x, y = p.getY(i) + origin.y;
    p.setXYZ(i, x, y, p.getZ(i) + origin.z);
    let a = own, b = lower, k: number;
    if (arm) k = 1 - MathUtils.smoothstep(y, 1.06, 1.22);
    else if (leg && y > 0.72) {
      b = hips;
      k = MathUtils.smoothstep(y, 0.821, 0.977);
    } else if (leg) k = 1 - MathUtils.smoothstep(y, 0.385, 0.575);
    else if (own === body || y >= 0.91) {
      a = body;
      k = 1 - MathUtils.smoothstep(y, 0.93, 1.15);
    } else {
      // The pleats travel with each thigh, the waistband stays level.
      b = x < 0 ? left : right;
      k = 0.74 * (1 - MathUtils.smoothstep(y, 0.688, 0.913)) * MathUtils.smoothstep(Math.abs(x), 0, 0.151);
    }
    ids[i * 4] = a;
    ids[i * 4 + 1] = b;
    weights[i * 4] = 1 - k;
    weights[i * 4 + 1] = k;
  }
  g.setAttribute("skinIndex", new BufferAttribute(ids, 4));
  g.setAttribute("skinWeight", new BufferAttribute(weights, 4));
}
