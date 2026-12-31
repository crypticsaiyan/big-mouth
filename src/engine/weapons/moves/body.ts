import { Vector3 } from "three";
import { airslash, claw, cut, knives } from "./body-blades";
import { arc, blow, crater, glove, rush, streak, wake } from "./body-fx";
import { copies, ease, pop } from "./gear-kit";
import { PLAYS } from "./plays";
import { clamp01, flat, out3, Y, type MoveStage } from "./stage";

export { bolts, crater, lick } from "./body-fx";

/** One frame of a move. True when it is over. */
export type Step = (dt: number) => boolean;
export type Play = (s: MoveStage) => Step;

/** Once contact is made, stop carrying the attacker along with the rival's knockback. */
function strike(s: MoveStage, pose: "punch" | "uppercut" | "kick" | "tackle", stay: number, power: number): Step {
  const hit = PLAYS[pose].lands!, back = hit + stay, up = pose === "uppercut", kick = pose === "kick", charge = pose === "tackle";
  s.letGo();
  s.w.heroPose(pose);
  s.w.sound.whoosh(1.1);
  s.dust(s.me().setY(0.12), 5, 5, 0.5);
  wake(s, hit - 0.02, charge ? 1.35 : 0.9);
  if (!charge && !kick) {
    const fist = glove(s), aim = new Vector3();
    s.weapon.carry = () => {
      s.w.joint("handR").getWorldPosition(fist.position);
      s.w.facing(aim).negate();
      if (up) aim.lerp(Y, ease((s.t - 0.25) / 0.17));
      fist.lookAt(aim.add(fist.position));
      fist.scale.setScalar(pop(s.t / 0.15) * (1 + 0.25 * ease((s.t - hit + 0.1) / 0.1)) * (1 - ease((s.t - hit - 0.09) / 0.2)));
    };
  }
  if (up) arc(s, hit - 0.06, Math.PI / 2 - 0.25, 1.65, 0.5);
  if (kick) arc(s, hit - 0.06, -0.35, 1.8, 0.1);
  streak(s, kick ? "footR" : charge ? "body" : "handR", hit + 0.12, 0.53);
  const offset = s.w.heroOffset;
  const approach = rush(s, hit, charge ? 0.06 : 0.12, up ? 0.16 : 0.92, up ? 0.68 : pose === "punch" ? -0.38 : 0);
  s.at(hit, () => {
    approach();
    blow(s, power, up);
    if (charge) {
      s.w.particles.ring(s.foot().setY(0.07), 3.4, s.tint, 0.4);
      s.rubble(s.foot().setY(0.2), 5, 7);
    }
    s.hit(1, true, s.skin(up ? 0.5 : 0));
  });
  return () => {
    if (s.t < hit) approach();
    const done = s.t >= back && s.home(back);
    if (up || kick) {
      // One continuous flight, including the return hop.
      const start = up ? hit - 0.075 : 0.1, peak = up ? hit + 0.16 : hit - 0.04;
      const rise = ease((s.t - start) / (peak - start)), fall = ease((s.t - peak) / (back + 0.24 - peak));
      offset.y = (up ? 1.26 : 0.73) * rise * (1 - fall);
    }
    return done;
  };
}

const punch: Play = (s) => strike(s, "punch", 0.2, 1.15);
const uppercut: Play = (s) => strike(s, "uppercut", 0.26, 1.25);
const kick: Play = (s) => strike(s, "kick", 0.2, 1.35);
const tackle: Play = (s) => strike(s, "tackle", 0.2, 1.6);

const flurry: Play = (s) => {
  s.letGo();
  s.w.heroPose("flurry");
  s.w.sound.whoosh(1.1);
  wake(s, 0.24, 0.9);
  const approach = rush(s, 0.26, 0.1);
  const count = 9, last = 1.05, first = PLAYS.flurry.lands!, fists = copies(s, glove(s), 3);
  const side = s.side(), f = s.ahead(), base = new Vector3(), mark = new Vector3(), from = new Vector3(), to = new Vector3();
  const aim = (i: number) => {
    s.w.facing(f).negate();
    side.set(-f.z, 0, f.x);
    return s.w.bossAim(mark).addScaledVector(f, -0.28 - s.big).addScaledVector(side, i === count ? 0 : i % 2 ? -0.24 : 0.24).addScaledVector(Y, i % 3 * 0.22 - 0.1);
  };
  for (let i = 0; i < count; i++) s.at(first + i * 0.07, () => {
    const at = aim(i);
    s.w.sound.smack(0.5);
    s.sparks(at, 3, f);
    s.w.cam.shake(0.08);
    s.hit(0.06, false, at);
  });
  s.at(last, () => {
    blow(s, 1.7);
    s.hit(1 - count * 0.06, true);
  });
  return () => {
    if (s.t < last) approach();
    s.w.heroBase(base).add(s.w.heroOffset);
    let n = 0;
    for (let i = 0; i <= count; i++) {
      const finisher = i === count, at = finisher ? last : first + i * 0.07;
      const k = (s.t - at) / (finisher ? 0.16 : 0.12);
      if (k < -1 || k >= 0.45) continue;
      const fist = fists[n++]!, d = i % 2 ? -1 : 1, go = ease(k + 1);
      to.copy(aim(i));
      from.copy(base).addScaledVector(side, d * 0.64).addScaledVector(Y, 1.32);
      fist.position.lerpVectors(from, to, go).addScaledVector(side, d * Math.sin(go * Math.PI) * 0.68);
      fist.lookAt(to.addScaledVector(f, 0.36));
      fist.scale.setScalar((finisher ? 1.65 : 1.04) * ease((k + 1) * 3) * (1 - ease(k / 0.45)));
      fist.visible = true;
    }
    for (; n < fists.length; n++) fists[n]!.visible = false;
    return s.t >= last + 0.22 && s.home(last + 0.22);
  };
};

const slam: Play = (s) => {
  const HIT = 0.6;
  const hammer = s.weapon.carry !== undefined && s.weapon.root.children.length > 0;
  if (!hammer) s.letGo();
  s.w.heroPose("slam");
  s.w.sound.whoosh(1.2);
  s.dust(s.me().setY(0.12), 6, 6, 0.6);
  s.at(0.42, () => s.w.sound.whoosh(1.4));
  s.at(HIT, () => {
    s.w.sound.blast(0.7);
    blow(s, 1.7);
    crater(s, s.foot(), 1.9 + s.big * 1.6);
    s.hit(1, true, s.skin(-0.3));
  });
  return () => {
    if (s.t < HIT + 0.26) {
      const k = clamp01((s.t - 0.06) / (HIT - 0.06));
      s.dash(HIT, 0, 0.04);
      // Up fast, a breath at the top, down like a stone.
      s.w.heroOffset.y = k < 1 ? 3.1 * (k < 0.55 ? out3(k / 0.55) : 1 - Math.pow((k - 0.55) / 0.45, 2.6)) : 0;
      return false;
    }
    s.weapon.carry = undefined;
    s.weapon.root.scale.multiplyScalar(0.84);
    return s.home(HIT + 0.26);
  };
};

const spin: Play = (s) => {
  s.letGo();
  s.w.heroPose("spin");
  // Blades of torn air around the body, at the height of the feet, the hips and the head.
  const blades = [0.35, 0.95, 1.5].map((y, i) => ({ ...s.draw("crescent", flat(), s.r.el === "none" ? "#d8f2ff" : s.tint, 6), y, wide: [1.15, 1.5, 1.05][i]!, turn: i * 2.1 }));
  for (const [i, at] of [0.4, 0.58, 0.78].entries()) {
    s.at(at - 0.08, () => s.w.sound.whoosh(1.2));
    s.at(at, () => {
      blow(s, i === 2 ? 1.4 : 0.8);
      arc(s, s.t - 0.03, i * 1.1, 1.7);
      s.hit(i === 2 ? 0.44 : 0.28, i === 2);
    });
  }
  return () => {
    const k = s.t / 0.94;
    for (const { mesh, u, y, wide, turn } of blades) {
      mesh.visible = k > 0.08 && k < 1;
      mesh.position.copy(s.me()).setY(s.me().y + y);
      mesh.scale.setScalar(wide * (0.6 + 0.4 * clamp01(k * 4)));
      mesh.rotation.set(Math.sin(s.t * 9 + turn) * 0.16, turn - s.t * 21, 0);
      u.uK!.value = 1;
      u.uT!.value = s.t + turn;
      u.uOut!.value = clamp01((1 - k) * 6);
    }
    if (Math.random() < 0.25) s.dust(s.me().setY(0.1), 1, 6, 0.4);
    if (s.t < 0.94) {
      s.dash(0.36, 0.25);
      return false;
    }
    return s.home(0.94);
  };
};

export const BODY = { punch, uppercut, kick, flurry, slam, spin, tackle, cut, claw, airslash, knives };
