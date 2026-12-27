import { Group, Vector3 } from "three";
import { G, lathe, poly, type Sculpt, cutout, type V3 } from "../../gfx/sculpt";
import { crater, type Play } from "./body";
import { copies, ease, piece } from "./gear-kit";
import { box, dye, follow, GOLD, INK, IRON, knobs, lens, rod, shade, shineOf, sizeOf, STEEL, strut, wham, WOOD, Wreck } from "./heavy-kit";
import { clamp01, out3, rand, Y } from "./stage";

/** One piece of a load. It is modeled around its own middle, so it tumbles well once it breaks off. */
interface Part { make: (g: Sculpt) => void; at: V3[]; low: number }
interface Load {
  parts: Part[];
  /** Falls out when it breaks. Every model is thrown `each` times. */
  spill: { make: (g: Sculpt) => void; each: number; low: number }[];
  /** Where the ropes hold it, and how far its lowest point is under its middle. */
  ropes: V3[];
  deep: number;
  mat: string;
  /** Too solid to break: it bounces off. */
  solid?: boolean;
  scale: number;
}

const key = (color: string) => (g: Sculpt) => void box(g, color, [0, 0, 0], [0.16, 0.12, 0.62], { gloss: 1 }, 0.03);
/** The outline of a grand piano from above, keys at the bottom. */
const grand = (inset: number, depth: number) => cutout((p) => {
  const w = 1.15 - inset, a = inset, b = 1.9 - inset;
  p.moveTo(-w, a);
  p.lineTo(w, a);
  p.lineTo(w, 0.55);
  p.bezierCurveTo(w, 1.25, 0.4, 0.95, 0.2, 1.5);
  p.bezierCurveTo(0, b + 0.1, -w, b + 0.1, -w, 1.35);
  p.closePath();
}, depth, 0.03);

const LOADS: Record<"piano" | "anvil" | "safe" | "fridge" | "chandelier" | "bricks", (black: string) => Load> = {
  piano: (black) => ({
    mat: "wood", deep: 1.05, scale: 1.12, ropes: [[-1, 0.3, 0.7], [1, 0.3, 0.7], [-0.8, 0.3, -0.7], [0.4, 0.3, -0.5]],
    parts: [
      { low: 0.3, at: [[0, 0, 0]], make(g) {
        g.add(grand(0, 0.5), { color: black, gloss: 1, rot: [-90, 0, 0], at: [0, 0, 0.9] });
        g.add(grand(0.1, 0.06), { ...GOLD, rot: [-90, 0, 0], at: [0, 0.25, 0.9] });
        for (let i = 0; i < 9; i++) strut(g, "#fff0b8", [-0.9 + i * 0.2, 0.3, 0.7], [-0.92 + i * 0.13, 0.3, -0.55 + i * 0.1], 0.012, { metal: 1 }, 5);
        box(g, "#c21f2c", [0, 0.02, 0.92], [2.24, 0.1, 0.05], { gloss: 0.3 });
        box(g, black, [0, 0.46, 0.62], [1.1, 0.42, 0.06], { gloss: 1, rot: [-14, 0, 0] });
        box(g, "#fff6dc", [0, 0.5, 0.67], [0.72, 0.36, 0.02], { rot: [-14, 0, 0], glow: 0.15 });
      } },
      { low: 0.12, at: [[0, -0.12, 1.12]], make(g) {
        box(g, black, [0, -0.1, 0], [2.3, 0.16, 0.56], { gloss: 1 });
        for (const x of [-1.07, 1.07]) box(g, black, [x, 0.06, 0], [0.16, 0.3, 0.56], { gloss: 1 });
        for (let i = 0; i < 14; i++) box(g, "#fffdf2", [-0.91 + i * 0.14, 0.02, 0.03], [0.128, 0.1, 0.48], { gloss: 1 }, 0.015);
        for (let i = 0; i < 13; i++) if (i % 7 !== 2 && i % 7 !== 6) box(g, "#15131c", [-0.84 + i * 0.14, 0.1, -0.07], [0.08, 0.1, 0.28], { gloss: 1 }, 0.015);
      } },
      // The lid stands open, so the gold inside shows.
      { low: 0.08, at: [[-0.32, 0.82, 0]], make(g) {
        g.add(grand(0, 0.07), { color: black, gloss: 1, rot: [-90, 0, 0], at: [0, 0, 0.9] });
      } },
      { low: 0.12, at: [[-0.92, -0.62, 0.7], [0.92, -0.62, 0.7], [-0.45, -0.62, -0.72]], make(g) {
        g.add(lathe([[0.07, -0.4], [0.09, -0.3], [0.06, -0.24], [0.13, 0.2], [0.17, 0.4]], 12, true), { color: black, gloss: 1 });
        g.add(G.ball(10), { ...GOLD, at: [0, -0.4, 0], scale: 0.16 });
      } },
    ],
    spill: [{ make: key("#fffdf2"), each: 6, low: 0.06 }, { make: key("#15131c"), each: 3, low: 0.06 }],
  }),
  anvil: (black) => ({
    mat: "metal", deep: 0.62, solid: true, scale: 1.45, ropes: [[-0.6, 0.45, 0], [0.7, 0.45, 0]], spill: [],
    parts: [{ low: 0.62, at: [[0, 0, 0]], make(g) {
      const c = black, up = "#7d8aa6";
      g.add(poly([[-0.72, -0.6], [0.72, -0.6], [0.66, -0.4], [0.34, -0.26], [0.26, 0], [0.42, 0.14], [0.62, 0.2], [0.62, 0.5], [-0.62, 0.5], [-0.62, 0.2], [-0.42, 0.14], [-0.26, 0], [-0.34, -0.26], [-0.66, -0.4]], 0.62, 0.05), { color: c, metal: 0.6, gloss: 0.9 });
      box(g, up, [-0.02, 0.52, 0], [1.24, 0.1, 0.64], { metal: 1, gloss: 1 });
      g.add(G.cone(16), { color: c, metal: 0.6, gloss: 0.9, at: [-1.0, 0.34, 0], rot: [0, 0, 82], scale: [0.42, 0.95, 0.54] });
      box(g, up, [0.76, 0.42, 0], [0.34, 0.2, 0.5], { metal: 1, gloss: 1 });
      box(g, "#e8342c", [0, -0.12, 0.2], [0.5, 0.2, 0.3], { gloss: 0.9 });
      for (const x of [-0.5, 0.5]) for (const z of [-0.2, 0.2]) rod(g, "#aeb9cf", [x, -0.44, z], 0.07, 0.12, { metal: 1 }, 8);
    } }],
  }),
  safe: () => ({
    mat: "metal", deep: 0.85, scale: 1.15, ropes: [[-0.6, 0.8, 0.5], [0.6, 0.8, 0.5], [0.6, 0.8, -0.5], [-0.6, 0.8, -0.5]],
    parts: [
      { low: 0.75, at: [[0, 0, -0.08]], make(g) {
        box(g, "#1f7a5c", [0, 0, 0], [1.6, 1.6, 1.2], { metal: 0.3, gloss: 0.9 }, 0.12);
        box(g, "#0d2f2a", [0, 0, 0.58], [1.3, 1.3, 0.1]);
        for (const y of [-0.62, 0.62]) box(g, GOLD.color, [0, y, 0], [1.66, 0.14, 1.26], GOLD);
        for (const x of [-0.6, 0.6]) for (const z of [-0.4, 0.4]) rod(g, INK.color, [x, -0.84, z], 0.13, 0.12);
      } },
      { low: 0.12, at: [[0, 0, 0.62]], make(g) {
        box(g, "#2a9c76", [0, 0, 0], [1.24, 1.12, 0.16], { metal: 0.3, gloss: 1 }, 0.06);
        g.add(G.ring(0.09), { ...GOLD, at: [0.12, 0, 0.14], scale: [0.62, 0.62, 0.5] });
        for (const r of [0, 60, 120]) rod(g, GOLD.color, [0.12, 0, 0.14], 0.035, 0.6, { ...GOLD, rot: [0, 0, r] }, 8);
        rod(g, "#fff6dc", [-0.38, 0.26, 0.1], 0.14, 0.06, { rot: [90, 0, 0] });
        rod(g, "#e8342c", [-0.38, 0.26, 0.14], 0.05, 0.08, { rot: [90, 0, 0] }, 8);
      } },
    ],
    spill: [{ each: 9, low: 0.05, make(g) { rod(g, GOLD.color, [0, 0, 0], 0.17, 0.07, { ...GOLD, glow: 0.12 }, 14); rod(g, "#fff0b0", [0, 0, 0], 0.1, 0.085, GOLD, 10); } }, { each: 3, low: 0.1, make: (g) => void g.add(poly([[-0.24, -0.08], [0.24, -0.08], [0.17, 0.08], [-0.17, 0.08]], 0.2, 0.02), { ...GOLD, glow: 0.12 }) }],
  }),
  fridge: () => ({
    mat: "metal", deep: 1.15, scale: 1.05, ropes: [[-0.5, 1.1, 0.4], [0.5, 1.1, 0.4], [0.5, 1.1, -0.4], [-0.5, 1.1, -0.4]],
    parts: [
      { low: 0.55, at: [[0, 0, -0.08]], make(g) {
        box(g, "#12a5a8", [0, 0, 0], [1.3, 2.2, 1], { gloss: 1 }, 0.16);
        box(g, "#f3fbff", [0, -0.2, 0.47], [1.08, 1.5, 0.1]);
        for (const y of [-0.5, 0, 0.3]) box(g, "#8fdcf5", [0, y, 0.52], [1.02, 0.05, 0.06]);
        box(g, "#0d7f86", [0, 0.82, 0.5], [1.2, 0.5, 0.12], { gloss: 1 });
        rod(g, STEEL.color, [-0.42, 0.82, 0.62], 0.04, 0.34, STEEL, 8);
        for (const x of [-0.45, 0.45]) box(g, INK.color, [x, -1.12, 0.2], [0.2, 0.12, 0.4]);
      } },
      { low: 0.12, at: [[0, -0.24, 0.56]], make(g) {
        box(g, "#1cc3c4", [0, 0, 0], [1.24, 1.56, 0.18], { gloss: 1 }, 0.08);
        rod(g, STEEL.color, [-0.44, 0.24, 0.16], 0.05, 0.7, STEEL, 8);
        // Magnets, like on every fridge.
        box(g, "#ff4a3c", [0.3, 0.42, 0.1], [0.18, 0.18, 0.06]);
        box(g, "#ffd23f", [0.12, 0.18, 0.1], [0.16, 0.16, 0.06], { rot: [0, 0, 20] });
        box(g, "#fff6dc", [0.32, -0.05, 0.1], [0.3, 0.36, 0.03], { rot: [0, 0, -8] });
      } },
    ],
    spill: [
      { each: 3, low: 0.17, make(g) { g.add(G.ball(12), { color: "#e8202a", gloss: 1, scale: [0.4, 0.36, 0.4] }); rod(g, "#4a8f2f", [0.03, 0.2, 0], 0.025, 0.12, {}, 6); } },
      { each: 3, low: 0.13, make(g) { g.add(poly([[-0.26, -0.13], [0.26, -0.13], [0.26, 0.15]], 0.3, 0.02), { color: "#ffc41f", gloss: 0.6 }); g.add(G.ball(8), { color: "#d9950e", at: [0.1, -0.02, 0.15], scale: [0.1, 0.1, 0.03] }); } },
      { each: 2, low: 0.14, make(g) { g.add(lathe([[0.14, -0.3], [0.14, 0.08], [0.06, 0.2], [0.06, 0.32]], 12, true), { color: "#2f9e3c", gloss: 1 }); rod(g, "#e8342c", [0, 0.33, 0], 0.07, 0.06, {}, 8); } },
    ],
  }),
  chandelier: () => ({
    mat: "glass", deep: 0.9, scale: 1.2, ropes: [[0, 0.75, 0]],
    parts: [
      { low: 0.14, at: [[0, -0.3, 0]], make: (g) => tier(g, 1.15, 8) },
      { low: 0.14, at: [[0, 0.32, 0]], make: (g) => tier(g, 0.66, 5) },
      { low: 0.2, at: [[0, 0, 0]], make(g) {
        g.add(lathe([[0.03, -0.9], [0.16, -0.72], [0.08, -0.55], [0.24, -0.3], [0.1, -0.05], [0.16, 0.3], [0.07, 0.5], [0.1, 0.74]], 14, true), GOLD);
        g.add(G.gem(0), { color: "#ff4fa3", glow: 0.35, gloss: 1, at: [0, -0.92, 0], scale: [0.26, 0.4, 0.26] });
      } },
    ],
    spill: [{ each: 7, low: 0.1, make: (g) => void g.add(G.gem(0), { color: "#3fd0ff", glow: 0.35, gloss: 1, scale: [0.2, 0.42, 0.2] }) }, { each: 3, low: 0.1, make: (g) => void g.add(G.gem(0), { color: "#ff4fa3", glow: 0.35, gloss: 1, scale: [0.2, 0.42, 0.2] }) }],
  }),
  bricks: () => ({
    mat: "stone", deep: 0.8, scale: 1.15, ropes: [[-0.8, 0.7, 0.5], [0.8, 0.7, 0.5], [0.8, 0.7, -0.5], [-0.8, 0.7, -0.5]],
    parts: [
      { low: 0.1, at: [[0, -0.72, 0]], make(g) {
        for (const z of [-0.45, 0, 0.45]) box(g, WOOD.color, [0, 0.06, z], [1.9, 0.08, 0.3], WOOD);
        for (const x of [-0.7, 0, 0.7]) box(g, "#6b3f1c", [x, -0.06, 0], [0.18, 0.16, 1.2], WOOD);
      } },
      ...["#c93a22", "#e2572f", "#a82a1c"].map((color, row): Part => ({
        low: 0.22, at: [[-0.45, -0.38 + row * 0.42, row % 2 ? 0.24 : -0.24], [0.45, -0.38 + row * 0.42, row % 2 ? -0.24 : 0.24], [row % 2 ? 0.42 : -0.42, -0.38 + row * 0.42, 0.26], [row % 2 ? -0.42 : 0.42, -0.38 + row * 0.42, -0.26]],
        make(g) { box(g, color, [0, 0, 0], [0.86, 0.4, 0.46], { gloss: 0.6 }); knobs(g, color, [0, 0.2, 0], 2, 1, 0.42); },
      })),
    ],
    spill: [],
  }),
};
/** A golden hoop with candles that burn and crystals underneath. */
function tier(g: Sculpt, r: number, n: number): void {
  g.add(G.ring(0.035), { ...GOLD, rot: [90, 0, 0], scale: [r * 2.1, r * 2.1, r * 2.4] });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
    strut(g, GOLD.color, [0, -0.06, 0], [x, 0, z], 0.035, GOLD, 6);
    rod(g, GOLD.color, [x, 0.08, z], 0.12, 0.06, GOLD, 10);
    rod(g, "#fff3d6", [x, 0.26, z], 0.07, 0.32, {}, 8);
    g.add(G.cone(8), { color: "#ff9a1f", glow: 1, at: [x, 0.53, z], scale: [0.13, 0.26, 0.13] });
    g.add(G.gem(0), { color: i % 2 ? "#3fd0ff" : "#ff4fa3", glow: 0.35, gloss: 1, at: [x, -0.22, z], scale: [0.15, 0.32, 0.15] });
  }
}

/** Something far too heavy hangs over the rival on a rope that is far too thin. */
const piano: Play = (s) => {
  const { name } = s.r, HIT = 0.9, SNAP = 0.62, END = 2.05;
  const kind = /anvil/i.test(name) ? "anvil" : /safe/i.test(name) ? "safe" : /fridge/i.test(name) ? "fridge" : /chandelier/i.test(name) ? "chandelier" : /brick/i.test(name) ? "bricks" : "piano";
  const load = LOADS[kind](dye(s, kind === "anvil" ? "#3d4660" : "#1b1924")), size = sizeOf(s) * load.scale;
  s.letGo();
  s.w.heroPose("invoke");
  s.w.sound.power("chains");
  const spot = follow(s, HIT), view = lens(s), whole = new Group(), wreck = new Wreck(s, load.mat);
  s.root.add(whole);
  const pieces = load.parts.flatMap((p) => copies(s, piece(s, p.make, shineOf(s)), p.at.length).map((node, i) => {
    whole.add(node);
    node.position.set(...p.at[i]!);
    return { node, low: p.low * size };
  }));
  if (kind === "piano") pieces[2]!.node.rotation.z = 0.62;
  const spill = load.spill.flatMap((p) => copies(s, piece(s, p.make, shineOf(s)), p.each).map((node) => {
    node.visible = false;
    return { node, low: p.low * size };
  }));
  const HOOK = 1.75;
  const straps = piece(s, (g) => {
    for (const p of load.ropes) strut(g, "#e8b45a", p, [0, HOOK, 0], 0.045, { gloss: 0.2 }, 6);
    g.add(G.ring(0.12), { ...IRON, at: [0, HOOK + 0.12, 0], scale: 0.42 });
  });
  whole.add(straps);
  const rope = piece(s, (g) => {
    for (let i = 0; i < 14; i++) rod(g, i % 2 ? "#e8b45a" : "#b97b2c", [0, 0.25 + i * 0.5, 0], 0.065, 0.5, { gloss: 0.2 }, 8);
    // The end is frayed.
    for (const a of [0, 2.1, 4.2]) strut(g, "#ffd98a", [0, 0.05, 0], [Math.sin(a) * 0.13, -0.16, Math.cos(a) * 0.13], 0.025, {}, 5);
  });
  const dark = shade(s);
  // Two jerks: the rope gives way, thread by thread.
  for (const t of [0.3, 0.46]) s.at(t, () => s.w.sound.power("crack"));
  s.at(SNAP, () => {
    s.w.heroPose("command");
    s.w.sound.blade();
    s.w.sound.whoosh(1.6);
    s.sparks(whole.position.clone().add(new Vector3(0, HOOK * size, 0)), 8, Y, ["#ffd98a", "#e8b45a"]);
  });
  const aside = view.right.clone().multiplyScalar(3.4 * size).addScaledVector(view.near, 1.2);
  s.at(HIT, () => {
    const hit = spot.mark.clone().setY(spot.tall * 0.8);
    wham(s, hit, 1.9, load.mat);
    crater(s, spot.foot, 1.5 + s.big * 1.6);
    s.w.sound.blast(0.6);
    if (kind === "piano") {
      s.w.sound.bell();
      for (let i = 0; i < 7; i++) s.w.sound.letter((i * 5) % 12);
      s.w.particles.burst({ at: hit, bit: "note", count: 9, color: ["#8a5cff", "#ff4a3c", "#1b1924"], speed: 7, toward: Y, size: 0.5, gravity: 3, drag: 1.5, life: 1 });
    } else if (kind === "chandelier") s.w.sound.power("shatter");
    else if (kind === "safe") s.w.sound.tink();
    straps.visible = false;
    if (load.solid) wreck.add(whole, aside.clone().setY(6.2), pieces[0]!.low * 1.02, 5);
    else for (const p of pieces) {
      // Outward from the rival, so nothing comes to rest on top of them.
      const off = p.node.position.clone().applyQuaternion(whole.quaternion).setY(0);
      if (off.length() < 0.35) off.copy(view.right).multiplyScalar(-0.9).addScaledVector(view.near, -0.7);
      wreck.add(p.node, off.normalize().multiplyScalar((3.4 + Math.random() * 2) * size).add(new Vector3(rand(1.5), 4.2 + Math.random() * 2.6, rand(1.5))), p.low);
    }
    for (const [i, p] of spill.entries()) {
      const a = (i / spill.length) * Math.PI * 2 + rand(0.5);
      p.node.visible = true;
      p.node.scale.setScalar(size);
      p.node.position.copy(hit).add(new Vector3(Math.sin(a) * 0.4, 0.2, Math.cos(a) * 0.4));
      wreck.add(p.node, new Vector3(Math.sin(a) * 4.4, 5 + Math.random() * 4, Math.cos(a) * 4.4).multiplyScalar(0.8 + s.big * 0.4), p.low, 13);
    }
    s.hit(1, true, hit);
  });
  const facing = view.turn + 0.42;
  return (dt) => {
    const t = s.t, hang = spot.tall + (load.deep + (s.big < 0.9 ? 0.85 : 0.05)) * size, fall = clamp01((t - SNAP) / (HIT - SNAP));
    if (t < HIT) {
      const jerk = (t > 0.3 ? 0.1 : 0) + (t > 0.46 ? 0.14 : 0), swing = Math.sin(t * 7) * 0.12 * (1 - fall);
      const y = hang + 3.4 * (1 - out3(t / 0.2)) - jerk * size, floor = spot.tall * 0.62 + load.deep * size * (load.solid ? 1 : 0.55);
      whole.position.copy(spot.foot).setY(y + (floor - y) * fall * fall).addScaledVector(view.right, swing * 1.6);
      whole.rotation.set(fall * 0.16 + jerk * 0.3, facing, swing + (t > 0.46 ? 0.1 : 0) - fall * 0.24, "YXZ");
      whole.scale.setScalar(size * (0.4 + 0.6 * out3(t / 0.2)));
      if (fall > 0) s.w.cam.shake(0.05);
    }
    // The cut rope whips up out of the picture.
    const up = clamp01((t - SNAP) / 0.2);
    rope.visible = up < 1;
    if (t < SNAP) rope.position.set(0, HOOK + 0.3, 0).applyEuler(whole.rotation).multiplyScalar(size).add(whole.position);
    else rope.position.y += dt * 24;
    rope.rotation.z = up * 0.5 * Math.sin(t * 60);
    rope.scale.set(size, size, size);
    const near = clamp01(1 - (whole.position.y - spot.tall) / 4.5);
    dark.visible = t < HIT;
    dark.position.copy(spot.foot).setY(0.075);
    dark.scale.setScalar((0.35 + near * 0.85) * size * 1.25 + 0.001);
    wreck.step(dt, 1 - ease((t - END + 0.28) / 0.28));
    s.w.squash(t > HIT ? 0.75 * Math.exp(-(t - HIT) * 5) * (1 + 0.25 * Math.sin((t - HIT) * 34)) : 0);
    return t > END;
  };
};

export const DROP = { piano };
