import { Group, Vector3 } from "three";
import { G, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece } from "./gear-kit";
import { box, dye, follow, GOLD, IRON, lens, rod, shade, shineOf, strut, wham } from "./heavy-kit";
import { clamp01, rand, Y } from "./stage";

interface Suit { plate: string; main: string; trim: string; joint: string; eye: string; head: "fin" | "tin" | "helm" }
const SUITS: Record<"mecha" | "robot" | "iron" | "truck", Suit> = {
  mecha: { plate: "#f4f7fc", main: "#1f56e0", trim: "#ff2f2a", joint: "#3a4258", eye: "#5dffb0", head: "fin" },
  robot: { plate: "#ff8a1f", main: "#ff8a1f", trim: "#2b3550", joint: "#59657f", eye: "#5de8ff", head: "tin" },
  iron: { plate: "#69758f", main: "#4a546b", trim: "#ffb31f", joint: "#2b303d", eye: "#ff4a1f", head: "helm" },
  truck: { plate: "#e32b2b", main: "#2350c8", trim: "#ffd23f", joint: "#a9b7cd", eye: "#5de8ff", head: "helm" },
};
/** Chest, head, backpack and the arm that keeps its guard up. The hips are at the origin, it looks along +Z. */
function torso(g: Sculpt, c: Suit): void {
  box(g, c.joint, [0, 0.02, 0], [0.7, 0.4, 0.55], IRON);
  box(g, c.trim, [0, -0.12, 0.3], [0.36, 0.4, 0.16], { gloss: 0.9 });
  box(g, c.main, [0, 0.72, 0.04], [1.5, 0.92, 0.95], { gloss: 0.9 }, 0.12);
  box(g, c.plate, [0, 0.98, 0.42], [1.2, 0.36, 0.34], { gloss: 0.9 }, 0.08);
  for (const f of [-1, 1]) {
    // Vents like the grille of a truck.
    for (let i = 0; i < 3; i++) box(g, c.head === "fin" ? "#ffc22a" : c.trim, [f * 0.45, 0.72 - i * 0.12, 0.53], [0.4, 0.07, 0.08], { gloss: 1 });
    rod(g, c.joint, [f * 0.36, 0.7, -0.62], 0.24, 0.74, IRON);
    g.add(G.cone(12), { color: "#22262f", at: [f * 0.36, 0.28, -0.62], scale: [0.5, 0.34, 0.5] });
    box(g, c.plate, [f * 1.0, 1.16, 0], [0.62, 0.42, 0.86], { gloss: 0.9, rot: [0, 0, f * -14] }, 0.1);
    box(g, c.trim, [f * 1.07, 1.38, 0], [0.42, 0.1, 0.7], { gloss: 0.9, rot: [0, 0, f * -14] });
  }
  g.add(G.ball(14), { color: c.eye, glow: 0.85, at: [0, 0.68, 0.5], scale: [0.38, 0.38, 0.2] });
  // The far arm is part of the body: fist up in front of the chest.
  strut(g, c.joint, [-1.05, 0.98, 0], [-1.15, 0.45, 0.3], 0.17, IRON);
  box(g, c.main, [-1.08, 0.52, 0.72], [0.46, 0.46, 0.85], { gloss: 0.9, rot: [-24, 12, 0] }, 0.08);
  box(g, c.joint, [-0.98, 0.76, 1.24], [0.46, 0.44, 0.4], IRON);
  rod(g, c.joint, [0, 1.26, 0], 0.18, 0.24, IRON);
  if (c.head === "tin") {
    box(g, c.main, [0, 1.62, 0.02], [0.78, 0.62, 0.62], { gloss: 0.9 }, 0.08);
    box(g, "#1b2233", [0, 1.68, 0.32], [0.62, 0.24, 0.06]);
    for (const f of [-1, 1]) { g.add(G.ball(12), { color: c.eye, glow: 1, at: [f * 0.16, 1.68, 0.36], scale: [0.18, 0.18, 0.08] }); rod(g, c.trim, [f * 0.44, 1.62, 0], 0.13, 0.14, { rot: [0, 0, 90] }); }
    box(g, "#dfe7f3", [0, 1.44, 0.33], [0.42, 0.1, 0.05], { metal: 1 });
    strut(g, c.trim, [0, 1.92, 0], [0, 2.2, 0], 0.03);
    g.add(G.ball(12), { color: "#ff2f2a", glow: 0.9, at: [0, 2.26, 0], scale: 0.18 });
  } else {
    box(g, c.head === "fin" ? c.plate : c.main, [0, 1.6, 0], [0.56, 0.56, 0.58], { gloss: 0.9 }, 0.12);
    box(g, "#1b2233", [0, 1.62, 0.27], [0.46, 0.2, 0.08]);
    for (const f of [-1, 1]) box(g, c.eye, [f * 0.12, 1.63, 0.32], [0.16, 0.08, 0.05], { glow: 1, rot: [0, 0, f * 12] });
    box(g, c.head === "fin" ? c.trim : "#c9d4e4", [0, 1.42, 0.3], [0.3, 0.2, 0.12]);
    for (const f of [-1, 1]) {
      if (c.head === "fin") strut(g, "#ffc22a", [f * 0.05, 1.82, 0.32], [f * 0.56, 2.22, 0.18], 0.055, { metal: 1, gloss: 1 }, 6);
      else box(g, c.trim, [f * 0.33, 1.78, 0], [0.1, 0.5, 0.24], { gloss: 0.9 });
    }
    box(g, c.trim, [0, 1.88, 0.04], [0.14, 0.2, 0.5], { gloss: 0.9 });
  }
}
/** An armored tube one meter long, for thighs, shins and arms. Thick at the far end when it is a sleeve. */
const limb = (c: Suit, color: string, sleeve: boolean) => (g: Sculpt) => {
  rod(g, c.joint, [0, 0, 0], 0.15, 1, { ...IRON, rot: [90, 0, 0] });
  g.add(G.ball(12), { ...IRON, color: c.joint, at: [0, 0, -0.5], scale: [0.46, 0.46, 0.4] });
  box(g, color, [0, 0, sleeve ? 0.08 : 0], sleeve ? [0.62, 0.6, 0.7] : [0.48, 0.46, 0.56], { gloss: 0.9 }, 0.1);
  if (sleeve) box(g, c.trim, [0, 0, 0.36], [0.66, 0.64, 0.14], { gloss: 0.9 });
};
/** The knee or elbow between two ends. Longer than both bones it is simply straight, and the piston gives. */
function bend(a: Vector3, b: Vector3, l1: number, l2: number, pole: Vector3, out: Vector3): void {
  const far = Math.max(a.distanceTo(b), 0.001);
  if (far >= l1 + l2) return void out.lerpVectors(a, b, l1 / (l1 + l2));
  const x = (l1 * l1 - l2 * l2 + far * far) / (2 * far), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  way.subVectors(b, a).divideScalar(far);
  out.copy(pole).addScaledVector(way, -pole.dot(way)).normalize().multiplyScalar(h).addScaledVector(way, x).add(a);
}
const way = new Vector3();
function reach(node: Group, a: Vector3, b: Vector3, thick: number): void {
  node.position.lerpVectors(a, b, 0.5);
  if (a.distanceToSquared(b) > 1e-6) node.lookAt(b);
  node.scale.set(thick, thick, Math.max(a.distanceTo(b), 0.001));
}

/** A robot as big as a house lands beside the rival, winds up, and hits with a fist that has its own engine. */
const mech: Play = (s) => {
  const { name } = s.r, HIT = 0.85, DOWN = 0.3, LEAVE = 1.32, END = 1.95, stomp = /stomp|titanfall/i.test(name);
  const base = SUITS[/mech/i.test(name) || /titan/i.test(name) ? "mecha" : /transform/i.test(name) ? "truck" : /iron|smash/i.test(name) ? "iron" : "robot"];
  const suit: Suit = { ...base, main: dye(s, base.main, 0.7), eye: s.r.el === "none" ? base.eye : s.tint };
  const size = 0.98 + s.big * 1.05, look = shineOf(s), spot = follow(s, HIT), view = lens(s);
  s.letGo();
  s.w.heroPose("invoke");
  s.w.sound.rocket(0.5);
  const chest = piece(s, (g) => torso(g, suit), look);
  // Two legs, one arm. The other arm sits on the body.
  const thighs = [0, 1].map(() => piece(s, limb(suit, suit.plate, false), look)), shins = [0, 1].map(() => piece(s, limb(suit, suit.main, true), look));
  const feet = [0, 1].map(() => piece(s, (g) => {
    box(g, suit.trim, [0, 0.15, 0.14], [0.58, 0.3, 1.05], { gloss: 0.9 }, 0.08);
    box(g, suit.joint, [0, 0.06, 0.14], [0.66, 0.12, 1.14], IRON);
    box(g, suit.plate, [0, 0.34, -0.02], [0.46, 0.26, 0.5], { gloss: 0.9 });
    for (const x of [-0.17, 0.17]) rod(g, "#ffd23f", [x, -0.01, 0.2], 0.12, 0.04, {}, 10);
  }, look));
  const upper = piece(s, limb(suit, suit.plate, false), look), fore = piece(s, limb(suit, suit.main, true), look);
  const fist = piece(s, (g) => {
    box(g, suit.trim, [0, 0, 0], [0.98, 0.86, 0.72], { gloss: 0.95 }, 0.12);
    for (let i = 0; i < 4; i++) {
      box(g, suit.trim, [-0.36 + i * 0.24, 0.06, 0.42], [0.21, 0.62, 0.34], { gloss: 0.95 }, 0.07);
      box(g, GOLD.color, [-0.36 + i * 0.24, 0.24, 0.6], [0.17, 0.2, 0.1], GOLD);
    }
    box(g, suit.trim, [-0.52, -0.2, 0.26], [0.24, 0.3, 0.56], { gloss: 0.95, rot: [0, 18, 0] }, 0.07);
    box(g, suit.joint, [0, 0, -0.42], [0.72, 0.68, 0.2], IRON);
    for (const x of [-0.24, 0.24]) g.add(G.cone(10), { color: "#22262f", at: [x, 0.2, -0.56], rot: [90, 0, 0], scale: [0.32, 0.3, 0.32] });
  }, look);
  const dark = shade(s), stand = new Vector3(), front = new Vector3(), side = new Vector3(), hips = new Vector3(), shoulder = new Vector3(), elbow = new Vector3(), hand = new Vector3(), hip = new Vector3(), knee = new Vector3(), foot = new Vector3(), tmp = new Vector3(), pole = new Vector3();
  const gap = (stomp ? 1.75 : 2.3) * size, tip = new Vector3();
  const jets = (power: number) => {
    for (const f of [-1, 1]) {
      tip.copy(hips).addScaledVector(side, f * 0.36 * size).addScaledVector(front, -0.62 * size).addScaledVector(Y, 0.1 * size);
      s.w.particles.burst({ at: tip, bit: "flame", count: power, color: ["#ffd23f", "#ff7a1f"], speed: 7, toward: tmp.set(0, -1, 0), spread: 0.25, size: 0.42 * size, drag: 2, gravity: 0, grow: 1.1, life: 0.28 });
    }
  };
  s.at(DOWN, () => {
    s.w.sound.boom();
    s.w.sound.footstep(2);
    s.w.sound.hit("metal", 1);
    s.w.cam.shake(0.45);
    s.w.particles.ring(stand.clone().setY(0.07), 3.6 * size, "#ffe2b0", 0.35);
    s.rubble(stand.clone().setY(0.2), 8, 8);
    for (let i = 0; i < 10; i++) s.dust(stand.clone().add(new Vector3(Math.sin(i * 0.63) * size, 0.12, Math.cos(i * 0.63) * size)), 1, 5, 0.75);
  });
  s.at(0.42, () => s.w.sound.power("charge"));
  s.at(0.66, () => (s.w.heroPose("push"), s.w.sound.whoosh(1.8), s.w.sound.rocket(0.3)));
  s.at(HIT, () => {
    const at = spot.mark.clone().addScaledVector(side, 0).addScaledVector(front, -0.35 * size);
    if (stomp) at.setY(spot.tall * 0.55);
    s.w.impact(0.05, true);
    wham(s, at, 2.3);
    s.w.sound.blast(0.7);
    s.w.particles.ring(spot.foot.clone().setY(0.07), 3.6 + s.big * 3, suit.trim, 0.42);
    s.w.particles.burst({ at, bit: "star", count: 14, color: ["#fff1c8", "#ffb52e"], speed: 17, toward: front, spread: 0.6, size: 0.5, gravity: 10, life: 0.5 });
    if (stomp) s.rubble(spot.foot.clone().setY(0.2), 12, 11);
    s.hit(1, true, at);
  });
  s.at(LEAVE, () => s.w.sound.rocket(0.8));
  return () => {
    const t = s.t, drop = clamp01(t / DOWN), since = t - DOWN, up = ease((t - LEAVE) / 0.2), fly = Math.max(0, t - LEAVE - 0.12), wind = ease((t - 0.36) / 0.26) * (1 - clamp01((t - 0.68) / (HIT - 0.68)));
    const blow = t < 0.68 ? 0 : Math.pow(clamp01((t - 0.68) / (HIT - 0.68)), 2.2), back = ease((t - 1.12) / 0.22), out = blow * (1 - back);
    if (t < HIT) {
      // Beside the rival and a step behind: from there its face shows.
      view.at(stand, spot.foot, gap, 0, -0.75 * size);
      front.copy(spot.foot).sub(stand).setY(0).normalize();
      side.crossVectors(Y, front);
    }
    const lunge = (out * 0.85 - wind * 0.35) * size * (stomp ? 0.25 : 1), crouch = (since > 0 ? Math.exp(-since * 8) * 0.55 : 0.1) + wind * 0.18 + out * 0.2 + up * (1 - clamp01(fly * 8)) * 0.35;
    const high = 9 * (1 - drop * drop) * +(t < DOWN) + 26 * fly * fly + 1.5 * fly;
    hips.copy(stand).addScaledVector(front, lunge).setY((1.62 - crouch) * size + high);
    chest.position.copy(hips);
    chest.scale.setScalar(size);
    // Leans and turns with the punch, from the hips up. The near shoulder leads.
    tip.copy(front).applyAxisAngle(Y, stomp ? 0 : wind * 0.85 - out * 0.5);
    chest.lookAt(tmp.copy(hips).add(tip).setY(hips.y - (out * 0.3 - wind * 0.15 + crouch * 0.2)));
    chest.updateMatrixWorld();
    shoulder.set(1.05, 1, 0).applyMatrix4(chest.matrixWorld);
    if (stomp) hand.set(1.35, 0.3 + wind * 0.9, 0.7).applyMatrix4(chest.matrixWorld);
    else {
      hand.set(1.3, 0.6 + wind * 0.45, 0.85 - wind * 1.75).applyMatrix4(chest.matrixWorld);
      tmp.copy(spot.mark).addScaledVector(front, -0.62 * size);
      hand.lerp(tmp, out);
    }
    pole.copy(front).multiplyScalar(-1).addScaledVector(Y, 0.35).addScaledVector(side, 0.9);
    bend(shoulder, hand, 0.85 * size, 0.95 * size, pole, elbow);
    reach(upper, shoulder, elbow, size);
    reach(fore, elbow, hand, size * 1.05);
    fist.position.copy(hand);
    tmp.copy(front).addScaledVector(Y, stomp ? -0.2 : 0.1 * wind);
    if (!stomp && out > 0.05) tmp.subVectors(spot.mark, elbow).normalize();
    fist.lookAt(tip.copy(hand).add(tmp));
    fist.scale.setScalar(size * (stomp ? 0.8 : 1.12 + out * 0.15));
    for (const i of [0, 1]) {
      const f = i ? 1 : -1, legs = stomp && i === 1;
      hip.copy(hips).addScaledVector(side, f * 0.42 * size).addScaledVector(Y, -0.12 * size);
      foot.copy(stand).addScaledVector(side, f * 0.62 * size).addScaledVector(front, (i ? -0.42 : 0.42) * size * (stomp ? 0.2 : 1)).setY(Math.max(0, high - (fly > 0 ? 0 : 0.1)));
      if (legs) {
        // The knee comes up to the chest, the sole hangs over the rival, and then it comes down.
        const raise = ease((t - 0.34) / 0.28) * (1 - back);
        tmp.copy(spot.foot).setY(spot.tall + 0.75 * size);
        foot.lerp(tmp, raise);
        if (blow > 0) foot.y += (spot.tall * 0.42 - foot.y) * out;
      }
      pole.copy(front).addScaledVector(side, f * 0.25).addScaledVector(Y, legs ? 1 : 0);
      tip.copy(foot).addScaledVector(Y, 0.42 * size);
      bend(hip, tip, 0.72 * size, 0.74 * size, pole, knee);
      reach(thighs[i]!, hip, knee, size * 0.95);
      reach(shins[i]!, knee, tip, size * 0.95);
      feet[i]!.position.copy(foot);
      feet[i]!.lookAt(tmp.copy(foot).add(front));
      feet[i]!.scale.setScalar(size * (legs ? 1.25 : 1));
    }
    if (t < DOWN + 0.04 || fly > 0) jets(fly > 0 ? 3 : 2);
    if (!stomp && t > 0.62 && t < HIT + 0.04) {
      tip.copy(hand).addScaledVector(front, -0.7 * size);
      s.w.particles.burst({ at: tip, bit: "flame", count: 3, color: ["#ffd23f", "#ff6a1f"], speed: 6, toward: tmp.copy(front).multiplyScalar(-1), spread: 0.35, size: 0.4 * size, gravity: 0, drag: 2, grow: 1.1, life: 0.25 });
    }
    if (fly > 0 && fly < 0.25) s.dust(tip.copy(stand).add(tmp.set(rand(1), 0.1, rand(1))), 2, 6, 0.7);
    dark.visible = t < DOWN;
    dark.position.copy(stand).setY(0.075);
    dark.scale.setScalar(1.5 * size * drop + 0.001);
    s.w.squash(t > HIT ? (stomp ? 0.8 : 0.35) * clamp01((1.3 - t) / 0.2) * (stomp ? 1 : Math.exp(-(t - HIT) * 6)) : 0);
    return t > END;
  };
};

export const MECH = { mech };
