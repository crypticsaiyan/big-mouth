import { CylinderGeometry, Group, Vector3 } from "three";
import { G, noodle, type Sculpt, type V3 } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece, pop, studs, thud } from "./gear-kit";
import { card, clamp01, flat, out3, rand, Y } from "./stage";

const STEEL = { color: "#c9d4e4", metal: 1, gloss: 1 }, DARK = { color: "#39414f", metal: 0.7, gloss: 0.7 }, BLACK = { color: "#22262f", metal: 0.3, gloss: 0.6 };
const GOLD = { color: "#ffc42e", metal: 1, gloss: 1 }, RED = { color: "#d9262b", gloss: 0.8 };

/** A spiral cone over the fist, a dash, and it bores in: small bites and one last push. */
const drill: Play = (s) => {
  const { name } = s.r, HIT = 0.5, OUT = 0.88, saw = /chainsaw|saw/i.test(name), hammer = /jack ?hammer/i.test(name), giga = /giga|breaker|spiral/i.test(name);
  const ticks = [0.6, 0.68, 0.76], LAST = 0.86;
  s.letGo();
  s.w.heroPose("stance");
  s.w.sound.buzz();
  s.w.sound.rocket(1.1);
  const long = giga ? 2.3 : 1.5, wide = giga ? 0.56 : 0.46, tint = s.r.el === "none" ? "#ffc42e" : s.tint;
  const tool = piece(s, (g) => {
    if (saw) {
      g.add(G.box(0.1), { color: "#ff7a1f", gloss: 0.7, at: [0, 0.05, 0.05], scale: [0.42, 0.46, 0.5] });
      g.add(G.box(0.1), { ...BLACK, at: [0, 0.32, 0], scale: [0.12, 0.12, 0.42] });
      g.add(G.box(0.05), { ...STEEL, at: [0, 0, 0.95], scale: [0.05, 0.3, 1.25] });
      for (let i = 0; i < 16; i++) for (const y of [0.16, -0.16]) g.add(G.cone(4), { ...DARK, at: [0, y, 0.4 + i * 0.075], rot: [y > 0 ? -60 : 240, 0, 0], scale: [0.04, 0.09, 0.05] });
    } else if (hammer) {
      g.add(G.rod(0.5, 0.5, 14), { color: "#ffcf2a", gloss: 0.7, rot: [90, 0, 0], at: [0, 0, 0.3], scale: [0.5, 0.6, 0.5] });
      for (const z of [0.08, 0.52]) g.add(G.rod(0.5, 0.5, 14), { ...BLACK, rot: [90, 0, 0], at: [0, 0, z], scale: [0.54, 0.08, 0.54] });
      g.add(G.rod(0.5, 0.5, 10), { ...STEEL, rot: [90, 0, 0], at: [0, 0, 0.95], scale: [0.14, 0.7, 0.14] });
      g.add(G.cone(4), { ...STEEL, rot: [90, 0, 0], at: [0, 0, 1.38], scale: [0.16, 0.18, 0.1] });
    } else {
      // A small collar around the fist: from behind, the cone must stick out past it.
      g.add(G.rod(0.5, 0.5, 18), { ...RED, rot: [90, 0, 0], at: [0, 0, 0.02], scale: [0.62, 0.3, 0.62] });
      g.add(G.rod(0.5, 0.5, 18), { ...GOLD, rot: [90, 0, 0], at: [0, 0, 0.18], scale: [wide * 2.1, 0.07, wide * 2.1] });
      g.add(G.cone(18), { color: giga ? tint : "#dfe7f2", metal: 0.8, gloss: 1, glow: giga ? 0.25 : 0, rot: [90, 0, 0], at: [0, 0, 0.2 + long / 2], scale: [wide * 2, long, wide * 2] });
      // A thread that winds to the tip makes the turn visible.
      const turns: V3[] = Array.from({ length: 28 }, (_, i) => {
        const t = i / 27, a = t * Math.PI * 2 * 3.5, r = wide * (1 - t) * 1.04 + 0.01;
        return [Math.cos(a) * r, Math.sin(a) * r, 0.22 + t * long * 0.97];
      });
      g.add(noodle(turns, (t) => 0.07 * (1 - t) + 0.012, 90, 6), { ...GOLD });
    }
  }, { aura: s.r.el === "none" ? 0.3 : 0.8, auraColor: tint });
  const hold = new Group();
  s.root.add(hold);
  hold.add(tool);
  const size = 1 + s.big * 0.6, tip = new Vector3(), way = new Vector3(), lean = new Vector3(1, 0, 0).applyQuaternion(s.w.camera.quaternion).setY(0).normalize();
  s.at(0.17, () => (s.w.heroPose("punch"), s.w.sound.whoosh(1.3), s.dust(s.me().setY(0.12), 6, 6, 0.55)));
  s.at(HIT, () => {
    thud(s, tip.clone(), 1.3);
    s.w.sound.power("spikes");
    s.w.particles.ring(tip.clone(), 2 + s.big * 1.5, tint, 0.3, s.w.camera.quaternion);
    s.rubble(tip.clone(), 10, 9);
    s.hit(0.4, false, tip.clone());
  });
  for (const t of ticks) s.at(t, () => {
    s.w.sound.hit("metal", 0.6);
    s.w.particles.impact(tip.clone().add(new Vector3(rand(0.4), rand(0.4), rand(0.4))), 0.6 + s.big * 0.3, tint);
    s.w.cam.shake(0.2);
    s.hit(0.1, false, tip.clone());
  });
  s.at(LAST, () => {
    thud(s, tip.clone(), 1.4);
    s.w.sound.blast(0.5);
    s.w.particles.burst({ at: tip.clone(), bit: "shard", count: 16, color: ["#e4ecf6", "#a9b4c6", tint], speed: 12, toward: s.ahead(), spread: 0.8, size: 0.3, gravity: 18, life: 0.8 });
    s.hit(0.3, true, tip.clone());
  });
  let spin = 0;
  return (dt) => {
    const hand = s.hand("R"), mark = s.mark(), grow = pop(s.t / 0.2), shrink = clamp01((1.18 - s.t) / 0.2), boring = s.t > HIT - 0.05 && s.t < LAST + 0.04;
    spin += dt * (8 + 40 * clamp01(s.t / 0.4));
    hold.position.copy(hand);
    // Along the dash, not at the middle of the rival: the fist ends up inside it.
    // Leaned to the lens's right so the cone shows in profile, not as a disc.
    way.copy(s.ahead()).multiplyScalar(2).add(mark.clone().sub(hand).normalize()).addScaledVector(lean, 1.1).normalize();
    hold.lookAt(hand.clone().add(way));
    tool.position.set(0, 0, hammer && boring ? Math.abs(Math.sin(s.t * 60)) * 0.18 : 0);
    tool.rotation.set(0, 0, saw || hammer ? Math.sin(s.t * 80) * 0.04 : spin);
    // Stop the tip at the rival's skin so the drill never hides the body.
    const reach = (saw ? 1.3 : hammer ? 1.4 : long + 0.2) * size, room = Math.max(0.6, hand.distanceTo(s.skin())), deep = Math.min(1, room / reach);
    const k = size * grow * shrink + 0.001;
    hold.scale.set(k, k, k * deep);
    tip.copy(hand).addScaledVector(way, reach * deep);
    if (boring) {
      s.sparks(tip, 2, way.clone().negate().add(new Vector3(rand(1.4), 0.6, rand(1.4))).normalize(), ["#fff4c0", "#ffb52e", "#ffffff"]);
      if (Math.random() < 0.4) s.w.particles.burst({ at: tip.clone(), bit: "shard", count: 1, color: ["#a9b4c6", "#e4ecf6"], speed: 6, toward: Y, size: 0.18, gravity: 18, life: 0.5 });
      s.w.cam.shake(0.07);
      s.w.squash(0.08 + Math.sin(s.t * 50) * 0.04);
    } else s.w.squash(0);
    if (s.t < OUT) {
      s.dash(HIT, 0.1, 0.17);
      if (s.t > 0.2 && s.t < HIT) s.dust(s.me().setY(0.1), 1, 3, 0.45);
      return false;
    }
    return s.home(OUT) && s.t > 1.18;
  };
};

/** One car of a vehicle, along +Z, centered, `len` meters long. */
interface Car { make: (g: Sculpt) => void; len: number }
const wheels = (g: Sculpt, len: number, n: number, r = 0.42, color = "#22262f", rim = "#d9262b") => {
  for (let i = 0; i < n; i++) for (const x of [0.78, -0.78]) {
    const z = (i / Math.max(1, n - 1) - 0.5) * len * 0.66;
    g.add(G.rod(0.5, 0.5, 16), { color, gloss: 0.5, rot: [0, 0, 90], at: [x, r, z], scale: [r * 2, 0.2, r * 2] });
    g.add(G.rod(0.5, 0.5, 12), { color: rim, gloss: 0.8, rot: [0, 0, 90], at: [x * 1.08, r, z], scale: [r * 1.1, 0.06, r * 1.1] });
  }
};
const box = (g: Sculpt, color: string, at: V3, scale: V3, glow = 0) => g.add(G.box(0.08), { color, gloss: 0.75, glow, at, scale });
const windows = (g: Sculpt, len: number, y: number, n: number, color = "#a5e4ff") => {
  for (let i = 0; i < n; i++) for (const x of [0.79, -0.79]) box(g, color, [x, y, (i / Math.max(1, n - 1) - 0.5) * len * 0.72], [0.04, 0.42, (len / n) * 0.55], 0.25);
};

function fleet(name: string, ghost: boolean): Car[] {
  const body = ghost ? "#8f6bff" : "#d9262b";
  const loco: Car = {
    len: 3.4, make(g) {
      box(g, "#22262f", [0, 0.55, 0], [1.5, 0.35, 3.3]);
      g.add(G.rod(0.5, 0.5, 20), { color: body, gloss: 0.8, rot: [90, 0, 0], at: [0, 1.32, 0.45], scale: [1.25, 2.1, 1.25] });
      g.add(G.rod(0.5, 0.5, 20), { ...BLACK, rot: [90, 0, 0], at: [0, 1.32, 1.55], scale: [1.3, 0.16, 1.3] });
      for (const z of [-0.1, 0.55, 1.15]) g.add(G.rod(0.5, 0.5, 20), { ...GOLD, rot: [90, 0, 0], at: [0, 1.32, z], scale: [1.3, 0.08, 1.3] });
      g.add(G.rod(0.62, 0.42, 12), { ...BLACK, at: [0, 2.25, 1.15], scale: [0.36, 0.7, 0.36] });
      g.add(G.rod(0.5, 0.5, 12), { ...GOLD, at: [0, 1.98, 0.35], scale: [0.3, 0.3, 0.3] });
      box(g, body, [0, 1.6, -1.05], [1.55, 1.6, 1.2]);
      box(g, "#22262f", [0, 2.48, -1.05], [1.7, 0.16, 1.4]);
      studs(g, "#22262f", [0, 2.56, -1.05], 3, 3, 0.4);
      box(g, "#ffe36b", [0.79, 1.85, -1.05], [0.04, 0.55, 0.7], 0.6);
      box(g, "#ffe36b", [-0.79, 1.85, -1.05], [0.04, 0.55, 0.7], 0.6);
      g.add(G.ball(14), { color: "#fff6c0", glow: 1, at: [0, 1.65, 1.66], scale: [0.46, 0.46, 0.2] });
      g.add(G.cone(4), { color: "#ffcf2a", gloss: 0.8, rot: [-62, 45, 0], at: [0, 0.5, 1.75], scale: [1.4, 0.7, 1.4] });
      wheels(g, 3.4, 3, 0.45);
    },
  };
  const wagon = (color: string): Car => ({
    len: 2.7, make(g) {
      box(g, "#22262f", [0, 0.55, 0], [1.5, 0.3, 2.6]);
      box(g, color, [0, 1.45, 0], [1.6, 1.5, 2.6]);
      box(g, "#ffffff", [0, 1.35, 0], [1.64, 0.18, 2.62]);
      studs(g, color, [0, 2.2, 0], 3, 5, 0.42);
      wheels(g, 2.7, 2, 0.4);
    },
  });
  if (/bullet|express|subway|shinkansen/i.test(name)) {
    const nose: Car = {
      len: 4, make(g) {
        box(g, "#f4f6fa", [0, 1.35, -0.5], [1.65, 1.8, 2.9]);
        g.add(G.ball(24), { color: "#f4f6fa", gloss: 1, at: [0, 1.2, 0.95], scale: [1.65, 1.55, 2.6] });
        box(g, "#2a56c9", [0, 1.05, -0.3], [1.68, 0.2, 3.4]);
        g.add(G.ball(16), { color: "#1b2433", gloss: 1, at: [0, 1.75, 1.35], scale: [1.1, 0.42, 1.1] });
        g.add(G.ball(10), { color: "#fff6c0", glow: 1, at: [0, 0.75, 2.1], scale: [0.5, 0.18, 0.2] });
        windows(g, 2.6, 1.7, 4, "#1b2433");
        wheels(g, 3, 2, 0.32, "#39414f", "#39414f");
      },
    };
    const car: Car = { len: 3, make(g) { box(g, "#f4f6fa", [0, 1.35, 0], [1.65, 1.8, 3]); box(g, "#2a56c9", [0, 1.05, 0], [1.68, 0.2, 3.02]); windows(g, 3, 1.7, 4, "#1b2433"); wheels(g, 3, 2, 0.32, "#39414f", "#39414f"); } };
    return [nose, car, car];
  }
  if (/car\b|car crash/i.test(name)) return [{
    len: 3, make(g) {
      box(g, "#e8342c", [0, 0.75, 0], [1.6, 0.6, 3]);
      box(g, "#e8342c", [0, 1.3, -0.25], [1.4, 0.6, 1.6]);
      box(g, "#a5e4ff", [0, 1.32, 0.55], [1.3, 0.5, 0.05], 0.2);
      for (const x of [0.5, -0.5]) g.add(G.ball(10), { color: "#fff6c0", glow: 1, at: [x, 0.8, 1.5], scale: [0.3, 0.2, 0.1] });
      studs(g, "#e8342c", [0, 1.62, -0.25], 2, 3, 0.45);
      wheels(g, 2.6, 2, 0.36);
    },
  }];
  if (/truck/i.test(name)) return [{
    len: 2, make(g) {
      box(g, "#2a56c9", [0, 1.35, 0], [1.7, 1.9, 2]);
      box(g, "#a5e4ff", [0, 1.75, 1.01], [1.5, 0.6, 0.05], 0.2);
      box(g, "#c9d4e4", [0, 0.6, 1.05], [1.75, 0.35, 0.15]);
      for (const x of [0.6, -0.6]) g.add(G.ball(10), { color: "#fff6c0", glow: 1, at: [x, 0.95, 1.05], scale: [0.3, 0.2, 0.1] });
      wheels(g, 1.5, 2, 0.45);
    },
  }, { len: 4.2, make(g) { box(g, "#f4f6fa", [0, 1.6, 0], [1.75, 2.2, 4.2]); box(g, "#e8342c", [0, 1.6, 0], [1.78, 0.35, 4.22]); wheels(g, 3, 2, 0.45); } }];
  if (/bus/i.test(name)) return [{
    len: 5.2, make(g) {
      box(g, "#ffcf2a", [0, 1.5, 0], [1.75, 2.2, 5.2]);
      box(g, "#22262f", [0, 0.9, 0], [1.78, 0.18, 5.22]);
      windows(g, 5.2, 1.9, 5);
      box(g, "#a5e4ff", [0, 1.95, 2.61], [1.5, 0.7, 0.05], 0.2);
      for (const x of [0.6, -0.6]) g.add(G.ball(10), { color: "#fff6c0", glow: 1, at: [x, 0.95, 2.62], scale: [0.3, 0.2, 0.1] });
      wheels(g, 4.4, 2, 0.45);
    },
  }];
  return [loco, wagon(ghost ? "#5b3fd1" : "#2a56c9"), wagon(ghost ? "#3a2c82" : "#3fa34d")];
}

/** A tunnel opens beside the rival, a warning light blinks, and something heavy comes through on time. */
const train: Play = (s) => {
  const { name } = s.r, HIT = 1, FROM = 7.5, TO = 6, OPEN = 0.12, ghost = s.r.el === "dark" || /ghost/i.test(name), road = /car\b|car crash|truck|bus/i.test(name);
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.power("rift");
  const size = 0.85 + s.big * 0.6, right = new Vector3(1, 0, 0).applyQuaternion(s.w.camera.quaternion).setY(0).normalize(), deep = new Vector3(0, 0, -1).applyQuaternion(s.w.camera.quaternion).setY(0).normalize();
  // Left to right across the lens, a hair away from it, so no car ever drives into the camera.
  const dir = right.addScaledVector(deep, 0.08).normalize(), across = new Vector3().crossVectors(Y, dir);
  const origin = s.foot(), at = (x: number, out = new Vector3()) => out.copy(origin).addScaledVector(dir, x);
  const tint = s.r.el === "none" ? "#7a3cff" : s.tint, look = ghost ? { aura: 0.9, auraColor: "#b48cff", transparent: true, opacity: 0.72 } : s.r.el === "none" ? {} : { aura: 0.6, auraColor: s.tint };
  const cars = fleet(name, ghost).map((c) => ({ ...c, node: piece(s, c.make, look) }));
  const total = cars.reduce((n, c) => n + c.len + 0.25, 0);
  const rails = road ? null : piece(s, (g) => {
    const long = FROM + TO;
    for (const x of [0.72, -0.72]) g.add(G.box(0.02), { ...STEEL, at: [x, 0.09, long / 2], scale: [0.12, 0.12, long] });
    for (let i = 0; i < 30; i++) g.add(G.box(0.03), { color: "#7a4e2c", gloss: 0.2, at: [0, 0.04, (i + 0.5) * (long / 30)], scale: [2, 0.07, 0.28] });
  });
  const doors = [-FROM, TO].map(() => s.draw("portal", card(), tint, 4));
  const post = piece(s, (g) => {
    g.add(G.rod(0.5, 0.5, 10), { ...BLACK, at: [0, 1.2, 0], scale: [0.14, 2.4, 0.14] });
    box(g, "#22262f", [0, 2.35, 0], [1.1, 0.42, 0.22]);
    // A railway crossing sign: a white cross with a red edge.
    for (const a of [35, -35]) {
      g.add(G.box(0.02), { color: "#e8342c", at: [0, 2.95, 0.03], rot: [0, 0, a], scale: [1.5, 0.26, 0.04] });
      g.add(G.box(0.02), { color: "#f4f6fa", at: [0, 2.95, 0.06], rot: [0, 0, a], scale: [1.4, 0.16, 0.04] });
    }
  });
  const lamps = [-1, 1].map((f) => piece(s, (g) => void g.add(G.ball(12), { color: "#ff2a1c", glow: 1, at: [f * 0.32, 2.35, 0.13], scale: 0.3 })));
  const seal = s.draw("circle", flat(), "#ff2a1c", 2);
  s.w.sound.bell();
  for (const t of [0.3, 0.55]) s.at(t, () => s.w.sound.bell());
  s.at(0.5, () => {
    s.w.sound.beam("sound");
    s.w.sound.rocket(1.4);
    s.w.cam.shake(0.2);
  });
  s.at(HIT, () => {
    const hit = s.skin(0.2);
    s.w.impact(0.06, true);
    thud(s, hit, 2.2);
    s.w.sound.blast(0.9);
    s.w.particles.ring(s.foot().setY(0.07), 4 + s.big * 3, tint, 0.45);
    s.rubble(s.foot().setY(0.2), 14, 12);
    s.w.particles.burst({ at: s.mark(), bit: "star", count: 16, color: ["#fff1c8", "#ffffff"], speed: 18, toward: dir, spread: 0.7, size: 0.5, gravity: 10, life: 0.6 });
    s.hit(1, true, hit);
  });
  const END = HIT + (TO + total) / 20 + 0.25, from = new Vector3(), to = new Vector3();
  return (dt) => {
    // The track creeps after a rival who walks, like the aim of every other move.
    origin.lerp(s.foot(), clamp01(dt * 2));
    const t = s.t, close = clamp01((END - t) / 0.25), lay = ease((t - 0.1) / 0.35);
    for (const [i, d] of doors.entries()) {
      d.mesh.visible = t > OPEN;
      at(i ? TO : -FROM, d.mesh.position).add(new Vector3(0, 1.3 * size, 0));
      // Half turned to the lens: a door seen edge on is no door.
      const eye = s.w.camera.position.clone().sub(d.mesh.position).setY(0).normalize(), face = dir.clone().multiplyScalar(i ? 1 : -1).lerp(eye, 0.45);
      d.mesh.lookAt(d.mesh.position.clone().add(face));
      d.mesh.scale.setScalar(2.05 * size);
      d.u.uK!.value = clamp01((t - OPEN - i * 0.15) / 0.5);
      d.u.uT!.value = t;
      d.u.uOut!.value = close;
    }
    if (rails) {
      at(-FROM, rails.position);
      rails.lookAt(rails.position.clone().add(dir));
      rails.scale.set(size, 1, lay * clamp01((END - t) / 0.3) + 0.001);
      rails.visible = t > 0.1;
    }
    at(-FROM + 1.3, post.position).addScaledVector(across, 1.7 * size);
    post.lookAt(s.w.camera.position.x, post.position.y, s.w.camera.position.z);
    post.scale.setScalar(size * pop((t - 0.05) / 0.25) * clamp01((END - t) / 0.2) + 0.001);
    const blink = Math.floor(t * 7) % 2;
    for (const [i, l] of lamps.entries()) {
      l.position.copy(post.position);
      l.quaternion.copy(post.quaternion);
      l.scale.copy(post.scale);
      l.visible = t < HIT + 0.3 && blink === i;
    }
    seal.mesh.position.copy(origin).setY(0.07);
    seal.mesh.scale.setScalar(1.3 + s.big * 1.4);
    seal.u.uK!.value = clamp01(t / 0.4);
    seal.u.uT!.value = t;
    seal.u.uOut!.value = clamp01((HIT + 0.1 - t) / 0.15);
    // The front runs at 15 m/s to the rival and faster after, each car is cut where it is still inside a door.
    const front = t < HIT ? -FROM + (FROM * (t - 0.5)) / (HIT - 0.5) : 20 * (t - HIT);
    let x = front;
    for (const c of cars) {
      const f = Math.min(x, TO), b = Math.max(x - c.len, -FROM), seen = f - b;
      c.node.visible = t > 0.5 && seen > 0.02;
      if (c.node.visible) {
        at((f + b) / 2, c.node.position);
        c.node.position.y = Math.abs(Math.sin(t * 40 + x)) * 0.04;
        c.node.lookAt(c.node.position.clone().add(dir));
        c.node.scale.set(size, size, (size * seen) / c.len);
        if (c === cars[0] && !road && Math.random() < 0.6) s.w.particles.burst({ at: at(f - 0.6 * size, from).add(new Vector3(0, 2.7 * size, 0)), bit: "puff", count: 1, color: ghost ? ["#b48cff", "#5b3fd1"] : ["#ffffff", "#d9d3cc"], speed: 2, toward: Y, size: 0.5 * size, gravity: -1, drag: 2, grow: 1.8, life: 0.6 });
        if (Math.random() < 0.5) s.w.particles.burst({ at: at(b + 0.3, to).addScaledVector(across, rand(1) > 0 ? 0.72 * size : -0.72 * size).setY(0.15), bit: "star", count: 1, color: ["#fff1c8", "#ffb52e"], speed: 4, size: 0.2, gravity: 8, life: 0.25 });
      }
      x -= c.len + 0.25;
    }
    if (t > 0.5 && t < END - 0.2) s.w.cam.shake(0.06);
    return t > END;
  };
};

/** It swoops in over the rival, a green beam pulls them up, a flash, and it is gone. */
const ufo: Play = (s) => {
  const IN = 0.4, BEAM = 0.45, HIT = 0.95, AWAY = 1.15, END = 1.7;
  s.letGo();
  s.w.heroPose("invoke");
  s.w.sound.rocket(0.5);
  s.w.sound.whoosh(1.5);
  const green = s.r.el === "none" ? "#5dff6a" : s.tint, size = 0.85 + s.big * 0.8;
  const ship = new Group();
  s.root.add(ship);
  const hull = piece(s, (g) => {
    g.add(G.ball(32), { color: "#d4dce8", metal: 0.9, gloss: 1, scale: [3, 0.55, 3] });
    g.add(G.rod(0.5, 0.3, 28), { ...DARK, at: [0, -0.26, 0], scale: [1.9, 0.26, 1.9] });
    g.add(G.ring(0.06), { color: "#8a96aa", metal: 1, gloss: 1, rot: [90, 0, 0], scale: [3.02, 3.02, 2] });
    g.add(G.rod(0.5, 0.5, 20), { color: green, glow: 1, at: [0, -0.4, 0], scale: [0.9, 0.05, 0.9] });
    // The pilot: a big head with black eyes under the glass.
    g.add(G.ball(18), { color: "#7ee06a", gloss: 0.6, at: [0, 0.55, 0], scale: [0.5, 0.6, 0.48] });
    for (const f of [1, -1]) g.add(G.ball(12), { color: "#10131c", gloss: 1, at: [f * 0.12, 0.6, 0.2], rot: [0, f * 20, f * -30], scale: [0.14, 0.24, 0.1] });
    g.add(G.rod(0.5, 0.5, 6), { color: "#7ee06a", at: [0, 0.92, 0], scale: [0.03, 0.2, 0.03] });
    g.add(G.ball(8), { color: "#ff4fd8", glow: 1, at: [0, 1.03, 0], scale: 0.08 });
  });
  const glass = piece(s, (g) => void g.add(G.dome(), { color: "#bff0ff", gloss: 1, at: [0, 0.18, 0], scale: [1.35, 1.15, 1.35] }), { transparent: true, opacity: 0.38 });
  const bulbs = [0, 1].map((odd) => piece(s, (g) => {
    for (let i = odd; i < 12; i += 2) {
      const a = (i / 12) * Math.PI * 2;
      g.add(G.ball(10), { color: ["#ffe36b", "#ff4f4f", "#4fe3ff"][i % 3]!, glow: 1, at: [Math.sin(a) * 1.42, -0.04, Math.cos(a) * 1.42], scale: 0.2 });
    }
  }));
  for (const x of [hull, glass, ...bulbs]) ship.add(x);
  // A see-through cone, so the rival shows inside it the whole time.
  const cone = new CylinderGeometry(0.3, 1, 1, 36, 1, true).translate(0, -0.5, 0), beam = piece(s, (g) => void g.add(cone, { color: green, glow: 1 }), { transparent: true, opacity: 0.17, side: 2 });
  const edge = s.draw("pillar", cone, green, 5);
  beam.renderOrder = 4;
  const rings = [0, 1, 2].map(() => s.draw("hoop", flat(), green, 6)), seal = s.draw("circle", flat(), green, 2);
  const high = s.foot().addScaledVector(s.side(), 12).addScaledVector(s.ahead(), 4).setY(13), gone = s.foot().addScaledVector(s.side(), -16).addScaledVector(s.ahead(), 5).setY(7), over = new Vector3();
  s.at(BEAM, () => (s.w.sound.power("pillar"), s.w.sound.beam("electric")));
  for (const [i, t] of [0.62, 0.8].entries()) s.at(t, () => {
    s.w.particles.ring(s.foot().setY(0.08), 2.4 + s.big * 2, green, 0.35);
    s.w.sound.pew();
    s.hit(0.15, false, s.skin(0.3 + i * 0.3));
  });
  s.at(HIT, () => {
    s.w.flash(0.35);
    s.w.sound.power("lightning");
    thud(s, s.skin(0.3), 1.4, "glass");
    s.w.particles.burst({ at: s.mark(), bit: "star", count: 20, color: [green, "#ffffff"], speed: 14, toward: Y, spread: 0.6, size: 0.45, gravity: 6, life: 0.6 });
    s.hit(0.7, true);
  });
  s.at(AWAY, () => (s.w.sound.whoosh(1.6), s.w.sound.rocket(0.5)));
  return () => {
    const t = s.t, foot = s.foot(), hover = s.mark().y + 2.3 * size;
    over.copy(foot).setY(hover + Math.sin(t * 6) * 0.12);
    if (t < IN) ship.position.lerpVectors(high, over, out3(t / IN));
    else if (t < AWAY) ship.position.copy(over);
    else ship.position.lerpVectors(over, gone, Math.pow(clamp01((t - AWAY) / (END - AWAY)), 2.6));
    // Banks into the swoop, rocks while it hovers.
    ship.rotation.set(t < IN ? 0.35 * (1 - t / IN) : Math.sin(t * 5) * 0.05, t * 2, t < IN ? -0.3 * (1 - t / IN) : Math.cos(t * 4) * 0.05);
    ship.scale.setScalar(size * (t < AWAY ? 0.4 + 0.6 * out3(t / IN) : 1 - 0.8 * clamp01((t - AWAY) / (END - AWAY))));
    ship.visible = t < END - 0.05;
    const blink = Math.floor(t * 9) % 2;
    bulbs[0]!.visible = blink === 0;
    bulbs[1]!.visible = blink === 1;
    const on = clamp01((t - BEAM) / 0.08), off = clamp01((HIT + 0.15 - t) / 0.15), tall = Math.max(0.1, ship.position.y - 0.3 * size);
    beam.visible = t > BEAM && off > 0;
    beam.position.copy(ship.position).add(new Vector3(0, -0.3 * size, 0));
    beam.scale.set((0.9 + s.big * 1.1) * (0.6 + 0.4 * on), tall, (0.9 + s.big * 1.1) * (0.6 + 0.4 * on));
    // The drawn light only flares with the flash.
    edge.mesh.visible = t > HIT - 0.04 && off > 0;
    edge.mesh.position.copy(beam.position);
    edge.mesh.scale.copy(beam.scale);
    edge.u.uK!.value = 0.05 + 0.85 * clamp01((t - HIT + 0.04) / 0.2);
    edge.u.uT!.value = t;
    for (const [i, r] of rings.entries()) {
      const k = ((t - BEAM) * 1.8 + i / 3) % 1;
      r.mesh.visible = beam.visible;
      r.mesh.position.copy(foot).setY(0.2 + k * tall * 0.9);
      r.mesh.scale.setScalar((0.9 + s.big * 1.1) * (1 - k * 0.6));
      r.u.uK!.value = 0.2 + k * 0.6;
      r.u.uT!.value = t;
    }
    seal.mesh.position.copy(foot).setY(0.07);
    seal.mesh.scale.setScalar(1.2 + s.big * 1.3);
    seal.u.uK!.value = clamp01((t - 0.2) / 0.3);
    seal.u.uT!.value = t;
    seal.u.uOut!.value = clamp01((HIT + 0.2 - t) / 0.2);
    if (beam.visible && Math.random() < 0.7) s.w.particles.burst({ at: foot.clone().add(new Vector3(rand(1.4 * size), 0.2, rand(1.4 * size))), bit: "star", count: 1, color: [green, "#ffffff"], speed: 3, toward: Y, size: 0.25, gravity: -5, life: 0.5 });
    return t > END;
  };
};

export const RIDE = { drill, train, ufo };
