import { Group, Vector3 } from "three";
import { G, lathe, poly, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece } from "./gear-kit";
import { box, dye, follow, INK, knobs, lens, rod, shade, shineOf, sizeOf, strut } from "./heavy-kit";
import { clamp01, out3 } from "./stage";

const CLEAR = { color: "#fff6c0", glow: 1 };

interface Army { body: string; dark: string; mark: string; twin?: boolean }
function hull(g: Sculpt, c: Army): void {
  for (const f of [-1, 1]) {
    // The tracks: a long loop with cleats, five wheels inside.
    g.add(poly([[-1.35, 0.42], [-1.05, 0.06], [1.05, 0.06], [1.5, 0.46], [1.42, 0.78], [1.2, 0.9], [-1.2, 0.9], [-1.42, 0.72]], 0.46, 0.05), { color: "#2a2d36", gloss: 0.4, rot: [0, -90, 0], at: [f * 0.92, 0, 0] });
    for (let i = 0; i < 9; i++) for (const y of [0.05, 0.92]) box(g, "#464b58", [f * 0.92, y, -1.04 + i * 0.26], [0.5, 0.07, 0.13], {}, 0.02);
    for (let i = 0; i < 5; i++) {
      rod(g, c.dark, [f * 1.17, 0.42, -0.98 + i * 0.49], 0.22, 0.1, { rot: [0, 0, 90] }, 14);
      rod(g, "#ffd23f", [f * 1.23, 0.42, -0.98 + i * 0.49], 0.09, 0.05, { rot: [0, 0, 90] }, 8);
    }
    box(g, c.body, [f * 0.92, 1.0, -0.05], [0.58, 0.1, 2.75], { gloss: 0.8 });
    rod(g, c.dark, [f * 0.5, 0.95, -1.5], 0.12, 0.4, { rot: [90, 0, 0] }, 10);
    g.add(G.ball(12), { ...CLEAR, at: [f * 0.62, 0.98, 1.36], scale: [0.26, 0.26, 0.16] });
  }
  g.add(poly([[-1.4, 0.35], [1.2, 0.35], [1.55, 0.68], [1.1, 1.12], [-1.4, 1.12]], 1.42, 0.05), { color: c.body, gloss: 0.8, rot: [0, -90, 0] });
  knobs(g, c.body, [0, 1.12, -1.02], 4, 2, 0.32);
  box(g, c.mark, [0, 0.86, 1.32], [0.5, 0.24, 0.1], { rot: [-52, 0, 0] });
}
function turret(g: Sculpt, c: Army): void {
  g.add(poly([[-0.8, -0.62], [0.8, -0.62], [0.86, 0.1], [0.5, 0.82], [-0.5, 0.82], [-0.86, 0.1]], 0.56, 0.08), { color: c.body, gloss: 0.8, rot: [90, 0, 0], at: [0, 0.3, 0] });
  box(g, c.dark, [0, 0.3, -0.82], [1.2, 0.4, 0.42]);
  knobs(g, c.body, [0.36, 0.58, 0.22], 2, 2, 0.3);
  for (const f of [-1, 1]) {
    // A star on each cheek.
    const star = Array.from({ length: 10 }, (_, i): [number, number] => [Math.sin((i / 10) * 6.283) * (i % 2 ? 0.13 : 0.3), Math.cos((i / 10) * 6.283) * (i % 2 ? 0.13 : 0.3)]);
    g.add(poly(star, 0.06, 0.01), { color: c.mark, gloss: 0.8, rot: [0, f * 85, 0], at: [f * 0.935, 0.3, -0.2] });
  }
  // The commander looks out of the hatch.
  rod(g, c.dark, [-0.3, 0.62, -0.18], 0.34, 0.12, {}, 16);
  box(g, "#e8342c", [-0.3, 0.76, -0.18], [0.4, 0.3, 0.26]);
  rod(g, "#ffcf2a", [-0.3, 1.02, -0.18], 0.17, 0.28, { gloss: 0.9 }, 14);
  g.add(G.dome(), { color: c.dark, gloss: 0.9, at: [-0.3, 1.08, -0.18], scale: [0.46, 0.44, 0.46] });
  for (const x of [-0.37, -0.23]) box(g, INK.color, [x, 1.0, -0.005], [0.04, 0.07, 0.03]);
  strut(g, INK.color, [0.5, 0.5, -0.6], [0.62, 1.7, -0.72], 0.022);
  box(g, "#ff3b30", [0.78, 1.55, -0.71], [0.34, 0.22, 0.03]);
  rod(g, c.dark, [0, 0.3, 0.88], 0.3, 0.34, { rot: [90, 0, 0] });
}
function barrel(g: Sculpt, c: Army): void {
  for (const x of c.twin ? [-0.2, 0.2] : [0]) {
    rod(g, c.dark, [x, 0, 0.85], c.twin ? 0.12 : 0.15, 1.7, { rot: [90, 0, 0], gloss: 0.9 });
    rod(g, c.body, [x, 0, 0.3], c.twin ? 0.17 : 0.21, 0.6, { rot: [90, 0, 0] });
    rod(g, INK.color, [x, 0, 1.78], c.twin ? 0.19 : 0.25, 0.42, { rot: [90, 0, 0] });
    rod(g, c.mark, [x, 0, 1.52], c.twin ? 0.17 : 0.22, 0.09, { rot: [90, 0, 0] });
  }
}
/** A big gun on two wheels, barrel to the sky. */
function carriage(g: Sculpt, c: Army): void {
  for (const f of [-1, 1]) {
    rod(g, INK.color, [f * 0.86, 0.62, 0], 0.62, 0.26, { rot: [0, 0, 90], gloss: 0.4 }, 20);
    rod(g, c.mark, [f * 0.94, 0.62, 0], 0.36, 0.2, { rot: [0, 0, 90] }, 16);
    for (let i = 0; i < 6; i++) box(g, c.dark, [f * 1.05, 0.62 + Math.sin(i * 1.047) * 0.19, Math.cos(i * 1.047) * 0.19], [0.05, 0.12, 0.12]);
    strut(g, c.body, [f * 0.3, 0.6, 0], [f * 0.95, 0.12, -2.1], 0.13);
    box(g, c.dark, [f * 0.95, 0.12, -2.15], [0.4, 0.24, 0.3]);
  }
  rod(g, c.dark, [0, 0.62, 0], 0.13, 1.6, { rot: [0, 0, 90] });
  box(g, c.body, [0, 0.85, -0.1], [0.72, 0.6, 1.0]);
  g.add(poly([[-0.95, -0.35], [0.95, -0.35], [0.95, 0.3], [0.62, 0.72], [-0.62, 0.72], [-0.95, 0.3]], 0.1, 0.02), { color: c.body, gloss: 0.8, at: [0, 1.1, 0.5], rot: [-14, 0, 0] });
}

/** A toy tank drops out of the sky onto its springs, finds the rival, and fires once. */
const tank: Play = (s) => {
  const { name } = s.r, HIT = 1, DOWN = 0.24, FIRE = 0.72, LEAVE = 1.5, END = 2.05;
  const lob = /howitzer/i.test(name), grey = /panzer|siege|armored/i.test(name), size = sizeOf(s) * 0.92;
  const army: Army = grey ? { body: dye(s, "#75839c"), dark: "#3a4356", mark: "#ff4136", twin: /siege/i.test(name) } : lob ? { body: dye(s, "#c98a35"), dark: "#5d4122", mark: "#e8342c" } : { body: dye(s, "#5c9a2b"), dark: "#31561c", mark: "#ffd23f" };
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.whoosh(1.5);
  const spot = follow(s, HIT), view = lens(s), way = s.ahead(), look = shineOf(s);
  // On the free side of the picture, a little ahead of the thrower, half turned: its side shows, and the barrel.
  const spread = 3.05 + s.big * 0.9, park = s.me().setY(0).addScaledVector(way, 0.8 + s.big).addScaledVector(view.right, spread * (view.right.dot(way) > 0.7 ? 0.4 : 1));
  const body = new Group(), head = new Group(), gun = new Group();
  s.root.add(body);
  body.add(piece(s, (g) => (lob ? carriage(g, army) : hull(g, army)), look), head);
  if (!lob) head.add(piece(s, (g) => turret(g, army), look));
  head.add(gun);
  gun.add(piece(s, (g) => barrel(g, army), look));
  head.position.set(0, lob ? 0.95 : 1.12, lob ? 0.05 : -0.1);
  gun.position.set(0, lob ? 0.1 : 0.32, lob ? 0 : 0.7);
  const shell = piece(s, (g) => {
    g.add(lathe([[0.2, -0.45], [0.2, 0.12], [0.14, 0.34], [0.04, 0.5], [0.001, 0.52]], 14, true), { color: "#ffb52e", metal: 1, gloss: 1, rot: [90, 0, 0] });
    rod(g, "#e8342c", [0, 0, 0.06], 0.215, 0.12, { rot: [90, 0, 0] });
  }, look);
  shell.visible = false;
  const dark = shade(s), muzzle = new Vector3(), from = new Vector3(), goal = new Vector3(), last = new Vector3();
  const smoke = (at: Vector3, count: number, speed: number, size: number) => s.w.particles.burst({ at, bit: "puff", count, color: ["#fff1dc", "#cfc6bd", "#8d8791"], speed, size, gravity: -1, drag: 3, grow: 1.7, life: 0.7 });
  s.at(DOWN, () => {
    s.w.sound.boom();
    s.w.sound.hit("metal", 1.1);
    s.w.cam.shake(0.4);
    s.w.particles.ring(park.clone().setY(0.07), 3.4 * size, "#ffe2b0", 0.35);
    for (let i = 0; i < 10; i++) s.dust(park.clone().add(new Vector3(Math.sin(i * 0.63) * 1.5 * size, 0.12, Math.cos(i * 0.63) * 1.5 * size)), 1, 4, 0.75);
  });
  s.at(0.34, () => s.w.sound.buzz());
  s.at(0.6, () => s.w.sound.tink());
  s.at(FIRE, () => {
    gun.updateWorldMatrix(true, true);
    from.set(0, 0, 2).applyMatrix4(gun.matrixWorld);
    shell.visible = true;
    s.w.sound.shot(1.7);
    s.w.sound.blast(0.7);
    s.w.cam.shake(0.45);
    s.w.cam.kick(3);
    const out = goal.copy(spot.mark).sub(from).normalize().clone();
    s.w.particles.explode(from, 0.95 * size, "#ff9a2a", 0.5);
    s.w.particles.burst({ at: from, bit: "flame", count: 8, color: ["#ffb03a", "#ff6a1f"], speed: 10, toward: out, spread: 0.4, size: 0.4, drag: 3, gravity: 0, grow: 1.3, life: 0.35 });
    smoke(from, 7, 5, 0.6);
  });
  s.at(HIT, () => {
    shell.visible = false;
    s.w.impact(0.05, true);
    s.explosion(spot.mark.clone(), 1.45 + s.big * 1.9);
    s.hit(1, true, spot.mark.clone());
  });
  s.at(LEAVE, () => s.w.sound.rocket(0.5));
  return () => {
    const t = s.t, drop = clamp01(t / DOWN), since = t - DOWN, bounce = since > 0 ? Math.exp(-since * 7) * Math.cos(since * 24) : 0;
    const kick = t > FIRE ? Math.exp(-(t - FIRE) * 7) : 0, go = clamp01((t - LEAVE) / (END - LEAVE)), gone = go * go;
    muzzle.copy(spot.foot).sub(park).normalize();
    // It leaves backward the way it came: a hop, a cloud, away.
    body.position.copy(park).addScaledVector(muzzle, -kick * 0.45 * size - gone * 3.4).setY(Math.max(0, 6 * (1 - drop * drop)) + Math.sin(Math.min(1, go * 2) * Math.PI) * 0.18);
    if (t < HIT) body.rotation.set(0, Math.atan2(muzzle.x, muzzle.z) + (lob ? 0 : 0.34), 0, "YXZ");
    body.rotation.x = -kick * 0.16 + (t < DOWN ? 0.12 : bounce * 0.05);
    body.scale.set(size * (1 + bounce * 0.1), size * (1 - bounce * 0.24), size * (1 + bounce * 0.1)).multiplyScalar(1 - ease((go - 0.55) / 0.45) + 0.0001);
    // The turret swings around, passes the rival by a hair and locks on.
    const seek = out3((t - 0.3) / 0.28);
    head.rotation.y = lob ? 0 : -0.34 + (1 - seek) * -1.3 + Math.sin(clamp01((t - 0.3) / 0.38) * Math.PI) * 0.12;
    gun.rotation.x = lob ? -0.25 - 0.45 * ease((t - 0.3) / 0.25) : 0.05 - 0.05 * seek;
    gun.position.z = (lob ? 0 : 0.7) - kick * 0.6;
    dark.visible = t < DOWN;
    dark.position.copy(park).setY(0.075);
    dark.scale.setScalar(1.6 * size * drop + 0.001);
    if (shell.visible) {
      const k = clamp01((t - FIRE) / (HIT - FIRE)), arc = lob ? 2.6 * size : 0.12;
      last.copy(shell.position);
      shell.position.lerpVectors(from, spot.mark, k).setY(from.y + (spot.mark.y - from.y) * k + Math.sin(k * Math.PI) * arc);
      if (k > 0.02) shell.lookAt(goal.copy(shell.position).multiplyScalar(2).sub(last));
      else shell.lookAt(spot.mark);
      shell.scale.setScalar(size * 1.25);
      smoke(shell.position, 1, 0.6, 0.4);
      s.sparks(shell.position, 1, undefined, ["#ffd27a", "#ff8a2a"]);
    }
    if (kick > 0.15 && Math.random() < 0.5) smoke(goal.set(0, 0, 2).applyMatrix4(gun.matrixWorld), 1, 1.5, 0.4);
    if (go > 0 && go < 0.9) smoke(goal.copy(body.position).setY(0.25), 2, 3, 0.6);
    return t > END;
  };
};

export const TANK = { tank };
