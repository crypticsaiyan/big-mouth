import { G, lathe, noodle, poly, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { copies, ease, piece, pop, thud } from "./gear-kit";
import { PLAYS } from "./plays";
import { clamp01, type MoveStage } from "./stage";

const ink = "#191435", gold = "#ffab08", mint = "#54ffe0";

function shard(s: MoveStage, g: Sculpt) {
  const glass = /glass|mirror|diamond/i.test(s.r.name);
  const base = glass ? "#0765ce" : "#6e16c7", tip = glass ? "#65faff" : "#ff5ed9";
  g.add(G.rod(0.31, 0.23, 5), { color: base, scale: [1, 0.74, 1], gloss: 1 });
  g.add(G.cone(5), { color: tip, at: [0, 0.63, 0], scale: [0.62, 0.54, 0.62], gloss: 1, glow: 0.23 });
  g.add(G.cone(5), { color: base, at: [0, -0.57, 0], scale: [0.46, 0.41, 0.46], rot: [180, 0, 0] });
  for (let j = 0; j < 5; j++) {
    const a = j * Math.PI * 0.4;
    g.add(G.gem(), { color: j % 2 ? "#fffaff" : tip, at: [0.26 * Math.sin(a), 0.07, 0.26 * Math.cos(a)], scale: [0.105, 0.78, 0.105], glow: 0.42 });
  }
  g.add(G.rod(0.32, 0.32, 5), { color: gold, at: [0, 0.32, 0], scale: [1, 0.08, 1] });
}

function plume(s: MoveStage, g: Sculpt) {
  const dark = s.r.el === "dark", fire = s.r.el === "fire", steel = /steel/i.test(s.r.name);
  const body = dark ? ink : fire ? "#d21e13" : steel ? "#314563" : "#084bb6";
  const edge = dark ? "#a14aff" : fire ? gold : s.r.el === "light" || steel ? "#fff9dc" : "#34edff";
  for (const sign of [-1, 1]) {
    g.add(poly([[0, -0.59], [0.19, -0.4], [0.24, -0.1], [0.11, -0.14], [0.25, 0], [0.22, 0.33], [0, 0.91]], 0.11, 0.02),
      { color: body, scale: [sign, 1, 1], metal: steel ? 0.8 : 0.1 });
    for (let j = 0; j < 3; j++) g.add(poly([[0, 0], [0.2, 0.16], [0.18, 0.25], [0, 0.1]], 0.135, 0.01),
      { color: edge, scale: [sign, 1, 1], at: [0, j * 0.32 - 0.49, 0], glow: 0.15 });
  }
  g.add(G.rod(0.011, 0.052, 7), { color: gold, scale: [1, 1.72, 1], at: [0, -0.07, 0] });
}

function ghost(s: MoveStage, g: Sculpt) {
  const wraith = /wraith|phantom|banshee/i.test(s.r.name), body = wraith ? "#53209f" : "#20e2cc", face = wraith ? mint : ink;
  g.add(lathe([[0.54, -0.32], [0.46, 0.23], [0.38, 0.43], [0.21, 0.55], [0, 0.59]], 14, true), { color: body, glow: 0.16 });
  for (let i = -2; i <= 2; i++) g.add(G.ball(8), { color: body, at: [i * 0.2, -0.31, 0], scale: [0.3, 0.36 + 0.13 * Math.cos(i * 3), 1 - i * i * 0.12] });
  for (const d of [-1, 1]) {
    g.add(G.ball(8), { color: face, at: [d * 0.18, 0.15, 0.42], scale: [0.17, 0.28, 0.14], rot: [0, 0, -d * 23] });
    g.add(G.ball(8), { color: body, at: [d * 0.54, 0, 0.22], scale: [0.28, 0.57, 0.3], rot: [27, 0, -d * 49] });
  }
  g.add(G.ball(8), { color: face, at: [0, -0.14, 0.49], scale: [0.2, 0.27, 0.12] });
  g.add(noodle([[0, -0.24, 0], [0, -0.54, -0.41], [0.23, -0.33, -1.1]], t => 0.33 * (1 - t), 10, 7), { color: body });
}

function star(_: MoveStage, g: Sculpt) {
  const shape = poly(Array.from({ length: 10 }, (_, j) => {
    const a = Math.PI * j / 5, r = j % 2 ? 0.32 : 0.73;
    return [Math.sin(a) * r, Math.cos(a) * r];
  }), 0.27, 0.045);
  g.add(shape, { color: "#e1470a" });
  g.add(shape, { color: "#ffda16", scale: [0.8, 0.8, 1.3], glow: 0.27 });
  for (const d of [-1, 1]) g.add(G.ball(8), { color: ink, at: [d * 0.115, 0.02, 0.18], scale: [0.084, 0.22, 0.07] });
  for (let j = -1; j <= 1; j++) g.add(G.cone(6), { color: j ? "#ff7023" : "#ffe45b", scale: [0.21, j ? 1.54 : 2.36, 0.21], at: [j * 0.22, j ? 0.93 : 1.41, -0.15], glow: 0.43 });
}

const models = { shards: shard, feathers: plume, haunt: ghost, starfall: star };
const LEFT: Record<keyof typeof models, { bit: "star" | "puff" | "shard"; colors: string[] }> = {
  shards: { bit: "shard", colors: ["#ff5ed9", "#8f2bff", "#ffffff"] },
  feathers: { bit: "shard", colors: ["#34edff", "#084bb6", "#ffffff"] },
  haunt: { bit: "puff", colors: ["#20e2cc", "#9ffff2", "#53209f"] },
  starfall: { bit: "star", colors: ["#ffda16", "#ff7023", "#ffffff"] },
};
function volley(kind: keyof typeof models, count: number, delay: number): Play {
  return s => {
    const hit = PLAYS[kind].lands!, end = hit + (count - 1) * delay;
    const ghosts = kind === "haunt", stars = kind === "starfall", wings = kind === "feathers";
    const size = (stars ? 1 : 0.78) + 0.55 * s.big, left = LEFT[kind], forward = s.ahead(), side = s.side(), yaw = Math.atan2(-forward.x, -forward.z);
    const origin = s.me(), goal = s.mark(), nodes = copies(s, piece(s, g => models[kind](s, g)), count);
    s.letGo();
    s.w.heroPose(ghosts ? "call" : stars ? "raise" : wings ? "brace" : "invoke");
    s.w.sound.power("rift");
    s.at(hit - 0.36, () => {
      s.w.heroPose(ghosts ? "command" : stars ? "ground" : wings ? "swing" : "push");
      s.w.sound.whoosh(1.2);
    });
    for (let i = 0; i < count; i++) s.at(hit + delay * i, () => {
      if (!i) goal.copy(s.mark());
      const last = i === count - 1, at = goal.clone();

      if (!i || last) thud(s, at, last ? 1.25 : 0.7, wings ? "metal" : ghosts ? "cloth" : "glass");
      else s.sparks(at, 4);
      // What it leaves behind says what it was.
      const { bit, colors } = left;
      s.w.particles.burst({ at, bit, count: last ? 16 : 4, color: colors, speed: last ? 8 : 5, size: (last ? 0.55 : 0.4) * size, gravity: ghosts ? -3 : 5, drag: 2, life: last ? 0.65 : 0.4 });
      if (last) s.w.particles.ring(s.foot().setY(0.08), 4.2 * size, colors[0]!, 0.35);
      s.hit(1 / count, last, at);
    });
    return () => {
      const t = s.t;
      if (t < hit) s.w.bossAim(goal);
      for (let i = 0; i < count; i++) {
        const node = nodes[i]!, age = t - hit - i * delay, d = i % 2 ? -1 : 1, rank = Math.floor(i / 2);
        const flight = clamp01(1 + age / (stars ? 0.54 : 0.37)), k = flight * flight;
        const grow = pop((t - i * 0.019) / 0.26) * (1 - ease(age / 0.14));
        node.visible = grow > 0;
        if (!node.visible) continue;
        const p = node.position;
        if (stars) {
          const high = (1 - k) * (2.1 + rank * 0.35);
          p.copy(goal).addScaledVector(side, d * high * 0.67 * size);
          p.y += high * size;
          node.rotation.set(-0.2, yaw, -d * 0.59, "YXZ");
        } else if (ghosts) {
          const a = i * 2.51 + t * 3.5;
          p.copy(goal).addScaledVector(side, 3.44 * Math.cos(a) * size).addScaledVector(forward, 2.1 * Math.sin(a) * size);
          p.y += size * (1.1 + Math.sin(2 * a));
          p.lerp(goal, k);
          node.rotation.set(0, yaw - 0.56 * Math.cos(a), 0.29 * Math.sin(a), "YXZ");
        } else {
          const angle = 0.32 + rank * 0.41, fan = wings ? 0.92 + rank * 0.52 : 2.85 * Math.sin(angle);
          p.copy(origin).addScaledVector(side, d * fan * size).addScaledVector(forward, (wings ? 1.6 : 0.7) + flight);
          p.y += 1 + size * (wings ? 2.03 - rank * 0.47 : 2.68 * Math.cos(angle)) + 0.12 * Math.sin(t * 10 + i);
          p.lerp(goal, k);
          node.rotation.set(-1.97 * flight, yaw, -d * ((wings ? 0.23 + rank * 0.29 : angle) - flight * 1.5), "YXZ");
        }
        node.scale.setScalar(size * grow);
      }
      return t > end + 0.29;
    };
  };
}

export const VOLLEY = { shards: volley("shards", 8, 0.055), feathers: volley("feathers", 10, 0.028), haunt: volley("haunt", 5, 0.092), starfall: volley("starfall", 7, 0.083) };
