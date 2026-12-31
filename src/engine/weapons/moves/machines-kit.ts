import { Object3D, Vector3 } from "three";
import type { Sculpt } from "../../gfx/sculpt";
import { ease } from "./gear-kit";
import { follow, lens, strands } from "./heavy-kit";
import type { MoveStage } from "./stage";

/** Pack the visible copies together so hidden ones cost nothing. */
export function batch(s: MoveStage, count: number, build: (g: Sculpt) => void, shadow = true) {
  const { mesh } = strands(s, build, count, {}, shadow);
  const node = new Object3D();
  mesh.count = 0;
  return {
    node,
    reset() { mesh.count = 0; },
    stamp() {
      node.updateMatrix();
      mesh.setMatrixAt(mesh.count++, node.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Start broadside to the camera, peel out and carry on past the impact. */
export function runUp(s: MoveStage, hit: number, nose: number) {
  const view = lens(s), spot = follow(s, hit - 0.07);
  const start = s.me().setY(0).addScaledVector(view.right, 2.83 + s.big).addScaledVector(s.ahead(), 1.07);
  const way = new Vector3(), at = new Vector3();
  return {
    spot, way, at,
    step(t: number) {
      way.subVectors(spot.foot, start);
      const far = Math.max(0.01, way.length()), k = Math.max(0, (t - 0.24) / (hit - 0.24));
      way.divideScalar(far);
      const drive = Math.max(0, far - nose);
      const go = k < 1 ? drive * k * k : drive + (t - hit) * Math.max(12, 2 * drive / (hit - 0.24));
      at.copy(start).addScaledVector(way, go);
      return Math.atan2(way.x, way.z) + 1.21 * (1 - ease((t - 0.2) / 0.46));
    },
  };
}
