import { BackSide, CylinderGeometry, Mesh, Vector3 } from "three";
import { BOOST } from "../../../shared/boosts";
import type { Recipe } from "../../../shared/recipe";
import { sheet } from "../fx/sheets";
import type { ActWorld } from "./attacks";
import type { BuiltWeapon } from "./builder";

const HIT = 0.3, TIME = 0.8;

/** The word, or the thing the forge made of it, goes into the chest and comes out as power. */
export function empower(w: ActWorld, weapon: BuiltWeapon, recipe: Recipe): (dt: number) => boolean {
  const { color } = BOOST[recipe.boost!], { root } = weapon, from = root.position.clone(), size = root.scale.x;
  const chest = () => w.joint("body").getWorldPosition(new Vector3()).add(new Vector3(0, 0.25, 0));
  const light = sheet("aura", color, BackSide), beam = new Mesh(new CylinderGeometry(0.7, 1, 1, 40, 1, true).translate(0, 0.5, 0), light);
  beam.frustumCulled = beam.visible = false;
  beam.renderOrder = 6;
  w.root.add(beam);
  w.heroPose("empower");
  w.sound.power("charge");
  let t = 0, given = false;
  return (dt) => {
    t += dt;
    const k = Math.min(1, t / HIT);
    root.position.lerpVectors(from, chest(), k * k);
    root.rotation.y += dt * 16;
    root.scale.setScalar(Math.max(0.001, size * (1 - k * 0.92)));
    if (k === 1 && !given) {
      given = true;
      root.visible = false;
      w.guard();
      w.sound.power("aura");
      w.sound.heal();
      w.cam.shake(0.16);
      const at = w.heroBase(new Vector3());
      w.particles.ring(at.clone().setY(at.y + 0.07), 3.2, color, 0.5);
      w.particles.burst({ at: chest(), bit: "star", count: 16, color: [color, "#ffffff"], speed: 11, size: 0.42, gravity: 5, life: 0.5 });
      if (recipe.boost === "heal") w.particles.burst({ at: chest(), bit: "heart", count: 12, color: [color, "#ffffff"], speed: 4, size: 0.34, gravity: -5, drag: 2, life: 1.1 });
    }
    const late = (t - HIT) / (TIME - HIT);
    beam.visible = late > 0;
    w.heroBase(beam.position);
    // Only the far side burns, so the body stays in sight.
    beam.scale.set(1.5, 3.4, 1.5);
    light.uniforms.uK!.value = 1;
    light.uniforms.uOut!.value = Math.sin(Math.min(1, Math.max(0, late)) * Math.PI);
    light.uniforms.uT!.value = t;
    if (t < TIME) return false;
    beam.removeFromParent();
    beam.geometry.dispose();
    light.dispose();
    return true;
  };
}
