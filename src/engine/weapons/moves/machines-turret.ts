import { Group, Vector3 } from "three";
import { G } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece, pop, span } from "./gear-kit";
import { box, dye, follow, GOLD, hazard, INK, IRON, knobs, lens, rod, shineOf, STEEL, strut } from "./heavy-kit";
import { batch } from "./machines-kit";
import { PLAYS } from "./plays";
import { clamp01, Y } from "./stage";

export const turret: Play = s => {
  const hit = PLAYS.turret.lands!, { el } = s.r, laser = el === "light", ice = el === "ice", fire = el === "fire";
  const flight = laser ? 0.035 : 0.14, start = hit - flight, period = 0.065, end = hit + 11 * period;
  const size = 0.94 + s.big * 0.42, look = shineOf(s), paint = dye(s, "#ffaf12"), eye = el === "none" ? "#ff180e" : s.tint;
  const { sound, particles } = s.w, spot = follow(s, hit - 0.05), view = lens(s);
  s.letGo();
  s.w.heroPose("command");
  sound.power("chains");
  const park = s.me().setY(0).addScaledVector(view.right, 2.96 + s.big).addScaledVector(s.ahead(), 1.62);
  const feet = piece(s, g => {
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3, x = Math.sin(angle) * 1.04, z = Math.cos(angle) * 1.04;
      strut(g, INK.color, [0, 1.05, 0], [x, 0.1, z], 0.13, IRON);
      strut(g, paint, [0, 1.07, 0], [x * 0.63, 0.5, z * 0.63], 0.18);
      box(g, INK.color, [x, 0.11, z], [0.45, 0.22, 0.48]);
      rod(g, STEEL.color, [x, 0.24, z], 0.11, 0.08, { metal: 1 }, 8);
    }
    rod(g, INK.color, [0, 1.06, 0], 0.44, 0.26);
    rod(g, paint, [0, 1.17, 0], 0.47, 0.08);
    rod(g, IRON.color, [0, 1.29, 0], 0.31, 0.23);
  });
  feet.position.copy(park);
  feet.rotation.y = view.turn + Math.PI;
  const head = new Group();
  s.root.add(head);
  head.add(piece(s, g => {
    box(g, paint, [0, 0, -0.12], [1.38, 0.85, 1.45], {}, 0.13);
    knobs(g, paint, [0, 0.42, -0.58], 4, 1, 0.29);
    box(g, INK.color, [0, 0, -0.84], [1.08, 0.55, 0.16]);
    hazard(g, [0, 0, -0.94], [0.85, 0.21, 0.08], 7, 0);
    for (const f of [-1, 1]) {
      box(g, IRON.color, [f * 0.67, -0.04, -0.26], [0.22, 0.62, 0.84]);
      for (let i = 0; i < 3; i++) box(g, INK.color, [f * 0.8, 0.02, -0.49 + i * 0.23], [0.06, 0.31, 0.1], { rot: [-18, 0, 0] });
    }
    box(g, INK.color, [0, 0.66, 0.12], [0.92, 0.56, 0.68], {}, 0.13);
    rod(g, IRON.color, [0, 0.67, 0.46], 0.32, 0.24, { rot: [90, 0, 0] });
    rod(g, STEEL.color, [0, 0, 0.62], 0.42, 0.24, { rot: [90, 0, 0] });
  }, look));
  const sensor = piece(s, g => {
    g.add(G.ball(14), { color: eye, glow: 0.65, scale: [0.51, 0.51, 0.29] });
    g.add(G.ball(10), { color: "#fff5bf", glow: 1, scale: 0.16, at: [0.05, 0.07, 0.11] });
    rod(g, eye, [0, 0, -0.81], 0.19, 0.08, { glow: 0.7, rot: [90, 0, 0] });
    for (const f of [-1, 1]) box(g, eye, [0.47 * f, 0, -0.43], [0.075, 0.2, 0.53], { glow: 0.78 });
  });
  head.add(sensor);
  sensor.position.set(0, 0.67, 0.57);
  const barrel = piece(s, g => {
    for (let i = 0; i < 4; i++) {
      const x = Math.sin(i * Math.PI / 2) * 0.2, y = Math.cos(i * Math.PI / 2) * 0.2;
      rod(g, IRON.color, [x, y, 0.52], 0.119, 1.37, { rot: [90, 0, 0] }, 10);
      rod(g, INK.color, [x, y, 1.21], 0.085, 0.04, { rot: [90, 0, 0] }, 10);
    }
    for (const z of [0.23, 1.04]) rod(g, INK.color, [0, 0, z], 0.36, 0.19, { rot: [90, 0, 0] });
    rod(g, paint, [0, 0, 0.94], 0.365, 0.08, { rot: [90, 0, 0] });
  }, look);
  head.add(barrel);
  const rounds = batch(s, 12, g => {
    if (ice) {
      g.add(G.cone(6), { color: "#5cd5ff", glow: 0.33, scale: [0.35, 1, 0.35], rot: [90, 0, 0] });
      g.add(G.cone(5), { color: "#dcffff", glow: 0.68, scale: [0.25, 0.82, 0.25], rot: [90, 0, 0], at: [0.09, 0, 0] });
    } else if (fire) {
      g.add(G.gem(1), { color: "#ff5606", glow: 0.5, scale: [0.6, 0.6, 1] });
      g.add(G.gem(1), { color: "#ffdd1c", glow: 0.7, scale: [0.44, 0.44, 0.7], at: [0, 0.14, 0.12] });
    } else rod(g, laser ? "#fff163" : s.tint, [0, 0, 0], laser ? 0.085 : 0.055, 1, { glow: 1, rot: [90, 0, 0] }, 8);
  }, false);
  const brass = batch(s, 12, g => {
    rod(g, GOLD.color, [0, 0, 0], 0.079, 0.28, { metal: 1, gloss: 1 }, 8);
    rod(g, "#ffdb58", [0, -0.12, 0], 0.1, 0.05, {}, 8);
    rod(g, INK.color, [0, 0.14, 0], 0.059, 0.01, {}, 8);
  });
  s.at(0.21, () => { s.dust(park, 6); sound.hit("metal", 0.6); });
  s.at(0.43, () => { sound.tink(); s.w.heroPose("push"); });
  if (fire) s.at(start, () => sound.flame(1));
  const shots = Array.from({ length: 12 }, (_, i) => {
    const from = new Vector3(), shell = new Vector3(), to = new Vector3(), when = start + i * period;
    s.at(when, () => {
      barrel.localToWorld(from.set(0, 0, 1.21));
      head.localToWorld(shell.set(-0.74, 0.18, 0));
      to.copy(spot.mark).addScaledVector(view.right, 0.19 * Math.sin(i * 4)).addScaledVector(Y, 0.29 * Math.cos(i * 2.3));
      if (laser) sound.pew();
      else if (!fire) sound.shot(0.62);
      if (ice) sound.tink();
      particles.impact(from, 0.52 * size, s.tint);
    });
    s.at(hit + i * period, () => {
      if (!i) to.copy(spot.mark);
      s.sparks(to, 3);
      if (fire || ice) particles.element(el, to, 2, 0.6);
      s.hit(i ? 0.0625 : 0.3125, i === 11, to);
    });
    return { when, from, shell, to };
  });
  const a = new Vector3(), b = new Vector3();
  const flame = { bit: "flame" as const, at: b, count: 3, color: ["#ff7122", "#ffbf20"], size: 0.53, speed: 1.8, life: 0.28, gravity: -3 };
  return () => {
    const t = s.t, up = pop(t / 0.28), spread = ease(t / 0.22), leave = ease((t - end - 0.09) / 0.32);
    const k = size * (1 - leave), recoil = t < start || t > end ? 0 : 1 - ((t - start) % period) / period;
    feet.scale.set(k * spread, k * up, k * spread);
    head.position.copy(park).setY(k * (1.75 * up - recoil * 0.05));
    head.scale.setScalar(k * pop(t / 0.24));
    head.lookAt(spot.mark);
    head.rotateY((1 - ease((t - 0.16) / 0.3)) * 2.68);
    sensor.scale.y = 0.24 + 0.76 * ease((t - 0.12) / 0.1);
    barrel.position.z = 0.67 - recoil * 0.22;
    barrel.scale.z = ease((t - 0.22) / 0.2);
    barrel.rotation.z = Math.max(0, t - 0.35) * 24;
    rounds.reset();
    brass.reset();
    for (let i = 0; i < shots.length; i++) {
      const shot = shots[i]!, age = t - shot.when;
      if (age < 0 || age > 0.72) continue;
      if (age < flight + (laser ? 0.022 : 0)) {
        const p = clamp01(age / flight);
        a.lerpVectors(shot.from, shot.to, laser ? 0 : Math.max(0, p - 0.37));
        b.lerpVectors(shot.from, shot.to, laser ? 1 : p);
        span(rounds.node, a, b, size, 1);
        rounds.stamp();
        if (fire) particles.burst(flame);
      }
      const c = brass.node;
      c.position.copy(shot.shell).addScaledVector(view.right, age * (2.7 + i % 3)).addScaledVector(view.near, age * Math.sin(i) * 2);
      c.position.y = Math.max(0.1, c.position.y + age * (3 + i % 2 - 13 * age));
      c.rotation.set(age * 18, i, age * 13);
      c.scale.setScalar(size * clamp01((0.72 - age) * 8) * (1 - leave));
      brass.stamp();
    }
    return t > end + 0.41;
  };
};
