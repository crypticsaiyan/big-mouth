import { CatmullRomCurve3, Group, InstancedMesh, Object3D, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { matter } from "../../gfx/matter";
import { G, lathe, noodle, poly, Sculpt, type V3 } from "../../gfx/sculpt";
import { bolts, lick, type Play } from "./body";
import { PLAYS } from "./plays";
import { own } from "./props";
import { clamp01, lane, out3, Y, type MoveStage } from "./stage";

const TAU = Math.PI * 2, INK = "#20142c", BONE = "#fff2c9", GOLD = "#ffbb17";
const brick = new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
function block(g: Sculpt, color: string, at: V3, scale: V3, rot?: V3, glow = 0) {
  g.add(brick, { color, at, scale, rot, gloss: 0.68, glow });
}

const build = (g: Sculpt, tint?: string) => own(g.build(matter(tint ? { aura: 0.34, auraColor: tint } : {})));

/** Each link follows the next. The stage owns the geometry and its instance buffer. */
function links(s: MoveStage, g: Sculpt, count: number) {
  const mesh = own(new InstancedMesh(g.geometry(), matter(), count)), joint = new Object3D();
  mesh.geometry.addEventListener("dispose", () => mesh.dispose());
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  s.root.add(mesh);
  return (i: number, a: Vector3, b: Vector3, width: number, roll = 0, up = Y) => {
    joint.position.lerpVectors(a, b, 0.5);
    joint.up.copy(up);
    joint.lookAt(b);
    joint.rotateZ(roll);
    joint.scale.set(width, width, Math.max(0.001, a.distanceTo(b)));
    joint.updateMatrix();
    mesh.setMatrixAt(i, joint.matrix);
    if (i === count - 1) mesh.instanceMatrix.needsUpdate = true;
  };
}

function impact(s: MoveStage, tint: string, at = s.skin(), share = 1) {
  const { particles, sound, cam } = s.w, size = 0.85 + s.big;
  particles.ring(s.foot().setY(0.07), 2.85 * size, tint, 0.43);
  particles.impact(at, 1.24 * size, tint);
  s.sparks(at, 14, Y, [tint, "#ffffff"]);
  s.dust(s.foot().setY(0.12), 7, 7);
  cam.shake(0.44);
  cam.kick(4);
  sound.smack(1.3);
  if (s.r.el !== "none") particles.element(s.r.el, at, 7);
  if (s.r.el === "electric") {
    bolts(s, 3);
    sound.power("lightning");
  }
  if (s.r.el === "fire") {
    particles.explode(at, 1.32 * size, tint, 0.56);
    sound.blast(0.8);
  }
  if (s.r.el === "water") sound.power("wave");
  if (s.r.el === "ice") sound.power("shatter");
  s.hit(share, true, at);
}

const dragon: Play = (s) => {
  const HIT = PLAYS.dragon.lands!, size = 0.57 + 0.6 * s.big, { el } = s.r;
  const back = el === "fire" ? "#e32413" : el === "water" ? "#095de1" : el === "electric" ? "#4927bb" : el === "dark" ? "#25113b" : s.tint;
  const crest = el === "fire" || el === "electric" ? GOLD : el === "water" ? "#32f5ff" : "#f1ffff";
  s.letGo();
  s.w.heroPose("roar");
  s.w.sound.roar(0.9);
  const skull = new Sculpt(), chin = new Sculpt(), scale = new Sculpt();
  block(skull, back, [0, 0.15, 0.06], [1.04, 0.84, 1.08]);
  block(skull, back, [0, 0.09, 0.78], [0.8, 0.46, 1]);
  block(skull, s.tint, [0, 0.19, 1.18], [0.92, 0.4, 0.38]);
  block(chin, BONE, [0, -0.11, 0.49], [0.76, 0.24, 1.06]);
  block(chin, "#bc123d", [0, 0.02, 0.5], [0.67, 0.09, 0.92]);
  for (const f of [-1, 1]) {
    block(skull, INK, [f * 0.24, 0.38, 1.22], [0.15, 0.055, 0.17]);
    block(skull, "#ffef59", [f * 0.5, 0.26, 0.39], [0.16, 0.22, 0.41], [22, 0, 0], 0.65);
    block(skull, INK, [f * 0.58, 0.26, 0.48], [0.04, 0.2, 0.08]);
    block(skull, crest, [f * 0.48, 0.47, 0.33], [0.28, 0.16, 0.76], [24, 0, 0], 0.22);
    skull.add(noodle([[f * 0.31, 0.4, 0], [f * 0.54, 0.88, -0.4], [f * 0.7, 1.15, -1.11]], t => 0.17 * (1 - t) + 0.01, 10, 6), { color: BONE });
    skull.add(G.cone(5), { color: BONE, at: [f * 0.55, 1.02, -0.4], rot: [18, 0, -f * 12], scale: [0.2, 0.62, 0.2] });
    skull.add(noodle([[f * 0.34, 0.08, 1.16], [f * 0.86, -0.14, 0.92], [f * 1.1, 0.13, 0.26], [f * 1.3, -0.23, -0.5]], t => 0.056 * (1 - t) + 0.012, 14, 5), { color: crest, glow: 0.5 });
    for (let i = 0; i < 3; i++) {
      skull.add(G.cone(5), { color: BONE, at: [f * 0.3, -0.21, 1.14 - i * 0.27], rot: [180, 0, 0], scale: [0.14, i ? 0.23 : 0.42, 0.16] });
      skull.add(G.cone(5), { color: i === 1 ? crest : s.tint, at: [f * 0.5, 0.43 - i * 0.28, -0.43], rot: [-65 - i * 22, 0, -f * 26], scale: [0.42, 1.23, 0.48], glow: 0.24 });
    }
  }
  const head = new Group(), jaw = build(chin);
  jaw.position.set(0, -0.18, 0.27);
  head.add(build(skull, s.tint), jaw);
  s.root.add(head);
  scale.add(G.rod(0.34, 0.42, 8), { color: back, gloss: 0.8, scale: [1, 1.43, 1], rot: [90, 0, 0] });
  block(scale, crest, [0, -0.28, 0], [0.5, 0.19, 1.23]);
  scale.add(G.cone(4), { color: crest, glow: 0.36, at: [0, 0.5, -0.12], scale: [0.24, el === "ice" ? 0.95 : 0.6, 0.98], rot: [-37, 0, 0] });
  for (const f of [-1, 1]) block(scale, s.tint, [f * 0.34, 0, 0], [0.13, 0.29, 1.15], [16, 0, 0], 0.23);
  const n = 26, link = links(s, scale, n), from = s.mouth(), goal = s.skin(), side = s.side().negate();
  // A rising coil, then a straight dive along the last two points.
  const stops = [[0, 0, 0], [0.22, 2.2, 0.4], [0.52, 3.03, 1.35], [0.87, 1.9, 2.3], [1, -0.55, 2.2], [0.72, -2.82, 1.35], [0.3, -2.9, 0.38], [0.21, -0.95, 0.48], [0.42, 1.55, 1.35], [0.7, 2.4, 1.64], [1, 0, 0]] as const;
  const path = new CatmullRomCurve3(stops.map(() => new Vector3()), false, "catmullrom");
  const prev = new Vector3(), next = new Vector3(), tangent = new Vector3();
  s.at(0.61, () => s.w.sound.whoosh(1.5));
  s.at(HIT, () => {
    goal.copy(s.skin());
    impact(s, s.tint, goal);
  });
  return () => {
    if (s.t < HIT) goal.copy(s.skin());
    stops.forEach(([u, x, y], i) => path.points[i]!.lerpVectors(from, goal, u).addScaledVector(side, x * size).addScaledVector(Y, (y * 0.79 - Math.sin(u * Math.PI) * 0.5) * size));
    tangent.subVectors(goal, path.points.at(-2)!).normalize();
    path.points.at(-1)!.addScaledVector(tangent, -1.16 * size);
    const k = s.t / HIT, grow = out3(k * 8), fade = clamp01((1.16 - k) / 0.16);
    path.getPoint(clamp01(k), head.position);
    head.lookAt(next.copy(head.position).add(path.getTangent(clamp01(k), tangent)));
    head.rotateZ(0.24 * Math.sin(k * 13));
    head.scale.setScalar(size * grow * fade);
    jaw.rotation.x = 0.12 + 0.77 * clamp01((1 - k) * 12);
    prev.copy(head.position);
    for (let i = 0; i < n; i++) {
      const u = k - (i + 1) * 0.019;
      path.getPoint(clamp01(u), next);
      const wide = size * (1 - (i / n) ** 2) * out3(u * 15) * clamp01((1.06 - u) * 10);
      link(i, next, prev, wide);
      if (i % 12 === 3 && wide > 0.3 && s.t < HIT) lick(s, next, 0.16);
      prev.copy(next);
    }
    return k > 1.58;
  };
};

const phoenix: Play = (s) => {
  const HIT = PLAYS.phoenix.lands!, { el } = s.r, size = 0.54 + s.big * 0.52;
  const raven = /raven/i.test(s.r.name), eagle = /eagle|hawk|falcon/i.test(s.r.name);
  const coat = raven ? "#17122b" : eagle ? "#67341e" : el === "fire" ? "#dc1611" : s.tint;
  const edge = raven ? "#653bbc" : eagle ? "#fff3cd" : el === "fire" ? GOLD : "#f5fbff";
  s.letGo();
  s.w.heroPose("raise");
  s.w.sound.whoosh();
  if (el === "fire") s.w.sound.flame(0.83);
  const body = new Sculpt(), wing = new Sculpt(), plume = new Sculpt();
  block(body, coat, [0, 0, 0], [0.84, 0.83, 1.55]);
  block(body, edge, [0, -0.21, 0.29], [0.69, 0.56, 1.16]);
  block(body, eagle ? edge : coat, [0, 0.36, 0.79], [0.8, 0.79, 0.86]);
  block(body, raven ? INK : GOLD, [0, 0.24, 1.33], [0.47, 0.37, 0.6], [16, 0, 0]);
  body.add(G.cone(4), { color: raven ? INK : GOLD, at: [0, 0, 1.49], rot: [180, 0, 0], scale: [0.4, 0.43, 0.38] });
  for (const f of [-1, 1]) {
    block(body, INK, [f * 0.39, 0.47, 1], [0.09, 0.23, 0.32], [23, 0, 0]);
    block(body, "#ffff72", [f * 0.43, 0.47, 1.05], [0.06, 0.13, 0.14], undefined, 0.68);
    if (!eagle) body.add(G.cone(4), { color: edge, at: [f * 0.19, 0.82, 0.46], rot: [-53, 0, -f * 20], scale: [0.26, 0.99, 0.32] });
  }
  const feather = poly([[-0.2, 0], [-0.14, -0.82], [0.04, -1.25], [0.22, -0.5], [0.19, 0]], 0.11, 0.025);
  for (let i = -2; i <= 2; i++) body.add(feather, { color: i % 2 ? coat : edge, at: [i * 0.15, 0, -0.46], rot: [108, 0, i * 14], scale: [1.14, (eagle || raven ? 1.3 : 2.2) - Math.abs(i) * 0.32, 1], glow: 0.2 });
  wing.add(poly([[0, 0.48], [1.4, 0.84], [2.6, 0.57], [1.7, -0.32], [0, -0.6]], 0.28), { color: coat, rot: [90, 0, 0] });
  for (let i = 0; i < 7; i++) {
    const x = 0.26 + i * 0.31;
    wing.add(feather, { color: i % 2 ? coat : edge, at: [x, 0.01, -0.12 + i * 0.12], rot: [82, 0, 12 + i * 12], scale: [1.28, 0.88 + i * 0.09, 1], glow: 0.2 });
    wing.add(feather, { color: raven || eagle ? coat : s.tint, at: [x, 0.16, 0.49 + Math.sin(i * 0.48) * 0.22], rot: [92, 0, 14 + i * 9], scale: [1, 0.69, 1] });
  }
  plume.add(feather, { color: edge, glow: 0.38 });
  block(plume, coat, [0, -0.43, 0.05], [0.065, 1.14, 0.055]);
  const bird = build(body), left = build(wing), right = left.clone(), loose = build(plume);
  right.scale.x = -1;
  bird.add(left, right);
  s.root.add(bird);
  const from = s.me().addScaledVector(s.ahead(), -0.29).addScaledVector(Y, 1.33), target = s.skin(), side = s.side().negate();
  const falling = Array.from({ length: 12 }, (_, i) => {
    const node = i ? loose.clone() : loose, at = new Vector3(), f = i % 2 ? 1 : -1;
    s.root.add(node);
    const born = 0.26 + 0.05 * i;
    s.at(born, () => at.copy(bird.position).addScaledVector(side, f * size * (1.1 + (i % 3) * 0.59)));
    return { node, at, born, f, i };
  });
  s.at(0.48, () => {
    s.w.heroPose("command");
    s.w.sound.whoosh(1.4);
  });
  s.at(HIT, () => {
    target.copy(s.skin());
    impact(s, s.tint, target);
  });
  return () => {
    if (s.t < HIT) target.copy(s.skin());
    const k = clamp01(s.t / HIT), dive = clamp01((k - 0.49) / 0.51), rise = out3(k * 1.95);
    bird.position.lerpVectors(from, target, k * 0.26 + k * k * 0.74)
      .addScaledVector(Y, size * 1.86 * rise * (1 - dive * dive)).addScaledVector(side, Math.sin(k * Math.PI) * size * 2.7);
    if (k < 1) {
      bird.lookAt(target);
      bird.rotateX(-0.85 * (1 - dive));
      bird.rotateZ(Math.sin(k * TAU) * 0.3);
    }
    bird.scale.setScalar(size * out3(k * 4) * clamp01((HIT + 0.14 - s.t) / 0.14));
    left.rotation.z = 0.17 + 0.79 * Math.sin(s.t * 21) * (1 - dive) + dive * 0.45;
    left.rotation.y = 0.09 + dive * 0.81;
    right.rotation.set(0, -left.rotation.y, -left.rotation.z);
    if (k < 1 && !eagle) lick(s, bird.position, 0.28);
    for (const { node, at, born, f, i } of falling) {
      const age = s.t - born;
      node.visible = age > 0;
      node.position.copy(at).addScaledVector(side, f * (age + 0.22 * Math.sin(age * 11 + i))).addScaledVector(Y, age * (0.5 - 2.3 * age));
      node.rotation.set(age * 4, age * 6 + i, f * (0.8 + Math.sin(age * 9 + i)));
      node.scale.setScalar(size * 0.52 * clamp01((1.79 - s.t) * 4));
    }
    return s.t > 1.8;
  };
};

const tentacles: Play = (s) => {
  const HIT = PLAYS.tentacles.lands!, size = 0.54 + 0.79 * s.big, shadow = s.r.el === "dark";
  const tint = shadow ? s.tint : "#ff3b86", arm = new Sculpt(), n = 15, arms = 6;
  s.letGo();
  s.w.heroPose("ground");
  s.w.sound.power(shadow ? "dark" : "spikes");
  arm.add(G.rod(0.47, 0.53, 10), { color: shadow ? "#241039" : "#a70c75", gloss: 0.93, rot: [90, 0, 0], scale: [1, 1.34, 1] });
  arm.add(G.rod(0.36, 0.4, 8), { color: tint, at: [0, 0.17, 0], rot: [90, 0, 0], scale: [1, 1.28, 1] });
  for (const f of [-1, 1]) {
    arm.add(G.rod(0.17, 0.13, 8), { color: shadow ? "#d695ff" : "#ffbcc1", at: [f * 0.22, 0.5, 0], scale: [1, 0.2, 1.36], rot: [0, 0, -f * 23] });
    arm.add(G.rod(0.1, 0.1, 7), { color: "#660857", at: [f * 0.27, 0.6, 0], scale: [1, 0.01, 1], rot: [0, 0, -f * 23] });
  }
  const link = links(s, arm, arms * n), center = s.foot(), aim = s.mark(), point = new Vector3(), prev = new Vector3();
  const ahead = s.ahead();
  const roots = Array.from({ length: arms }, (_, i) => {
    const a = TAU * (i + 0.12) / arms, start = 0.06 + ((i * 5) % arms) * 0.036;
    const radial = s.side().multiplyScalar(Math.cos(a)).addScaledVector(s.ahead(), Math.sin(a)), across = radial.clone().cross(Y);
    const inward = radial.clone().negate().addScaledVector(across, 0.32).addScaledVector(s.ahead(), -0.42);
    s.at(start, () => {
      const at = s.foot().addScaledVector(radial, size * 2.15).setY(0.12);
      s.rubble(at, 4, 7);
      s.dust(at, 3, 4);
      s.w.particles.ring(at, size, tint, 0.24);
      s.w.sound.hit("slime", 0.48);
    });
    return { radial, across, inward, start, i };
  });
  s.at(HIT - 0.18, () => (s.w.heroPose("command"), s.w.sound.whoosh(1.3)));
  s.at(HIT, () => {
    center.copy(s.foot());
    aim.copy(s.mark());
    s.w.sound.boom();
    impact(s, tint);
  });
  return () => {
    if (s.t < HIT) {
      center.copy(s.foot());
      aim.copy(s.mark());
    }
    const slam = clamp01((s.t - HIT + 0.21) / 0.21) ** 2, lift = clamp01((s.t - HIT - 0.09) / 0.32);
    for (const { radial, across, inward, start, i } of roots) {
      const grow = out3((s.t - start) / 0.39), sink = clamp01((s.t - HIT - start) / 0.42);
      const height = size * (3.88 + 0.59 * Math.sin(i * 11) - 1.35 * Math.max(0, -radial.dot(ahead)));
      for (let j = 0; j <= n; j++) {
        const u = j / n, bend = u * u, sway = Math.sin(i * 3 + u * 6 - s.t * 9);
        const curl = Math.max(0, (u - 0.68) / 0.32), snap = slam * (1 - lift);
        const radius = (2.15 + 0.5 * sway * u - 0.83 * curl * curl) * (1 - snap) + (2.15 - u * 2.23) * snap;
        const y = (height * u - size * 0.74 * curl ** 3) * (1 - snap) + (aim.y * u + size * 0.79 * Math.sin(u * Math.PI)) * snap;
        point.copy(center).addScaledVector(radial, size * radius).addScaledVector(across, size * (sway * u * 0.43 + bend * 0.45) * (1 - snap))
          .setY(y * grow * (1 - sink) - (1 - u) * 0.19 - sink * size);
        if (j) link(i * n + j - 1, prev, point, size * (0.94 - 0.8 * bend) * grow * (1 - sink), 0, inward);
        prev.copy(point);
      }
    }
    return s.t > HIT + 0.68;
  };
};

const vines: Play = (s) => {
  const HIT = PLAYS.vines.lands!, size = 0.48 + 0.84 * s.big, tint = s.r.el === "none" ? "#82ef15" : s.tint;
  const stem = new Sculpt(), petal = new Sculpt(), pollen = new Sculpt(), n = 34;
  s.letGo();
  s.w.heroPose("ground");
  s.w.sound.power("spikes");
  stem.add(G.rod(0.48, 0.52, 7), { color: "#188228", rot: [90, 0, 0], scale: [1, 1.35, 1] });
  stem.add(G.cone(5), { color: "#ffcb4b", at: [0, 0.84, 0], scale: [0.69, 1.18, 0.52], rot: [-23, 0, 0] });
  stem.add(G.gem(0), { color: "#75e415", at: [0.68, 0.22, 0], scale: [1.48, 0.56, 0.93], rot: [0, 12, 34] });
  const link = links(s, stem, n * 2), from = s.me().setY(0.08), center = s.foot(), side = s.side(), front = s.ahead();
  const tip = new Vector3(), prev = new Vector3();
  petal.add(G.gem(1), { color: "#ff2562", at: [0, 0.4, 0], scale: [0.52, 0.83, 0.29] });
  block(petal, "#ff88ae", [0, 0.46, 0.12], [0.13, 0.43, 0.06]);
  pollen.add(G.rod(0.29, 0.32, 9), { color: GOLD, rot: [90, 0, 0], scale: [1, 0.34, 1], glow: 0.26 });
  const bloom = build(pollen), pink = build(petal);
  const petals = Array.from({ length: 8 }, (_, i) => {
    const node = i ? pink.clone() : pink;
    bloom.add(node);
    return node;
  });
  s.root.add(bloom);
  s.at(HIT, () => {
    center.copy(s.foot());
    impact(s, tint, center.clone().setY(0.57 * size));
    s.w.particles.burst({ at: center.clone().setY(size), bit: "leaf", color: ["#56da25", "#9bff25"], count: 15, speed: 6, gravity: 10, life: 0.85 });
  });
  s.at(HIT + 0.15, () => s.w.sound.tink());
  return () => {
    if (s.t < HIT) center.copy(s.foot());
    const grow = clamp01(s.t / HIT), out = clamp01((HIT + 0.88 - s.t) / 0.32), open = out3((s.t - HIT + 0.02) / 0.24);
    for (let h = 0; h < 2; h++) {
      const f = h ? 1 : -1;
      for (let i = 0; i <= n; i++) {
        const t = Math.min(i / n, grow), run = clamp01(t * 2), turn = clamp01(t * 2 - 1);
        const a = turn * TAU, r = size * (1.36 - 0.49 * out3(turn * 3));
        tip.lerpVectors(from, center, run).addScaledVector(side, f * (r * run * Math.cos(a) + size * (1.13 * Math.sin(run * Math.PI) + 0.38 * Math.sin(run * TAU))))
          .addScaledVector(front, f * r * Math.sin(a)).setY((0.13 + size * (turn * 1.04 + 0.1 * Math.sin(run * Math.PI * 3))) * out);
        if (i) link(h * n + i - 1, prev, tip, size * 0.34 * out * clamp01(grow * n - i + 1), i % 2 ? 0.63 : -0.62);
        prev.copy(tip);
      }
      if (grow < 0.5) s.dust(tip, 1, 3, 0.36);
    }
    bloom.position.copy(tip).addScaledVector(side, open * size * 0.36).addScaledVector(Y, 0.2 * size * open);
    bloom.lookAt(s.w.camera.position);
    bloom.scale.setScalar(open * out * size * 1.19);
    petals.forEach((node, i) => node.rotation.set(1.52 * (1 - open), 0, TAU * i / 8 + open * 0.4, "ZXY"));
    return s.t > HIT + 0.9;
  };
};

const geyser: Play = (s) => {
  const HIT = PLAYS.geyser.lands!, aim = s.mark(), size = 0.61 + s.big * 0.72, fire = s.r.el === "fire", acid = s.r.el === "poison";
  const tint = fire ? "#ff4c08" : acid ? "#98ff16" : s.tint, ground = new Sculpt(), center = s.foot();
  s.letGo();
  s.w.heroPose("ground");
  s.w.sound.power("crack");
  const rocks = fire ? ["#352433", "#5e3342", "#784136"] : ["#70738a", "#afb2c8", "#9196ad"];
  const layers = fire ? 4 : 2, top = layers * 0.29;
  for (let row = 0; row < layers; row++) {
    const r = 1.43 - row * (fire ? 0.24 : 0.44), count = 14 - 2 * row, y = row * 0.29 + 0.13;
    ground.add(G.rod(0.46, 0.5, count), { color: tint, glow: 0.72, at: [0, y, 0], scale: [2 * r, 0.32, 2 * r] });
    for (let i = 0; i < count; i++) {
      const a = (i + row * 0.5) * TAU / count, x = Math.sin(a) * r, z = Math.cos(a) * r;
      block(ground, rocks[(i + row) % 3]!, [x, y, z], [r * TAU / count * 0.93, 0.34, 0.46], [-8, a * 360 / TAU, 0]);
      if (row === layers - 1 || i % 2) ground.add(G.rod(0.5, 0.5, 8), { color: rocks[0]!, at: [x, y + 0.19, z], scale: [0.19, 0.08, 0.19] });
      if (fire && i % 3 === 0) block(ground, "#ff6500", [x * 1.08, y + 0.09, z * 1.08], [0.18, 0.38, 0.37], [-24, a * 360 / TAU, 0], 0.75);
    }
  }
  const mound = build(ground), cracks = Array.from({ length: 6 }, (_, i) => {
    const crack = s.draw("fissure", lane(), tint, 2);
    crack.mesh.rotation.y = i * TAU / 6 + 0.26;
    crack.mesh.scale.set(size * 0.64, 1, size * (i % 2 ? 3 : 2.6));
    crack.u.uMode!.value = 3.2;
    return crack;
  });
  s.root.add(mound);
  const jet = s.draw("pillar", G.rod(0.68, 0.48, 16).clone().translate(0, 0.5, 0), tint);
  const drop = new Sculpt();
  drop.add(G.gem(1), { color: tint, glow: 0.36, gloss: 1, scale: [0.91, 1.32, 0.91] });
  drop.add(G.gem(0), { color: fire ? "#ffed26" : "#f1ffff", glow: 0.56, at: [0, 0.14, 0.07], scale: [0.79, 1.09, 0.84] });
  const blob = build(drop), scatter = Array.from({ length: 15 }, (_, i) => {
    const node = i ? blob.clone() : blob, a = i * 2.4;
    s.root.add(node);
    return { node, x: Math.sin(a), z: Math.cos(a), start: HIT - 0.05 + i * 0.019, height: 1.72 + (i % 5) * 0.56, dist: 2.13 + (i % 4) * 0.64 };
  });
  s.at(0.35, () => {
    s.rubble(s.foot(), 8, 6);
    s.w.cam.shake(0.24);
  });
  s.at(HIT - 0.12, () => {
    s.w.heroPose("raise");
    if (fire) s.w.sound.flame(0.73);
    else s.w.sound.beam("water");
  });
  s.at(HIT, () => {
    center.copy(s.foot());
    aim.copy(s.mark());
    impact(s, tint);
    s.rubble(center.clone().setY(0.2), 10);
    s.w.particles.burst({ at: center.clone().setY(top * size), bit: fire ? "flame" : "drop", color: [tint, fire ? GOLD : acid ? "#d6ff44" : "#acfcff"], toward: Y, spread: 0.46, count: 25, speed: 13, gravity: 23, size: 0.3, life: 0.94 });
  });
  return () => {
    if (s.t < HIT) {
      center.copy(s.foot());
      aim.copy(s.mark());
    }
    const age = s.t - HIT, bulge = clamp01((s.t - 0.09) / 0.56), sink = clamp01((age - 0.58) / 0.42);
    const rise = bulge * bulge * (1 - sink), h = size * top * rise;
    mound.position.copy(center);
    mound.scale.set(size * out3(bulge), size * rise * (1 + 0.06 * Math.sin(s.t * 41)), size * out3(bulge));
    mound.position.y -= sink * 0.36;
    for (const crack of cracks) {
      crack.mesh.position.copy(center).setY(0.059);
      crack.u.uK!.value = bulge;
      crack.u.uOut!.value = 1 - sink;
    }
    const k = clamp01((age + 0.035) / 0.52), thick = size * 1.36 * (1 - k * k);
    jet.mesh.visible = k > 0 && k < 1;
    jet.mesh.position.copy(center).setY(h * 0.85);
    jet.mesh.scale.set(thick, (4.3 * size + Math.max(0, aim.y - 1)) * out3(k * 3.2), thick);
    jet.u.uK!.value = k;
    jet.u.uT!.value = s.t;
    jet.u.uOut!.value = clamp01((1 - k) * 3);
    if (age < 0 && bulge > 0.5) s.w.cam.shake(0.06);
    for (const b of scatter) {
      const t = clamp01((s.t - b.start) / 0.82), r = (0.26 + b.dist * t) * size;
      b.node.position.set(center.x + b.x * r, size * (top * (1 - t) + 4 * b.height * t * (1 - t)), center.z + b.z * r);
      b.node.rotation.set(t * 7, b.x, t * 3);
      b.node.scale.setScalar(size * (fire ? 0.49 : 0.32) * clamp01(t * 12) * clamp01((1 - t) * 6));
      if (fire && t > 0 && t < 0.94 && b.z > 0.25) lick(s, b.node.position, size * 0.16);
    }
    return age > 1.07;
  };
};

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

function rollingModel(s: MoveStage, bowling: boolean, wheel: boolean) {
  const ball = new Sculpt(), snow = s.r.el === "ice", fire = s.r.el === "fire";
  if (bowling) {
    ball.add(G.ball(28), { color: "#5024bc", gloss: 1, metal: 0.28, scale: 2 });
    for (const [x, y] of [[-0.22, 0.19], [0.22, 0.19], [0, -0.23]] as const) {
      const rot: V3 = [y * 60, -x * 60, 0], z = -Math.sqrt(1 - x * x - y * y);
      ball.add(G.rod(0.5, 0.5, 12), { color: "#ae8cff", at: [x, y, z], rot: [90 + rot[0], rot[1], 0], scale: [0.32, 0.026, 0.32] });
      ball.add(G.ball(10), { color: "#0d0623", at: [x, y, z - 0.01], rot, scale: [0.27, 0.27, 0.062] });
    }
    for (const x of [-0.68, 0.68]) ball.add(G.ring(0.018), { color: "#9d6bff", at: [x, 0, 0], scale: 1.51, rot: [0, 90, 0] });
  } else if (wheel) {
    const rim = fire ? "#ff3406" : "#3e4665", hot = fire ? GOLD : s.tint;
    ball.add(G.ring(0.11), { color: rim, scale: [2, 2, 3.6], rot: [0, 90, 0], gloss: 1, glow: 0.3 });
    ball.add(G.rod(), { color: hot, at: [0, 0, 0], scale: [0.57, 1, 0.57], rot: [0, 0, 90], glow: 0.48 });
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12, y = Math.cos(a), z = Math.sin(a);
      block(ball, hot, [0, y * 0.77, z * 0.77], [0.74, 0.22, 0.28], [i * 30, 0, 0], 0.46);
      if (i % 2) block(ball, hot, [0, y * 0.43, z * 0.43], [0.39, 0.76, 0.13], [i * 30, 0, 0], 0.4);
      if (fire) ball.add(G.cone(5), { color: i % 2 ? GOLD : "#ff6011", at: [0, y, z], rot: [i * 30 - 41, 0, 0], scale: [0.51, 0.72, 0.44], glow: 0.54 });
    }
  } else {
    const colors = snow ? ["#dcf9ff", "#b6e2ff", "#f8feff"] : ["#736050", "#a1907d", "#524d52"];
    ball.add(G.gem(snow ? 2 : 1), { color: colors[0]!, scale: 1.93, gloss: snow ? 0.75 : 0.13 });
    for (let i = 0; i < 29; i++) {
      const y = (i + 0.5) / 14.5 - 1, r = Math.sqrt(1 - y * y), a = i * 2.4;
      const at: V3 = [r * Math.cos(a) * 0.85, y * 0.85, r * Math.sin(a) * 0.85];
      ball.add(i % 4 ? G.gem(snow ? 1 : 0) : brick, { color: colors[i % 3]!, at, rot: [i * 32, i * 19, 0], scale: i % 4 ? 0.47 : 0.36 });
    }
  }
  return build(ball);
}

const roller: Play = (s) => {
  const HIT = PLAYS.roller.lands!, bowling = /bowl/i.test(s.r.name), wheel = /wheel|roller|rolling thunder/i.test(s.r.name) || s.r.el === "fire";
  const snow = s.r.el === "ice", tint = bowling ? "#956aff" : s.tint, size = 0.84 + 0.72 * s.big;
  const ball = rollingModel(s, bowling, wheel), goal = s.foot(), front = s.ahead(), side = s.side(), from = s.me().setY(0).addScaledVector(front, 0.53);
  s.root.add(ball);
  s.letGo();
  s.w.heroPose("heave");
  s.w.sound.whoosh(1.1);
  const pins: { node: Group; x: number; z: number; i: number }[] = [];
  if (bowling) {
    const pin = new Sculpt();
    pin.add(lathe([[0.14, 0], [0.22, 0.29], [0.21, 0.44], [0.1, 0.73], [0.091, 0.86], [0.14, 1], [0.12, 1.11], [0.04, 1.17]], 12, true), { color: "#fffefb", gloss: 1 });
    for (const y of [0.75, 0.85]) pin.add(G.rod(), { color: "#e40d22", at: [0, y, 0], scale: [0.22, 0.064, 0.22] });
    const proto = build(pin);
    for (let row = 0; row < 4; row++) for (let col = 0; col <= row; col++) {
      const node = row ? proto.clone() : proto;
      s.root.add(node);
      pins.push({ node, i: pins.length, x: (col - row * 0.5) * 1.01, z: (row - 1.5) * 0.52 });
    }
  }
  s.at(HIT, () => {
    goal.copy(s.foot());
    if (bowling) s.w.sound.tink();
    else s.w.sound.boom();
    s.rubble(goal, 10, 8, 0.34);
    impact(s, tint, s.skin().setY(size * 0.84));
  });
  let angle = 0;
  const previous = from.clone(), floor = new Vector3();
  return () => {
    if (s.t < HIT) goal.copy(s.foot());
    const k = clamp01(s.t / HIT), age = Math.max(0, s.t - HIT), fade = clamp01((0.91 - age) / 0.36);
    const r = size * (0.39 + 0.61 * k) * out3(k * 6) * fade, roll = k * (0.56 + 0.44 * k);
    floor.lerpVectors(from, goal, roll).addScaledVector(side, size * 1.29 * Math.sin(k * Math.PI)).addScaledVector(front, -0.86 * r + Math.max(8, from.distanceTo(goal) * 1.55) * age);
    angle += previous.distanceTo(floor) / Math.max(0.16, r);
    previous.copy(floor);
    ball.position.copy(floor).setY(r);
    ball.rotation.set(angle, Math.atan2(front.x, front.z) + (wheel ? 0.26 : 0), 0, "YXZ");
    ball.scale.setScalar(r);
    s.w.squash(age > 0 ? 0.93 * Math.sin(clamp01(age / 0.31) * Math.PI) : 0);
    if (fade > 0.3 && r > 0.15) {
      s.dust(floor.clone().setY(0.15), 1, 4, 0.5);
      if (snow) s.w.particles.burst({ at: floor, bit: "shard", color: ["#ffffff", "#99ddff"], count: 2, speed: 5, size: 0.32, gravity: 9, life: 0.46 });
      else if (s.r.el !== "none") lick(s, ball.position, 0.4 * size, 2);
      s.w.cam.shake(0.06 * r);
    }
    for (const { node, x, z, i } of pins) {
      const t = Math.max(0, age - (z + 0.78) * 0.046), f = x ? Math.sign(x) : i ? -1 : 1;
      node.position.copy(goal).addScaledVector(side, (x + f * t * (3.2 + i % 4)) * size).addScaledVector(front, (z + (i % 3 - 1) * 3 * t) * size);
      node.position.y = size * Math.max(0, t * (7.4 + i % 4 - 13 * t));
      node.rotation.set(t * (8 + i), i, f * t * 9);
      // A flying pin close to the lens should never fill the picture.
      const cap = node.position.distanceTo(s.w.camera.position) * 0.22;
      node.scale.setScalar(Math.min(size, cap) * out3((s.t - i * 0.02) / 0.22) * clamp01((0.95 - age) / 0.27));
    }
    return age > 0.97;
  };
};

export const WILD = { dragon, phoenix, tentacles, vines, geyser, swarm, stampede, roller } satisfies Record<string, Play>;
