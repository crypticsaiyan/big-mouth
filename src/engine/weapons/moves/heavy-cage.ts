import { Group, Vector3 } from "three";
import { G, poly, type Sculpt, type V3 } from "../../gfx/sculpt";
import { bolts, type Play } from "./body";
import { ease, piece, pop } from "./gear-kit";
import { box, dye, follow, GOLD, hazard, INK, IRON, lens, link, rod, shade, shineOf, STEEL, strands, wham } from "./heavy-kit";
import { clamp01, out3, rand, Y } from "./stage";

type Lock = "steel" | "jail" | "ice" | "volt" | "spike";
/** Four walls of bars, open at the bottom, around the origin. */
function bars(g: Sculpt, kind: Lock, tint: string): void {
  const W = 1.25, H = 2.75, ice = kind === "ice", metal = ice ? { gloss: 1, glow: 0.22 } : { metal: 0.75, gloss: 0.95 };
  const bar = ice ? "#3fb4f2" : kind === "volt" ? "#3a3f63" : kind === "jail" ? "#5b6b8c" : "#4a5268";
  for (const y of [0.13, H]) for (const side of [-1, 1]) {
    if (ice || kind === "volt" || kind === "spike") {
      const c = ice ? "#1f8fe0" : kind === "volt" ? tint : "#a3231f";
      box(g, c, [0, y, side * W], [W * 2 + 0.26, 0.26, 0.26], { gloss: 1, glow: kind === "volt" ? 0.25 : 0 });
      box(g, c, [side * W, y, 0], [0.26, 0.26, W * 2 + 0.26], { gloss: 1, glow: kind === "volt" ? 0.25 : 0 });
    } else {
      hazard(g, [0, y, side * W], [W * 2 + 0.26, 0.26, 0.26], 9, 0);
      hazard(g, [side * W, y, 0], [0.24, 0.24, W * 2], 9, 2);
    }
  }
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
    const p = (i / 4 - 0.5) * 2 * W, thick = i % 4 ? 0.075 : 0.13;
    rod(g, bar, [p, H / 2, side * W], thick, H, metal, 10);
    if (i % 4) rod(g, bar, [side * W, H / 2, p], thick, H, metal, 10);
    if (kind === "spike" && i % 4) for (const y of [0.7, 1.35, 2]) {
      g.add(G.cone(6), { ...STEEL, at: [p, y, side * (W - 0.16)], rot: [side * -90, 0, 0], scale: [0.17, 0.34, 0.17] });
      g.add(G.cone(6), { ...STEEL, at: [side * (W - 0.16), y, p], rot: [0, 0, side * 90], scale: [0.17, 0.34, 0.17] });
    }
    if (ice) for (const y of [H - 0.28]) g.add(G.cone(5), { color: "#9be4ff", glow: 0.3, gloss: 1, at: [p, y, side * (W + 0.1)], rot: [180, 0, 0], scale: [0.2, 0.42 + (i % 3) * 0.2, 0.2] });
  }
  for (const side of [-1, 1]) box(g, bar, [0, H * 0.5, side * W], [W * 2, 0.12, 0.12], metal);
  // The roof is a cross, so the rival can be seen from above too.
  for (const a of [45, -45]) box(g, bar, [0, H + 0.1, 0], [W * 2.8, 0.14, 0.16], { ...metal, rot: [0, a, 0] });
  if (ice) for (const [x, z, a] of [[-W, W, 14], [W, W, -14], [W, -W, -14], [-W, -W, 14]] as const) g.add(G.gem(0), { color: "#7fd8ff", glow: 0.3, gloss: 1, at: [x, 0.35, z], rot: [0, 30, a], scale: [0.6, 1.3, 0.6] });
  if (kind === "volt") for (const x of [-W, W]) for (const z of [-W, W]) {
    for (let i = 0; i < 3; i++) g.add(G.ring(0.16), { color: "#ff8a2a", metal: 1, gloss: 1, rot: [90, 0, 0], at: [x, H + 0.24 + i * 0.13, z], scale: 0.42 - i * 0.07 });
    g.add(G.ball(12), { color: tint, glow: 0.9, at: [x, H + 0.72, z], scale: 0.34 });
  }
  if (kind === "steel" || kind === "jail") {
    // A padlock as big as a head.
    box(g, GOLD.color, [0.42, 1.2, W + 0.2], [0.52, 0.44, 0.22], GOLD, 0.07);
    g.add(G.arc(0.09, Math.PI), { ...STEEL, at: [0.42, 1.4, W + 0.2], scale: [0.5, 0.62, 0.6] });
    rod(g, INK.color, [0.42, 1.23, W + 0.32], 0.06, 0.04, { rot: [90, 0, 0] }, 10);
    box(g, INK.color, [0.42, 1.12, W + 0.32], [0.05, 0.16, 0.04]);
  }
  if (kind === "jail") box(g, "#22325c", [0, H + 0.2, 0], [0.7, 0.2, 0.42], { gloss: 1 });
  else g.add(G.ring(0.12), { ...STEEL, at: [0, H + 0.3, 0], scale: 0.6 });
}

/** A steel cage on a chain drops over the rival, locks with a clank, and squeezes. */
const cage: Play = (s) => {
  const { name, el } = s.r;
  if (/maiden/i.test(name)) return maiden(s);
  const HIT = 0.75, DROP = 0.5, SHUT = 1.12, LIFT = 1.55, END = 1.95;
  const kind: Lock = el === "ice" ? "ice" : el === "electric" ? "volt" : /spike/i.test(name) ? "spike" : /jail|prison|arrest|cell|lock/i.test(name) ? "jail" : "steel";
  const size = 0.5 + s.big * 1.6, tint = kind === "volt" ? "#ffd21f" : s.tint;
  s.letGo();
  s.w.heroPose("invoke");
  s.w.sound.power("chains");
  const spot = follow(s, HIT), view = lens(s), dark = shade(s), top = new Vector3(), sky = new Vector3(), a = new Vector3(), b = new Vector3();
  const box4 = piece(s, (g) => bars(g, kind, tint), kind === "ice" ? { aura: 0.7, auraColor: "#d8f6ff" } : el === "none" || kind === "volt" ? {} : shineOf(s));
  const LINKS = 16, chain = strands(s, link(kind === "ice" ? "#58c4f5" : "#59627a"), LINKS);
  // Police light on the roof of a jail, one lamp for each beat.
  const lamps = kind === "jail" ? ["#ff1f2e", "#1f5cff"].map((c, i) => piece(s, (g) => void g.add(G.dome(), { color: c, glow: 0.6, at: [i ? 0.2 : -0.2, 3.04, 0], scale: [0.36, 0.5, 0.4] }))) : [];
  s.at(0.3, () => s.w.sound.power("chains"));
  s.at(DROP, () => {
    s.w.heroPose("command");
    s.w.sound.whoosh(1.5);
  });
  s.at(HIT, () => {
    const at = spot.mark.clone().addScaledVector(view.near, 0.9 * size);
    wham(s, at.setY(0.5), 1.3, kind === "ice" ? "ice" : "metal");
    s.w.sound.hit("metal", 1.5);
    s.w.sound.boom();
    s.w.particles.ring(spot.foot.clone().setY(0.07), 3.4 * size, kind === "ice" ? "#7fd8ff" : tint, 0.4);
    // Dust jumps up along all four walls.
    for (let i = 0; i < 12; i++) s.dust(view.at(new Vector3(), spot.foot, Math.sin((i / 12) * 6.28) * 1.6 * size, 0.15, Math.cos((i / 12) * 6.28) * 1.6 * size), 1, 3, 0.7);
    if (kind === "jail") s.w.sound.warn();
    s.hit(0.55, false, at);
  });
  // The second blow: the bars close in for a blink.
  s.at(SHUT, () => {
    const at = spot.mark.clone();
    s.w.sound.smack(1.1);
    s.w.sound.hit(kind === "ice" ? "ice" : "metal", 1.1);
    s.w.cam.shake(0.35);
    s.w.cam.kick(3);
    if (kind === "volt") {
      bolts(s, 4);
      s.w.sound.power("lightning");
    } else if (kind === "ice") s.w.sound.power("freeze");
    if (el !== "none") s.w.particles.element(el, at, 12, 1.1);
    s.sparks(at, 14, Y, kind === "ice" ? ["#d8f6ff", "#3fb4f2"] : ["#fff1c8", "#ffb52e"]);
    s.hit(0.45, true, at);
  });
  return () => {
    const t = s.t, fall = clamp01((t - DROP) / (HIT - DROP)), leave = ease((t - LIFT) / (END - LIFT)), hang = spot.tall + 0.75 * size;
    const y = t < HIT ? (hang + 4 * (1 - out3(t / 0.28))) * (1 - fall * fall) : Math.abs(Math.sin((t - HIT) * 22)) * 0.16 * Math.exp(-(t - HIT) * 11) + leave * leave * 8;
    const press = t > SHUT - 0.12 ? ease((t - SHUT + 0.12) / 0.12) * Math.exp(-Math.max(0, t - SHUT) * 7) : 0, rattle = t < DROP ? Math.sin(t * 26) * 0.03 : Math.sin(t * 60) * 0.02 * press;
    box4.position.copy(spot.foot).setY(y);
    box4.rotation.set(rattle, view.turn + 0.3 + (1 - clamp01(t / 0.45)) * 0.8, rattle * 1.5);
    box4.scale.set(size * (1 - press * 0.3), size * (1 + press * 0.08), size * (1 - press * 0.3)).multiplyScalar(0.3 + 0.7 * pop(t / 0.2));
    for (const [i, l] of lamps.entries()) {
      l.position.copy(box4.position);
      l.rotation.copy(box4.rotation);
      l.scale.copy(box4.scale).multiplyScalar(Math.floor(t * 9) % 2 === i ? 1.04 : 0.8);
      // Only the lit one sits proud on its base.
      l.position.y += Math.floor(t * 9) % 2 === i ? 0 : 3.04 * 0.2 * size;
    }
    top.copy(box4.position).setY(y + 3.15 * size);
    // The chain goes slack once the cage stands.
    const loose = t > HIT && t < LIFT ? 0.35 : 0;
    sky.copy(top).setY(top.y + 6);
    for (let i = 0; i < LINKS; i++) {
      a.lerpVectors(top, sky, i / LINKS).addScaledVector(view.right, Math.sin(i * 0.9 + t * 6) * loose * 0.3);
      b.lerpVectors(top, sky, (i + 1.25) / LINKS).addScaledVector(view.right, Math.sin((i + 1) * 0.9 + t * 6) * loose * 0.3);
      chain.set(i, a, b, 0.34 * size, i % 2 ? Math.PI / 2 : 0);
    }
    dark.visible = t < HIT;
    dark.position.copy(spot.foot).setY(0.075);
    dark.scale.setScalar(size * (0.7 + 0.8 * fall) * out3(t / 0.3) + 0.001);
    s.w.squash(press * 0.32);
    return t > END;
  };
};

/** An iron coffin with a face opens behind the rival and shuts its two doors around them. */
const maiden: Play = (s) => {
  const HIT = 0.75, OPEN = 1.12, END = 1.75, size = (0.5 + s.big * 1.6) * 1.02, iron = dye(s, "#4d556d"), dark = "#2b3040";
  s.letGo();
  s.w.heroPose("invoke");
  s.w.sound.power("chains");
  const spot = follow(s, HIT), view = lens(s), whole = new Group();
  s.root.add(whole);
  const half = (w: number): [number, number][] => [[0, 0], [w * 0.62, 0], [w, 1.75], [w * 0.62, 2.45], [w * 0.4, 2.55], [0, 2.55]];
  const mirror = (pts: [number, number][]) => pts.map(([x, y]): [number, number] => [-x, y]).reverse();
  const spikes = (g: Sculpt, side: number, z: number, turn: number) => {
    for (const y of [0.45, 0.85, 1.25, 1.65, 2.05]) for (const x of y > 1.2 ? [0.28, 0.66] : [0.32]) g.add(G.cone(8), { ...STEEL, at: [side * x, y, z + turn * 0.2], rot: [turn * 90, 0, 0], scale: [0.17, 0.42, 0.17] });
  };
  const back = piece(s, (g) => {
    g.add(poly([...half(1.12), ...mirror(half(1.12))], 0.22, 0.04), { color: iron, metal: 0.6, gloss: 0.9, at: [0, 0, -0.62] });
    g.add(poly([...half(0.98), ...mirror(half(0.98))], 0.1, 0.02), { color: "#c2182b", gloss: 0.3, at: [0, 0.06, -0.47] });
    spikes(g, 1, -0.42, 1);
    spikes(g, -1, -0.42, 1);
    box(g, dark, [0, 0.05, -0.1], [1.7, 0.12, 1.2], IRON);
  }, shineOf(s));
  const doors = [-1, 1].map((side) => {
    const pts = half(1.12), door = piece(s, (g) => {
      // Modeled around the hinge at its outer edge.
      const at: V3 = [side * -1.12, 0, 0];
      g.add(poly(side > 0 ? pts : mirror(pts), 0.2, 0.04), { color: iron, metal: 0.6, gloss: 0.9, at });
      g.add(poly((side > 0 ? half(0.94) : mirror(half(0.94))), 0.08, 0.02), { color: "#c2182b", gloss: 0.3, at: [at[0], 0.06, -0.12] });
      for (const y of [0.4, 1.1, 1.75]) box(g, GOLD.color, [at[0] + side * 0.42, y, 0.1], [0.86, 0.14, 0.06], GOLD);
      // Half of a sleeping face on each door.
      g.add(G.ball(16), { color: "#7a86a3", metal: 0.6, gloss: 1, at: [at[0] + side * 0.2, 2.12, 0.08], scale: [0.44, 0.66, 0.3] });
      box(g, INK.color, [at[0] + side * 0.24, 2.18, 0.23], [0.2, 0.06, 0.05]);
      box(g, "#c2182b", [at[0] + side * 0.08, 1.94, 0.2], [0.14, 0.06, 0.06]);
      g.add(G.cone(8), { ...STEEL, at: [at[0] + side * 0.3, 0.85, -0.26], rot: [-90, 0, 0], scale: [0.17, 0.36, 0.17] });
      for (const y of [1.3, 1.7]) g.add(G.cone(8), { ...STEEL, at: [at[0] + side * 0.4, y, -0.26], rot: [-90, 0, 0], scale: [0.17, 0.36, 0.17] });
    }, shineOf(s));
    door.position.set(side * 1.12, 0, 0.62);
    whole.add(door);
    return { door, side };
  });
  whole.add(back);
  s.at(0.42, () => (s.w.heroPose("command"), s.w.sound.power("rift")));
  s.at(HIT, () => {
    const at = spot.mark.clone().addScaledVector(view.near, 0.8 * size);
    wham(s, at, 1.8);
    s.w.sound.bell();
    s.w.particles.ring(spot.foot.clone().setY(0.07), 3.6 * size, "#ff3b4a", 0.4);
    s.hit(0.7, false, at);
  });
  s.at(HIT + 0.2, () => {
    s.w.sound.power("spikes");
    s.w.cam.shake(0.3);
    s.hit(0.3, true, spot.mark.clone());
  });
  s.at(OPEN, () => s.w.sound.whoosh(1.2));
  return () => {
    const t = s.t, rise = out3((t - 0.02) / 0.3), sink = ease((t - END + 0.35) / 0.35), shut = clamp01((t - 0.5) / (HIT - 0.5)), wide = 1 - shut * shut * shut + ease((t - OPEN) / 0.22);
    whole.position.copy(spot.foot).setY((rise - 1) * 2.9 * size - sink * 3 * size);
    whole.rotation.set(0, view.turn, t > HIT && t < OPEN ? Math.sin(t * 55) * 0.05 * Math.exp(-(t - HIT) * 5) : 0);
    whole.scale.setScalar(size);
    for (const d of doors) d.door.rotation.y = d.side * wide * (1.75 + Math.sin(t * 20) * 0.03);
    if (t < 0.32 || sink > 0) s.dust(view.at(new Vector3(), spot.foot, rand(2.4) * size, 0.1, rand(1.2) * size), 1, 3, 0.6);
    return t > END;
  };
};

export const CAGE = { cage };
