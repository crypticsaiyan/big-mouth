import { Vector3 } from "three";
import { G, noodle, poly, Sculpt } from "../../gfx/sculpt";
import { lick, type Play } from "./body";
import { PLAYS } from "./plays";
import { clamp01, out3, Y } from "./stage";
import { INK, BONE, GOLD, block, build, impact } from "./wild-kit";

function critter(name: string, tint: string) {
  const bat = /bat/i.test(name), crow = /crow/i.test(name), fish = /piranha/i.test(name), rat = /rat/i.test(name);
  const bot = /nanobot/i.test(name), spider = /spider/i.test(name), firefly = /firefly/i.test(name);
  const g = new Sculpt(), wing = new Sculpt();
  if (rat) {
    block(g, "#78565b", [0, 0, 0], [0.66, 0.67, 1.18]);
    block(g, "#b98f86", [0, -0.09, 0.62], [0.52, 0.4, 0.49]);
    g.add(G.ball(8), { color: "#ff6886", at: [0, -0.06, 0.87], scale: 0.21 });
    for (const f of [-1, 1]) for (const z of [-0.34, 0.34]) block(g, "#e49898", [f * 0.29, -0.33, z], [0.21, 0.15, 0.31]);
    g.add(noodle([[0, 0, -0.5], [0.24, -0.21, -0.98], [0.52, 0.12, -1.46]], 0.066, 9, 5), { color: "#ff9b94" });
    for (const f of [-1, 1]) g.add(G.ball(8), { color: "#ff94a3", at: [f * 0.32, 0.33, 0.28], scale: [0.34, 0.4, 0.18] });
  } else if (fish) {
    g.add(G.gem(1), { color: "#1576a5", scale: [0.89, 1.12, 1.64] });
    g.add(G.cone(4), { color: "#195390", at: [0, 0.62, -0.12], rot: [-36, 0, 0], scale: [0.2, 0.62, 0.56] });
    for (const f of [-1, 1]) g.add(G.gem(), { color: "#ff7511", at: [f * 0.43, -0.16, -0.27], rot: [0, -f * 29, 0], scale: [0.32, 0.29, 0.69] });
    block(g, "#ff4420", [0, -0.26, 0.11], [0.69, 0.46, 1.19]);
    block(g, INK, [0, -0.09, 0.62], [0.68, 0.29, 0.24]);
    for (let i = -1; i <= 1; i++) g.add(G.cone(4), { color: BONE, at: [i * 0.21, -0.06, 0.76], rot: [180, 0, 0], scale: [0.21, 0.28, 0.2] });
    g.add(G.cone(4), { color: tint, at: [0, 0, -0.86], rot: [90, 0, 0], scale: [0.28, 0.85, 1.19] });
  } else if (bot) {
    block(g, "#304052", [0, 0, 0], [0.92, 0.79, 0.79]);
    block(g, "#00ffff", [0, 0.07, 0.4], [0.8, 0.2, 0.08], undefined, 0.95);
    for (const f of [-1, 1]) {
      block(g, "#8caecf", [f * 0.61, 0, 0], [0.27, 0.35, 1.08]);
      block(g, "#4fefff", [f * 0.61, 0, -0.6], [0.22, 0.29, 0.28], undefined, 1);
    }
  } else if (bat || crow) {
    block(g, INK, [0, 0, 0], [0.62, 0.71, 1.04]);
    block(g, "#372448", [0, 0.24, 0.35], [0.7, 0.65, 0.59]);
    if (bat) {
      for (const f of [-1, 1]) g.add(G.cone(4), { color: INK, at: [f * 0.24, 0.7, 0.31], scale: [0.38, 0.62, 0.36] });
      wing.add(poly([[0, 0.22], [0.76, 0.65], [1.61, 0.23], [1.91, -0.57], [1.2, -0.24], [1, -0.8], [0.59, -0.46], [0.23, -0.81], [0, -0.46]], 0.12, 0.02), { color: "#38175b", rot: [90, 0, 0] });
      block(wing, INK, [0.42, 0, 0.41], [1.12, 0.21, 0.22], [0, -28, 0]);
    } else {
      g.add(G.cone(4), { color: GOLD, at: [0, 0.16, 0.83], rot: [90, 0, 0], scale: [0.41, 0.57, 0.37] });
      for (let i = 0; i < 4; i++) block(wing, i % 2 ? INK : "#353059", [0.72, 0, 0.38 - i * 0.28], [1.93 - i * 0.17, 0.16, 0.37], [0, 11 + i * 5, 0]);
    }
  } else if (spider) {
    g.add(G.gem(1), { color: INK, scale: [0.96, 0.91, 1.35] });
    for (const f of [-1, 1]) for (let i = 0; i < 4; i++) block(g, INK, [f * 0.61, -0.13, i * 0.31 - 0.52], [0.84, 0.13, 0.13], [0, f * (36 - 24 * i), -f * 23]);
  } else {
    const yellow = /locust/i.test(name) ? "#8ae214" : "#ffca08";
    block(g, yellow, [0, 0, 0], [0.82, 0.75, 1.17], undefined, firefly ? 0.94 : 0);
    for (const z of [-0.38, 0.13]) block(g, INK, [0, 0, z], [0.86, 0.78, 0.2]);
    g.add(G.cone(5), { color: INK, at: [0, 0, -0.73], rot: [-90, 0, 0], scale: [0.35, 0.43, 0.35] });
    wing.add(G.ball(8), { color: "#cbffff", glow: 0.4, at: [0.56, 0.28, -0.2], scale: [1.21, 0.17, 0.65], rot: [0, 25, 24] });
  }
  if (!bot) for (const f of [-1, 1]) block(g, bat || spider || rat ? "#ff2448" : fish ? "#fff600" : INK, [f * 0.24, bat || crow ? 0.34 : 0.15, 0.59], [0.19, 0.23, 0.15], undefined, 0.28);
  const node = build(g);
  if (!wing.empty) {
    const left = build(wing), right = left.clone();
    right.scale.x = -1;
    node.add(left, right);
  }
  return { node, bat, crow, rat, bot, spider, fish };
}

const swarm: Play = (s) => {
  const HIT = PLAYS.swarm.lands!, size = 0.64 + s.big * 0.63;
  s.letGo();
  s.w.heroPose("push");
  const { node, bat, crow, rat, bot, spider, fish } = critter(s.r.name, s.tint);
  const low = rat || spider, tint = s.r.el === "none" ? GOLD : s.tint;
  if (bat || crow || low || fish) s.w.sound.whoosh();
  else s.w.sound.buzz();
  const center = s.mark(), ahead = s.ahead(), side = s.side(), direction = new Vector3();
  const animals = Array.from({ length: 16 }, (_, i) => {
    const body = i ? node.clone() : node, start = i * 0.016, from = new Vector3();
    s.root.add(body);
    s.at(start, () => from.copy(s.hand(i % 2 ? "L" : "R")));
    return { body, start, from, i, a: i * 2.4, orbit: 1.42 + (i % 3) * 0.55 };
  });
  for (let i = 0; i < 5; i++) s.at(0.37 + i * 0.078, () => {
    const at = s.skin((i % 3 - 1) * 0.47 * size).addScaledVector(side, (i % 2 ? 1 : -1) * 0.48 * size);
    s.w.particles.impact(at, 0.52 * size, tint);
    if (bot) s.w.sound.pew();
    else s.w.sound.smack(0.36);
    s.hit(0.1, false, at);
  });
  s.at(HIT, () => {
    center.copy(s.mark());
    impact(s, tint, s.skin(), 0.5);
  });
  return () => {
    if (s.t < HIT) center.copy(s.mark());
    const age = s.t - HIT, strike = clamp01((age + 0.13) / 0.13), scatter = out3(age / 0.64), out = clamp01((0.65 - age) / 0.31);
    for (const { body, start, from, i, a, orbit } of animals) {
      const t = s.t - start, run = clamp01(t / 0.39), u = a + t * (i % 2 ? 11 : -10), wave = Math.sin(Math.PI * run);
      const r = size * (orbit * (1 - 0.84 * strike) + scatter * 3.93 + wave * 1.17);
      const v = Math.sin(a * 5 + t * 9);
      direction.copy(body.position);
      body.position.lerpVectors(from, center, run).addScaledVector(side, Math.cos(u) * r * run + (i % 2 ? 1 : -1) * wave * size * 0.89)
        .addScaledVector(ahead, Math.sin(u) * r * run).addScaledVector(Y, (v * 0.94 * run + wave * 0.76 + scatter * 1.37) * size);
      if (low) body.position.y = from.y * (1 - out3(run)) + size * (0.24 + 0.14 * Math.abs(v));
      direction.subVectors(body.position, direction);
      if (low && run > 0.6) direction.y = 0;
      if (direction.lengthSq() > 0.00001) body.lookAt(direction.add(body.position));
      body.scale.setScalar((bat || crow ? 0.35 : 0.53) * size * out3(t * 14) * out);
      if (body.children.length === 3) {
        const flap = 0.93 * Math.sin(t * (bat || crow ? 32 : 67) + a);
        body.children[1]!.rotation.z = flap;
        body.children[2]!.rotation.z = -flap;
      }
      if ((bot || fish) && i % 4 === 0 && t > 0 && age < 0.2) lick(s, body.position, 0.14);
    }
    return age > 0.66;
  };
};

/** Legs pivot at the shoulders and hips, so the same stride works on the whole herd. */
function runner(name: string) {
  const rhino = /rhino/i.test(name), horse = /horse|cavalry/i.test(name), wolf = /wolf/i.test(name);
  const elephant = /elephant/i.test(name), boar = /boar/i.test(name), goat = /goat/i.test(name);
  const hide = wolf ? "#4f607b" : rhino || elephant ? "#72758c" : horse ? "#ab4823" : goat ? "#ede4be" : "#682616";
  const snout = wolf ? "#eef2ff" : boar ? "#ef8c9b" : rhino || elephant ? "#56596f" : "#c78056";
  const g = new Sculpt(), limb = new Sculpt(), tall = horse ? 0.91 : wolf ? 0.58 : 0.71, wide = wolf ? 0.72 : horse ? 0.85 : 1.08;
  block(g, hide, [0, 0.26, 0], [wide, wide * 0.93, 1.65]);
  block(g, hide, [0, 0.41, 0.47], [wide * 1.13, wide, 0.93], [-11, 0, 0]);
  if (!horse) for (const f of [-1, 1]) g.add(G.rod(0.5, 0.5, 8), { color: hide, at: [f * 0.24, 0.26 + wide * 0.48, -0.37], scale: [0.23, 0.1, 0.23] });
  const h = horse ? 1.19 : wolf ? 0.58 : 0.48;
  if (horse) {
    block(g, hide, [0, 0.85, 0.8], [0.55, 1.29, 0.6], [23, 0, 0]);
    block(g, INK, [0, 1, 0.59], [0.34, 1.26, 0.24], [27, 0, 0]);
    block(g, "#164fbc", [0, 0.5, -0.18], [1, 0.49, 0.77]);
    block(g, "#643424", [0, 0.71, -0.18], [0.87, 0.19, 0.76]);
    if (/cavalry/i.test(name)) {
      block(g, "#1945ac", [0, 1.09, -0.16], [0.69, 0.83, 0.49], [14, 0, 0]);
      block(g, "#c6d7ee", [0, 1.79, 0.04], [0.72, 0.7, 0.67]);
      block(g, INK, [0, 1.79, 0.38], [0.66, 0.16, 0.08]);
      block(g, "#ec1837", [0, 2.16, -0.06], [0.21, 0.36, 0.88], [-14, 0, 0]);
      for (const f of [-1, 1]) {
        block(g, "#2859cf", [f * 0.43, 1.24, 0.12], [0.26, 0.29, 0.65], [17, 0, 0]);
        block(g, "#e0e5f0", [f * 0.44, 1.16, 0.43], [0.29, 0.29, 0.31]);
        block(g, "#2d3043", [f * 0.49, 0.6, -0.05], [0.22, 0.62, 0.31], [-17, 0, 0]);
      }
      block(g, "#7f461b", [0.55, 1.3, 0.49], [0.09, 0.09, 3.13], [-12, 0, 0]);
      g.add(G.cone(5), { color: "#e3eaff", at: [0.55, 1.65, 2.15], rot: [78, 0, 0], scale: [0.25, 0.51, 0.25] });
    }
  }
  const face = horse ? 0.65 : wolf ? 0.82 : 1.01;
  block(g, hide, [0, h, 1], [face, 0.84, 0.81], [12, 0, 0]);
  block(g, snout, [0, h - 0.23, 1.45], [face * 0.81, 0.44, 0.61], horse ? [25, 0, 0] : undefined);
  for (const f of [-1, 1]) {
    block(g, INK, [f * 0.17, h - 0.19, 1.75], [0.11, 0.12, 0.04]);
    block(g, wolf ? GOLD : "#fffdf4", [f * face * 0.42, h + 0.08, 1.37], [0.23, 0.22, 0.14], [0, 0, f * 15]);
    block(g, INK, [f * face * 0.43, h + 0.08, 1.435], [0.12, 0.18, 0.04]);
    block(g, INK, [f * face * 0.39, h + 0.21, 1.39], [0.41, 0.11, 0.13], [0, 0, f * 19]);
    if (elephant) {
      block(g, hide, [f * 0.71, h + 0.17, 0.91], [0.69, 1.08, 0.3], [0, -f * 25, 0]);
      g.add(G.cone(6), { color: BONE, at: [f * 0.32, h - 0.35, 1.81], rot: [71, 0, 0], scale: [0.24, 0.88, 0.23] });
    } else if (horse || wolf || rhino || boar) {
      g.add(G.cone(4), { color: hide, at: [f * face * 0.36, h + 0.51, 0.91], rot: [-18, 0, -f * 18], scale: [0.41, 0.58, 0.32] });
      if (boar) g.add(G.cone(5), { color: BONE, at: [f * 0.38, h - 0.16, 1.59], rot: [13, 0, -f * 16], scale: [0.19, 0.56, 0.17] });
    } else {
      g.add(noodle([[f * 0.36, h + 0.23, 1], [f * 0.87, h + 0.34, 1.15], [f * 1.13, h + 0.92, goat ? 0.52 : 1.43]], t => 0.19 * (1 - t) + 0.012, 9, 6), { color: BONE, gloss: 0.66 });
    }
  }
  if (rhino) for (const i of [0, 1]) g.add(G.cone(6), { color: BONE, at: [0, h + 0.29, 1.69 - i * 0.4], rot: [24, 0, 0], scale: [0.39, 1.27 - i * 0.65, 0.39] });
  if (elephant) g.add(noodle([[0, h, 1.51], [0, h - 0.49, 1.95], [0, h - 0.34, 2.48], [0, h + 0.16, 2.5]], t => 0.25 - t * 0.1, 13, 8), { color: hide });
  g.add(noodle([[0, 0.46, -0.68], [0, 0.56, -1.13], [0, wolf ? 0.84 : 0.13, -1.63]], t => (wolf ? 0.23 : horse ? 0.17 : 0.075) * (1 - t * t * 0.75), 8, 6), { color: wolf ? snout : INK });
  const leg = wide * 0.34;
  block(limb, hide, [0, -0.32 * tall, 0], [leg, tall * 0.97, leg]);
  block(limb, INK, [0, -0.87 * tall, 0.05], [leg * 1.1, tall * 0.29, leg * 1.22]);
  const node = build(g), foot = build(limb);
  for (let i = 0; i < 4; i++) {
    const part = i ? foot.clone() : foot;
    part.position.set((i % 2 ? 1 : -1) * wide * 0.35, 0, i < 2 ? 0.54 : -0.56);
    node.add(part);
  }
  return { node, tall, wolf };
}

const stampede: Play = (s) => {
  const HIT = PLAYS.stampede.lands!, { node, tall, wolf } = runner(s.r.name), size = 0.53 + s.big * 0.55;
  const origin = s.me().setY(0), goal = s.foot(), front = s.ahead(), side = s.side();
  const run = new Vector3();
  const herd = [0, -1, 1, -2, 2].map((lane, i) => {
    const animal = i ? node.clone() : node, lag = Math.abs(lane) * 1.56 + (lane < 0 ? 0.51 : 0);
    s.root.add(animal);
    return { animal, lane, lag, phase: 2.4 * i, legs: animal.children.slice(1), last: -1 };
  });
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.roar(0.75);
  for (let i = 0; i < 8; i++) s.at(0.13 + i * 0.147, () => {
    s.w.sound.footstep(1.8);
    s.w.cam.shake(0.09);
  });
  s.at(HIT, () => {
    goal.copy(s.foot());
    s.w.sound.boom();
    s.rubble(goal, 9, 7);
    impact(s, s.tint, s.skin().setY((tall + 0.46) * size));
  });
  return () => {
    if (s.t < HIT) goal.copy(s.foot());
    const k = clamp01(s.t / HIT), age = Math.max(0, s.t - HIT), speed = Math.max(9, (origin.distanceTo(goal) + 3) / HIT);
    run.lerpVectors(origin, goal, k).addScaledVector(front, -3 * (1 - k) - 1.16 * size + age * speed);
    for (const h of herd) {
      const { animal, lane, lag, phase, legs } = h, beat = s.t * (wolf ? 24 : 19) + phase;
      const stride = Math.sin(beat), jump = Math.max(0, stride) ** 2;
      const fade = out3(s.t / 0.28) * clamp01((1.04 - age) / 0.29);
      const width = size * (0.9 + 0.1 * Math.cos(phase)) * fade;
      const flank = lane * (2.66 - 1.36 * k) + (lane === 0 ? 1.61 * Math.sin(Math.PI * k) : 0);
      animal.position.copy(run).addScaledVector(side, size * flank).addScaledVector(front, -lag * size).setY(width * (tall * (0.89 + 0.22 * jump) + 0.06 * stride));
      animal.rotation.set(0.09 * Math.cos(beat), Math.atan2(front.x, front.z) + lane * 0.23 * (1 - age) - 0.09 * Math.sin(phase + k * Math.PI), stride * 0.035, "YXZ");
      animal.scale.setScalar(width);
      legs.forEach((leg, i) => leg.rotation.x = (i < 2 ? -1 : 1) * (0.22 + 0.81 * Math.sin(beat + (i % 2) * 0.71)));
      const stomp = Math.floor(beat / Math.PI);
      if (stomp !== h.last && fade > 0.4) {
        const at = animal.position.clone().addScaledVector(front, -0.56 * size).setY(0.15);
        s.dust(at, 3, 4, 0.78 * size);
        if (s.r.el !== "none") lick(s, at, 0.27);
        h.last = stomp;
      }
    }
    return age > 1.06;
  };
};

export const HERD = { swarm, stampede } satisfies Record<string, Play>;
