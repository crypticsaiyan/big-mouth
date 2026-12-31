import { Matrix4, Quaternion, Vector3 } from "three";
import { G, noodle, type Sculpt, type V3 } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece, pop } from "./gear-kit";
import { box, dye, follow, lens, rod, shade, shineOf, STEEL, strut, wham } from "./heavy-kit";
import { PLAYS } from "./plays";
import { clamp01, Y } from "./stage";

const white = "#fffdf4", ink = "#131425";
function football(g: Sculpt) {
  g.add(G.ball(24), { color: white });
  const up = new Vector3(), q = new Quaternion(), m = new Matrix4(), scale = new Vector3(1, 1, 1);
  for (let i = 0; i < 3; i++) for (const f of [-1, 1]) for (const h of [-1, 1]) {
    up.set(0, 0, 0).setComponent(i, f).setComponent((i + 1) % 3, h * 1.618).normalize();
    q.setFromUnitVectors(Y, up);
    g.add(G.rod(0.18, 0.22, 5), { color: ink, scale: [1, 0.058, 1] }, m.compose(up.multiplyScalar(0.474), q, scale));
  }
}

function seams(g: Sculpt, color: string) {
  for (const f of [-1, 1]) {
    const line: V3[] = [];
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16, x = 0.24 + 0.129 * Math.sin(2 * a), r = Math.sqrt(0.25 - x * x);
      line.push([x * f, r * Math.cos(a), r * Math.sin(a)]);
    }
    g.add(noodle(line, 0.022, 42, 6, true), { color });
  }
}

function bat(g: Sculpt, tennis: boolean, golf: boolean, hockey: boolean, cricket: boolean, paint: string) {
  rod(g, ink, [0, 0.13, 0], 0.091, 0.68);
  rod(g, paint, [0, -0.23, 0], 0.12, 0.1);
  if (tennis) {
    for (const f of [-1, 1]) strut(g, paint, [0, 0.34, 0], [f * 0.28, 0.97, 0], 0.055);
    g.add(G.ring(0.047), { color: paint, scale: [1.08, 1.39, 1.23], at: [0, 1.45, 0] });
    for (let i = -3; i <= 3; i++) {
      const r = Math.sqrt(1 - i * i / 17);
      box(g, white, [i * 0.12, 1.45, 0], [0.019, 1.22 * r, 0.026]);
      box(g, white, [0, 1.45 + i * 0.15, 0], [0.97 * r, 0.019, 0.026]);
    }
  } else if (golf || hockey) {
    rod(g, hockey ? ink : STEEL.color, [0, 1.02, 0], 0.062, 1.45);
    box(g, hockey ? paint : STEEL.color, [0.21, 1.72, 0], [hockey ? 0.85 : 0.57, 0.24, 0.21], { rot: [0, 0, -9] });
  } else if (cricket) {
    box(g, "#ffcc80", [0, 1.16, 0], [0.47, 1.32, 0.23]);
    box(g, paint, [0, 0.84, 0], [0.49, 0.27, 0.25]);
  } else {
    g.add(G.rod(0.186, 0.081, 14), { color: "#edaa54", at: [0, 0.87, 0], scale: [1, 1.04, 1] });
    rod(g, "#ffce83", [0, 1.51, 0], 0.185, 0.63);
    rod(g, paint, [0, 1.26, 0], 0.193, 0.14);
    g.add(G.dome(), { color: "#ffce83", at: [0, 1.82, 0], scale: 0.37 });
  }
}

export const ballgame: Play = s => {
  const { name } = s.r, hit = PLAYS.ballgame.lands!, launch = 0.34;
  const kick = /football|soccer|kick/i.test(name), basket = /basket|dunk/i.test(name), rugby = /rugby/i.test(name);
  const tennis = /tennis/i.test(name), golf = /golf/i.test(name), hockey = /hockey/i.test(name), cricket = /cricket/i.test(name);
  const volley = /volley/i.test(name), baseball = /baseball|home run|fast ?ball|curve ?ball/i.test(name);
  const swing = tennis || golf || cricket || hockey || /baseball|home run/i.test(name);
  const size = (0.9 + 0.35 * s.big) * (basket || kick || volley ? 0.94 : hockey || golf || cricket || baseball || tennis ? 0.61 : 0.82);
  const spot = follow(s, hit - 0.04), f = s.ahead(), view = lens(s), home = s.me();
  const { sound, particles } = s.w;
  s.letGo();
  s.w.heroPose(kick ? "kick" : swing ? "cut" : basket || volley ? "raise" : "windup");
  const ball = piece(s, g => {
    if (kick) football(g);
    else if (hockey) {
      rod(g, ink, [0, 0, 0], 0.59, 0.36, {}, 24);
      rod(g, white, [0, 0, 0], 0.6, 0.054, {}, 24);
    } else if (rugby) {
      g.add(G.ball(20), { color: "#a44621", scale: [1.64, 0.88, 0.88] });
      for (const x of [-0.54, 0.54]) g.add(G.ring(0.055), { color: white, at: [x, 0, 0], rot: [0, 90, 0], scale: 0.73 });
      for (let i = -3; i <= 3; i++) box(g, white, [i * 0.088, 0.419, 0], [0.041, 0.052, 0.23]);
    } else if (basket) {
      g.add(G.ball(24), { color: "#ff6705" });
      for (const rot of [[0, 0, 0], [90, 0, 0]] as V3[]) g.add(G.ring(0.019), { color: ink, rot, scale: 1.032 });
      seams(g, ink);
    } else if (volley) {
      g.add(G.ball(22), { color: white });
      for (let i = 0; i < 3; i++) g.add(G.ring(0.06), { color: i ? "#ffd11f" : "#126aff", rot: [0, i * 59, 0], scale: 1.02 });
    } else if (golf) g.add(G.gem(3), { color: white, gloss: 1 });
    else {
      g.add(G.ball(20), { color: tennis ? "#c6fd0b" : baseball ? white : "#ef2522" });
      seams(g, baseball ? "#da1523" : white);
    }
  }, shineOf(s));
  const ground = shade(s), tool = swing ? piece(s, g => bat(g, tennis, golf, hockey, cricket, dye(s, "#e92319"))) : null;
  const contact = new Vector3(), aim = new Vector3(), from = new Vector3(), axis = new Vector3(), start = new Vector3();
  const low = hockey || golf, two = basket || volley, curve = /curve/i.test(name);
  const held = () => {
    const t = s.t;
    if (tool) {
      s.w.joint("handR").getWorldPosition(tool.position);
      const sweep = ease((t - 0.19) / 0.235), angle = 2.58 - sweep * 3.69;
      axis.copy(view.right).multiplyScalar(Math.sin(angle)).addScaledVector(f, Math.cos(angle));
      axis.y = low ? -0.88 : 1.32 * (1 - sweep) - 0.19;
      axis.normalize();
      tool.quaternion.setFromUnitVectors(Y, axis);
      tool.scale.setScalar(pop(t / 0.14) * (1 - ease((t - 0.42) / 0.19)));
    }
    if (t >= launch) return;
    if (kick) {
      s.w.joint("footR").getWorldPosition(contact);
      contact.addScaledVector(f, 0.49 * size);
      start.copy(home).addScaledVector(f, 1.37).addScaledVector(view.right, 0.49).setY(size * 0.52);
      ball.position.lerpVectors(start, contact, ease((t - 0.11) / 0.21));
      ball.position.y += 0.39 * Math.sin(t * Math.PI / launch);
    } else if (tool) {
      contact.copy(home).addScaledVector(f, 1.86).addScaledVector(view.right, 0.6).setY(low ? size * (hockey ? 0.21 : 0.51) : 1.37);
      if (!low) contact.y += Math.sin(Math.PI * t / launch) * 1.03;
      const meet = ease((t - 0.285) / 0.054);
      start.copy(tool.position).addScaledVector(axis, tennis ? 1.48 : 1.55);
      if (low) start.y = contact.y;
      ball.position.lerpVectors(contact, start, meet);
    } else {
      s.w.joint("handR").getWorldPosition(ball.position);
      if (two) {
        s.w.joint("handL").getWorldPosition(contact);
        ball.position.lerp(contact, 0.5).addScaledVector(Y, 0.28);
      } else ball.position.addScaledVector(view.right, 0.21);
    }
    from.copy(ball.position);
  };
  s.weapon.carry = held;
  held();
  if (!kick && !swing) s.at(0.25, () => s.w.heroPose(two ? "heave" : "throw"));
  s.at(0.24, () => sound.whoosh(1.3));
  s.at(launch, () => {
    from.y = Math.max(from.y, size * (hockey ? 0.2 : 0.49));
    sound.hit(tool ? "wood" : "plastic", 1.2);
    particles.impact(from, size * 0.85, s.tint);
    s.sparks(from, 4, f);
  });
  s.at(hit, () => {
    s.w.impact(0.043, true);
    aim.copy(spot.mark);
    if (hockey) aim.y = 0.25 * size;
    wham(s, aim, 1.27, "plastic");
    particles.confetti(aim, 14);
    s.hit(1, true, aim);
  });
  const bounce = hit + 0.37;
  s.at(bounce, () => { sound.hit("plastic", 0.63); s.dust(ground.position, 3, 3); });
  const trail = { bit: "star" as const, at: ball.position, color: [s.tint, white], size: 0.22, speed: 1.5, life: 0.19, count: 2, gravity: 2 };
  return () => {
    const t = s.t, age = t - hit, p = clamp01((t - launch) / (hit - launch)), k = clamp01(age / 0.37);
    if (kick && t < hit) s.w.heroOffset.y = 0.37 * Math.sin(Math.PI * clamp01((t - 0.08) / 0.56));
    if (t >= launch) {
      aim.copy(spot.mark).addScaledVector(f, -0.27 * size);
      if (hockey) aim.y = 0.25 * size;
      ball.position.lerpVectors(from, aim, p).addScaledVector(view.right, (curve ? 2.1 : 0.45) * Math.sin(p * Math.PI));
      ball.position.y += (basket ? 1.21 : hockey ? 0 : 0.46) * Math.sin(p * Math.PI);
      if (age < 0) particles.burst(trail);
      else {
        const up = clamp01((age - 0.37) / 0.32), floor = size * (hockey ? 0.2 : 0.52);
        ball.position.addScaledVector(view.right, age * 7.4).addScaledVector(view.near, age * 3.3);
        ball.position.y = floor + (aim.y - floor) * (1 - k) + (hockey ? 0.23 : 1.17) * (4 * k * (1 - k) + 0.52 * Math.sin(up * Math.PI));
      }
    }
    const squash = Math.max(0, 1 - Math.abs(t - bounce) * 20), keep = pop(t / 0.16) * (1 - ease((age - 0.5) / 0.18));
    ball.scale.set(1 + squash * 0.26, 1 - squash * 0.37, 1).multiplyScalar(size * keep);
    ball.rotation.set(hockey ? 0 : t * 5 + p * 5, t * 7, hockey ? 0 : p * 2 + k * 6);
    ground.position.copy(ball.position).setY(0.074);
    ground.scale.setScalar(size * keep * 0.48);
    return age > 0.69;
  };
};
