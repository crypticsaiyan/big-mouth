import { Vector3 } from "three";
import { G, poly, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, pop } from "./gear-kit";
import { follow, INK, lens, rod, sizeOf, strands, wham } from "./heavy-kit";
import { batch } from "./machines-kit";
import { PLAYS } from "./plays";
import { clamp01, Y } from "./stage";

function flame(g: Sculpt, hot: string) {
  const shape = poly([[-0.51, 0], [-0.56, 0.63], [-0.49, 1.58], [-0.21, 1.21], [-0.24, 2.01], [0.17, 2.61],
    [0.07, 1.88], [0.33, 1.28], [0.52, 1.59], [0.56, 0.65], [0.46, 0]], 0.38, 0.022);
  g.add(shape, { color: hot, glow: 0.25 });
  g.add(shape, { color: "#ff9711", scale: [0.79, 0.74, 1.23], glow: 0.46 });
  g.add(shape, { color: "#ffef3b", scale: [0.58, 0.43, 1.43], glow: 0.58 });
}

function crystal(g: Sculpt) {
  g.add(G.rod(0.43, 0.58, 5), { color: "#1282cd", at: [0, 0.8, 0], scale: [1.08, 1.6, 1] });
  g.add(G.cone(5), { color: "#81e6ff", at: [0, 2.05, 0], scale: [0.94, 0.93, 0.87], glow: 0.2 });
  for (const f of [-1, 1]) {
    g.add(G.cone(5), { color: "#52d8fd", at: [f * 0.2, 0.69, 0.37], scale: [0.71, 1.92, 0.53], rot: [8, 0, -17 * f] });
    g.add(G.gem(), { color: "#d7ffff", at: [f * 0.25, 0.89, 0.56], scale: [0.13, 1.05, 0.12], rot: [6, 0, -17 * f], glow: 0.34 });
  }
}

function pole(g: Sculpt) {
  rod(g, INK.color, [0, 1, 0], 0.112, 2, {}, 8);
  rod(g, "#ffbd08", [0, 0.19, 0], 0.27, 0.38, {}, 8);
  for (let i = 0; i < 3; i++) {
    const y = 0.58 + 0.72 * i;
    rod(g, INK.color, [0, y, 0], 0.21, 0.32, {}, 10);
    rod(g, "#61eaff", [0, y, 0], 0.23, 0.13, { glow: 0.85 }, 10);
  }
  g.add(G.ball(10), { color: "#f6fdff", glow: 0.8, at: [0, 2.34, 0], scale: 0.36 });
}

export const firewall: Play = s => {
  const hit = PLAYS.firewall.lands!, spot = follow(s, hit - 0.055), size = sizeOf(s);
  const { el, name } = s.r, ring = /ring|circle/i.test(name), ice = el === "ice", volts = el === "electric";
  const hot = el === "fire" || el === "none" ? "#ff3106" : s.tint;
  const view = lens(s), home = s.me().setY(0), way = s.ahead(), side = s.side();
  const n = ring ? 16 : volts ? 5 : 9;
  const columns = batch(s, n, volts ? pole : ice ? crystal : g => flame(g, hot), ice || volts);
  const wires = volts ? strands(s, g => {
    const zig = poly([[-0.5, 0], [-0.21, 0.12], [-0.07, -0.07], [0.14, 0.16], [0.26, 0.02], [0.5, 0],
      [0.26, -0.08], [0.14, 0.04], [-0.07, -0.19], [-0.21, 0.02]], 0.07, 0);
    g.add(zig, { color: "#1876ff", rot: [0, 90, 0], glow: 0.66 });
    g.add(zig, { color: "#cfffff", rot: [0, 90, 0], scale: [1, 0.67, 1.6], glow: 1 });
  }, (n - 1) * 3, {}, false) : null;
  const { particles, sound } = s.w;
  s.letGo();
  s.w.heroPose("ground");
  if (ice) sound.power("freeze");
  else if (volts) sound.beam("electric");
  else sound.flame(1.15);
  s.at(0.25, () => { s.w.heroPose("push"); sound.whoosh(1.4); });
  s.at(hit, () => {
    s.w.impact(0.043, true);
    wham(s, spot.mark, 1.32, ice ? "ice" : volts ? "metal" : "stone");
    if (volts) sound.power("lightning");
    else if (ice) sound.power("shatter");
    else sound.boom();
    particles.ring(spot.foot, 3.3 * size, hot);
    s.hit(1, true, spot.mark);
  });
  const middle = new Vector3(), a = new Vector3(), b = new Vector3(), last = new Vector3();
  const embers = { bit: ice ? "snowflake" as const : volts ? "bolt" as const : "flame" as const,
    at: a, count: 1, color: [hot, ice || volts ? "#cfffff" : "#ffb129"], size: 0.49, toward: Y, spread: 0.51, speed: 3.7, gravity: 2, life: 0.41 };
  let frame = 0;
  return () => {
    const age = s.t - hit, p = clamp01((s.t - 0.11) / (hit - 0.11)), out = 1 - ease((age - 0.1) / 0.28);
    const radius = (3.08 - 2.46 * ease((s.t - 0.25) / 0.46)) * size;
    if (!ring) {
      way.subVectors(spot.foot, home).normalize();
      side.crossVectors(way, Y);
      middle.lerpVectors(home, spot.foot, 0.2 + p * p * 0.8).addScaledVector(way, Math.max(age, 0) * 11);
    }
    columns.reset();
    const node = columns.node;
    for (let i = 0; i < n; i++) {
      const x = i - (n - 1) / 2, angle = i * Math.PI * 2 / n;
      const spark = Math.sin(s.t * 22 + i * 4.6);
      const grow = pop((s.t - (volts ? 0 : ring ? i * 0.013 : Math.abs(x) * 0.032)) / 0.26) * out;
      const tall = volts ? 1 : (ice ? 0.91 + 0.18 * Math.cos(i * 4) : 0.94 + 0.15 * spark) * (ring ? 1 - 0.78 * Math.max(0, Math.cos(angle)) : 1 - 0.65 * Math.exp(-x * x * 0.5));
      if (ring) view.at(node.position, spot.foot, Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      else node.position.copy(middle).addScaledVector(side, x * size * (volts ? 1.68 : 0.83));
      node.rotation.set(0, ring ? view.turn + angle : Math.atan2(-way.x, -way.z), volts ? 0 : 0.12 * spark, "YXZ");
      node.scale.set(ring ? radius * 0.42 : size, tall * grow * size, size);
      if (grow > 0) columns.stamp();
      if (wires && i) {
        for (let j = 0; j < 3; j++) {
          const h = node.scale.y * (0.58 + j * 0.72);
          a.copy(last).setY(h);
          b.copy(node.position).setY(h);
          wires.set((i - 1) * 3 + j, a, b, node.scale.y, (Math.floor(s.t * 23) + j + i) % 2 * Math.PI);
        }
      }
      last.copy(node.position);
      if ((frame + i) % 3 === 0 && grow > 0.2) {
        a.copy(node.position).setY(node.scale.y * (1.22 + spark * 0.57));
        particles.burst(embers);
      }
    }
    frame++;
    return age > 0.38;
  };
};
