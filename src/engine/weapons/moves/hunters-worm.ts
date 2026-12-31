import { Quaternion, Vector3 } from "three";
import { G, type Sculpt } from "../../gfx/sculpt";
import { crater, type Play } from "./body";
import { ease, path, piece } from "./gear-kit";
import { dye, shineOf } from "./heavy-kit";
import { anchor, block, flock, land, mix, spike } from "./hunters-kit";
import { PLAYS } from "./plays";
import { clamp01, Y } from "./stage";

const SEGMENTS = 8, LINK = 0.74;

/** The open mouth looks up, the rim at the origin: a ring of lips and three rings of teeth that lead down. */
function mouth(g: Sculpt, skin: string, gum: string): void {
  g.add(G.rod(1.02, 0.96, 22), { color: skin, gloss: 0.4, at: [0, -0.5, 0], scale: [1, 1, 1] });
  g.add(G.ring(0.2), { color: skin, gloss: 0.5, rot: [90, 0, 0], scale: [2.3, 2.3, 1.5] });
  g.add(G.rod(0.5, 0.5, 20), { color: gum, gloss: 0.9, at: [0, 0.02, 0], scale: [1.9, 0.06, 1.9] });
  g.add(G.rod(0.5, 0.5, 20), { color: "#2a0c18", at: [0, 0.05, 0], scale: [0.9, 0.04, 0.9] });
  for (let k = 0; k < 3; k++) {
    const n = 14 - k * 3, r = 0.92 - k * 0.22, y = 0.1 - k * 0.03;
    for (let i = 0; i < n; i++) {
      const a = ((i + k * 0.5) / n) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), long = 0.5 - k * 0.1;
      spike(g, "#fffbe8", [x * r, y, z * r], [x * (r - long * 0.75), y + long * 0.75, z * (r - long * 0.75)], 0.08 - k * 0.012, { glow: 0.1 });
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    block(g, mix(skin, "#000000", 0.25), [Math.sin(a) * 1.0, -0.42, Math.cos(a) * 1.0], [0.32, 0.5, 0.16], [0, (a * 180) / Math.PI, 0]);
  }
}
function link(g: Sculpt, skin: string): void {
  g.add(G.rod(0.5, 0.5, 18), { color: skin, gloss: 0.4, scale: [1.45, LINK, 1.45] });
  g.add(G.ring(0.12), { color: mix(skin, "#000000", 0.3), rot: [90, 0, 0], at: [0, LINK / 2, 0], scale: [1.56, 1.56, 1.2] });
}

/** A bump runs under the floor to the rival, the floor bulges, and a worm with a round mouth swallows them from below and spits them out. */
export const sandworm: Play = (s) => {
  const HIT = PLAYS.sandworm.lands!, END = HIT + 0.95, size = 0.74 + 1.15 * s.big, look = shineOf(s);
  const skin = s.r.el === "none" ? "#c99263" : dye(s, "#c99263", 0.55), gum = s.r.el === "fire" ? "#ff6a1f" : "#d2475a";
  const root = anchor(s, HIT, size);
  s.letGo();
  s.w.heroPose("ground");
  s.w.sound.boom();
  const mound = piece(s, (g) => {
    g.add(G.dome(), { color: "#e2c092", gloss: 0.1, scale: [1.7, 1.3, 2.1] });
    for (let i = 0; i < 6; i++) block(g, i % 2 ? "#c79f72" : "#a87c55", [Math.sin(i) * 0.6, 0.18, Math.cos(i * 1.3) * 0.7], [0.26, 0.16, 0.22], [10, i * 40, 12]);
  });
  const head = piece(s, (g) => mouth(g, skin, gum), look), body = flock(root, (g) => link(g, mix(skin, "#ffffff", 0.08)), SEGMENTS, look);
  root.add(mound, head);
  const route = [new Vector3(4.6, 0, 1.6), new Vector3(3, 0, -0.9), new Vector3(1.5, 0, 0.9), new Vector3(0, 0, 0)], times = [0.04, 0.24, 0.42, 0.6];
  const chain = Array.from({ length: SEGMENTS }, (_, i) => new Vector3(0, -1.2 - i * LINK, 0)), up = new Vector3(), at = new Vector3(), q = new Quaternion();
  for (let i = 0; i < 9; i++) s.at(0.06 + i * 0.065, () => (s.w.sound.footstep(0.9), s.w.cam.shake(0.06)));
  s.at(0.6, () => (s.w.sound.power("crack"), s.w.cam.shake(0.25)));
  s.at(HIT - 0.12, () => s.w.heroPose("raise"));
  s.at(HIT, () => {
    const hit = s.mark();
    crater(s, s.foot(), 1.6 + s.big * 1.8);
    land(s, hit, 2, "stone");
    s.w.sound.roar(0.8);
    s.hit(1, true, hit);
  });
  s.at(HIT + 0.34, () => {
    const top = root.localToWorld(head.position.clone()).addScaledVector(Y, 0.3);
    s.w.sound.smack(1.2);
    s.w.particles.burst({ at: top, bit: "drop", count: 18, color: ["#d6f27a", "#a6d43a", "#fff7c8"], speed: 10, toward: Y, spread: 0.5, size: 0.4, gravity: 18, life: 0.8 });
    s.dust(top, 5, 6, 0.8);
  });
  s.at(HIT + 0.62, () => s.dust(root.localToWorld(new Vector3(1.6, 0.2, 0)), 6, 6, 0.8));
  return () => {
    const t = s.t, age = t - HIT;
    // The bump: it runs, it swells under the rival, and it is gone when the floor breaks.
    path(route, times, Math.min(t, 0.6), mound.position);
    const swell = ease((t - 0.6) / 0.2), alive = t < HIT;
    mound.position.y = -0.12 + 0.08 * Math.sin(t * 30) + swell * 0.15;
    mound.rotation.y = t * 3;
    mound.scale.set(1 + swell * 0.6, (0.75 + 0.15 * Math.sin(t * 24)) * (1 + swell * 0.5), 1 + swell * 0.6).multiplyScalar(alive ? Math.min(1, t / 0.1) : 0.001);
    if (alive && t > 0.05 && t < 0.62) {
      at.copy(mound.position).setY(0.15);
      s.dust(root.localToWorld(at), 1, 3, 0.7);
      if (Math.random() < 0.3) s.rubble(root.localToWorld(at.setY(0.3)), 1, 5, 0.22);
    }
    // Up through the rival, a gulp, a spit, and a dive to the side.
    const rise = ease((age + 0.07) / 0.17), dive = ease((age - 0.5) / 0.4), spit = ease((age - 0.3) / 0.06) * (1 - ease((age - 0.42) / 0.1));
    const gulp = ease((age - 0.1) / 0.08) * (1 - ease((age - 0.3) / 0.05));
    head.visible = age > -0.04 && t < END;
    head.position.set(dive * 2.2, -1.4 + rise * 3.6 + spit * 0.5 - dive * 5.2 + Math.sin(dive * Math.PI) * 1.4, -0.3 * rise);
    // Tipped to the lens, so the teeth show.
    head.rotation.set(0.95 * rise * (1 - dive) + 0.1 * Math.sin(t * 9), 0, -dive * 2.3, "YXZ");
    const open = 1 - gulp * 0.72 + spit * 0.15;
    head.scale.set(open * 0.78, 0.78 + gulp * 0.2, open * 0.78);
    up.copy(Y).applyEuler(head.rotation);
    // The body follows its head like a rope.
    at.copy(head.position).addScaledVector(up, -0.78 - LINK / 2);
    for (let i = 0; i < SEGMENTS; i++) {
      const c = chain[i]!, lead = i ? chain[i - 1]! : at;
      if (i === 0) c.copy(at);
      else c.sub(lead).setLength(LINK).add(lead);
      const n = body.nodes[i]!, back = i ? chain[i - 1]! : head.position;
      n.position.copy(c);
      n.quaternion.copy(q.setFromUnitVectors(Y, up.copy(back).sub(c).normalize()));
      // The swallowed lump goes down the throat.
      const lump = Math.exp(-Math.pow(i - (age - 0.15) * 22, 2) * 0.5) * gulp;
      n.scale.set(1 + lump * 0.35 - i * 0.03, 1, 1 + lump * 0.35 - i * 0.03).multiplyScalar(head.visible ? 1 : 0.001);
      up.copy(Y).applyEuler(head.rotation);
    }
    body.sync();
    s.w.squash(age > 0 && age < 0.3 ? 0.3 * clamp01(1 - age / 0.3) : 0);
    return t > END;
  };
};
