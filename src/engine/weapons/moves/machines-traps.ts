import { Group, Vector3 } from "three";
import { G, poly } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece, pop, span } from "./gear-kit";
import { box, dye, follow, GOLD, hazard, INK, IRON, knobs, lens, rod, shineOf, sizeOf, STEEL, wham } from "./heavy-kit";
import { batch, runUp } from "./machines-kit";
import { PLAYS } from "./plays";
import { clamp01, out3, Y } from "./stage";

export const minefield: Play = s => {
  const hit = PLAYS.minefield.lands!, spot = follow(s, hit - 0.06), size = sizeOf(s), view = lens(s);
  const paint = dye(s, "#627742"), hot = s.r.el === "none" ? "#ff4416" : s.tint;
  const { sound, particles, cam } = s.w;
  s.letGo();
  s.w.heroPose("ground");
  const shells = batch(s, 5, g => {
    rod(g, INK.color, [0, 0.1, 0], 0.62, 0.2, {}, 18);
    rod(g, "#ffc321", [0, 0.2, 0], 0.59, 0.08, {}, 18);
    g.add(G.rod(0.4, 0.58, 16), { color: paint, at: [0, 0.32, 0], scale: [1, 0.2, 1] });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      rod(g, IRON.color, [Math.cos(a) * 0.5, 0.34, Math.sin(a) * 0.5], 0.07, 0.15, {}, 6);
    }
    rod(g, INK.color, [0, 0.44, 0], 0.35, 0.09);
    rod(g, "#a00016", [0, 0.5, 0], 0.26, 0.09);
  });
  const bulbs = batch(s, 5, g => {
    rod(g, hot, [0, 0.51, 0], 0.28, 0.19, { glow: 0.6 });
    rod(g, "#fff594", [0, 0.62, 0], 0.16, 0.04, { glow: 1 });
  }, false);
  const mines = Array.from({ length: 5 }, (_, i) => {
    const a = i * Math.PI * 0.4 + 0.26, at = new Vector3(), born = i * 0.065, boom = hit + i * 0.093;
    const place = () => view.at(at, spot.foot, Math.sin(a) * 1.96 * size, 0.12, Math.cos(a) * 1.63 * size);
    s.at(born, () => {
      s.dust(place(), 3, 3);
      sound.piece(i);
    });
    s.at(boom, () => {
      place().y = 0.36 * size;
      particles.explode(at, (i ? 1.14 : 1.55) * size, hot, 0.49);
      particles.ring(at, 1.65 * size, hot, 0.26);
      s.sparks(at, 8, Y);
      s.rubble(at, 5, 8, 0.22);
      sound.blast(i ? 0.42 : 0.9);
      cam.shake(i ? 0.19 : 0.43);
      if (!i) {
        s.w.impact(0.04, true);
        particles.ring(spot.foot, 3.5 * size, hot);
      }
      s.hit(i ? 0.125 : 0.5, i === 4, at);
    });
    return { place, born, boom };
  });
  for (const t of [0.26, 0.48, 0.62, 0.71]) s.at(t, () => sound.tink());
  s.at(0.59, () => s.w.heroPose("call"));
  return () => {
    shells.reset();
    bulbs.reset();
    for (const mine of mines) {
      if (s.t <= mine.born || s.t >= mine.boom) continue;
      const p = clamp01((s.t - mine.born) / 0.23), left = mine.boom - s.t;
      const node = shells.node;
      node.position.copy(mine.place()).setY(size * (Math.sin(p * Math.PI) * 0.55 - (1 - p) * 0.45 + 0.04));
      node.rotation.z = Math.sin(p * Math.PI) * 0.46;
      node.scale.setScalar(size * pop(1.7 * p));
      shells.stamp();
      if (left < 0.085 || Math.sin(32 * Math.sqrt(left + 0.005)) > 0) {
        bulbs.node.position.copy(node.position);
        bulbs.node.rotation.copy(node.rotation);
        bulbs.node.scale.copy(node.scale);
        bulbs.stamp();
      }
    }
    return s.t > hit + 0.63;
  };
};

export const guillotine: Play = s => {
  const hit = PLAYS.guillotine.lands!, size = sizeOf(s), spot = follow(s, hit - 0.06), view = lens(s);
  const wood = dye(s, "#962f19", 0.38), trim = "#e16921", edge = s.r.el === "none" ? "#fcffff" : s.tint;
  s.letGo();
  s.w.heroPose("raise");
  const frame = piece(s, g => {
    for (const f of [-1, 1]) {
      const x = f * 1.32;
      box(g, wood, [x, 2.1, 0], [0.42, 4.2, 0.5]);
      box(g, trim, [x, 0.19, 0], [0.68, 0.38, 1.72]);
      knobs(g, trim, [x, 0.38, 0], 2, 5, 0.3);
      box(g, INK.color, [x - 0.19 * f, 2.04, 0.12], [0.1, 3.8, 0.3]);
      for (const y of [0.52, 3.78]) {
        box(g, IRON.color, [x, y, 0], [0.51, 0.3, 0.56], { metal: 0.6 });
        rod(g, GOLD.color, [x, y, 0.31], 0.1, 0.09, { rot: [90, 0, 0] }, 8);
      }
    }
    box(g, wood, [0, 4.14, 0], [3.37, 0.42, 0.61]);
    knobs(g, wood, [0, 4.35, 0], 10, 2, 0.31);
    hazard(g, [0, 0.14, 0], [2.35, 0.27, 0.54], 11, 0);
    rod(g, GOLD.color, [0, 4.13, 0.37], 0.26, 0.17, { rot: [90, 0, 0] });
    rod(g, INK.color, [0, 4.13, 0.47], 0.11, 0.08, { rot: [90, 0, 0] });
    rod(g, "#d9a058", [0.26, 3.15, 0.34], 0.04, 2);
    g.add(G.ball(10), { color: "#e1231b", at: [0.26, 2.11, 0.34], scale: 0.2 });
  });
  const blade = piece(s, g => {
    g.add(poly([[-1.1, -1.42], [1.1, -0.55], [1.1, 0], [-1.1, 0]], 0.13, 0.02), { color: edge, glow: 0.45 });
    g.add(poly([[-1.1, -1.21], [1.1, -0.34], [1.1, 0], [-1.1, 0]], 0.18, 0.024), { ...STEEL, color: "#627e9c" });
    box(g, INK.color, [0, 0, 0], [2.3, 0.25, 0.38]);
    for (const x of [-0.87, -0.58, 0.58, 0.87]) rod(g, GOLD.color, [x, 0, 0.21], 0.075, 0.08, { rot: [90, 0, 0] }, 8);
  }, shineOf(s));
  const root = new Group();
  s.root.add(root);
  root.add(frame, blade);
  root.rotation.y = view.turn - 0.12;
  s.w.sound.power("chains");
  s.at(0.16, () => s.rubble(spot.foot, 10));
  s.at(0.44, () => s.w.sound.hit("metal", 0.7));
  s.at(hit - 0.2, () => { s.w.heroPose("heave"); s.w.sound.blade(); });
  s.at(hit, () => {
    s.w.impact(0.06, true);
    wham(s, spot.mark, 1.7);
    s.w.sound.bell();
    s.hit(1, true, spot.mark);
  });
  s.at(hit + 0.048, () => {
    for (const f of [-1, 1]) s.sparks(view.at(new Vector3(), spot.foot, f * size, 0.27, 0.26), 9, view.right.clone().multiplyScalar(f));
    s.w.particles.ring(spot.foot, 2.8 * size, edge, 0.25);
  });
  return () => {
    const age = s.t - hit, rise = out3(s.t / 0.39), back = ease((age - 0.24) / 0.26);
    const chop = clamp01((age + 0.17) / 0.215), clang = Math.max(0, age - 0.045);
    root.position.copy(spot.foot).addScaledVector(view.near, -0.18 * size).setY(-5.2 * size * back);
    root.scale.set(size * 1.21, size * 1.085 * rise, size);
    blade.position.y = 3.52 + 0.24 * ease((s.t - 0.35) / 0.23) - 2.84 * chop * chop + 0.13 * Math.sin(clang * 62) * Math.exp(-clang * 13);
    s.w.squash(age < 0 ? 0 : 0.75 * (1 - ease(age / 0.27)));
    return age > 0.51;
  };
};

export const sawblade: Play = s => {
  const hit = PLAYS.sawblade.lands!, size = sizeOf(s), road = runUp(s, hit, 1.23 * size);
  const hot = s.r.el === "none" ? "#ff4314" : s.tint;
  s.letGo();
  s.w.heroPose("call");
  s.w.sound.buzz();
  const wheel = piece(s, g => {
    const teeth: [number, number][] = [];
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9;
      for (const [offset, r] of [[0, 1.04], [0.22, 1.37], [0.26, 1.31], [0.27, 1.04]] as const)
        teeth.push([Math.cos(a + offset) * r, Math.sin(a + offset) * r]);
    }
    g.add(poly(teeth, 0.15, 0.009), { ...STEEL, color: "#edf8ff" });
    const disk = (color: string, r: number, depth: number, glow = 0) => rod(g, color, [0, 0, 0], r, depth, { rot: [90, 0, 0], metal: 0.65, glow }, 32);
    disk("#68758b", 1.02, 0.17);
    disk(INK.color, 0.79, 0.19);
    disk(hot, 0.69, 0.2, 0.32);
    disk(IRON.color, 0.42, 0.26);
    rod(g, GOLD.color, [0, 0, 0], 0.24, 0.38, { rot: [90, 0, 0] }, 6);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      rod(g, INK.color, [0.9 * Math.sin(a), 0.9 * Math.cos(a), 0], 0.09, 0.185, { rot: [90, 0, 0] }, 10);
      box(g, "#fffeb5", [0.55 * Math.sin(a), 0.55 * Math.cos(a), 0], [0.12, 0.24, 0.21], { rot: [0, 0, -45 * i - 25] });
    }
  }, shineOf(s));
  const sparks = batch(s, 14, g => {
    g.add(G.gem(), { color: hot, glow: 0.35, scale: [0.1, 0.1, 1] });
    g.add(G.gem(), { color: "#ffea21", glow: 0.85, scale: [0.076, 0.076, 0.75], at: [0, 0, 0.18] });
  }, false);
  const right = lens(s).right, tail = new Vector3(), tip = new Vector3(), fling = new Vector3();
  const spray = { at: new Vector3(), bit: "star" as const, color: [hot, "#fff263", "#ffffff"], speed: 9, life: 0.24, toward: new Vector3(), size: 0.39, count: 2, spread: 0.51 };
  s.at(0.25, () => { s.w.heroPose("push"); s.w.sound.rocket(0.72); });
  s.at(hit - 0.08, () => s.w.sound.power("slash"));
  s.at(hit, () => {
    wham(s, road.spot.mark, 1.5);
    s.w.impact(0.043, true);
    s.sparks(road.spot.mark, 16, Y, spray.color);
    s.hit(1, true, road.spot.mark);
  });
  return () => {
    const t = s.t, yaw = road.step(t), k = size * pop(t / 0.23) * (1 - ease((t - hit - 0.23) / 0.23));
    wheel.position.copy(road.at).setY(k * 1.32);
    wheel.rotation.set(0, yaw + Math.PI / 2 + 0.1, t * 15 + t * t * 6, "YXZ");
    wheel.scale.setScalar(k);
    spray.at.copy(road.at).setY(0.1);
    spray.toward.copy(road.way).negate().setY(0.52);
    if (k > 0.15) s.w.particles.burst(spray);
    sparks.reset();
    for (let i = 0; i < 14; i++) {
      const p = (t * (4.8 + i % 4) + i * 0.618) % 1;
      const reach = p * k * (1.38 + 0.56 * Math.cos(i * 7));
      fling.copy(right).multiplyScalar(0.84 + 0.34 * Math.sin(i * 5)).addScaledVector(road.way, -0.47);
      fling.y = 0.42 + (i % 5) * 0.16 - p * 0.39;
      tail.copy(spray.at).addScaledVector(fling, reach * 0.64);
      tip.copy(spray.at).addScaledVector(fling, reach);
      span(sparks.node, tail, tip, k * (1 - p * p), 1);
      sparks.stamp();
    }
    return t > hit + 0.46;
  };
};
