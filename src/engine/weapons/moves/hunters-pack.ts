import { Vector3 } from "three";
import type { Play } from "./body";
import { ease } from "./gear-kit";
import { dye, shineOf } from "./heavy-kit";
import { anchor, flock, land, shares } from "./hunters-kit";
import { beast, type Breed, type Coat, paw } from "./hunters-pack-model";
import { PLAYS } from "./plays";
import { clamp01, type MoveStage } from "./stage";

const coatOf = (s: MoveStage): Coat => {
  const { name } = s.r, eye = s.r.el === "none" ? "#ffd23f" : s.tint;
  const pick = (breed: Breed, fur: string, belly: string, dark: string, cat = false): Coat => ({ breed, fur: dye(s, fur, 0.5), belly, dark, eye: breed === "panther" ? "#7dff5a" : eye, cat });
  if (/tiger/i.test(name)) return pick("tiger", "#ff8a1f", "#fff4e0", "#2a1a14", true);
  if (/lion/i.test(name)) return pick("lion", "#e0ac52", "#f6e2b4", "#8a4a1a", true);
  if (/panther/i.test(name)) return pick("panther", "#2c2834", "#4a4456", "#141218", true);
  if (/leopard|jaguar|cheetah/i.test(name)) return pick("leopard", "#f0c050", "#fff4d8", "#4a2e14", true);
  if (/hyena/i.test(name)) return pick("hyena", "#c9a46a", "#efe0c0", "#5a4024");
  if (/dog/i.test(name)) return pick("dog", "#b07a45", "#f3e0c4", "#6b4424");
  return pick("wolf", "#7d8798", "#eef0f5", "#454c5c");
};

/** Where each comes from, flat, from the rival outward: left, right, and behind on the left. */
const FROM = [new Vector3(-1, 0, -0.25), new Vector3(1, 0, -0.5), new Vector3(-0.45, 0, -1)].map((v) => v.normalize());

/** The pack runs in from three sides and the animals leap at the rival one after the other. A big cat comes alone. */
export const wolves: Play = (s) => {
  const HIT = PLAYS.wolves.lands!, c = coatOf(s), count = c.cat ? 1 : 3, look = shineOf(s), size = 0.75 + 0.8 * s.big;
  const scale = c.cat ? 1.65 : 1.2, times = c.cat ? [HIT] : [HIT - 0.16, HIT - 0.08, HIT], part = shares(count, 0.2), HOLD = c.cat ? 0.2 : 0.12, SPEED = 12;
  const root = anchor(s, HIT, size), dirs = c.cat ? [new Vector3(1, 0, -0.35).normalize()] : FROM;
  const bodies = flock(root, (g) => beast(g, c), count, look), legs = flock(root, (g) => paw(g, c), count * 4, look);
  legs.nodes.forEach((n, i) => {
    bodies.nodes[Math.floor(i / 4)]!.add(n);
    n.position.set(i % 2 ? 0.18 : -0.18, 0.66, i % 4 < 2 ? 0.45 : -0.42);
  });
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.roar(c.cat ? 0.8 : 0.5);
  times.forEach((at, i) => {
    s.at(at - 0.2, () => s.w.sound.whoosh(1));
    s.at(at, () => {
      const hit = s.mark(), last = i === count - 1;
      if (last) land(s, hit, c.cat ? 2.2 : 1.5);
      else {
        s.w.sound.smack(0.9);
        s.w.particles.impact(hit, 1, s.tint);
        s.sparks(hit, 6);
        s.w.cam.shake(0.2);
      }
      s.w.sound.power("crack");
      s.hit(part[i]!, last, hit);
    });
  });
  for (let i = 0; i < 6; i++) s.at(0.05 + i * 0.09, () => s.w.sound.footstep(c.cat ? 1 : 0.5));
  const side = new Vector3(), at = new Vector3();
  return () => {
    const t = s.t, high = Math.max(0.35, s.mark().y / size / scale - 0.95), reach = (1.2 + 0.8 * s.big) * scale;
    for (let i = 0; i < count; i++) {
      const n = bodies.nodes[i]!, d = dirs[i]!, T = times[i]!, leap = clamp01((t - T + 0.2) / 0.2), fall = clamp01((t - T - HOLD) / 0.24), flee = Math.max(0, t - T - HOLD - 0.24);
      // Off to the side and away from the lens.
      side.set(-d.z, 0, d.x);
      if (side.z > 0) side.negate();
      // Run in, spring, hang on with the teeth, drop back, and run off to the side.
      const far = t < T - 0.2 ? reach + SPEED * (T - t) : reach + SPEED * 0.2 * (1 - ease(leap));
      at.copy(d).multiplyScalar(t < T ? far : reach + fall * 1.2 * scale);
      if (flee > 0) at.addScaledVector(side, flee * SPEED * 0.8);
      const y = t < T ? high * scale * (1 - (1 - leap) * (1 - leap)) + 0.4 * scale * Math.sin(leap * Math.PI) : high * scale * (1 - fall * fall);
      n.position.set(at.x, y, at.z);
      const run = t < T - 0.2 || flee > 0, beat = t * 26 + i * 2, shake = t > T && t < T + HOLD ? Math.sin(t * 50) * 0.22 : 0;
      const look = flee > 0 ? Math.atan2(side.x, side.z) : Math.atan2(-d.x, -d.z);
      n.rotation.set(t < T ? -0.35 * Math.sin(leap * Math.PI) - 0.15 * leap : 0.2 * (1 - fall), look + shake, shake * 0.6, "YXZ");
      n.scale.setScalar(scale * (clamp01(t / 0.12) * (1 - ease((flee - 0.2) / 0.14))) + 0.0001);
      for (let k = 0; k < 4; k++) {
        const front = k < 2, airborne = !run && fall < 1;
        legs.nodes[i * 4 + k]!.rotation.x = airborne ? (front ? -1.1 : 0.9) : Math.sin(beat + (front ? 0 : 2.2) + (k % 2) * 0.5) * 0.8;
      }
      if (run && Math.random() < 0.4) s.dust(root.localToWorld(at.setY(0.1)), 1, 3, 0.45 * scale);
    }
    bodies.sync();
    legs.sync();
    s.w.squash(t > times[0]! && t < HIT + HOLD ? 0.18 : 0);
    return t > HIT + HOLD + 0.62;
  };
};
