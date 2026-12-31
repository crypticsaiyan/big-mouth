import { Vector3 } from "three";
import { G, Sculpt } from "../../gfx/sculpt";
import { lick, type Play } from "./body";
import { PLAYS } from "./plays";
import { clamp01, lane, out3, Y } from "./stage";
import { TAU, GOLD, block, build, links, impact } from "./wild-kit";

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
    const grow = clamp01(s.t / HIT), out = clamp01((HIT + 0.55 - s.t) / 0.25), open = out3((s.t - HIT + 0.02) / 0.24);
    for (let h = 0; h < 2; h++) {
      const f = h ? 1 : -1;
      for (let i = 0; i <= n; i++) {
        const t = Math.min(i / n, grow), run = clamp01(t * 2), turn = clamp01(t * 2 - 1);
        const a = turn * TAU, r = size * (1.36 - 0.49 * out3(turn * 3));
        tip.lerpVectors(from, center, run).addScaledVector(side, f * (r * run * Math.cos(a) + size * (1.13 * Math.sin(run * Math.PI) + 0.38 * Math.sin(run * TAU))))
          .addScaledVector(front, f * r * Math.sin(a)).setY((0.13 + size * (turn * 2.2 + 0.1 * Math.sin(run * Math.PI * 3))) * out);
        if (i) link(h * n + i - 1, prev, tip, size * 0.44 * out * clamp01(grow * n - i + 1), i % 2 ? 0.63 : -0.62);
        prev.copy(tip);
      }
      if (grow < 0.5) s.dust(tip, 1, 3, 0.36);
    }
    bloom.position.copy(tip).addScaledVector(side, open * size * 0.36).addScaledVector(Y, 0.2 * size * open);
    bloom.lookAt(s.w.camera.position);
    bloom.scale.setScalar(open * out * size * 1.9);
    petals.forEach((node, i) => node.rotation.set(1.52 * (1 - open), 0, TAU * i / 8 + open * 0.4, "ZXY"));
    return s.t > HIT + 0.56;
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

export const GROW = { tentacles, vines, geyser } satisfies Record<string, Play>;
