import { Group, Vector3 } from "three";
import { G, lathe, poly, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, path, piece, pop } from "./gear-kit";
import { beam, box, dye, follow, INK, inView, IRON, knobs, lens, rod, shineOf, sizeOf, STEEL, strands, strut, wham } from "./heavy-kit";
import { clamp01, rand, Y, type MoveStage } from "./stage";

interface Coat { body: string; belly: string; trim: string; war: boolean }
/** Four meters of helicopter, nose along +Z, the middle of the cabin at the origin. */
function airframe(g: Sculpt, c: Coat): void {
  g.add(G.ball(20), { color: c.body, gloss: 0.9, at: [0, 0, 0.1], scale: [1.2, 1.25, 2.3] });
  g.add(G.ball(18), { color: "#123a5c", gloss: 1, at: [0, 0.16, 0.66], scale: [1.02, 0.98, 1.32] });
  g.add(G.ball(12), { color: "#7fe0ff", glow: 0.3, gloss: 1, at: [0.02, 0.42, 0.86], scale: [0.62, 0.36, 0.62] });
  box(g, c.belly, [0, -0.46, 0.15], [0.86, 0.3, 1.7], { gloss: 0.8 }, 0.1);
  box(g, c.body, [0, 0.62, -0.18], [0.66, 0.36, 1.25], { gloss: 0.9 }, 0.12);
  for (const x of [-0.36, 0.36]) rod(g, INK.color, [x, 0.6, -0.72], 0.13, 0.34, { rot: [90, 0, 0] }, 10);
  rod(g, STEEL.color, [0, 0.92, -0.1], 0.08, 0.4, STEEL, 10);
  // Tail boom with a fin and a stripe.
  g.add(G.rod(0.5, 0.24, 14), { color: c.body, gloss: 0.9, rot: [90, 0, 0], at: [0, 0.18, -1.85], scale: [0.6, 2.2, 0.6] });
  rod(g, c.trim, [0, 0.2, -2.2], 0.21, 0.24, { rot: [90, 0, 0] });
  g.add(poly([[-0.3, 0], [0.42, 0], [-0.1, 0.95], [-0.5, 0.95]], 0.12, 0.03), { color: c.trim, gloss: 0.9, rot: [0, -90, 0], at: [0, 0.2, -2.8] });
  box(g, c.trim, [0, 0.24, -2.5], [1.1, 0.08, 0.36], { gloss: 0.9 });
  for (const f of [-1, 1]) {
    strut(g, IRON.color, [f * 0.36, -0.5, 0.6], [f * 0.62, -0.92, 0.62], 0.05, IRON);
    strut(g, IRON.color, [f * 0.36, -0.5, -0.4], [f * 0.62, -0.92, -0.42], 0.05, IRON);
    strut(g, IRON.color, [f * 0.62, -0.94, -0.85], [f * 0.62, -0.94, 1.1], 0.065, IRON);
    // Stub wings with a rocket pod and a red missile.
    box(g, c.body, [f * 0.86, -0.12, 0], [0.8, 0.11, 0.6], { gloss: 0.9 });
    rod(g, c.belly, [f * 1.0, -0.32, 0.08], 0.2, 0.85, { rot: [90, 0, 0] }, 14);
    for (let i = 0; i < 5; i++) rod(g, INK.color, [f * 1.0 + Math.sin(i * 1.257) * 0.11, -0.32 + Math.cos(i * 1.257) * 0.11, 0.5], 0.04, 0.05, { rot: [90, 0, 0] }, 8);
    rod(g, "#f4f7fc", [f * 1.32, -0.2, 0.05], 0.09, 0.8, { rot: [90, 0, 0] }, 10);
    g.add(G.cone(10), { color: "#ff2f2a", gloss: 1, at: [f * 1.32, -0.2, 0.56], rot: [90, 0, 0], scale: [0.18, 0.26, 0.18] });
    if (c.war) {
      // Teeth and an angry eye, as on every plane that means it.
      box(g, "#ff2f2a", [f * 0.33, -0.36, 0.98], [0.3, 0.2, 0.42], { rot: [0, f * 28, 0] });
      for (let i = 0; i < 3; i++) g.add(G.cone(4), { color: "#ffffff", at: [f * (0.5 - i * 0.12), -0.28, 0.86 + i * 0.16], rot: [180, f * 28, 0], scale: [0.13, 0.18, 0.1] });
      g.add(G.ball(10), { color: "#ffffff", gloss: 1, at: [f * 0.5, -0.02, 0.92], scale: [0.14, 0.22, 0.26] });
      g.add(G.ball(8), { color: "#15131c", at: [f * 0.56, -0.03, 0.99], scale: [0.08, 0.12, 0.12] });
    } else g.add(G.ball(10), { color: c.trim, glow: 0.5, at: [f * 0.4, -0.3, 1.02], scale: 0.18 });
  }
  // The gun under the chin.
  g.add(G.ball(12), { ...IRON, at: [0, -0.62, 0.86], scale: 0.4 });
  for (const x of [-0.07, 0.07]) rod(g, INK.color, [x, -0.66, 1.26], 0.05, 0.7, { rot: [90, 0, 0] }, 8);
}
const rotor = (r: number, blades: number, color: string) => (g: Sculpt) => {
  rod(g, INK.color, [0, 0, 0], 0.15, 0.14, {}, 10);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 360, t = (a * Math.PI) / 180;
    box(g, "#2a2d36", [Math.cos(t) * r * 0.5, 0.03, -Math.sin(t) * r * 0.5], [r, 0.05, 0.2], { rot: [0, a, 0] });
    box(g, color, [Math.cos(t) * r * 0.92, 0.035, -Math.sin(t) * r * 0.92], [r * 0.17, 0.056, 0.21], { rot: [0, a, 0] });
  }
};
/** What the eye sees of blades that turn too fast. */
const blur = (s: MoveStage, r: number) => piece(s, (g) => void g.add(G.rod(0.5, 0.5, 28), { color: "#4a5268", scale: [r * 2, 0.012, r * 2] }), { transparent: true, opacity: 0.24 });

const jet = (body: string, trim: string) => (g: Sculpt) => {
  g.add(lathe([[0.3, -1.9], [0.38, -1.2], [0.4, 0.2], [0.3, 1.1], [0.14, 1.8], [0.02, 2.2]], 16, true), { color: body, gloss: 0.9, rot: [90, 0, 0] });
  g.add(G.ball(14), { color: "#123a5c", gloss: 1, at: [0, 0.3, 0.72], scale: [0.4, 0.46, 1.2] });
  g.add(poly([[0, 0.9], [1.7, -0.9], [1.7, -1.3], [0.2, -1.3], [-0.2, -1.3], [-1.7, -1.3], [-1.7, -0.9]], 0.12, 0.03), { color: body, gloss: 0.9, rot: [90, 0, 0] });
  for (const f of [-1, 1]) {
    box(g, trim, [f * 1.62, 0, -1.1], [0.26, 0.15, 0.5], { gloss: 0.9 });
    g.add(poly([[-1.9, 0], [-1.0, 0], [-1.6, 0.85], [-2.0, 0.85]], 0.09, 0.02), { color: trim, gloss: 0.9, rot: [f * -14, -90, 0], at: [f * 0.34, 0.22, 0] });
    rod(g, INK.color, [f * 0.2, 0, -1.95], 0.2, 0.3, { rot: [90, 0, 0] });
    g.add(G.ball(10), { color: "#ff9a2a", glow: 1, at: [f * 0.2, 0, -2.08], scale: [0.32, 0.32, 0.16] });
    box(g, "#2b3550", [f * 0.44, -0.08, 0.3], [0.22, 0.4, 0.9], {}, 0.06);
  }
  rod(g, trim, [0, 0, 1.52], 0.215, 0.12, { rot: [90, 0, 0] });
};
const missile = (color: string) => (g: Sculpt) => {
  rod(g, "#f4f7fc", [0, 0, 0], 0.12, 0.8, { rot: [90, 0, 0], gloss: 1 }, 12);
  g.add(G.cone(12), { color, gloss: 1, at: [0, 0, 0.54], rot: [90, 0, 0], scale: [0.24, 0.32, 0.24] });
  for (const a of [0, 90]) box(g, color, [0, 0, -0.34], [0.5, 0.04, 0.22], { rot: [0, 0, a] });
  g.add(G.ball(8), { color: "#ffb03a", glow: 1, at: [0, 0, -0.46], scale: [0.2, 0.2, 0.3] });
};
const quad = (body: string, eye: string) => (g: Sculpt) => {
  box(g, body, [0, 0, 0], [0.66, 0.3, 0.8], { gloss: 0.9 }, 0.1);
  knobs(g, body, [0, 0.15, -0.1], 2, 2, 0.24);
  g.add(G.ball(12), { color: eye, glow: 1, at: [0, -0.02, 0.42], scale: [0.32, 0.26, 0.16] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    strut(g, INK.color, [x * 0.2, 0.04, z * 0.2], [x * 0.66, 0.12, z * 0.66], 0.06);
    rod(g, body, [x * 0.66, 0.16, z * 0.66], 0.1, 0.18, {}, 10);
    g.add(G.ring(0.05), { color: INK.color, gloss: 0.8, rot: [90, 0, 0], at: [x * 0.66, 0.24, z * 0.66], scale: 0.84 });
    for (const a of [20, 110]) box(g, "#c9d4e4", [x * 0.66, 0.27, z * 0.66], [0.66, 0.02, 0.08], { rot: [0, a + x * 30, 0] });
  }
  rod(g, INK.color, [0, -0.2, 0.3], 0.07, 0.5, { rot: [90, 0, 0] }, 8);
};

/** Fat tracers in one draw call. Each one flies from a to b in `time` seconds. */
function tracers(s: MoveStage, count: number, color: string) {
  const line = strands(s, beam(color), count, {}, false), shots = Array.from({ length: count }, () => ({ a: new Vector3(), b: new Vector3(), born: -9, time: 0.1 })), head = new Vector3(), tail = new Vector3();
  let next = 0;
  return {
    fire(a: Vector3, b: Vector3, time = 0.1) {
      const x = shots[next++ % count]!;
      x.a.copy(a);
      x.b.copy(b);
      x.born = s.t;
      x.time = time;
    },
    step(wide: number) {
      for (const [i, x] of shots.entries()) {
        const k = (s.t - x.born) / x.time, on = k >= 0 && k < 1.3;
        head.lerpVectors(x.a, x.b, clamp01(k + 0.12));
        tail.lerpVectors(x.a, x.b, clamp01(k - 0.3));
        line.set(i, tail, head, on ? wide : 0.0001);
      }
    },
  };
}
/** A round hits the floor or the rival. */
function ping(s: MoveStage, at: Vector3, color: string): void {
  s.sparks(at, 4, Y, ["#fff1c8", color]);
  s.dust(at, 1, 3, 0.45);
}

/** It comes in low over the crowd, hangs there with its nose down, and saws a line across the floor. */
const chopper: Play = (s) => {
  const { name } = s.r;
  if (/drone/i.test(name)) return drones(s);
  if (/jet/i.test(name)) return flyby(s);
  const FIRST = 0.8, WALK = 0.46, ROCKET = 1.18, LEAVE = 1.34, END = 2.1, size = sizeOf(s) * 0.88;
  const war = /attack|apache|gun|strike|support|strafe|strafing/i.test(name);
  const coat: Coat = war ? { body: dye(s, "#4f8a35"), belly: "#2c4a22", trim: "#ffc22a", war } : { body: dye(s, "#ee2f2a"), belly: "#fdfdfb", trim: "#ffd23f", war };
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.rocket(1.5);
  s.w.sound.buzz();
  const spot = follow(s, ROCKET), view = lens(s), look = shineOf(s), ship = new Group();
  s.root.add(ship);
  const blades = piece(s, rotor(2.15, 4, coat.trim), look), tail = piece(s, rotor(0.5, 3, coat.trim), look), haze = blur(s, 2.2);
  ship.add(piece(s, (g) => airframe(g, coat), look), blades, tail, haze);
  blades.position.set(0, 1.14, -0.1);
  haze.position.set(0, 1.17, -0.1);
  tail.position.set(0.14, 0.62, -2.78);
  tail.rotation.z = Math.PI / 2;
  const color = s.r.el === "none" ? "#ff9d00" : s.tint, shots = tracers(s, 8, color);
  const rockets = [0, 1].map(() => piece(s, missile("#ff2f2a"), look));
  const from = rockets.map(() => new Vector3()), gun = new Vector3(), at = new Vector3(), nose = new Vector3(), last = new Vector3();
  const stops = [0, 1, 2, 3, 4].map(() => new Vector3()), times = [0, 0.4, 0.9, LEAVE, END];
  let round = 0;
  // The rounds walk up to the rival, so the line on the floor says when to jump aside.
  for (let i = 0; i < 13; i++) s.at(WALK + i * 0.055, () => {
    const k = clamp01((s.t - WALK) / (FIRST - 0.08 - WALK));
    ship.updateWorldMatrix(true, true);
    gun.set(round++ % 2 ? 0.07 : -0.07, -0.66, 1.62).applyMatrix4(ship.matrixWorld);
    view.at(at, spot.foot, (1 - k) * 2.6 * size + rand(0.3), k < 1 ? 0.08 : spot.mark.y + rand(0.5), (1 - k) * 1.5 * size);
    shots.fire(gun, at, 0.09);
    s.w.sound.shot(0.75);
    s.w.particles.burst({ at: gun, bit: "flame", count: 1, color: ["#ffd23f", "#ff8a1f"], speed: 2, size: 0.4 * size, gravity: 0, life: 0.09 });
    if (k < 1) ping(s, at, color);
  });
  for (const t of [FIRST, 0.92, 1.04]) s.at(t, () => {
    s.w.sound.smack(0.8);
    s.w.cam.shake(0.2);
    s.sparks(spot.mark, 6, undefined, ["#fff1c8", color]);
    s.hit(0.18, false, spot.mark.clone());
  });
  s.at(0.96, () => {
    ship.updateWorldMatrix(true, true);
    rockets.forEach((r, i) => {
      from[i]!.set(i ? 1 : -1, -0.32, 0.7).applyMatrix4(ship.matrixWorld);
      r.visible = true;
    });
    s.w.sound.rocket(0.3);
  });
  for (const r of rockets) r.visible = false;
  s.at(ROCKET, () => {
    for (const r of rockets) r.visible = false;
    s.explosion(spot.mark.clone(), 1.35 + s.big * 1.7);
    s.hit(0.46, true, spot.mark.clone());
  });
  return (dt) => {
    const t = s.t, high = spot.tall + 1.45 * size;
    view.at(stops[0]!, spot.foot, 9 * size, high + 1.6, -2.5);
    view.at(stops[1]!, spot.foot, 3.3 * size, high, 0.2 * size);
    view.at(stops[2]!, spot.foot, 2.75 * size, high - 0.15, 0.5 * size);
    view.at(stops[3]!, spot.foot, 2.9 * size, high + 0.1, 0.4 * size);
    view.at(stops[4]!, spot.foot, -7.5 * size, high + 4.5, -5);
    for (const i of [1, 2, 3]) inView(s, stops[i]!, 0.55);
    last.copy(ship.position);
    path(stops, times, t, ship.position);
    ship.position.y += Math.sin(t * 9) * 0.05;
    const off = ease((t - LEAVE) / 0.4);
    // The nose looks at the rival, but never straight down.
    nose.copy(spot.mark).setY(Math.max(spot.mark.y, ship.position.y - 0.95 * size));
    if (off > 0) nose.lerp(at.copy(stops[4]!), off);
    ship.lookAt(nose);
    ship.rotateZ((t < 0.4 ? 0.45 * (1 - ease(t / 0.42)) : 0) - off * 0.5 * (1 - clamp01((t - 1.8) / 0.3)));
    ship.scale.setScalar(size);
    blades.rotation.y += dt * 38;
    tail.rotation.x += dt * 44;
    shots.step(0.34 * (0.8 + s.big * 0.6));
    for (const [i, r] of rockets.entries()) if (r.visible) {
      const k = clamp01((t - 0.96) / (ROCKET - 0.96));
      r.position.lerpVectors(from[i]!, spot.mark, k * k).addScaledVector(view.right, Math.sin(k * Math.PI) * (i ? 0.7 : -0.5));
      r.lookAt(spot.mark);
      r.scale.setScalar(size * 1.2);
      s.w.particles.burst({ at: r.position, bit: "puff", count: 1, color: ["#fff1dc", "#cfc6bd"], speed: 0.6, size: 0.34, gravity: 0, grow: 1.6, life: 0.45 });
    }
    // The wind from the blades sweeps the floor.
    if (t > 0.3 && t < LEAVE + 0.2 && Math.random() < 0.4) s.dust(at.copy(ship.position).setY(0.1).add(nose.set(rand(3), 0, rand(3))), 1, 6, 0.4);
    return t > END;
  };
};

/** Four of them, from behind the thrower, in a ring around the rival. They shoot one after the other. */
const drones: Play = (s) => {
  const COUNT = 4, FIRST = 0.8, GAP = 0.13, LEAVE = 1.42, END = 1.95, size = sizeOf(s) * 0.95;
  const color = s.r.el === "none" ? "#ff0a2a" : s.tint, body = dye(s, "#ff9a1f");
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.buzz();
  s.w.sound.power("clones");
  const spot = follow(s, FIRST + GAP * (COUNT - 1)), view = lens(s), start = s.me().setY(0), shots = tracers(s, COUNT * 2, color);
  const fleet = Array.from({ length: COUNT }, (_, i) => {
    const node = piece(s, quad(i % 2 ? "#3a4560" : body, color), shineOf(s)), a = 0.6 + (i / COUNT) * Math.PI * 2;
    return { node, a, kick: 0, from: new Vector3() };
  });
  const ring = new Vector3(), away = new Vector3(), tip = new Vector3();
  fleet.forEach((d, i) => {
    const shoot = FIRST + i * GAP;
    s.at(shoot - 0.07, () => {
      tip.set(0, -0.2, 0.6).applyMatrix4(d.node.matrixWorld);
      shots.fire(tip, spot.mark, 0.07);
      s.w.sound.pew();
      d.kick = 1;
    });
    s.at(shoot, () => {
      const last = i === COUNT - 1;
      if (last) wham(s, spot.mark.clone(), 1.2);
      else s.w.cam.shake(0.18);
      s.sparks(spot.mark, last ? 14 : 7, undefined, ["#ffffff", color]);
      s.w.sound.smack(0.8);
      s.hit(0.25, last, spot.mark.clone());
    });
  });
  s.at(0.5, () => s.w.sound.warn());
  return (dt) => {
    const t = s.t, off = ease((t - LEAVE) / (END - LEAVE));
    for (const [i, d] of fleet.entries()) {
      const k = ease((t - i * 0.05) / 0.46), a = d.a + t * 1.1, far = (2.0 + s.big) * size;
      d.from.copy(start).addScaledVector(view.right, (i - 1.5) * 1.3).addScaledVector(view.near, 1.2).setY(2.2 + (i % 2) * 0.5);
      ring.copy(spot.foot).add(away.set(Math.sin(a) * far, spot.tall * 0.92 + 0.35 + (i % 2) * 0.45 + Math.sin(t * 7 + i) * 0.08, Math.cos(a) * far));
      inView(s, ring, 0.7);
      d.node.position.lerpVectors(d.from, ring, k).setY(d.from.y + (ring.y - d.from.y) * k + Math.sin(k * Math.PI) * 0.7 + off * off * 6);
      d.kick *= Math.exp(-dt * 9);
      d.node.lookAt(spot.mark);
      d.node.translateZ(-d.kick * 0.35);
      d.node.rotateZ(Math.sin(t * 8 + i * 2) * 0.12 + (1 - k) * 0.5);
      d.node.scale.setScalar(size * 1.05 * pop((t - i * 0.05) / 0.2) + 0.0001);
    }
    shots.step(0.22);
    return t > END;
  };
};

/** A jet right over the heads. Its two missiles are faster. */
const flyby: Play = (s) => {
  const HIT = 0.8, SECOND = 0.96, DROP = 0.5, END = 1.75, size = sizeOf(s) * 1.05;
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.rocket(1.6);
  const spot = follow(s, SECOND), view = lens(s), look = shineOf(s), plane = piece(s, jet(dye(s, "#5a7fb8"), "#ff3b2a"), look);
  const pair = [HIT, SECOND].map((hit) => ({ node: piece(s, missile("#ff2f2a"), look), hit, from: new Vector3() }));
  for (const p of pair) p.node.visible = false;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), tip = new Vector3(), stops = [a, b, c], times = [0, HIT, END];
  s.at(DROP, () => {
    plane.updateWorldMatrix(true, true);
    pair.forEach((p, i) => {
      p.from.set(i ? 1 : -1, -0.2, 0).applyMatrix4(plane.matrixWorld);
      p.node.visible = true;
    });
    s.w.sound.whoosh(1.6);
  });
  pair.forEach((p, i) => s.at(p.hit, () => {
    p.node.visible = false;
    const at = spot.mark.clone();
    if (i) s.explosion(at, 1.45 + s.big * 1.8);
    else {
      s.w.sound.blast(0.5);
      s.w.cam.shake(0.35);
      s.w.particles.explode(at.clone().addScaledVector(view.right, 0.5), 1 + s.big, "#ff8a2a", 0.5);
    }
    s.hit(i ? 0.6 : 0.4, i === 1, at);
  }));
  s.at(0.72, () => (s.w.sound.power("rift"), s.w.cam.shake(0.3)));
  return () => {
    const t = s.t, high = spot.tall + 1.55 * size;
    view.at(a, spot.foot, 13, high + 2, -4.5);
    inView(s, view.at(b, spot.foot, 0.6, high, (s.big < 0.9 ? -0.9 : 1.5) * size), 0.6);
    view.at(c, spot.foot, -15, high + 6, 1);
    path(stops, times, t, plane.position);
    path(stops, times, Math.min(t + 0.04, END), tip);
    if (tip.distanceToSquared(plane.position) > 1e-6) plane.lookAt(tip);
    plane.rotateZ(-0.35 + ease(t / HIT) * 0.75 + ease((t - HIT) / 0.6) * 1.2);
    plane.scale.setScalar(size);
    for (const x of [-0.2, 0.2]) {
      tip.set(x, 0, -2.3).applyMatrix4(plane.matrixWorld);
      s.w.particles.burst({ at: tip, bit: "flame", count: 1, color: ["#ffd23f", "#ff7a1f"], speed: 1, size: 0.5 * size, gravity: 0, grow: 0.9, life: 0.2 });
      if (Math.random() < 0.6) s.w.particles.burst({ at: tip, bit: "puff", count: 1, color: "#ffffff", speed: 0.5, size: 0.6, gravity: 0, grow: 1.7, life: 0.7 });
    }
    for (const p of pair) if (p.node.visible) {
      const k = clamp01((t - DROP) / (p.hit - DROP));
      p.node.position.lerpVectors(p.from, spot.mark, k * k).addScaledVector(Y, -Math.sin(k * Math.PI) * 0.5);
      p.node.lookAt(spot.mark);
      p.node.scale.setScalar(size * 1.35);
      s.w.particles.burst({ at: p.node.position, bit: "puff", count: 1, color: ["#fff1dc", "#cfc6bd"], speed: 0.6, size: 0.4, gravity: 0, grow: 1.6, life: 0.5 });
    }
    return t > END;
  };
};

export const AIR = { chopper };
