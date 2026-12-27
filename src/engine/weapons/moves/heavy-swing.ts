import { Group, Vector3 } from "three";
import { G, noodle, poly, type Sculpt, type V3 } from "../../gfx/sculpt";
import { crater, type Play } from "./body";
import { ease, piece, pop } from "./gear-kit";
import { beam, box, dye, follow, GOLD, hazard, INK, IRON, knobs, lens, link, rod, shineOf, sizeOf, STEEL, strands, strut, wham, WOOD } from "./heavy-kit";
import { clamp01, out3, rand, Y } from "./stage";

/** From the foot of the crane to under the tip of its boom, and how high that tip is. */
const BOOM = 4.6, TIP = 4.55;
/** A yellow crane on tracks. It stands at the origin and leans its boom out along +Z. */
function crane(g: Sculpt): void {
  const paint = "#ffb400";
  for (const f of [-1, 1]) {
    g.add(poly([[-1.15, 0.3], [-0.9, 0.04], [0.9, 0.04], [1.15, 0.3], [0.95, 0.62], [-0.95, 0.62]], 0.44, 0.05), { color: "#2a2d36", rot: [0, -90, 0], at: [f * 0.72, 0, 0] });
    for (let i = 0; i < 4; i++) rod(g, paint, [f * 0.95, 0.32, -0.7 + i * 0.47], 0.17, 0.08, { rot: [0, 0, 90] }, 12);
  }
  box(g, "#2a2d36", [0, 0.6, 0], [1.1, 0.3, 1.3]);
  rod(g, INK.color, [0, 0.8, 0], 0.55, 0.18, {}, 18);
  box(g, paint, [0, 1.28, -0.2], [1.5, 0.8, 1.7], { gloss: 0.9 }, 0.08);
  hazard(g, [0, 1.12, -1.12], [1.56, 0.52, 0.34], 6, 0);
  knobs(g, paint, [-0.28, 1.68, -0.55], 2, 2, 0.34);
  rod(g, INK.color, [-0.5, 1.95, -0.75], 0.09, 0.55, {}, 10);
  // The cabin with its big window.
  box(g, paint, [0.42, 1.9, 0.3], [0.62, 0.86, 0.84], { gloss: 0.9 }, 0.07);
  box(g, "#7fdcff", [0.42, 1.95, 0.73], [0.5, 0.56, 0.05], { gloss: 1, glow: 0.25 });
  for (const f of [-1, 1]) box(g, "#7fdcff", [0.42 + f * 0.31, 1.95, 0.32], [0.05, 0.54, 0.56], { gloss: 1, glow: 0.25 });
  box(g, "#e8342c", [0.42, 2.38, 0.3], [0.72, 0.1, 0.94]);
  // Three rails and a zigzag between them, thinner toward the tip.
  const at = (k: number, x: number, up: number): V3 => [x * (1 - k * 0.6), 1.35 + (TIP - 1.35) * k + up * (1 - k * 0.65), 0.55 + (BOOM - 0.55) * k];
  for (const [x, up] of [[-0.3, 0], [0.3, 0], [0, 0.5]] as const) strut(g, paint, at(0, x, up), at(1, x, up), 0.075, { gloss: 0.9 });
  for (let i = 0; i < 9; i++) {
    const a = i / 9, b = (i + 1) / 9, f = i % 2 ? -0.3 : 0.3;
    strut(g, i % 2 ? paint : "#e8342c", at(a, f, 0), at(b, -f, 0), 0.045, {}, 6);
    strut(g, i % 2 ? paint : "#e8342c", at(a, f, 0), at(b, 0, 0.5), 0.045, {}, 6);
  }
  strut(g, INK.color, [0, 1.6, -0.9], [0, 2.9, -0.7], 0.08);
  strut(g, INK.color, [0, 2.9, -0.7], [0, TIP + 0.2, BOOM - 0.1], 0.03, {}, 5);
  rod(g, "#e8342c", [0, TIP + 0.04, BOOM], 0.26, 0.24, { rot: [0, 0, 90], gloss: 0.9 }, 16);
}
/** A wooden gallows: a post behind the rival, an arm over them. */
const POST = 2.7;
function gallows(g: Sculpt): void {
  box(g, WOOD.color, [0, 2.3, 0], [0.46, 4.7, 0.46], WOOD, 0.06);
  box(g, "#a4683a", [0, TIP + 0.1, POST / 2], [0.42, 0.42, POST + 0.9], WOOD, 0.06);
  box(g, "#a4683a", [0, TIP + 0.1, POST], [2.7, 0.34, 0.34], WOOD, 0.06);
  strut(g, WOOD.color, [0, 3.0, 0.1], [0, TIP - 0.05, 1.45], 0.14, WOOD);
  for (const y of [0.5, 2.2, 3.6]) box(g, IRON.color, [0, y, 0], [0.52, 0.14, 0.52], IRON);
  for (const [x, z] of [[0.6, 0], [-0.6, 0], [0, -0.6]] as const) strut(g, "#6b3f1c", [x * 1.5, 0.05, z * 1.5], [x * 0.2, 1.3, z * 0.2], 0.11, WOOD);
  for (const x of [-1, 1]) box(g, IRON.color, [x, TIP + 0.1, POST], [0.16, 0.42, 0.42], IRON);
}

type Load = "ball" | "spiked" | "log" | "ram" | "axe";
/** What swings. It moves along -X at the lowest point, and hangs from above. */
function load(g: Sculpt, kind: Load, iron: string): void {
  if (kind === "ball" || kind === "spiked") {
    g.add(G.ball(26), { color: iron, metal: 0.6, gloss: 1, scale: 1.75 });
    rod(g, STEEL.color, [0, 0.86, 0], 0.3, 0.2, STEEL, 16);
    g.add(G.ring(0.14), { ...STEEL, at: [0, 1.06, 0], scale: 0.46 });
    if (kind === "spiked") {
      for (let i = 0; i < 18; i++) {
        // Evenly over the whole ball.
        const y = 1 - ((i + 0.5) / 18) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        if (y > 0.86) continue;
        const tip = d.clone().multiplyScalar(1.12), polar = (Math.acos(d.y) * 180) / Math.PI, turn = (Math.atan2(d.x, d.z) * 180) / Math.PI;
        g.add(G.cone(8), { ...GOLD, at: [tip.x, tip.y, tip.z], rot: [polar, turn, 0], scale: [0.36, 0.62, 0.36] });
      }
    } else {
      // A band with rivets, and a dent for every house it has met.
      rod(g, "#ff3b2a", [0, 0.05, 0], 0.885, 0.26, { gloss: 1 }, 28);
      for (let i = 0; i < 12; i++) g.add(G.ball(8), { ...STEEL, at: [Math.sin(i * 0.5236) * 0.89, 0.05, Math.cos(i * 0.5236) * 0.89], scale: 0.15 });
    }
  } else if (kind === "log" || kind === "ram") {
    rod(g, "#9a5f2e", [0, 0, 0], 0.46, 3, { rot: [0, 0, 90], gloss: 0.25 }, 18);
    for (const f of [-1, 1]) {
      rod(g, "#ffd79a", [f * 1.5, 0, 0], 0.42, 0.06, { rot: [0, 0, 90], gloss: 0.2 }, 18);
      rod(g, "#c98a4a", [f * 1.53, 0, 0], 0.26, 0.04, { rot: [0, 0, 90], gloss: 0.2 }, 14);
      rod(g, IRON.color, [f * 1.0, 0, 0], 0.49, 0.18, { ...IRON, rot: [0, 0, 90] }, 18);
      g.add(G.ring(0.12), { ...STEEL, at: [f * 1.0, 0.58, 0], scale: 0.32 });
    }
    for (let i = 0; i < 7; i++) box(g, "#7a4720", [-0.8 + (i % 4) * 0.5, Math.cos(i * 2.2) * 0.43, Math.sin(i * 2.2) * 0.43], [0.5, 0.09, 0.09], WOOD);
    strut(g, "#7a4720", [0.35, 0.3, 0.2], [0.55, 0.66, 0.42], 0.09, WOOD);
    g.add(G.ball(8), { color: "#46a83a", at: [0.6, 0.72, 0.46], scale: [0.36, 0.22, 0.3] });
    if (kind === "ram") {
      // A ram's head of iron and gold in front.
      box(g, IRON.color, [-1.75, 0.02, 0], [0.66, 0.8, 0.8], IRON, 0.14);
      box(g, "#5a6580", [-2.14, -0.14, 0], [0.5, 0.48, 0.5], IRON, 0.12);
      for (const f of [-1, 1]) {
        g.add(noodle([[-1.7, 0.36, f * 0.3], [-1.55, 0.72, f * 0.62], [-1.25, 0.5, f * 0.86], [-1.3, 0.05, f * 0.86], [-1.62, -0.08, f * 0.82], [-1.82, 0.16, f * 0.8]], (t) => 0.17 * (1 - t * 0.7), 18, 8), GOLD);
        g.add(G.ball(8), { color: "#ff3b2a", glow: 0.9, at: [-2.06, 0.18, f * 0.32], scale: 0.17 });
      }
    }
  } else {
    // A double axe taller than a person, on a long iron rod.
    rod(g, WOOD.color, [0, 1.5, 0], 0.11, 3.2, WOOD, 12);
    for (const y of [0.55, 1.2, 1.9]) rod(g, GOLD.color, [0, y, 0], 0.15, 0.14, GOLD, 12);
    const half: [number, number][] = [[0.08, 0.34], [0.55, 0.62], [1.0, 0.98], [1.26, 0.5], [1.34, 0], [1.26, -0.5], [1.0, -0.98], [0.55, -0.62], [0.08, -0.34]];
    for (const f of [-1, 1]) {
      const side = f > 0 ? half : half.map(([x, y]): [number, number] => [-x, y]).reverse();
      g.add(poly(side, 0.2, 0.05), { color: iron, metal: 0.7, gloss: 1 });
      // The edge is ground bright.
      g.add(poly(side.map(([x, y]): [number, number] => [x * 1.05, y * 1.04]), 0.07, 0.02), { color: "#f2f6ff", metal: 1, gloss: 1 });
      g.add(G.ball(12), { color: "#ff3b2a", gloss: 1, glow: 0.2, at: [0, 0, f * 0.16], scale: [0.36, 0.36, 0.2] });
    }
    g.add(G.cone(8), { ...GOLD, at: [0, -0.5, 0], rot: [180, 0, 0], scale: [0.24, 0.5, 0.24] });
  }
}

/** A crane rises out of the floor, pulls its ball back, and lets go. */
const wrecker: Play = (s) => {
  const { name } = s.r, HIT = 0.9, PULL = 0.5, SINK = 1.62, END = 2.05, size = sizeOf(s);
  const kind: Load = /ram\b/i.test(name) ? "ram" : /log/i.test(name) ? "log" : /axe|pendulum/i.test(name) ? "axe" : /flail|morning|mace|chain/i.test(name) ? "spiked" : "ball", wood = kind === "log" || kind === "ram" || kind === "axe";
  const spot = follow(s, HIT), view = lens(s), look = shineOf(s), away = wood ? new Vector3(0, 0, -POST) : new Vector3(3.9, 0, -Math.sqrt(BOOM * BOOM - 3.9 * 3.9));
  s.letGo();
  s.w.heroPose("invoke");
  s.w.sound.power(wood ? "crack" : "chains");
  s.w.sound.buzz();
  const frame = piece(s, wood ? gallows : crane, look), arm = new Group(), thing = piece(s, (g) => load(g, kind, dye(s, kind === "axe" ? "#8b9ab8" : kind === "spiked" ? "#4a4168" : "#39415a")), look);
  s.root.add(arm);
  arm.add(thing);
  const twin = kind === "log" || kind === "ram", LINKS = twin ? 16 : 9, chain = strands(s, twin ? (g) => void g.add(G.rod(0.5, 0.5, 8), { color: "#e8b45a", rot: [90, 0, 0], gloss: 0.2 }) : link(), LINKS, look);
  const stand = new Vector3(), pivot = new Vector3(), a = new Vector3(), b = new Vector3(), from = new Vector3(), to = new Vector3();
  s.at(0.24, () => {
    s.w.sound.boom();
    s.w.cam.shake(0.3);
    s.w.particles.ring(stand.clone().setY(0.07), 3.4 * size, "#ffe2b0", 0.35);
    s.rubble(stand.clone().setY(0.2), 7, 7);
  });
  s.at(PULL, () => {
    s.w.heroPose("sweep");
    s.w.sound.whoosh(1.8);
  });
  s.at(0.72, () => s.w.sound.whoosh(2));
  s.at(HIT, () => {
    const at = spot.mark.clone();
    s.w.impact(0.05, true);
    wham(s, at, 2.4, twin ? "wood" : "metal");
    s.w.sound.blast(0.6);
    if (kind === "axe") s.w.sound.blade();
    s.w.particles.ring(spot.foot.clone().setY(0.07), 3.8 + s.big * 3, "#ffc22a", 0.42);
    s.rubble(spot.foot.clone().setY(0.3), 12, 11);
    s.w.particles.burst({ at, bit: "star", count: 14, color: ["#fff1c8", "#ffb52e"], speed: 17, toward: view.right.clone().multiplyScalar(-1), spread: 0.6, size: 0.5, gravity: 10, life: 0.5 });
    s.hit(1, true, at);
  });
  return () => {
    const t = s.t, rise = out3(t / 0.26), sink = ease((t - SINK) / (END - SINK)), low = (rise - 1 - sink) * 5.4 * size, after = t - HIT;
    view.at(stand, spot.foot, away.x * size, 0, away.z * size);
    frame.position.copy(stand).setY(low);
    frame.lookAt(a.copy(spot.foot).setY(low));
    frame.rotateZ(after > 0 ? Math.sin(after * 30) * 0.02 * Math.exp(-after * 5) : 0);
    frame.scale.setScalar(size);
    pivot.copy(spot.foot).setY(TIP * size + low);
    // Up to the right, a breath, then down through the rival and far out on the other side.
    const angle = t < PULL ? 1.36 * ease((t - 0.08) / 0.36) : t < HIT ? 1.36 * Math.cos(((t - PULL) / (HIT - PULL)) * Math.PI * 0.5) : -0.98 * Math.sin(after * 4.1) * Math.exp(-after * 1.1);
    const hang = TIP * size - Math.max(spot.mark.y * (kind === "axe" ? 0.9 : 1), 0.95 * size);
    arm.position.copy(pivot);
    arm.rotation.set(0, view.turn, angle, "YXZ");
    thing.position.set(0, -hang, 0);
    thing.rotation.z = twin ? -angle * 0.86 : 0;
    thing.scale.setScalar(size * (kind === "axe" ? 0.95 : 0.98));
    arm.updateMatrixWorld();
    if (twin) for (const f of [0, 1]) {
      a.copy(pivot).addScaledVector(view.right, (f ? 1 : -1) * size);
      b.set(f ? 1 : -1, 0.6, 0).applyMatrix4(thing.matrixWorld);
      for (let i = 0; i < LINKS / 2; i++) chain.set(f * (LINKS / 2) + i, from.lerpVectors(a, b, i / (LINKS / 2)), to.lerpVectors(a, b, (i + 1.04) / (LINKS / 2)), 0.1 * size);
    } else {
      b.set(0, kind === "axe" ? 3.05 : 1.15, 0).applyMatrix4(thing.matrixWorld);
      for (let i = 0; i < LINKS; i++) chain.set(i, from.lerpVectors(pivot, b, i / LINKS), to.lerpVectors(pivot, b, (i + 1.3) / LINKS), 0.36 * size, i % 2 ? Math.PI / 2 : 0);
    }
    // The floor feels it pass.
    if (t > 0.66 && t < HIT + 0.2) s.dust(a.setFromMatrixPosition(thing.matrixWorld).setY(0.12), 2, 4, 0.6);
    if (t < 0.3 || sink > 0) s.dust(a.copy(stand).add(b.set(rand(2), 0.1, rand(2))), 1, 4, 0.7);
    return t > END;
  };
};

/** A post with three eyes, one above the other, that all look along the beams. */
const pylon = (color: string) => (g: Sculpt) => {
  box(g, "#2a2d36", [0, 0.1, 0], [0.74, 0.2, 0.74], {}, 0.05);
  hazard(g, [0, 0.24, 0], [0.62, 0.12, 0.62], 4, 0);
  box(g, "#3d4660", [0, 0.8, 0], [0.4, 1.15, 0.4], { gloss: 0.9 }, 0.06);
  for (const y of EYES) {
    rod(g, "#f4f7fc", [0, y, 0], 0.27, 0.16, { gloss: 1 }, 14);
    rod(g, color, [0, y, 0], 0.285, 0.09, { glow: 0.5 }, 14);
  }
  g.add(G.dome(), { color, glow: 0.5, at: [0, 1.36, 0], scale: [0.36, 0.44, 0.36] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) rod(g, "#ffb400", [x * 0.28, 0.23, z * 0.28], 0.05, 0.12, {}, 8);
};
const EYES = [0.42, 0.76, 1.1];

/** Four posts snap out of the floor and lock the rival in. Then two walls of light walk across, one after the other. */
const lasergrid: Play = (s) => {
  const { name, el } = s.r, HIT = 0.7, SECOND = 1.02, OFF = 1.28, END = 1.62, wall = /wall|fence|line|tripwire|sweep/i.test(name);
  const color = el === "none" ? "#ff0018" : s.tint, size = 0.82 + s.big * 0.8, R = (wall ? 2.9 : 2.35) * size;
  // On a giant the lowest beam would only tickle the shoes.
  const tall = size * (1 + Math.max(0, s.big - 0.6) * 1.6);
  s.letGo();
  s.w.heroPose("push");
  s.w.sound.power("charge");
  const spot = follow(s, HIT), view = lens(s), look = shineOf(s);
  const proto = piece(s, pylon(color), look), posts = Array.from({ length: wall ? 2 : 4 }, (_, i) => {
    const node = i ? proto.clone() : proto;
    if (i) s.root.add(node);
    return node;
  });
  // Little sleds that carry the walls along the fence.
  const sleds = wall ? [] : [0, 1, 2, 3].map(() => piece(s, (g) => {
    box(g, "#ffb400", [0, 0.16, 0], [0.42, 0.3, 0.42], { gloss: 0.9 }, 0.06);
    box(g, "#3d4660", [0, 0.72, 0], [0.24, 1.0, 0.24], { gloss: 0.9 });
    for (const y of EYES) g.add(G.ball(10), { color, glow: 0.5, at: [0, y, 0], scale: 0.32 });
  }, look));
  const net = piece(s, (g) => {
    for (let i = 0; i < 6; i++) {
      const p = -1 + i * 0.4;
      box(g, color, [p, 0, 0], [0.035, 0.02, 2], { glow: 0.5 }, 0.004);
      box(g, color, [0, 0, p], [2, 0.02, 0.035], { glow: 0.5 }, 0.004);
    }
  });
  net.traverse((o) => (o.castShadow = false));
  const lines = strands(s, beam(color), wall ? 3 : 18, {}, false), a = new Vector3(), b = new Vector3(), thick = 0.15 * size;
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
  for (let i = 0; i < posts.length; i++) s.at(0.06 + i * 0.05, () => {
    s.w.sound.piece(i * 2);
    s.dust(posts[i]!.position, 3, 3, 0.45);
  });
  s.at(0.3, () => (s.w.sound.beam("electric"), s.w.sound.tink()));
  const zap = (last: boolean) => {
    const at = spot.mark.clone().setY(EYES[1]! * tall);
    s.w.sound.power(last ? "lightning" : "slash");
    wham(s, at, last ? 1.5 : 1.1, "glass");
    s.sparks(at, 16, undefined, ["#ffffff", color]);
    s.w.particles.ring(spot.foot.clone().setY(0.07), 3 * size, color, 0.32);
    s.hit(last ? 0.45 : 0.55, last, at);
  };
  s.at(HIT, () => zap(false));
  s.at(SECOND, () => (zap(true), crater(s, spot.foot, 1.1 * size)));
  return () => {
    const t = s.t, on = clamp01((t - 0.28) / 0.08) * clamp01((OFF + 0.1 - t) / 0.1), gone = ease((t - OFF) / (END - OFF)), hum = 1 + Math.sin(t * 90) * 0.1;
    // Both walls walk at the same pace. Each one is over the rival at the moment it hurts.
    const pace = R / 0.34, first = Math.min(Math.max((HIT - t) * pace, -R), R), next = Math.min(Math.max((SECOND - t) * pace, -R), R);
    net.visible = !wall && t > 0.12;
    view.at(net.position, spot.foot, 0, 0.07, 0);
    net.rotation.y = view.turn;
    net.scale.set(R, 1, R).multiplyScalar(out3((t - 0.12) / 0.25) * (1 - gone) + 0.0001);
    for (const [i, p] of posts.entries()) {
      // A wall runs over the rival, turns, and comes back.
      const z = t < 0.86 ? Math.min(R * 0.9, first) : -((SECOND - t) * pace);
      if (wall) view.at(p.position, spot.foot, i ? R : -R, 0, Math.max(-R * 0.6, Math.min(R * 0.9, z)));
      else view.at(p.position, spot.foot, corners[i]![0] * R, 0, corners[i]![1] * R);
      p.position.y = -gone * 1.8 * tall;
      p.rotation.y = view.turn;
      p.scale.setScalar(size * (wall ? 1.3 : 1.12) * pop((t - 0.05 - i * 0.05) / 0.18) + 0.0001);
      p.scale.y *= tall / size;
    }
    if (wall) {
      for (const [k, y] of EYES.entries()) lines.set(k, a.copy(posts[0]!.position).setY(y * tall * 1.3), b.copy(posts[1]!.position).setY(y * tall * 1.3), on * hum * thick * 1.3 + 0.0001);
      if (on > 0 && Math.random() < 0.7) for (const p of posts) s.sparks(p.position, 1, Y, ["#ffffff", color]);
    } else {
      let n = 0;
      for (let i = 0; i < 4; i++) for (const y of EYES) lines.set(n++, a.copy(posts[i]!.position).setY(y * tall * 1.12), b.copy(posts[(i + 1) % 4]!.position).setY(y * tall * 1.12), on * hum * thick * 0.5 + 0.0001);
      for (const [i, sled] of sleds.entries()) {
        const side = i % 2 ? 1 : -1, across = i < 2;
        view.at(sled.position, spot.foot, across ? side * R : next, 0.02, across ? first : side * R);
        sled.position.y -= gone * 1.8 * tall;
        sled.rotation.y = view.turn;
        sled.scale.setScalar(size * 1.05 * pop((t - 0.26) / 0.14) + 0.0001);
        sled.scale.y *= tall / size;
      }
      for (const w of [0, 2]) for (const y of EYES) lines.set(n++, a.copy(sleds[w]!.position).setY(y * tall * 1.05), b.copy(sleds[w + 1]!.position).setY(y * tall * 1.05), on * hum * thick * 1.25 + 0.0001);
      if (on > 0) for (const [i, z] of [first, next].entries()) if (Math.abs(z) < R * 0.98) {
        view.at(a, spot.foot, i ? z : rand(2 * R), 0.1, i ? rand(2 * R) : z);
        s.sparks(a, 1, Y, ["#ffffff", color]);
      }
    }
    return t > END;
  };
};

export const SWING = { wrecker, lasergrid };
