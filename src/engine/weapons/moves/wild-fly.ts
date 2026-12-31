import { CatmullRomCurve3, Group, Vector3 } from "three";
import { G, noodle, poly, Sculpt } from "../../gfx/sculpt";
import { lick, type Play } from "./body";
import { PLAYS } from "./plays";
import { clamp01, out3, Y } from "./stage";
import { TAU, INK, BONE, GOLD, block, build, links, impact } from "./wild-kit";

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
  // It rises well in front of the hero and stays below the health bars.
  const from = s.me().addScaledVector(s.ahead(), 2.4).addScaledVector(Y, 0.9), target = s.skin(), side = s.side().negate(), END = HIT + 0.42;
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
      .addScaledVector(Y, size * 1.5 * rise * (1 - dive * dive)).addScaledVector(side, Math.sin(k * Math.PI) * size * -1.4);
    if (k < 1) {
      bird.lookAt(target);
      bird.rotateX(-0.85 * (1 - dive));
      bird.rotateZ(Math.sin(k * TAU) * 0.3);
    }
    // Close to the lens it may not fill the picture.
    bird.scale.setScalar(Math.min(size, bird.position.distanceTo(s.w.camera.position) * 0.2) * out3(k * 4) * clamp01((HIT + 0.14 - s.t) / 0.14));
    left.rotation.z = 0.17 + 0.79 * Math.sin(s.t * 21) * (1 - dive) + dive * 0.45;
    left.rotation.y = 0.09 + dive * 0.81;
    right.rotation.set(0, -left.rotation.y, -left.rotation.z);
    if (k < 1 && !eagle) lick(s, bird.position, 0.28);
    for (const { node, at, born, f, i } of falling) {
      const age = s.t - born;
      node.visible = age > 0;
      node.position.copy(at).addScaledVector(side, f * (age + 0.22 * Math.sin(age * 11 + i))).addScaledVector(Y, age * (0.5 - 2.3 * age));
      node.rotation.set(age * 4, age * 6 + i, f * (0.8 + Math.sin(age * 9 + i)));
      node.scale.setScalar(size * 0.52 * clamp01((END - s.t) * 5));
    }
    return s.t > END;
  };
};

export const FLY = { dragon, phoenix } satisfies Record<string, Play>;
