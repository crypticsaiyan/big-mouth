import { Vector3 } from "three";
import { G, poly, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece, pop } from "./gear-kit";
import { box, dye, follow, GOLD, INK, IRON, knobs, lens, rod, strut } from "./heavy-kit";
import { batch } from "./machines-kit";
import { PLAYS } from "./plays";
import { clamp01, Y } from "./stage";

function sails(g: Sculpt, ghost: boolean, trim: string) {
  const ink = ghost ? "#24204a" : "#161629", bone = ghost ? "#63ffce" : "#fff5d6";
  const pole = ghost ? "#534384" : "#683318", cloth = ghost ? "#28b4a1" : "#fff0bd";
  for (const f of [-1, 1]) {
    const x = 1.89 * f;
    rod(g, pole, [x, 2.31, 0], 0.077, 1.91);
    strut(g, pole, [x - 0.79, 3.02, 0], [x + 0.79, 3.02, 0], 0.07);
    for (let i = -2; i <= 2; i++) {
      box(g, i % 2 ? trim : cloth, [x + i * 0.264, 2.47, 0.16], [0.27, 1.06, 0.12], { rot: [-12, 0, 0] });
    }
    strut(g, "#563526", [0, 3.96, -0.18], [f * 2.76, 1.5, -0.43], 0.027);
    rod(g, GOLD.color, [x, 3.27, 0], 0.13, 0.17);
  }
  rod(g, pole, [0, 2.87, 0], 0.11, 3.14);
  strut(g, pole, [-1.31, 3.82, 0.1], [1.31, 3.82, 0.1], 0.092);
  g.add(poly([[-1.33, 1.74], [-1.07, 2.8], [-1.13, 3.8], [1.13, 3.8], [1.05, 2.8], [1.33, 1.74], [0, 1.94]], 0.14, 0.026), { color: ink, at: [0, 0, 0.29] });
  // A skull and crossed bones on the big black sail.
  for (const f of [-1, 1]) {
    strut(g, bone, [-0.78, 2.79 + f * 0.56, 0.4], [0.78, 2.79 - f * 0.56, 0.4], 0.068);
    for (const y of [2.23, 3.35]) g.add(G.ball(8), { color: bone, at: [f * 0.78, y, 0.4], scale: 0.22 });
  }
  box(g, ink, [0, 2.86, 0.48], [1.24, 1.01, 0.09], {}, 0.13);
  box(g, bone, [0, 2.98, 0.57], [1.09, 0.84, 0.16], { glow: 0.14 }, 0.15);
  for (const f of [-1, 1]) box(g, ink, [f * 0.25, 2.97, 0.67], [0.31, 0.32, 0.08], { rot: [0, 0, f * 18] });
  for (let i = -1; i <= 1; i++) box(g, bone, [i * 0.22, 2.5, 0.57], [0.17, 0.34, 0.15]);
  box(g, trim, [0.59, 4.21, 0], [1.27, 0.43, 0.11]);
  strut(g, pole, [-2.64, 1.32, 0], [-3.81, 2.16, 0], 0.085);
  box(g, trim, [2.45, 1.68, 0], [1.05, 0.48, 1.31]);
  for (let i = 0; i < 3; i++) box(g, "#ffdb55", [2.13 + i * 0.31, 1.69, 0.66], [0.21, 0.22, 0.08], { glow: 0.7 });
}

function bridge(g: Sculpt) {
  for (const f of [-1, 1]) {
    box(g, IRON.color, [f * 1.91, 1.63, 0], [1.13, 0.45, 1.04]);
    for (const z of [-0.29, 0.29]) strut(g, INK.color, [f * 1.9, 1.7, z], [f * 3.29, 2.21, z], 0.11);
    rod(g, IRON.color, [0.84 * f, 2.17, -0.32], 0.29, 1.37);
    rod(g, INK.color, [0.84 * f, 2.85, -0.32], 0.32, 0.29);
  }
  box(g, "#8996ac", [0, 1.97, 0], [1.54, 1.11, 1.12]);
  box(g, "#21314c", [0, 2.66, 0], [1.83, 0.44, 1.21]);
  box(g, "#bcc7d7", [0, 2.98, 0], [1.88, 0.22, 1.26]);
  for (let i = -2; i <= 2; i++) box(g, "#75e5ff", [i * 0.34, 2.67, 0.61], [0.25, 0.21, 0.08], { glow: 0.5 });
  rod(g, INK.color, [0, 3.54, 0], 0.085, 1.11);
  box(g, "#a9bcd8", [0, 3.83, 0], [1.1, 0.34, 0.18], { rot: [0, 29, 0] });
  box(g, "#ff2b22", [0, 4.12, 0], [0.14, 0.2, 0.14], { glow: 0.69 });
}

export const broadside: Play = s => {
  const hit = PLAYS.broadside.lands!, flight = 0.29, period = 0.106, start = hit - flight;
  const navy = /battle ?ship|war ?ship|navy|naval|destroyer/i.test(s.r.name), ghost = s.r.el === "dark";
  const hull = ghost ? "#332856" : navy ? "#64758c" : "#873b18", trim = ghost ? "#35ecbe" : dye(s, "#e62215");
  const rail = ghost ? "#6bffda" : navy ? "#ccd8ea" : "#ffbd21", hot = ghost ? "#66ffd3" : s.r.el === "none" ? "#ff8c16" : s.tint;
  const { sound, particles, cam } = s.w, size = 0.62 + 0.36 * s.big;
  const spot = follow(s, hit - 0.06), view = lens(s);
  const park = s.me().setY(0).addScaledVector(view.right, 3.24 + s.big).addScaledVector(s.ahead(), -0.16);
  s.letGo();
  s.w.heroPose("call");
  sound.boom();
  if (ghost) sound.power("dark");
  const ship = piece(s, g => {
    g.add(poly([[-3.35, 1.51], [-2.4, 0.05], [2.39, 0.05], [3.13, 1.51]], 1.49, 0.07), { color: hull });
    box(g, rail, [-0.08, 1.42, 0], [6.47, 0.19, 1.69]);
    box(g, trim, [0, 0.29, 0], [5.18, 0.23, 1.58]);
    box(g, rail, [0, 0.48, 0], [5.49, 0.09, 1.58]);
    knobs(g, rail, [-0.08, 1.52, 0.65], 17, 1, 0.37);
    for (let i = -2; i <= 2; i++) {
      box(g, INK.color, [i, 0.93, 0.77], [0.83, 0.76, 0.15]);
      box(g, trim, [i, 1.32, 0.93], [0.85, 0.13, 0.37], { rot: [-22, 0, 0] });
    }
    if (navy) bridge(g);
    else sails(g, ghost, trim);
  }, ghost ? { aura: 0.84, auraColor: hot } : {});
  const guns = batch(s, 5, g => {
    rod(g, "#282837", [0, 0, 0.37], 0.28, 0.99, { rot: [90, 0, 0] });
    rod(g, rail, [0, 0, 0.71], 0.31, 0.1, { rot: [90, 0, 0] });
    rod(g, INK.color, [0, 0, 0.89], 0.32, 0.23, { rot: [90, 0, 0] });
  });
  const balls = batch(s, 5, g => {
    g.add(G.ball(12), { color: ghost ? trim : "#292334", metal: 0.66, gloss: 1, scale: 0.71 });
    rod(g, hot, [0, 0, 0], 0.32, 0.12, { glow: 0.5 });
  });
  const smoke = (at: Vector3) => particles.burst({ at, bit: "puff", count: 5, color: ghost ? ["#34cca8", "#28213c"] : ["#ffe9d4", "#a69b98"], speed: 3.9, life: 0.61, size: 0.47, grow: 1.7, gravity: -2 });
  s.at(0.13, () => { s.rubble(park, 14); s.dust(park, 13); cam.shake(0.42); });
  s.at(0.44, () => sound.bell());
  s.at(0.58, () => s.w.heroPose("command"));
  const volley = Array.from({ length: 5 }, (_, i) => {
    const from = new Vector3(), when = start + period * i;
    s.at(when, () => {
      sound.shot(1.56);
      cam.shake(0.29);
      particles.explode(from, 0.72 * size, hot, 0.34);
      smoke(from);
    });
    s.at(hit + period * i, () => {
      const at = spot.mark.clone().addScaledVector(view.right, 0.32 * Math.sin(i * 4));
      if (!i) s.w.impact(0.047, true);
      sound.blast(i ? 0.44 : 0.86);
      particles.explode(at, (i === 4 ? 2 : 1.28) * size, hot, 0.46);
      s.sparks(at, 6, Y);
      s.hit(i ? 0.125 : 0.5, i === 4, at);
    });
    return { when, from };
  });
  s.at(1.41, () => { s.dust(park, 12); sound.power("wave"); });
  const p = new Vector3();
  const trail = { at: p, bit: "star" as const, size: 0.23, color: [hot, rail], speed: 2.7, count: 2, life: 0.17 };
  return () => {
    const t = s.t, rise = pop(t / 0.54), sink = ease((t - 1.31) / 0.58);
    const kick = t < start || t > start + 5 * period ? 0 : 1 - ((t - start) % period) / period;
    ship.scale.setScalar(size);
    ship.position.copy(park).setY((4.7 * (rise - 1) - sink * 5.72 + 0.04 * Math.sin(t * 14)) * size);
    ship.rotation.set(-0.09 * kick, view.turn - 0.33, 0.22 * (1 - rise) - 0.43 * sink + 0.024 * Math.sin(11 * t), "YXZ");
    ship.updateMatrixWorld();
    guns.reset();
    balls.reset();
    for (let i = 0; i < 5; i++) {
      const shot = volley[i]!, age = t - shot.when, gun = guns.node;
      gun.position.set(i - 2, 0.93, 0.73).applyMatrix4(ship.matrixWorld);
      gun.quaternion.copy(ship.quaternion);
      gun.rotateY(-0.82 - 0.04 * (i - 2));
      gun.rotateX(-0.31);
      gun.scale.set(size, size, size * (age < 0 ? 1 : 0.98 - 0.55 * (1 - ease(age / 0.23))));
      guns.stamp();
      if (age < 0) shot.from.set(0, 0, 1).applyMatrix4(gun.matrix);
      if (age < 0 || age > flight) continue;
      const k = clamp01(age / flight);
      p.lerpVectors(shot.from, spot.mark, k).addScaledVector(Y, 1.65 * Math.sin(k * Math.PI));
      balls.node.position.copy(p);
      balls.node.rotation.x = age * 19;
      balls.node.scale.setScalar(size);
      balls.stamp();
      particles.burst(trail);
    }
    return t > 1.91;
  };
};
