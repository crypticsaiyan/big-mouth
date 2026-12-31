import { Vector3 } from "three";
import { shaft } from "../../fx/shaft";
import { G } from "../../gfx/sculpt";
import type { Play } from "./body";
import { box, follow, inView, lens, rod, strands } from "./heavy-kit";
import { PLAYS } from "./plays";
import { model, own } from "./props";
import { splitHits } from "./split-hits";
import { clamp01, Y } from "./stage";

/** Launch in pairs over the shoulders, fan out, then turn nose first toward the mark. */
export const missiles: Play = (s) => {
  const count = Math.max(5, Math.min(9, s.r.n)), hit = PLAYS.missiles.lands!, party = /firework/i.test(s.r.name);
  const tint = s.r.el === "fire" ? "#ff5a1c" : s.tint, colors = ["#ff5a4a", "#ffd23f", "#35d6e8", "#8a5cff", "#7df0a8"];
  const size = 0.9 + s.big * 0.55, side = s.side(), front = s.ahead(), launch = s.me().addScaledVector(Y, 1.35);
  s.letGo();
  s.w.heroPose("command");
  const impact = splitHits(s, count, 0.4);
  const rockets = strands(s, (g) => {
    rod(g, "#fff6dc", [0, 0, -0.06], 0.14, 0.62, { rot: [90, 0, 0] }, 10);
    g.add(G.cone(10), { color: "#eb2732", rot: [90, 0, 0], at: [0, 0, 0.37], scale: [0.31, 0.26, 0.31] });
    for (const z of [-0.32, 0.15]) rod(g, "#1b2848", [0, 0, z], 0.15, 0.08, { rot: [90, 0, 0] }, 10);
    for (const a of [0, 90]) box(g, "#e52127", [0, 0, -0.36], [0.55, 0.054, 0.25], { rot: [0, 0, a] });
    rod(g, tint, [0, 0, -0.46], 0.14, 0.13, { rot: [90, 0, 0], glow: 0.85 }, 10);
    g.add(G.cone(8), { color: "#fff8a1", glow: 1, at: [0, 0, -0.67], rot: [-90, 0, 0], scale: [0.2, 0.34, 0.2] });
  }, count);
  const live = Array.from({ length: count }, (_, i) => {
    const a = (i % 2 ? -1 : 1) * (1 - Math.floor(i / 2) * 2 / count);
    const start = 0.05 + i * 0.051, end = hit + i * 0.052, target = follow(s, end - 0.04);
    const from = launch.clone().addScaledVector(side, Math.sign(a) * 0.48);
    const bend = from.clone().addScaledVector(side, a * 5.4).addScaledVector(Y, 4.3 - 2.7 * Math.abs(a));
    const goal = new Vector3(), color = party ? colors[i % colors.length]! : tint;
    const aim = () => goal.copy(target.mark).addScaledVector(front, -0.33 * size).addScaledVector(side, a * 0.3 * size);
    s.at(start, () => s.w.sound.rocket(0.38));
    s.at(end, () => {
      aim();
      if (!i) s.explosion(goal, 1.35 + s.big, color);
      else {
        s.w.sound.blast(0.32);
        s.w.particles.explode(goal, 0.72 + s.big * 0.6, color, 0.32);
        s.w.cam.shake(0.13);
      }
      if (party) s.w.particles.burst({ at: goal, bit: "star", count: 16, color: [color, "#ffffff"], speed: 13, size: 0.4, gravity: 9, life: 0.8 });
      impact(goal);
    });
    return { start, end, from, bend, aim, smoke: start };
  });
  const nose = new Vector3(), tail = new Vector3(), exhaust = new Vector3();
  const puff = { at: exhaust, bit: "puff" as const, count: 1, color: ["#e5ebf3", "#ffffff"], speed: 0.65, size: 0.22 * size, gravity: -0.5, grow: 1.3, life: 0.32 };
  return () => {
    let n = 0;
    for (const x of live) {
      if (s.t < x.start || s.t >= x.end) continue;
      const k = (s.t - x.start) / (x.end - x.start), q = 1 - k, goal = x.aim();
      nose.copy(x.from).multiplyScalar(q * q).addScaledVector(x.bend, 2 * k * q).addScaledVector(goal, k * k);
      tail.lerpVectors(x.from, x.bend, k).sub(nose).setLength(size * Math.min(1, k * 10)).add(nose);
      rockets.set(n++, tail, nose, size * Math.min(1, k * 10), k * 5);
      if (s.t >= x.smoke) {
        x.smoke = s.t + 0.032;
        exhaust.lerpVectors(nose, tail, 1.24);
        s.w.particles.burst(puff);
      }
    }
    rockets.mesh.count = n;
    return s.t > hit + (count - 1) * 0.052 + 0.55;
  };
};

/** A jet comes over the roofs. What it drops walks across the ring. */
export const airstrike: Play = (s) => {
  const COUNT = 4, HIT = PLAYS.airstrike.lands!, beam = /orbital|ion|cannon/i.test(s.r.name);
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.warn();
  const spot = follow(s, HIT - 0.05);
  if (beam) {
    const ray = shaft(s.r.el === "fire" ? "#ff8a3a" : s.tint), thin = shaft("#ff2a1c");
    s.root.add(own(ray), own(thin));
    s.at(0.95, () => (s.w.sound.power("pillar"), s.w.flash(0.3)));
    s.at(HIT, () => (s.explosion(spot.foot.clone().setY(1), 2.8 + s.big * 2, s.r.el === "fire" ? "#ff8a3a" : s.tint), s.hit(1, true)));
    const beams = [[ray, 1.15 + s.big], [thin, 0.05]] as const;
    return () => {
      const on = clamp01((s.t - 0.95) / 0.12) * clamp01((1.6 - s.t) / 0.2), at = spot.foot;
      for (const [m, w] of beams) {
        m.position.copy(at).setY(26);
        m.lookAt(at);
        m.scale.set(w, w, 26);
        m.material.uniforms.uK!.value = m === ray ? on : +(s.t < 0.95);
        m.material.uniforms.uT!.value = s.t;
        m.material.uniforms.uLong!.value = 26;
      }
      if (on > 0) s.w.cam.shake(0.08);
      return s.t > 1.93;
    };
  }
  const view = lens(s), plane = model("plane"), scale = 0.91 + s.big * 0.48;
  plane.scale.setScalar(scale);
  s.root.add(plane);
  s.w.sound.rocket(1.4);
  const bombs = strands(s, (g) => {
    g.add(G.pill(), { color: "#253045", rot: [90, 0, 0], scale: [0.39, 1, 0.39] });
    rod(g, "#ffb31f", [0, 0, 0.15], 0.2, 0.14, { rot: [90, 0, 0] }, 10);
    for (const a of [0, 90]) box(g, "#f32d1b", [0, 0, -0.37], [0.55, 0.06, 0.28], { rot: [0, 0, a] });
  }, COUNT);
  const pass = (p: Vector3, t: number) => inView(s, view.at(p, spot.foot, (t - 0.86) * 14 * scale, (3.25 + 0.42 * t) * scale, -1.6 - t * 0.6), 0.7);
  const drops = Array.from({ length: COUNT }, (_, i) => {
    const n = COUNT - 1 - i, hit = HIT - n * 0.1, from = new Vector3(), to = new Vector3();
    s.at(hit - 0.43, () => pass(from, hit - 0.43).addScaledVector(Y, -0.29 * scale));
    const target = () => view.at(to, spot.foot, -n * 1.13 * scale, 0.33, 0);
    s.at(hit, () => {
      target();
      if (!n) {
        s.w.impact(0.055, true);
        s.explosion(to.setY(1), 2.35 + s.big * 1.8);
        s.hit(1, true, to);
      } else {
        s.w.sound.blast(0.5);
        s.w.particles.explode(to.setY(0.7), 1.25, "#ff8a2a", 0.55);
        s.rubble(to, 4, 9);
        s.w.cam.shake(0.2);
      }
    });
    return { from, target, hit };
  });
  const tip = new Vector3(), tail = new Vector3();
  const puff = { at: tail, bit: "puff" as const, count: 1, color: "#ffffff", speed: 0.5, size: 0.45, gravity: 0, grow: 1.5, life: 0.55 };
  return () => {
    pass(plane.position, s.t);
    plane.rotation.set(0.02, view.turn + Math.PI / 2 + 0.045, -0.52 + s.t * 0.26, "YXZ");
    plane.visible = s.t < 1.8;
    if (plane.visible) {
      tail.copy(plane.position).addScaledVector(view.right, -2.5 * scale);
      s.w.particles.burst(puff);
    }
    let n = 0;
    for (const b of drops) {
      const k = 1 + (s.t - b.hit) / 0.43;
      if (k < 0 || k >= 1) continue;
      const to = b.target();
      tip.lerpVectors(b.from, to, k).setY(b.from.y + (to.y - b.from.y) * k * k);
      tail.subVectors(b.from, to).setY(2 * k * (b.from.y - to.y)).setLength(0.93 * scale);
      tip.addScaledVector(tail, -0.5);
      bombs.set(n++, tail.add(tip), tip, scale);
    }
    bombs.mesh.count = n;
    return s.t > 1.96;
  };
};
