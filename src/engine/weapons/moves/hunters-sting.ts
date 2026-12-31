import { Group, Vector3 } from "three";
import { G, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece, span } from "./gear-kit";
import { dye, shineOf, strut } from "./heavy-kit";
import { anchor, block, flock, land, spike } from "./hunters-kit";
import { PLAYS } from "./plays";
import { clamp01, type MoveStage } from "./stage";

type Kind = "scorpion" | "crab" | "lobster";
interface Shell { kind: Kind; shell: string; edge: string; under: string; hot: string }
const shellOf = (s: MoveStage): Shell => {
  const kind: Kind = /lobster/i.test(s.r.name) ? "lobster" : /crab/i.test(s.r.name) ? "crab" : "scorpion", hot = s.r.el === "none" ? "#9dff3a" : s.tint;
  if (kind === "crab") return { kind, shell: dye(s, "#ff5a36", 0.4), edge: "#c8321c", under: "#ffd0a0", hot };
  if (kind === "lobster") return { kind, shell: dye(s, "#d1301f", 0.4), edge: "#8a1a12", under: "#ffb38a", hot };
  return { kind, shell: "#2e2540", edge: "#54426e", under: "#1c1626", hot };
};

/** The body and the arms up to the wrists. It looks along +Z, the wrists at x = ±0.62, z = 1.15. */
function hull(g: Sculpt, c: Shell): void {
  const wide = c.kind === "crab";
  if (wide) {
    g.add(G.ball(18), { color: c.shell, gloss: 0.8, at: [0, 0.5, 0.1], scale: [1.7, 0.6, 1.15] });
    g.add(G.ball(14), { color: c.under, at: [0, 0.36, 0.12], scale: [1.5, 0.3, 1.0] });
  } else {
    block(g, c.shell, [0, 0.45, 0.2], [0.9, 0.38, 0.8]);
    for (let i = 0; i < 3; i++) block(g, i % 2 ? c.edge : c.shell, [0, 0.44, -0.34 - i * 0.3], [0.84 - i * 0.08, 0.34, 0.34]);
  }
  block(g, c.shell, [0, 0.5, 0.66], [0.6, 0.3, 0.4]);
  for (const f of [-1, 1]) {
    // Eyes on stalks for the sea, flat and shining for the desert.
    if (c.kind === "scorpion") g.add(G.ball(10), { color: c.hot, glow: 0.9, at: [f * 0.13, 0.68, 0.78], scale: 0.13 });
    else {
      strut(g, c.edge, [f * 0.16, 0.6, 0.7], [f * 0.24, 0.98, 0.8], 0.04);
      g.add(G.ball(10), { color: "#fffdf4", gloss: 1, at: [f * 0.24, 1.02, 0.8], scale: 0.18 });
      g.add(G.ball(8), { color: "#130d16", at: [f * 0.25, 1.04, 0.88], scale: 0.09 });
    }
    if (c.kind === "lobster") strut(g, c.edge, [f * 0.12, 0.62, 0.84], [f * 0.9, 1.6, 2.2], 0.025);
    strut(g, c.shell, [f * 0.32, 0.48, 0.62], [f * 0.78, 0.62, 0.86], 0.12);
    strut(g, c.shell, [f * 0.78, 0.62, 0.86], [f * 0.62, 0.62, 1.15], 0.11);
  }
}
const leg = (c: Shell) => (g: Sculpt) => {
  strut(g, c.shell, [0, 0, 0], [0.5, 0.2, 0], 0.07);
  strut(g, c.edge, [0.5, 0.2, 0], [0.86, -0.42, 0], 0.05);
};
/** Palm and the finger that does not move, along +Z from the wrist. */
const claw = (c: Shell) => (g: Sculpt) => {
  g.add(G.ball(14), { color: c.shell, gloss: 0.8, at: [0, 0, 0.26], scale: [0.44, 0.36, 0.66] });
  spike(g, c.edge, [0.1, 0, 0.45], [0.05, 0, 1.02], 0.11);
};
const finger = (c: Shell) => (g: Sculpt) => spike(g, c.edge, [0, 0, 0], [0.02, 0, 0.56], 0.1);
const SEG = 5;

/** It scuttles up beside the rival, snaps its claws twice and stings over its own head. Crabs and lobsters pinch instead. */
export const scorpion: Play = (s) => {
  const HIT = PLAYS.scorpion.lands!, BACK = HIT + 0.36, END = HIT + 0.8, c = shellOf(s), sting = c.kind === "scorpion", size = 0.72 + 0.9 * s.big, look = shineOf(s);
  const root = anchor(s, HIT, size), bug = new Group();
  root.add(bug);
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.buzz();
  const stop = new Vector3(1.3, 0, -0.35), from = c.kind === "crab" ? new Vector3(1.4, 0, -4.4) : new Vector3(4.8, 0, -1.3);
  bug.rotation.y = Math.atan2(-stop.x, -stop.z);
  const body = new Group();
  bug.add(body);
  body.add(piece(s, (g) => hull(g, c), look));
  const legs = flock(body, leg(c), 8, look), claws = flock(body, claw(c), 2, look), fingers = flock(body, finger(c), 2, look);
  const tail = c.kind === "crab" ? null : flock(body, (g) => {
    block(g, c.shell, [0, 0, 0], [0.34, 0.3, 1.05]);
    block(g, c.edge, [0, 0.02, 0.4], [0.37, 0.32, 0.12]);
  }, SEG, look);
  const tip = c.kind === "crab" ? null : flock(body, sting ? (g) => {
    g.add(G.ball(14), { color: c.shell, gloss: 0.9, at: [0, 0, 0.3], scale: [0.5, 0.44, 0.62] });
    spike(g, c.hot, [0, 0, 0.5], [0, -0.06, 1.05], 0.11, { glow: 0.8 });
  } : (g) => {
    for (const a of [-50, -25, 0, 25, 50]) g.add(G.ball(10), { color: a ? c.shell : c.edge, at: [Math.sin((a * Math.PI) / 180) * 0.34, 0, -0.55 + Math.cos((a * Math.PI) / 180) * 0.4], rot: [0, a, 0], scale: [0.3, 0.08, 0.55] });
  }, 1, look);
  claws.nodes.forEach((n, i) => {
    n.add(fingers.nodes[i]!);
    fingers.nodes[i]!.position.set(i ? -0.1 : 0.1, 0, 0.45);
  });
  const big = c.kind === "crab" ? [1.0, 1.6] : c.kind === "lobster" ? [1.35, 1.35] : [1.05, 1.05];
  const snaps = sting ? [0.42, 0.56] : [0.4, 0.54];
  for (const t of snaps) s.at(t, () => (s.w.sound.tink(), s.w.sound.blade()));
  for (let i = 0; i < 6; i++) s.at(0.03 + i * 0.06, () => s.w.sound.footstep(0.4));
  s.at(HIT - 0.16, () => (s.w.heroPose("push"), s.w.sound.whoosh(1.2)));
  s.at(HIT, () => {
    const at = s.mark();
    land(s, at, 1.6, sting ? "metal" : "stone");
    if (sting) s.w.particles.burst({ at, bit: "puff", count: 12, color: [c.hot, "#5d7a2c", "#d8ff8a"], speed: 6, size: 0.55, gravity: -2, drag: 3, grow: 1.6, life: 0.7 });
    else s.w.sound.power("crack");
    s.hit(1, true, at);
  });
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), aim = new Vector3();
  return () => {
    const t = s.t, come = ease(t / 0.36), go = ease((t - BACK) / 0.4), walking = (t < 0.38 || (t > BACK && t < END)) ? 1 : 0;
    bug.position.lerpVectors(from, stop, come - go);
    bug.scale.setScalar(t < END - 0.12 ? 1 : Math.max(0.001, (END - t) / 0.12));
    body.position.y = walking * Math.abs(Math.sin(t * 34)) * 0.05;
    body.rotation.z = walking * Math.sin(t * 34) * 0.04;
    legs.nodes.forEach((n, i) => {
      const f = i < 4 ? 1 : -1, j = i % 4, beat = t * 34 + j * 1.6 + (f > 0 ? 0 : Math.PI);
      n.position.set(f * (c.kind === "crab" ? 0.62 : 0.38), 0.42, [0.32, 0.1, -0.12, -0.34][j]!);
      n.rotation.set(0, (f > 0 ? 0 : Math.PI) + f * (1.5 - j) * 0.32 + walking * Math.sin(beat) * 0.32, walking * Math.max(0, Math.cos(beat)) * 0.35, "YXZ");
      n.scale.setScalar(c.kind === "crab" ? 1.25 : 1);
    });
    // Two snaps, then open wide for the blow, and shut on it.
    const snap = snaps.reduce((m, at) => Math.max(m, Math.sin(clamp01((t - at + 0.08) / 0.16) * Math.PI)), 0);
    const reach = sting ? 0 : ease((t - HIT + 0.14) / 0.12) * (1 - ease((t - HIT - 0.22) / 0.14)), open = Math.max(snap, sting ? 0.3 : ease((t - HIT + 0.2) / 0.1) * (1 - ease((t - HIT + 0.02) / 0.04)));
    claws.nodes.forEach((n, i) => {
      const f = i ? 1 : -1;
      n.position.set(f * 0.62, 0.62 + reach * 0.15, 1.15 + reach * 0.45);
      n.rotation.set(-0.15 - snap * 0.25, -f * 0.3 + (c.kind === "crab" && i ? -0.6 * reach : 0), 0, "YXZ");
      n.scale.setScalar(big[i]!);
      fingers.nodes[i]!.rotation.y = f * open * 0.85;
    });
    legs.sync();
    claws.sync();
    fingers.sync();
    if (tail && tip) {
      // Up and over the head, cocked, and down at the rival.
      const cock = ease((t - 0.45) / 0.2), strike = sting ? ease((t - HIT + 0.09) / 0.09) * (1 - ease((t - HIT - 0.2) / 0.25)) : 0;
      let angle = sting ? 0.7 + 0.35 * cock - 0.2 * strike : 0.05, bend = sting ? 0.5 + 0.14 * cock - 0.08 * strike : -0.03;
      const long = sting ? 0.42 + 0.1 * strike : 0.25;
      p.set(0, sting ? 0.46 : 0.42, sting ? -0.9 : -0.62);
      for (let i = 0; i < SEG; i++) {
        a.copy(p);
        p.z -= Math.cos(angle) * long;
        p.y += Math.sin(angle) * long;
        span(tail.nodes[i]!, a, p, 1 - i * 0.09, 1.1);
        angle += bend;
        bend += sting ? 0.02 : 0;
      }
      const end = sting ? 0.85 : 0.6;
      b.copy(p).set(p.x, p.y + Math.sin(angle) * end, p.z - Math.cos(angle) * end);
      if (strike > 0) {
        body.updateWorldMatrix(true, false);
        body.worldToLocal(aim.copy(s.mark()));
        b.lerp(aim.sub(p).clampLength(0, 1.6).add(p), strike);
      }
      span(tip.nodes[0]!, p, b, sting ? 1.3 : 1.4, 1);
      tail.sync();
      tip.sync();
    }
    s.w.squash(!sting && t > HIT && t < HIT + 0.25 ? 0.28 : 0);
    return t > END;
  };
};
