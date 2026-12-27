import { Color, Group, Vector3 } from "three";
import { matter } from "../../gfx/matter";
import { G, noodle, poly, Sculpt, type Paint } from "../../gfx/sculpt";
import type { Play } from "./body";
import { own } from "./props";
import { clamp01, rand, Y, type MoveStage } from "./stage";

/** Who bites. `long` is the snout, the rest is what makes the outline of the animal. */
const BEASTS = {
  shark: { said: /shark|sea|jaws/i, back: "#4f7fa3", belly: "#f1f6f8", eye: "#10131c", long: 1, fin: true, ears: "", floor: "water" },
  croc: { said: /croc|gator/i, back: "#4f8a3c", belly: "#dfe0a0", eye: "#ffd23f", long: 1.45, fin: false, ears: "ridge", floor: "earth" },
  rex: { said: /rex|dino/i, back: "#8a6a3a", belly: "#e6cf9a", eye: "#ffb01f", long: 1.05, fin: false, ears: "ridge", floor: "earth" },
  wolf: { said: /wolf|dog|hound|bear|lion|tiger/i, back: "#6d7688", belly: "#e8ebf2", eye: "#ffd23f", long: 1, fin: false, ears: "ears", floor: "earth" },
  snake: { said: /snake|cobra|viper|venom|vampire/i, back: "#5c9a2f", belly: "#e9efb0", eye: "#ffcf2a", long: 0.85, fin: false, ears: "", floor: "earth" },
  dragon: { said: /./, back: "#b5352c", belly: "#f3b46a", eye: "#ffe45a", long: 1.15, fin: false, ears: "horns", floor: "earth" },
} as const;
type Beast = (typeof BEASTS)[keyof typeof BEASTS];

/** A head and a body along +Z, about four meters long, with a lower jaw that swings. */
function build(b: Beast, tint: string | null) {
  const back = new Color(b.ears === "horns" || !tint ? b.back : tint), belly = new Color(b.belly), hide: Paint = (p, n, out) => void out.copy(back).lerp(belly, clamp01((-n.y - 0.02) * 5) * clamp01(1 - p.y * 1.4));
  const skin = { color: hide, gloss: b.fin ? 0.75 : 0.35 }, gum = { color: "#b32a3c", gloss: 0.9 }, bone = { color: "#fffdf4", gloss: 0.9, glow: 0.1 }, plain = { color: `#${back.getHexString()}`, gloss: 0.4 };
  const top = new Sculpt(), low = new Sculpt(), L = b.long;
  // The body, one smooth shape from neck to tail.
  if (b.fin) top.add(noodle([[0, 0, 0.75], [0, 0.04, 0.1], [0, 0, -1], [0, -0.05, -2], [0, 0, -3]], (t) => 0.1 + 0.6 * Math.pow(Math.sin(Math.PI * (0.38 + 0.62 * t)), 0.9), 30, 18), skin);
  else top.add(noodle([[0, 0.1, 0.8], [0, 0.2, 0.2], [0, -0.1, -0.7], [0, 0.22, -1.7], [0, -0.05, -2.7], [0, 0.25, -3.6]], (t) => 0.42 * (1 - t * t) + 0.03, 34, 16), skin);
  top.add(G.ball(22), { ...skin, at: [0, 0.18, 0.72], scale: [1.22, 0.92, 1.3] });
  top.add(G.ball(22), { ...skin, at: [0, 0.2, 0.95 + 0.5 * L], scale: [0.98, 0.56, 1.35 * L] });
  top.add(G.ball(16), { ...gum, at: [0, -0.02, 0.8 + 0.42 * L], scale: [0.84, 0.3, 1.3 * L] });
  low.add(G.ball(20), { ...skin, at: [0, -0.1, 0.42 * L], scale: [0.86, 0.32, 1.35 * L] });
  low.add(G.ball(16), { ...gum, at: [0, -0.01, 0.4 * L], scale: [0.7, 0.2, 1.16 * L] });
  low.add(G.ball(14), { color: "#e8616f", gloss: 1, at: [0, 0.07, 0.36 * L], scale: [0.36, 0.14, 0.86 * L] });
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12 - 0.5) * Math.PI * 1.1, x = Math.sin(a), z = Math.cos(a), size = i % 2 ? 0.2 : 0.28;
    top.add(G.cone(6), { ...bone, at: [x * 0.42, -0.1, 0.84 + 0.42 * L + z * 0.6 * L], rot: [180, 0, 0], scale: [0.15, size, 0.13] });
    low.add(G.cone(6), { ...bone, at: [x * 0.35, 0.1, 0.42 * L + z * 0.55 * L], scale: [0.13, size * 0.85, 0.12] });
  }
  for (const f of [1, -1]) {
    top.add(G.ball(12), { color: b.eye, gloss: 1, glow: b.fin ? 0 : 0.5, at: [f * 0.52, 0.32, 1.02], scale: [0.14, 0.2, 0.2] });
    top.add(G.ball(8), { color: b.fin ? "#ffffff" : "#130d16", glow: b.fin ? 0.8 : 0, at: [f * 0.58, b.fin ? 0.37 : 0.32, 1.07], scale: b.fin ? 0.055 : [0.06, 0.17, 0.08] });
    // An angry brow over it.
    top.add(G.ball(10), { ...plain, at: [f * 0.48, 0.46, 1.04], rot: [22, 0, f * -18], scale: [0.26, 0.12, 0.42] });
    top.add(G.ball(8), { color: "#1a1218", at: [f * 0.15, 0.36, 0.95 + 1.1 * L], scale: [0.09, 0.07, 0.12] });
    if (b.fin) {
      top.add(poly([[0, 0], [1.05, -0.75], [0.8, -0.85], [0, -0.55]], 0.09, 0.03), { ...plain, at: [f * 0.5, -0.2, 0.1], rot: [90, 0, f * -14], scale: [f, 1, 1] });
      for (let i = 0; i < 3; i++) top.add(G.box(0.3), { color: "#2b4a63", at: [f * 0.63, 0.06, 0.4 - i * 0.14], rot: [14, 0, 0], scale: [0.03, 0.36, 0.045] });
    }
    if (b.ears === "ears") top.add(G.cone(5), { ...plain, at: [f * 0.4, 0.86, 0.42], rot: [-20, 0, f * -14], scale: [0.34, 0.66, 0.2] });
    if (b.ears === "horns") top.add(noodle([[f * 0.34, 0.5, 0.6], [f * 0.52, 0.95, 0.2], [f * 0.5, 1.15, -0.45]], (t) => 0.13 * (1 - t) + 0.015, 12, 8), { color: "#f0dcb0", gloss: 0.6 });
  }
  if (b.fin) {
    top.add(poly([[-0.62, 0], [0.5, 0], [-0.42, 1.05], [-0.68, 1.1]], 0.12, 0.05), { ...plain, at: [0, 0.52, -0.5], rot: [0, -90, 0] });
    top.add(poly([[0, 0.12], [-0.75, 1.15], [-0.5, 0.1], [-0.68, -0.7], [0, -0.12]], 0.1, 0.04), { ...plain, at: [0, 0, -2.75], rot: [0, -90, 0] });
  } else if (b.ears) for (let i = 0; i < 10; i++) {
    const z = 0.25 - i * 0.34, t = i / 10, y = 0.12 + 0.15 * Math.cos((z + 1.75) * 3.1) + 0.42 * (1 - t * t);
    top.add(G.cone(4), { ...(b.ears === "horns" ? { color: "#ffb52e", glow: 0.35 } : plain), at: [0, y + 0.1, z], rot: [-28, 0, 0], scale: [0.12, 0.46 - i * 0.025, 0.34] });
  }
  if (b.ears === "horns") for (const f of [1, -1]) {
    top.add(poly([[0, 0], [0.7, 0.75], [2.1, 0.55], [1.55, 0.1], [1.45, -0.35], [0.95, -0.1], [0.7, -0.55], [0.35, -0.2]], 0.06, 0.02), { color: "#7d1f24", gloss: 0.4, at: [f * 0.25, 0.3, -0.55], rot: [62, 0, f * 26], scale: [f, 1, 1] });
    top.add(noodle([[f * 0.25, 0.3, -0.5], [f * 0.9, 0.85, 0], [f * 2.1, 1.25, -0.15]], (t) => 0.09 * (1 - t) + 0.02, 12, 8), plain);
  }
  const body = own(top.build(matter(tint ? { aura: 0.7, auraColor: tint } : {}))), jaw = own(low.build(matter())), node = new Group();
  jaw.position.set(0, -0.1, 0.8);
  node.add(body, jaw);
  return { node, jaw };
}

/** It swims under the floor, breaks through beside its meal, bites in the air and dives back in. */
export const bite: Play = (s: MoveStage) => {
  const b = Object.values(BEASTS).find((x) => x.said.test(s.r.name))!, wet = b.floor === "water" || s.r.el === "water";
  const LEAP = 0.36, HIT = 0.72, HOLD = 0.16, END = 1.36, size = 0.82 + s.big * 1.1, tint = s.r.el === "none" ? null : s.tint;
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.roar(0.7);
  const { node, jaw } = build(b, tint), at = new Vector3(), next = new Vector3(), side = s.side();
  s.root.add(node);
  const splash = (where: Vector3, big: number) => {
    const p = s.w.particles;
    s.rubble(where.clone().setY(0.2), Math.round(12 * big), 10);
    s.dust(where.clone().setY(0.2), Math.round(5 * big), 6, 0.7);
    p.ring(where.clone().setY(0.07), 3.6 * big * size, wet ? "#8fdcff" : "#e8c48c", 0.45);
    if (wet) p.burst({ at: where.clone().setY(0.2), bit: "drop", count: Math.round(26 * big), color: ["#5fc0ff", "#d5f2ff", "#2f9dff"], speed: 11, toward: Y, spread: 0.7, size: 0.42, gravity: 20, life: 0.9 });
    s.scorch(where, 1.1 * size, wet ? "#4fb8ff" : "#ffb35a");
    s.w.cam.shake(0.3 * big);
  };
  /** Where the middle of it is, a leap from one side of the target to the other. */
  const path = (t: number, to: Vector3) => {
    const foot = s.foot(), mouth = 1.5 * size;
    if (t < LEAP) return to.copy(foot).addScaledVector(side, 6.6 - (t / LEAP) * 2.6).setY(-0.62 * size);
    const hang = clamp01((t - HIT) / HOLD), u = t < HIT ? (t - LEAP) / (HIT - LEAP) : 1 + Math.max(0, t - HIT - HOLD) / (HIT - LEAP), high = s.mark().y - 0.05;
    // Up until the bite, a short stop while it shakes, then down again.
    return to.copy(foot).addScaledVector(side, 4 - (4 - mouth) * u - hang * 0.25).setY(-0.62 * size + (high + 0.62 * size) * (u <= 1 ? 1 - (1 - u) * (1 - u) : 1 - (u - 1) * (u - 1) * 1.5));
  };
  s.at(LEAP, () => (splash(path(LEAP, at), 1), s.w.sound.boom()));
  s.at(HIT, () => {
    const p = s.w.particles;
    s.w.sound.smack(1.4);
    s.w.sound.power("crack");
    p.impact(s.skin(0.1), 1.7, s.tint);
    s.sparks(s.skin(), 14);
    if (s.r.el !== "none") p.element(s.r.el, s.mark(), 12, 1.2);
    s.w.cam.shake(0.55);
    s.w.cam.kick(5);
    s.hit(1, true);
  });
  s.at(HIT + HOLD + 0.3, () => splash(s.foot().addScaledVector(side, -2.2 * size), 0.8));
  return () => {
    path(s.t, at);
    path(s.t + 0.03, next);
    const run = s.t < LEAP, held = s.t > HIT && s.t < HIT + HOLD, way = next.clone().sub(at);
    node.visible = s.t < END;
    node.position.copy(at);
    node.scale.setScalar(size);
    if (way.lengthSq() > 1e-6) node.lookAt(at.clone().add(held ? side.clone().negate() : way.normalize()));
    node.rotateZ(held ? Math.sin(s.t * 70) * 0.35 : Math.sin(s.t * 16) * 0.08);
    node.rotateY(Math.sin(s.t * 22) * (run ? 0.12 : 0.04));
    const open = clamp01((s.t - LEAP + 0.05) / 0.2) * (1 - clamp01((s.t - HIT + 0.05) / 0.06));
    jaw.rotation.x = 0.1 + open * 0.95;
    if (run) {
      // Only the back shows, and the floor makes way for it.
      const p = at.clone().setY(0.1);
      s.rubble(p, 1, 5);
      s.dust(p, 1, 3, 0.5);
      if (wet) s.w.particles.burst({ at: p.add(new Vector3(rand(0.5), 0, rand(0.5))), bit: "drop", count: 2, color: ["#5fc0ff", "#d5f2ff"], speed: 5, toward: Y, size: 0.26, gravity: 16, life: 0.5 });
      s.w.cam.shake(0.05);
    }
    s.w.squash(held ? 0.25 : 0);
    return s.t > END + 0.1;
  };
};
