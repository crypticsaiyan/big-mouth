import { G, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, pop } from "./gear-kit";
import { dye, shineOf } from "./heavy-kit";
import { anchor, block, flock, land } from "./hunters-kit";
import { PLAYS } from "./plays";
import type { MoveStage } from "./stage";

interface Dead { kind: "zombie" | "skeleton" | "mummy"; skin: string; cloth: string; legs: string; dark: string; eye: string }
const deadOf = (s: MoveStage): Dead => {
  const { name } = s.r, eye = s.r.el === "none" ? "#ffd23f" : s.tint;
  if (/skeleton|bone/i.test(name)) return { kind: "skeleton", skin: dye(s, "#f3ecd8", 0.3), cloth: "#f3ecd8", legs: "#f3ecd8", dark: "#2a2430", eye };
  if (/mumm/i.test(name)) return { kind: "mummy", skin: dye(s, "#e8d8ae", 0.3), cloth: "#c9b483", legs: "#e8d8ae", dark: "#3a2c22", eye };
  return { kind: "zombie", skin: dye(s, "#8fc46a", 0.45), cloth: "#4f7fb8", legs: "#5b4a7a", dark: "#2c3a24", eye: "#ff3b30" };
};

/** Somebody who should be lying down, about two meters tall, looking along +Z. The arms come apart. */
function body(g: Sculpt, d: Dead): void {
  const bone = d.kind === "skeleton";
  for (const f of [-1, 1]) {
    block(g, d.dark, [f * 0.18, 0.07, 0.05], [0.3, 0.14, 0.42]);
    if (bone) block(g, d.skin, [f * 0.17, 0.5, 0], [0.13, 0.82, 0.13]);
    else block(g, f > 0 ? d.skin : d.legs, [f * 0.18, f > 0 ? 0.32 : 0.5, 0], f > 0 ? [0.22, 0.42, 0.24] : [0.28, 0.8, 0.32]);
  }
  if (!bone && d.kind === "zombie") block(g, d.legs, [0.18, 0.7, 0], [0.29, 0.42, 0.33]);
  else if (d.kind === "mummy") block(g, d.legs, [0.18, 0.62, 0], [0.28, 0.66, 0.32]);
  block(g, bone ? d.skin : d.legs, [0, 0.93, 0], bone ? [0.5, 0.18, 0.3] : [0.66, 0.24, 0.38]);
  if (bone) {
    block(g, d.dark, [0, 1.3, 0], [0.36, 0.56, 0.2]);
    for (let i = 0; i < 4; i++) block(g, d.skin, [0, 1.1 + i * 0.13, 0.02], [0.62 - i * 0.03, 0.07, 0.36]);
    block(g, d.skin, [0, 1.3, -0.1], [0.1, 0.7, 0.1]);
  } else {
    block(g, d.cloth, [0, 1.3, 0], [0.78, 0.64, 0.44]);
    if (d.kind === "zombie") {
      block(g, d.skin, [0.16, 1.2, 0.21], [0.22, 0.2, 0.05]);
      block(g, "#8a3b2c", [-0.2, 1.42, 0.21], [0.12, 0.12, 0.04]);
      block(g, d.cloth, [0.12, 0.98, 0.1], [0.3, 0.16, 0.3], [0, 0, 18]);
    }
  }
  block(g, d.skin, [0, 1.66, 0], [0.24, 0.16, 0.24]);
  // The head hangs to one side.
  const head: [number, number, number] = [0.03, 1.94, 0.04];
  block(g, d.skin, head, [0.62, 0.58, 0.58], [0, 0, -9]);
  if (d.kind === "zombie") {
    block(g, d.dark, [0.0, 2.25, 0.02], [0.66, 0.12, 0.62], [0, 0, -9]);
    g.add(G.ball(12), { color: "#fffdf4", gloss: 0.9, at: [-0.14, 2.0, 0.31], scale: [0.22, 0.22, 0.1] });
    g.add(G.ball(8), { color: "#130d16", at: [-0.12, 1.99, 0.36], scale: 0.08 });
    g.add(G.ball(8), { color: d.eye, glow: 0.6, at: [0.17, 1.96, 0.32], scale: [0.11, 0.08, 0.06] });
    block(g, "#3a1622", [0.02, 1.78, 0.3], [0.34, 0.12, 0.05], [0, 0, -9]);
    for (const x of [-0.07, 0.08]) block(g, "#fffdf4", [x, 1.82, 0.32], [0.07, 0.06, 0.04]);
  } else {
    for (const f of [-1, 1]) {
      block(g, d.dark, [f * 0.15, 1.99, 0.3], [0.18, bone ? 0.18 : 0.07, 0.06]);
      g.add(G.ball(8), { color: d.eye, glow: 1, at: [f * 0.15, 1.99, 0.33], scale: 0.07 });
    }
    if (bone) for (let i = -2; i <= 2; i++) block(g, i % 2 ? d.dark : d.skin, [i * 0.07, 1.74, 0.29], [0.06, 0.1, 0.05]);
    else for (const y of [1.08, 1.24, 1.4, 1.52, 1.78, 2.12]) block(g, d.cloth, [0, y, 0], [y > 1.7 ? 0.64 : 0.8, 0.04, y > 1.7 ? 0.6 : 0.46], [0, 0, y * 40 % 12 - 6]);
  }
  g.add(G.rod(0.5, 0.5, 10), { color: d.skin, gloss: 0.6, at: [0.05, 2.28, 0.04], scale: [0.2, 0.08, 0.2] });
}
/** Both arms reach out along +Z from the shoulders at the origin. */
function arms(g: Sculpt, d: Dead): void {
  const bone = d.kind === "skeleton";
  for (const f of [-1, 1]) {
    block(g, bone ? d.skin : d.cloth, [f * 0.5, 0, 0.16], bone ? [0.12, 0.12, 0.42] : [0.25, 0.25, 0.42]);
    block(g, d.skin, [f * 0.5, -0.02, 0.56], bone ? [0.1, 0.1, 0.44] : [0.2, 0.2, 0.46]);
    block(g, d.skin, [f * 0.5, -0.03, 0.88], [0.26, 0.2, 0.24]);
    for (const x of [-0.07, 0.07]) block(g, d.skin, [f * 0.5 + x, -0.05, 1.04], [0.06, 0.08, 0.14]);
    if (d.kind === "mummy") block(g, "#c9b483", [f * 0.5, -0.12, 0.42], [0.06, 0.3, 0.06], [20, 0, 0]);
  }
}

const SLOTS = [84, -84, 136, -136, 180].map((a) => (a * Math.PI) / 180);

/** Hands break through the floor, the dead climb out, shuffle in with their arms out, grab, and sink back. */
export const zombies: Play = (s) => {
  const HIT = PLAYS.zombies.lands!, SINK = 1.12, END = 1.5, d = deadOf(s), size = 0.8 + 0.85 * s.big, look = shineOf(s);
  const root = anchor(s, HIT, size);
  s.letGo();
  s.w.heroPose("raise");
  s.w.sound.power("rift");
  const holes = flock(root, (g) => {
    g.add(G.rod(0.5, 0.5, 18), { color: "#2a1f1a", at: [0, 0.02, 0], scale: [1.5, 0.04, 1.5] });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      block(g, i % 2 ? "#c79f72" : "#a87c55", [Math.sin(a) * 0.7, 0.06, Math.cos(a) * 0.7], [0.3, 0.14, 0.22], [8, i * 51, 6]);
    }
  }, SLOTS.length);
  const bodies = flock(root, (g) => body(g, d), SLOTS.length, look), hands = flock(root, (g) => arms(g, d), SLOTS.length, look);
  bodies.nodes.forEach((n, i) => {
    n.add(hands.nodes[i]!);
    hands.nodes[i]!.position.set(0, 1.42, 0);
  });
  SLOTS.forEach((_, i) => s.at(0.1 + i * 0.06, () => {
    const at = root.localToWorld(holes.nodes[i]!.position.clone()).setY(0.2);
    s.rubble(at, 5, 6, 0.24);
    s.dust(at, 3, 4, 0.5);
    s.w.sound.hit("stone", 0.4);
    if (i === 2) s.w.cam.shake(0.15);
  }));
  for (let i = 0; i < 4; i++) s.at(0.52 + i * 0.09, () => s.w.sound.footstep(0.7));
  s.at(0.45, () => (s.w.heroPose("command"), s.w.sound.roar(0.4)));
  s.at(HIT, () => {
    const at = s.mark();
    land(s, at, 1.5);
    s.w.sound.power("crack");
    s.hit(1, true, at);
  });
  s.at(SINK, () => s.w.sound.whoosh(0.8));
  return () => {
    const t = s.t, grab = ease((t - HIT + 0.1) / 0.1), down = ease((t - SINK) / 0.32);
    SLOTS.forEach((a, i) => {
      // First only the hands, clawing at the air, then the rest climbs out.
      const lag = i * 0.04, hand = ease((t - 0.08 - lag) / 0.12), rise = 0.3 * hand + 0.7 * ease((t - 0.3 - lag) / 0.24), walk = ease((t - 0.5 - lag * 0.5) / (HIT - 0.55));
      const r = 2.25 - 1.28 * walk - 0.16 * grab, beat = t * 15 + i * 1.7, step = walk > 0 && walk < 1 ? 1 : 0;
      const n = bodies.nodes[i]!, h = holes.nodes[i]!;
      h.position.set(Math.sin(a) * 2.25, 0, Math.cos(a) * 2.25);
      h.scale.setScalar(pop((t - 0.08 - lag) / 0.16) * (1 - ease((t - END + 0.16) / 0.14)) + 0.001);
      n.position.set(Math.sin(a) * r, -2.45 * (1 - rise) + (rise < 0.4 ? Math.sin(t * 40 + i) * 0.05 : 0) - 2.5 * down + Math.abs(Math.sin(beat)) * 0.07 * step, Math.cos(a) * r);
      const held = t > HIT && t < SINK ? Math.sin(t * 60 + i) * 0.06 : 0;
      n.rotation.set(0.32 * grab + (1 - rise) * -0.2, a + Math.PI + Math.sin(beat * 0.5) * 0.12 * step, Math.sin(beat) * 0.16 * step + 0.12 * Math.sin(i * 2.3) + held, "YXZ");
      // Up to the sky while they climb, out in front for the walk, down onto the shoulders for the grab.
      hands.nodes[i]!.rotation.x = -1.45 * (1 - ease((t - 0.46 - lag) / 0.16)) + 0.25 * grab + Math.sin(beat * 0.5 + 1) * 0.08 * step;
      n.visible = t < END;
      n.scale.setScalar(t < END ? 1 : 0.001);
    });
    bodies.sync();
    hands.sync();
    holes.sync();
    s.w.squash(t > HIT && t < SINK ? 0.18 + 0.08 * Math.sin(t * 40) : 0);
    return t > END;
  };
};
