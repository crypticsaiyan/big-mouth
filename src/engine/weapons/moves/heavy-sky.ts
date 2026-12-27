import { CylinderGeometry, DoubleSide, Group, Vector3 } from "three";
import { G, lathe, type Sculpt } from "../../gfx/sculpt";
import { bolts, type Play } from "./body";
import { ease, piece, pop } from "./gear-kit";
import { beam, box, follow, GOLD, inView, IRON, lens, rod, shineOf, sizeOf, STEEL, strands, strut, wham } from "./heavy-kit";
import { clamp01, flat, out3, Y } from "./stage";

/** The satellite: a gold body, a dish that looks down along +Z, and room for two wings. */
function probe(g: Sculpt, color: string): void {
  box(g, "#ffb31f", [0, 0, -0.35], [0.95, 0.95, 1.15], { metal: 1, gloss: 1 }, 0.08);
  for (const z of [-0.8, 0.1]) box(g, "#f4f7fc", [0, 0, z], [1.04, 1.04, 0.14], { gloss: 1 });
  g.add(lathe([[0.16, 0], [0.55, 0.12], [0.86, 0.36], [0.98, 0.62], [0.9, 0.62], [0.5, 0.24], [0.1, 0.16]], 24), { color: "#f4f7fc", gloss: 1, rot: [90, 0, 0], at: [0, 0, 0.16] });
  g.add(G.ring(0.05), { color: "#ff3b2a", gloss: 1, at: [0, 0, 0.78], scale: 2.02 });
  // The bowl is lit from inside, or it is a gray hole.
  rod(g, color, [0, 0, 0.5], 0.6, 0.04, { rot: [90, 0, 0], glow: 0.35 }, 24);
  for (const a of [0, 2.094, 4.189]) strut(g, IRON.color, [Math.sin(a) * 0.8, Math.cos(a) * 0.8, 0.7], [0, 0, 1.12], 0.035, IRON, 6);
  g.add(G.ball(14), { color, glow: 1, at: [0, 0, 1.14], scale: 0.42 });
  for (const f of [-1, 1]) rod(g, STEEL.color, [f * 0.6, 0, -0.35], 0.09, 0.4, { ...STEEL, rot: [0, 0, 90] }, 10);
  strut(g, STEEL.color, [0, 0.4, -0.9], [0.2, 0.9, -1.3], 0.03, STEEL);
  g.add(G.ball(10), { color: "#ff3b2a", glow: 0.9, at: [0.2, 0.94, -1.33], scale: 0.17 });
}
/** A solar wing that starts at the origin and reaches along +X. */
function wing(g: Sculpt): void {
  for (let i = 0; i < 3; i++) {
    const x = 0.52 + i * 0.82;
    box(g, "#e8eef8", [x, 0, 0], [0.78, 1.12, 0.08], { gloss: 1 });
    for (const y of [-0.27, 0.27]) for (const d of [-0.19, 0.19]) for (const z of [-0.05, 0.05]) box(g, "#1b4fd6", [x + d, y, z], [0.34, 0.49, 0.03], { gloss: 1 }, 0.02);
  }
}
/** A toy sun with sunglasses, face along +Z. */
function sunny(g: Sculpt): void {
  g.add(G.ball(26), { color: "#ffc21f", glow: 0.28, gloss: 1, scale: 1.9 });
  for (const f of [-1, 1]) {
    box(g, "#16141d", [f * 0.36, 0.2, 0.86], [0.56, 0.36, 0.14], { gloss: 1, rot: [-10, f * 18, 0] }, 0.08);
    box(g, "#8fa6d8", [f * 0.42, 0.28, 0.95], [0.18, 0.06, 0.03], { rot: [-10, f * 18, 24] });
    g.add(G.ball(10), { color: "#ff7a1f", at: [f * 0.56, -0.2, 0.73], scale: [0.28, 0.18, 0.1] });
  }
  box(g, "#16141d", [0, 0.24, 0.93], [0.24, 0.07, 0.08]);
  g.add(G.arc(0.05, Math.PI), { color: "#8a2b12", rot: [14, 0, 180], at: [0, -0.2, 0.86], scale: [0.62, 0.5, 0.7] });
}
const rays = (g: Sculpt) => {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, long = i % 2 ? 0.5 : 0.85;
    g.add(G.cone(4), { color: i % 2 ? "#ffd84a" : "#ff8a1f", glow: 0.35, gloss: 1, at: [Math.cos(a) * (1.02 + long / 2), Math.sin(a) * (1.02 + long / 2), 0], rot: [0, 0, (a * 180) / Math.PI - 90], scale: [0.5, long, 0.3] });
  }
};
/** Two wings around a ring of gold, seen from the front. The light falls out of the ring. */
function gate(g: Sculpt): void {
  g.add(G.ring(0.07), { ...GOLD, glow: 0.2, rot: [90, 0, 0], scale: [2.7, 2.7, 2.2] });
  for (let i = 0; i < 8; i++) g.add(G.gem(0), { color: i % 2 ? "#3fc8ff" : "#ff4fa3", glow: 0.45, gloss: 1, at: [Math.sin(i * 0.785) * 1.18, 0.02, Math.cos(i * 0.785) * 1.18], scale: [0.24, 0.3, 0.24] });
  for (const f of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) {
    const a = 0.25 + i * 0.2 + row * 0.06, r = 1.75 - row * 0.42;
    g.add(G.ball(8), { color: row === 2 ? "#ffc22a" : row ? "#ffe9a8" : "#ffffff", gloss: 1, glow: 0.1, at: [f * (1.2 + Math.cos(a) * r * 0.6), 0.1 + Math.sin(a) * r * 0.62, row * 0.09], rot: [0, 0, f * ((a * 180) / Math.PI - 90)], scale: [0.3, r * 0.95, 0.16] });
  }
}

/** Something high above opens its wings, draws a ring of light around the rival, and closes it. */
const skybeam: Play = (s) => {
  const { name, el } = s.r, HIT = 0.85, ON = 0.34, OFF = 1.3, END = 1.8, BEAMS = 5;
  const kind = /sun|solar/i.test(name) ? "sun" : /satellite|space|orbital|laser/i.test(name) ? "probe" : "gate";
  const color = el !== "light" && el !== "none" ? s.tint : kind === "sun" ? "#ff8a00" : kind === "gate" ? "#ffb400" : "#0098ff";
  const size = sizeOf(s), giant = s.big >= 0.9, spot = follow(s, HIT), view = lens(s);
  s.letGo();
  s.w.heroPose("invoke");
  s.w.sound.power("charge");
  const node = new Group(), look = el === "light" || el === "none" ? {} : shineOf(s);
  s.root.add(node);
  const extra: Group[] = [];
  if (kind === "probe") {
    node.add(piece(s, (g) => probe(g, color), look));
    for (const f of [0, 1]) {
      const w = piece(s, wing, look);
      w.position.set(f ? -0.72 : 0.72, 0, -0.35);
      w.rotation.y = f ? Math.PI : 0;
      node.add(w);
      extra.push(w);
    }
  } else if (kind === "sun") {
    node.add(piece(s, sunny, look));
    extra.push(piece(s, rays, look));
    node.add(extra[0]!);
  } else node.add(piece(s, gate, { aura: 0.5, auraColor: "#ffe9a8", ...look }));
  const lines = strands(s, beam(color), BEAMS + 1, {}, false), column = piece(s, (g) => void g.add(new CylinderGeometry(0.5, 0.5, 1, 32, 1, true), { color, glow: 1, at: [0, 0.5, 0] }), { transparent: true, opacity: 0.2, side: DoubleSide });
  column.traverse((o) => (o.castShadow = false));
  column.visible = false;
  const seal = s.draw("circle", flat(), color, 2), eye = new Vector3(), a = new Vector3(), b = new Vector3(), floor = new Vector3();
  s.at(ON, () => s.w.sound.beam("light"));
  s.at(0.62, () => s.w.sound.warn());
  s.at(HIT, () => {
    s.w.heroPose("command");
    wham(s, spot.mark.clone(), 1.7, "glass");
    s.w.sound.power("pillar");
    s.w.sound.blast(0.8);
    s.w.particles.ring(spot.foot.clone().setY(0.07), 4 * size, color, 0.45);
    s.scorch(spot.foot, 1.7 * size, color);
    s.hit(0.4, false, spot.mark.clone());
  });
  for (const [i, t] of [1.0, 1.15].entries()) s.at(t, () => {
    s.w.cam.shake(0.3);
    s.w.sound.smack(0.8);
    s.w.particles.ring(spot.foot.clone().setY(0.07), 3 * size, color, 0.3);
    if (el === "electric") bolts(s, 2);
    s.hit(0.3, i === 1, spot.mark.clone());
  });
  return () => {
    const t = s.t, open = out3((t - 0.08) / 0.3), gone = ease((t - OFF - 0.12) / 0.36), high = spot.tall + (kind === "gate" ? 1.35 : 2.0) * size;
    // Behind the rival: it shows its face and both wings, and the rival stands in front of its light. The gate hangs straight above.
    if (kind === "gate") view.at(node.position, spot.foot, 0, high, 0);
    else view.at(node.position, spot.foot, (giant ? 2.3 : 1.6) * size, high, (giant ? -0.4 : -1.9) * size);
    inView(s, node.position, kind === "gate" ? 0.8 : 0.55);
    node.position.y += (1 - out3(t / 0.3)) * 4 + gone * gone * 7 + Math.sin(t * 5) * 0.05;
    if (kind === "gate") node.rotation.y = view.turn + Math.sin(t * 2) * 0.12;
    else {
      node.lookAt(spot.mark);
      // Half to the rival, half to the lens: a face wants to be seen.
      if (kind === "sun") node.lookAt(a.copy(spot.mark).lerp(s.w.camera.position, 0.55));
      node.rotateZ(kind === "probe" ? 0.16 + (1 - open) * 1.2 : Math.sin(t * 6) * 0.08);
    }
    const kick = t > HIT && t < OFF ? Math.sin(t * 70) * 0.025 : 0;
    node.scale.setScalar(size * (kind === "sun" ? 1.05 : 1) * (1 + kick) * (0.3 + 0.7 * pop(t / 0.22)));
    if (kind === "probe") for (const w of extra) w.scale.set(Math.max(open, 0.02), 1, 1);
    else if (extra[0]) {
      extra[0].rotation.z = t * (1.5 + 4 * clamp01(t / HIT));
      extra[0].scale.setScalar(0.6 + 0.4 * open);
    }
    node.updateMatrixWorld();
    eye.set(0, 0, kind === "probe" ? 1.14 : kind === "sun" ? 0.95 : 0).applyMatrix4(node.matrixWorld);
    // Five thin beams start wide and close in while they circle. That is the warning.
    const close = clamp01((t - ON) / (HIT - ON)), r = (2.5 * (1 - close * close) + 0.12) * size, lit = t > ON && t < HIT + 0.05;
    for (let i = 0; i < BEAMS; i++) {
      const turn = (i / BEAMS) * Math.PI * 2 + t * 5;
      floor.copy(spot.foot).add(b.set(Math.sin(turn) * r, 0.05, Math.cos(turn) * r));
      if (kind === "gate") a.copy(node.position).add(b.set(Math.sin(turn) * 1.15 * size, 0, Math.cos(turn) * 1.15 * size));
      else a.copy(eye);
      lines.set(i, a, floor, lit ? 0.1 * size * (0.7 + 0.5 * close) : 0.0001);
      if (lit && Math.random() < 0.3) s.w.particles.burst({ at: floor, bit: "star", count: 1, color: ["#ffffff", color], speed: 4, toward: Y, size: 0.22, gravity: 6, life: 0.25 });
    }
    // Then the big one: out of the eye, beside the rival's head and into the floor behind the heels.
    const fire = clamp01((t - HIT + 0.03) / 0.05) * clamp01((OFF - t) / 0.14), pulse = 1 + Math.sin(t * 60) * 0.12;
    floor.copy(spot.foot).addScaledVector(view.near, -0.35 * size);
    if (kind === "gate") a.copy(floor).setY(node.position.y);
    else a.copy(eye);
    lines.set(BEAMS, a, floor, 0.58 * size * fire * pulse + 0.0001);
    column.visible = fire > 0 && kind === "gate";
    column.position.copy(spot.foot);
    column.scale.set(2.2 * size * fire * pulse, high, 2.2 * size * fire * pulse);
    if (fire > 0) {
      s.w.cam.shake(0.08);
      const turn = Math.random() * 6.28;
      s.w.particles.burst({ at: b.set(Math.sin(turn) * 1.1 * size, 0.1, Math.cos(turn) * 1.1 * size).add(spot.foot), bit: "star", count: 2, color: ["#ffffff", color], speed: 9, toward: Y, spread: 0.3, size: 0.42, gravity: -4, life: 0.4 });
    }
    seal.mesh.position.copy(spot.foot).setY(0.07);
    seal.mesh.scale.setScalar(2.1 * size);
    seal.mesh.rotation.y = t;
    seal.u.uK!.value = clamp01(t / 0.4);
    seal.u.uT!.value = t;
    seal.u.uOut!.value = clamp01((OFF + 0.2 - t) / 0.2);
    return t > END;
  };
};

export const SKY_MACHINES = { skybeam };
