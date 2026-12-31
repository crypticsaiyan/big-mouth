import { Group, Vector3 } from "three";
import { G, type Sculpt } from "../../gfx/sculpt";
import { crater, type Play } from "./body";
import { copies, ease, piece, pop, span, thud } from "./gear-kit";
import type { PropName } from "./props";
import { clamp01, flat, out3, rand, Y } from "./stage";

/** A ring of blades opens in the sky, turns its points down and comes down one after the other. */
const swordrain: Play = (s) => {
  const { name, el } = s.r, COUNT = 9, LAST = 0.8, FALL = 0.17, SINK = 1.22, END = 1.7;
  const prop: PropName = /arrow/i.test(name) ? "arrow" : /dagger|knife|kunai/i.test(name) ? "dagger" : /spear/i.test(name) ? "spear" : "sword";
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.power("charge");
  s.w.sound.power("chains");
  const tint = el === "none" ? "#8fe3ff" : s.tint, size = 1.35 + s.big * 0.6;
  // Chunky blades that point down along -Y from the holder at the grip, the tip at the origin.
  const proto = new Group(), steel = { color: "#dfe7f2", metal: 1, gloss: 1 }, gold = { color: "#ffc42e", metal: 1, gloss: 1 };
  const blade = piece(s, (g) => {
    if (prop === "arrow") {
      g.add(G.rod(0.5, 0.5, 8), { color: "#8a5230", gloss: 0.3, at: [0, 0.85, 0], scale: [0.08, 1.4, 0.08] });
      g.add(G.cone(4), { ...steel, at: [0, 0.12, 0], rot: [180, 0, 0], scale: [0.26, 0.3, 0.12] });
      for (const a of [0, 120, 240]) g.add(G.box(0.02), { color: "#e8342c", at: [Math.sin((a * Math.PI) / 180) * 0.06, 1.42, Math.cos((a * Math.PI) / 180) * 0.06], rot: [0, a, 0], scale: [0.03, 0.32, 0.18] });
      return;
    }
    const long = prop === "dagger" ? 0.75 : prop === "spear" ? 0.5 : 1.4, w = prop === "dagger" ? 0.2 : prop === "spear" ? 0.24 : 0.26;
    if (prop === "spear") g.add(G.rod(0.5, 0.5, 10), { color: "#8a5230", gloss: 0.3, at: [0, 1.3, 0], scale: [0.09, 1.8, 0.09] });
    g.add(G.cone(4), { ...steel, at: [0, 0.11, 0], rot: [180, 45, 0], scale: [w * 1.05, 0.22, 0.1] });
    g.add(G.box(0.02), { ...steel, at: [0, 0.22 + long / 2, 0], scale: [w, long, 0.07] });
    g.add(G.box(0.02), { color: tint, glow: 0.9, at: [0, 0.3 + long / 2, 0], scale: [w * 0.3, long * 0.85, 0.08] });
    if (prop !== "spear") {
      g.add(G.box(0.05), { ...gold, at: [0, 0.24 + long, 0], scale: [w * 2.6, 0.1, 0.14] });
      g.add(G.rod(0.5, 0.5, 10), { color: "#22262f", at: [0, 0.48 + long, 0], scale: [0.09, 0.36, 0.09] });
      g.add(G.ball(10), { ...gold, at: [0, 0.7 + long, 0], scale: 0.15 });
    }
  }, { aura: 0.9, auraColor: tint });
  proto.add(blade);
  const nodes = copies(s, proto, COUNT), high = 2.5 + s.big * 2.4, ring = 1.7 + s.big * 1.6, spot = 0.75 + s.big * 0.9;
  const blades = nodes.map((node, i) => {
    const a = (i / COUNT) * Math.PI * 2 + rand(0.3), last = i === COUNT - 1, land = 0.46 + (i / (COUNT - 1)) * (LAST - 0.46);
    return { node, a, last, land, r: last ? 0 : spot * (0.75 + Math.random() * 0.5), lean: new Vector3(rand(0.3), 0, rand(0.3)), stuck: new Vector3(), done: false, share: last ? 0.7 : [2, 4, 6].includes(i) ? 0.1 : 0 };
  });
  const sky = s.draw("circle", flat(), tint, 3), floor = s.draw("circle", flat(), tint, 2), from = new Vector3(), to = new Vector3(), spark = new Vector3();
  s.at(0.3, () => s.w.sound.blade());
  return () => {
    const t = s.t, foot = s.foot();
    sky.mesh.position.copy(foot).setY(high + 0.6);
    sky.mesh.scale.setScalar(ring * 1.35);
    sky.u.uK!.value = clamp01(t / 0.3);
    sky.u.uT!.value = t;
    sky.u.uOut!.value = clamp01((LAST + 0.1 - t) / 0.25);
    floor.mesh.position.copy(foot).setY(0.07);
    floor.mesh.scale.setScalar(spot * 1.6 + 0.4);
    floor.u.uK!.value = clamp01((t - 0.05) / 0.35);
    floor.u.uT!.value = t;
    floor.u.uOut!.value = clamp01((LAST + 0.3 - t) / 0.2);
    for (const b of blades) {
      const born = clamp01((t - 0.04 - b.a * 0.02) / 0.18), turn = ease((t - 0.2) / 0.22), fall = (t - (b.land - FALL)) / FALL, big = size * (b.last ? 1.55 : 1);
      b.node.visible = t > 0.04 && t < END;
      if (fall < 1) {
        // Points out like the hand of a clock, then down at the rival.
        from.set(foot.x + Math.sin(b.a) * ring, foot.y + high, foot.z + Math.cos(b.a) * ring);
        to.set(foot.x + Math.sin(b.a) * b.r, foot.y, foot.z + Math.cos(b.a) * b.r);
        const k = clamp01(fall);
        b.node.position.lerpVectors(from, to, k * k);
        b.node.rotation.set(Math.cos(b.a) * (1 - turn) * 1.5707, 0, -Math.sin(b.a) * (1 - turn) * 1.5707, "XYZ");
        b.node.scale.setScalar(big * pop(born));
        if (fall > 0) s.w.particles.burst({ at: spark.copy(b.node.position).setY(b.node.position.y + big * 0.6), bit: "star", count: 1, color: [tint, "#ffffff"], speed: 1, size: 0.3, gravity: 0, life: 0.15 });
        continue;
      }
      if (!b.done) {
        b.done = true;
        b.stuck.copy(b.node.position);
        const at = b.stuck.clone().setY(0.2);
        s.w.sound.tink();
        s.sparks(at, b.last ? 16 : 6, Y);
        s.dust(at, b.last ? 8 : 2, 5, 0.5);
        s.w.particles.ring(at.clone().setY(0.07), b.last ? 3 + s.big * 2 : 1.2, tint, 0.3);
        s.w.cam.shake(b.last ? 0.5 : 0.12);
        if (b.last) {
          s.w.sound.smack(1.2);
          s.w.sound.hit("metal", 1.3);
          s.w.cam.kick(4);
          crater(s, foot, 1.6 + s.big * 1.4);
          s.w.particles.impact(s.skin(0.2), 1.3 + s.big * 0.6, tint);
          if (el !== "none") s.w.particles.element(el, s.mark(), 10, 1.2);
        }
        if (b.share) s.hit(b.share, b.last, b.last ? s.skin() : at);
      }
      // Stuck in the floor, it shivers, then sinks away.
      const after = t - b.land, sink = clamp01((t - SINK - b.a * 0.03) / 0.35);
      b.node.position.copy(b.stuck).setY(b.stuck.y - sink * big * 1.1);
      b.node.rotation.set(b.lean.x + Math.sin(after * 50) * 0.1 * Math.exp(-after * 8), 0, b.lean.z + Math.cos(after * 47) * 0.1 * Math.exp(-after * 8));
      b.node.scale.setScalar(big * (1 - sink * 0.6));
    }
    return t > END;
  };
};

/** A LEGO brick, two studs long. */
const brick = (color: string) => (g: Sculpt) => {
  g.add(G.box(0.06), { color, gloss: 0.8, scale: [0.8, 0.38, 0.4] });
  for (const x of [-0.2, 0.2]) g.add(G.rod(0.5, 0.5, 12), { color, gloss: 0.8, at: [x, 0.24, 0], scale: [0.24, 0.1, 0.24] });
};

/** Purple light, the floor lets go of its bricks, and then everything is suddenly far too heavy. */
const gravity: Play = (s) => {
  const HIT = 0.75, LIFT = 0.62, END = 1.6, tint = s.r.el === "none" || s.r.el === "magic" ? "#b45cff" : s.tint;
  s.letGo();
  s.w.heroPose("invoke");
  s.w.sound.power("vortex");
  const wide = 1.4 + s.big * 1.6, seal = s.draw("circle", flat(), tint, 2);
  const kinds = ["#8f5cff", "#c9a8ff", "#e9edf5"].map((c) => piece(s, brick(c), { aura: 0.6, auraColor: tint }));
  const bricks = Array.from({ length: 12 }, (_, i) => {
    const node = i < 3 ? kinds[i]! : kinds[i % 3]!.clone(), a = (i / 12) * Math.PI * 2 + rand(0.4), r = wide * (0.45 + Math.random() * 0.6);
    if (i >= 3) s.root.add(node);
    return { node, off: new Vector3(Math.sin(a) * r, 0, Math.cos(a) * r), top: 0.9 + Math.random() * 2.2, spin: new Vector3(rand(6), rand(6), rand(6)), start: 0.05 + i * 0.03, size: 1 + Math.random() * 0.6 + s.big * 0.6 };
  });
  const weight = piece(s, (g) => {
    // A solid iron weight with a glowing band, so it reads as heavy and not as a cloud.
    g.add(G.rod(0.36, 0.5, 4), { color: "#3b3550", metal: 0.6, gloss: 0.8, rot: [0, 45, 0], scale: [1.6, 1, 1.6] });
    g.add(G.rod(0.46, 0.5, 4), { color: tint, glow: 0.7, rot: [0, 45, 0], at: [0, -0.42, 0], scale: [1.64, 0.12, 1.64] });
    g.add(G.box(0.04), { color: "#ffffff", glow: 0.8, at: [0, 0.02, 0.53], rot: [-8, 0, 0], scale: [0.5, 0.12, 0.05] });
    g.add(G.box(0.04), { color: "#ffffff", glow: 0.8, at: [0, -0.13, 0.55], rot: [-8, 0, 0], scale: [0.12, 0.42, 0.05] });
    g.add(G.ring(0.12), { color: "#6b6286", metal: 0.6, gloss: 1, at: [0, 0.62, 0], scale: [0.62, 0.5, 0.62] });
  }, { aura: 0.6, auraColor: tint });
  const rings = [0, 1, 2].map(() => s.draw("hoop", flat(), tint, 6));
  const pit = piece(s, (g) => {
    g.add(G.rod(0.5, 0.5, 28), { color: "#24163a", at: [0, 0.08, 0], scale: [2, 0.04, 2] });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      g.add(G.box(0.03), { color: i % 3 ? "#e9edf5" : "#c9cfdb", gloss: 0.6, at: [Math.sin(a) * 1.02, 0.14, Math.cos(a) * 1.02], rot: [Math.cos(a) * -22, (a * 180) / Math.PI, Math.sin(a) * 16], scale: [0.46, 0.12, 0.3] });
    }
  });
  pit.visible = false;
  s.at(0.18, () => s.w.sound.power("dark"));
  s.at(0.45, () => {
    s.w.particles.ring(s.foot().setY(0.08), wide * 1.6, tint, 0.35);
    s.hit(0.15, false);
  });
  s.at(HIT, () => {
    const foot = s.foot();
    s.w.sound.blast(1);
    s.w.sound.power("crack");
    thud(s, s.skin(0.3), 1.6, "glass");
    s.w.cam.shake(0.7);
    s.w.cam.kick(6);
    crater(s, foot, wide * 1.1);
    s.w.particles.burst({ at: foot.clone().setY(0.3), bit: "shard", count: 20, color: ["#8f5cff", "#c9a8ff", "#e9edf5"], speed: 12, toward: Y, spread: 0.9, size: 0.35, gravity: 24, life: 0.8 });
    s.w.particles.element("magic", s.mark(), 12, 1.2);
    s.hit(0.85, true);
  });
  return () => {
    const t = s.t, foot = s.foot(), top = s.mark().y * 1.9 + 0.1, slam = clamp01((t - LIFT) / (HIT - LIFT)), after = t - HIT;
    seal.mesh.position.copy(foot).setY(0.07);
    seal.mesh.scale.setScalar(wide * 1.25);
    seal.u.uK!.value = clamp01(t / 0.3);
    seal.u.uT!.value = t;
    seal.u.uOut!.value = clamp01((HIT + 0.2 - t) / 0.2);
    for (const b of bricks) {
      const up = out3((t - b.start) / 0.45), y = t < LIFT ? b.top * up + Math.sin(t * 4 + b.top) * 0.08 : b.top * (1 - slam * slam);
      b.node.visible = t > b.start && t < HIT;
      b.node.position.copy(foot).add(b.off).setY(0.15 + y);
      b.node.rotation.set(b.spin.x * Math.min(t, LIFT) * 0.3, b.spin.y * Math.min(t, LIFT) * 0.3, b.spin.z * Math.min(t, LIFT) * 0.3);
      b.node.scale.setScalar(b.size * pop((t - b.start) / 0.2));
    }
    // The weight hangs high and slowly lowers, then falls the last meters at once.
    const big = 1.5 + s.big * 1.5, hang = top + big * 0.5 + 2.9 - 0.9 * ease((t - 0.15) / 0.47), gone = clamp01((1.3 - t) / 0.25);
    weight.visible = t > 0.15 && gone > 0;
    const press = after > 0 ? 0.25 * Math.exp(-after * 6) : 0;
    weight.position.copy(foot).setY(t < LIFT ? hang : t < HIT ? hang + (top * 0.62 + big * 0.5 - hang) * slam * slam : top * 0.62 + big * 0.5 - press);
    weight.scale.set(big, big * (1 - press * 0.6), big).multiplyScalar(pop((t - 0.15) / 0.25) * gone + 0.001);
    weight.rotation.y = t < HIT ? t * 1.2 : HIT * 1.2;
    s.w.squash(after > 0 ? 0.45 * clamp01((1.15 - t) / 0.25) : 0);
    for (const [i, r] of rings.entries()) {
      const k = clamp01((t - 0.3 - i * 0.1) / (HIT - 0.3 - i * 0.1));
      r.mesh.visible = k > 0 && k < 1;
      r.mesh.position.copy(foot).setY(0.1 + (1 - k * k) * (top + 1.5));
      r.mesh.scale.setScalar(wide * (0.55 + 0.35 * k));
      r.u.uK!.value = 0.15 + k * 0.5;
      r.u.uT!.value = t;
    }
    // The floor gives way into a dark disc with tiles pushed up at the rim.
    pit.visible = after > 0 && t < END;
    pit.position.copy(foot);
    pit.scale.set(wide * pop(after / 0.15) * clamp01((END - t) / 0.3) + 0.001, 1, wide * pop(after / 0.15) * clamp01((END - t) / 0.3) + 0.001);
    if (t < HIT && Math.random() < 0.6) s.w.particles.burst({ at: foot.clone().add(new Vector3(rand(wide * 1.6), 0.15, rand(wide * 1.6))), bit: "star", count: 1, color: [tint, "#ffffff"], speed: 2.5, toward: Y, size: 0.24, gravity: t < LIFT ? -4 : 14, life: 0.45 });
    if (t > LIFT && t < HIT) s.w.cam.shake(0.08);
    return t > END;
  };
};

/** A ball of threads flies, opens into a web around the rival and pins it to the floor. Slime and glue splash instead. */
const web: Play = (s) => {
  const { name } = s.r, HIT = 0.5, OPEN = 0.42, TIGHT = 0.8, FADE = 1.3, END = 1.65;
  const goo = /slime|goo|tar|glue|gum|honey|quicksand/i.test(name), net = /net/i.test(name);
  const blob = /tar/i.test(name) ? "#3a2c3f" : /glue/i.test(name) ? "#f4f6fa" : /gum/i.test(name) ? "#ff7ac8" : /honey/i.test(name) ? "#ffb01f" : /quicksand/i.test(name) ? "#e2c092" : "#7ee03a";
  const thread = net ? "#d9a35c" : "#f6f7fb";
  s.letGo();
  s.w.heroPose("gather");
  s.at(0.06, () => (s.w.heroPose("push"), s.w.sound.whoosh(1.2), goo ? s.w.sound.hit("slime", 0.8) : s.w.sound.pew()));
  const r0 = 0.42 + s.big * 0.75, look = { aura: 0.5, auraColor: goo ? blob : "#ffffff" };
  /** The web itself in the XY plane, one meter across, facing +Z. */
  const sheetOf = (g: Sculpt) => {
    const line = (a: [number, number], b: [number, number], w = 0.05) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
      g.add(G.rod(0.5, 0.5, 5), { color: thread, glow: 0.3, gloss: 0.8, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], rot: [0, 0, (Math.atan2(dy, dx) * 180) / Math.PI - 90], scale: [w, long, w] });
    };
    if (net) {
      for (let i = 0; i <= 6; i++) {
        const u = i / 6 - 0.5;
        line([u, -0.5], [u, 0.5], i % 6 ? 0.042 : 0.06);
        line([-0.5, u], [0.5, u], i % 6 ? 0.042 : 0.06);
      }
      return;
    }
    const spokes = 10, at = (k: number, r: number): [number, number] => [Math.cos((k / spokes) * Math.PI * 2) * r * 0.5, Math.sin((k / spokes) * Math.PI * 2) * r * 0.5];
    for (let k = 0; k < spokes; k++) line([0, 0], at(k, 1), 0.055);
    for (const r of [0.22, 0.42, 0.62, 0.82, 1]) for (let k = 0; k < spokes; k++) line(at(k, r), at(k + 1, r * 0.98), 0.04);
  };
  const ball = piece(s, (g) => {
    if (goo) {
      g.add(G.ball(20), { color: blob, gloss: 1, scale: 1 });
      g.add(G.ball(10), { color: "#ffffff", glow: 0.4, gloss: 1, at: [-0.18, 0.2, 0.3], scale: 0.18 });
    } else for (let i = 0; i < 7; i++) g.add(G.ring(0.03), { color: thread, glow: 0.3, rot: [i * 47, i * 71, i * 23], scale: 0.9 - (i % 3) * 0.1 });
  }, look);
  const front = goo ? null : piece(s, sheetOf, look), ground = goo ? null : piece(s, sheetOf, look);
  const wraps = goo ? [] : Array.from({ length: 5 }, (_, i) => ({ node: piece(s, (g) => void g.add(G.ring(0.06), { color: thread, glow: 0.3, gloss: 0.8, rot: [90, 0, 0] }), look), y: (i / 4 - 0.55) * 1.2, tilt: new Vector3(rand(0.6), 0, rand(0.6)) }));
  const strand = goo ? null : piece(s, (g) => void g.add(G.rod(0.5, 0.5, 5), { color: thread, glow: 0.3, rot: [90, 0, 0] }), look);
  const strands = strand ? copies(s, strand, 6).map((node, i) => ({ node, a: (i / 6) * Math.PI * 2 + 0.3, y: rand(0.5) })) : [];
  const shell = goo ? piece(s, (g) => void g.add(G.ball(24), { color: blob, gloss: 1, glow: 0.1 }), { transparent: true, opacity: 0.48, aura: 0.6, auraColor: blob }) : null;
  const puddle = goo ? piece(s, (g) => {
    g.add(G.ball(24), { color: blob, gloss: 1, scale: [2, 0.12, 2] });
    for (let i = 0; i < 7; i++) g.add(G.ball(12), { color: blob, gloss: 1, at: [Math.sin(i * 0.9) * 1.05, 0, Math.cos(i * 0.9) * 1.05], scale: [0.45, 0.1, 0.45] });
  }) : null;
  const from = new Vector3(), a = new Vector3(), b = new Vector3();
  s.at(0.06, () => from.copy(s.palms()).addScaledVector(s.ahead(), 0.3));
  s.at(HIT, () => {
    const at = s.skin(0.1);
    s.w.cam.shake(0.35);
    s.w.cam.kick(3);
    s.w.particles.impact(at, 0.9 + s.big * 0.5, goo ? blob : "#ffffff");
    if (goo) {
      s.w.sound.hit("slime", 1.4);
      s.w.sound.smack(0.8);
      s.w.particles.burst({ at: s.mark(), bit: "drop", count: 30, color: [blob, "#ffffff"], speed: 10, toward: Y, spread: 1, size: 0.4, gravity: 20, life: 0.8 });
    } else {
      s.w.sound.hit("cloth", 1.2);
      s.w.sound.power("chains");
      s.sparks(at, 8, undefined, ["#ffffff", "#e6f2ff"]);
    }
    s.w.particles.ring(s.foot().setY(0.07), 2.6 + s.big * 2, goo ? blob : "#ffffff", 0.35);
    if (s.r.el !== "none" && s.r.el !== "sticky") s.w.particles.element(s.r.el, s.mark(), 8, 1);
    s.hit(0.85, false, at);
  });
  s.at(TIGHT, () => {
    s.w.sound.hit(goo ? "slime" : "cloth", 0.7);
    s.w.squash(0.15);
    s.hit(0.15, true);
  });
  let spin = 0;
  return (dt) => {
    const t = s.t, mark = s.mark(), foot = s.foot(), k = clamp01((t - 0.06) / (OPEN - 0.06)), out = clamp01((END - t) / (END - FADE)), wrap = pop((t - HIT) / 0.12);
    spin += dt * 14;
    // In flight it grows from the hands and falls a little, as a thrown thing does.
    const to = s.skin(0.1), size = (goo ? 0.62 : 0.55) + s.big * 0.4;
    ball.visible = t > 0.06 && t < (goo ? HIT : OPEN + 0.03);
    ball.position.lerpVectors(from, to, k).add(new Vector3(0, Math.sin(k * Math.PI) * 0.6, 0));
    ball.rotation.set(spin, spin * 0.7, 0);
    const wob = goo ? 1 + Math.sin(t * 40) * 0.12 : 1;
    ball.scale.set(size * (0.4 + 0.6 * k) * wob, size * (0.4 + 0.6 * k) / wob, size * (0.4 + 0.6 * k));
    if (ball.visible && Math.random() < 0.6) s.w.particles.burst({ at: ball.position.clone(), bit: goo ? "drop" : "star", count: 1, color: goo ? blob : "#ffffff", speed: 1, size: 0.18, gravity: goo ? 14 : 0, life: 0.3 });
    if (front) {
      // The web opens in front of the rival like a hand, then folds around it.
      const open = clamp01((t - OPEN) / 0.08);
      front.visible = t > OPEN && t < HIT + 0.22;
      front.position.copy(to);
      front.lookAt(s.me().setY(to.y));
      front.rotateZ(spin * 0.1);
      front.scale.setScalar((r0 * 4.4 + 1.1) * pop(open) * (1 - clamp01((t - HIT) / 0.22) * 0.75) + 0.001);
    }
    if (ground) {
      ground.visible = t > HIT && t < END;
      ground.position.copy(foot).setY(0.06);
      ground.rotation.set(-Math.PI / 2, 0, 0.3);
      ground.scale.setScalar((r0 * 5.2 + 1.8) * wrap * out + 0.001);
    }
    for (const w of wraps) {
      w.node.visible = t > HIT && t < END;
      w.node.position.copy(mark).add(new Vector3(0, w.y * (mark.y * 0.9), 0));
      w.node.rotation.set(w.tilt.x, spin * 0.05, w.tilt.z);
      const r = r0 * (2.3 - 1.3 * wrap) * (1 - (t > TIGHT ? 0.12 * Math.exp(-(t - TIGHT) * 6) : 0));
      w.node.scale.set(r * 2, r * 2, r * 2).multiplyScalar(out + 0.001);
    }
    for (const x of strands) {
      x.node.visible = t > HIT + 0.04 && t < END;
      a.copy(mark).add(new Vector3(0, x.y, 0));
      b.copy(foot).add(new Vector3(Math.sin(x.a) * (r0 * 2 + 0.8), 0.05, Math.cos(x.a) * (r0 * 2 + 0.8)));
      span(x.node, a, a.clone().lerp(b, clamp01((t - HIT - 0.04) / 0.08)), 0.07 * out + 0.001, 1);
    }
    if (shell && puddle) {
      shell.visible = puddle.visible = t > HIT && t < END;
      const jig = 1 + Math.sin(t * 30) * 0.06 * Math.exp(-(t - HIT) * 4), drop = clamp01((t - FADE) / (END - FADE));
      shell.position.copy(foot).setY(mark.y * (0.95 - drop * 0.9));
      shell.scale.set(r0 * 2.6 * jig, mark.y * 2.3 / jig * (1 - drop * 0.85), r0 * 2.6 * jig).multiplyScalar(wrap * (1 - drop * 0.4) + 0.001);
      puddle.position.copy(foot).setY(0.03);
      puddle.scale.setScalar((r0 + 0.7) * wrap * out + 0.001);
      if (shell.visible && Math.random() < 0.35) s.w.particles.burst({ at: foot.clone().add(new Vector3(rand(r0 * 2), mark.y * (1 + Math.random() * 0.6), rand(r0 * 2))), bit: "drop", count: 1, color: blob, speed: 0.5, size: 0.24, gravity: 14, life: 0.6 });
    }
    s.w.squash(t > TIGHT && t < TIGHT + 0.25 ? 0.15 * (1 - (t - TIGHT) / 0.25) : 0);
    return t > END;
  };
};

export const SKY = { swordrain, gravity, web };
