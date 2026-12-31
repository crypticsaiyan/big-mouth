import { Group, Vector3 } from "three";
import { G, lathe, Sculpt, type V3 } from "../../gfx/sculpt";
import { lick, type Play } from "./body";
import { PLAYS } from "./plays";
import { clamp01, out3, type MoveStage } from "./stage";
import { TAU, GOLD, brick, block, build, impact } from "./wild-kit";
import { FLY } from "./wild-fly";
import { GROW } from "./wild-grow";
import { HERD } from "./wild-herd";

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

export const WILD = { ...FLY, ...GROW, ...HERD, roller } satisfies Record<string, Play>;
