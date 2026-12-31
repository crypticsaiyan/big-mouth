import { InstancedMesh, Object3D, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { matter } from "../../gfx/matter";
import { Sculpt, type V3 } from "../../gfx/sculpt";
import { bolts } from "./body";
import { own } from "./props";
import { Y, type MoveStage } from "./stage";

/** Shared parts of the wild moves: toy blocks, baked models, chains of links and the common hit. */
export const TAU = Math.PI * 2, INK = "#20142c", BONE = "#fff2c9", GOLD = "#ffbb17";
export const brick = new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
export function block(g: Sculpt, color: string, at: V3, scale: V3, rot?: V3, glow = 0) {
  g.add(brick, { color, at, scale, rot, gloss: 0.68, glow });
}

export const build = (g: Sculpt, tint?: string) => own(g.build(matter(tint ? { aura: 0.34, auraColor: tint } : {})));

/** Each link follows the next. The stage owns the geometry and its instance buffer. */
export function links(s: MoveStage, g: Sculpt, count: number) {
  const mesh = own(new InstancedMesh(g.geometry(), matter(), count)), joint = new Object3D();
  mesh.geometry.addEventListener("dispose", () => mesh.dispose());
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  s.root.add(mesh);
  return (i: number, a: Vector3, b: Vector3, width: number, roll = 0, up = Y) => {
    joint.position.lerpVectors(a, b, 0.5);
    joint.up.copy(up);
    joint.lookAt(b);
    joint.rotateZ(roll);
    joint.scale.set(width, width, Math.max(0.001, a.distanceTo(b)));
    joint.updateMatrix();
    mesh.setMatrixAt(i, joint.matrix);
    if (i === count - 1) mesh.instanceMatrix.needsUpdate = true;
  };
}

export function impact(s: MoveStage, tint: string, at = s.skin(), share = 1) {
  const { particles, sound, cam } = s.w, size = 0.85 + s.big;
  particles.ring(s.foot().setY(0.07), 2.85 * size, tint, 0.43);
  particles.impact(at, 1.24 * size, tint);
  s.sparks(at, 14, Y, [tint, "#ffffff"]);
  s.dust(s.foot().setY(0.12), 7, 7);
  cam.shake(0.44);
  cam.kick(4);
  sound.smack(1.3);
  if (s.r.el !== "none") particles.element(s.r.el, at, 7);
  if (s.r.el === "electric") {
    bolts(s, 3);
    sound.power("lightning");
  }
  if (s.r.el === "fire") {
    particles.explode(at, 1.32 * size, tint, 0.56);
    sound.blast(0.8);
  }
  if (s.r.el === "water") sound.power("wave");
  if (s.r.el === "ice") sound.power("shatter");
  s.hit(share, true, at);
}
