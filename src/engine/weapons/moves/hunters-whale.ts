import { Color, Group, Vector3 } from "three";
import { G, noodle, poly, type Paint, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, piece } from "./gear-kit";
import { dye, shineOf } from "./heavy-kit";
import { anchor, flock } from "./hunters-kit";
import { PLAYS } from "./plays";
import { clamp01, Y, type MoveStage } from "./stage";

interface Pod { top: string; belly: string; patch?: string; fin: number }
/** Black that shines reflects the sky and turns blue. */
const shine = (c: Pod) => (c.patch ? 0.15 : 0.7);
const podOf = (s: MoveStage): Pod => {
  if (/orca|killer/i.test(s.r.name)) return { top: "#08080b", belly: "#f4f8fb", patch: "#f4f8fb", fin: 1.5 };
  if (/moby/i.test(s.r.name)) return { top: "#e6ebef", belly: "#f7f9fa", fin: 0.4 };
  return { top: dye(s, "#3f78c8", 0.4), belly: "#e9f3fa", fin: 0.45 };
};
const WATER = ["#5fc0ff", "#d5f2ff", "#2f9dff"];

/** About eight meters long along +X, the head at +X, the belly down. The tail comes apart. */
function hull(g: Sculpt, c: Pod): void {
  const gloss = shine(c);
  const top = new Color(c.top), belly = new Color(c.belly), groove = new Color(c.belly).lerp(top, 0.35);
  const hide: Paint = (p, n, out) => {
    const low = clamp01((-n.y - 0.15) * 3);
    out.copy(top).lerp(Math.sin(p.z * 26) > 0.5 && p.x > -1 ? groove : belly, low);
    // Black and white has a white spot behind the eye.
    if (c.patch && p.x > 1.7 && p.x < 2.6 && p.y > 0.1 && p.y < 0.6 && Math.abs(p.z) > 0.6) out.set(c.patch);
  };
  const radius = (t: number) => (t < 0.12 ? 0.9 + (t / 0.12) * 0.3 : 1.2 * (1 - Math.pow((t - 0.12) / 0.88, 1.7)) + 0.14);
  g.add(noodle([[3.3, 0.05, 0], [2.4, 0.12, 0], [0.8, 0.08, 0], [-1.2, 0, 0], [-2.8, 0.1, 0], [-3.9, 0.25, 0]], radius, 30, 16), { color: hide, gloss });
  g.add(G.ball(20), { color: hide, gloss, at: [3.25, 0.05, 0], scale: [1.6, 1.9, 2.2] });
  for (const f of [-1, 1]) {
    g.add(G.ball(12), { color: "#fffdf4", gloss: 1, at: [2.55, 0.05, f * 1.02], scale: [0.36, 0.36, 0.2] });
    g.add(G.ball(8), { color: "#130d16", at: [2.6, 0.05, f * 1.1], scale: [0.18, 0.2, 0.1] });
    g.add(noodle([[3.95, -0.32, f * 0.3], [3.4, -0.5, f * 0.92], [2.7, -0.38, f * 1.08], [2.45, -0.22, f * 1.08]], 0.05, 12, 6), { color: "#1a1424" });
    g.add(poly([[0, 0], [0.5, -0.2], [0.2, -1.5], [-0.25, -1.3]], 0.12, 0.04), { color: c.top, gloss, at: [1.7, -0.6, f * 1.0], rot: [f * -70, 0, -15] });
  }
  g.add(poly([[-0.5, 0], [0.5, 0], [-0.2, c.fin], [-0.45, c.fin * 0.9]], 0.14, 0.05), { color: c.top, gloss, at: [-1.6, 0.95, 0] });
  g.add(G.ball(8), { color: "#1a1424", at: [2.5, 1.12, 0], scale: [0.2, 0.08, 0.3] });
}
function flukes(g: Sculpt, c: Pod): void {
  const gloss = shine(c);
  for (const f of [-1, 1]) g.add(poly([[0, 0], [-0.4, f * 0.3], [-1.3, f * 1.4], [-0.7, f * 1.35], [-0.2, f * 0.5]], 0.14, 0.05), { color: c.top, gloss, rot: [90, 0, 0] });
}

/** A shadow grows on the floor, and a whale lands on it belly first. Water everywhere. */
export const whale: Play = (s) => {
  const HIT = PLAYS.whale.lands!, DROP = 0.28, SLAP = HIT + 0.3, SINK = HIT + 0.5, END = HIT + 0.95, c = podOf(s), size = 0.82 + 0.75 * s.big, look = shineOf(s);
  const root = anchor(s, HIT - 0.12, size), body = new Group(), tail = new Group();
  s.letGo();
  s.w.heroPose("raise");
  s.w.sound.power("wave");
  root.add(body);
  body.add(piece(s, (g) => hull(g, c), look), tail);
  tail.position.set(-3.95, 0.25, 0);
  tail.add(piece(s, (g) => flukes(g, c), look));
  const dark = piece(s, (g) => void g.add(G.rod(0.5, 0.5, 28), { color: "#0d1630", scale: [2, 0.01, 2] }), { transparent: true, opacity: 0.7 }), pool = piece(s, (g) => void g.add(G.rod(0.5, 0.5, 30), { color: "#3aa6ff", gloss: 1, glow: 0.15, scale: [1, 0.04, 1] }), { transparent: true, opacity: 0.8 });
  dark.traverse((o) => (o.castShadow = false));
  root.add(dark, pool);
  const crown = flock(root, (g) => {
    // Fingers of water that lean out and end in a drop.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), tall = 0.8 + (i % 3) * 0.3;
      g.add(noodle([[x * 0.9, 0, z * 0.9], [x * 1.15, tall * 0.6, z * 1.15], [x * 1.55, tall, z * 1.55]], (t) => 0.2 * (1 - t) + 0.05, 8, 7), { color: i % 2 ? "#d5f2ff" : "#8fd8ff", gloss: 1, glow: 0.2 });
      g.add(G.ball(8), { color: "#e8f8ff", gloss: 1, glow: 0.3, at: [x * 1.62, tall + 0.12, z * 1.62], scale: 0.2 });
    }
  }, 2, { transparent: true, opacity: 0.8 });
  s.at(DROP, () => s.w.sound.whoosh(2));
  s.at(HIT - 0.22, () => (s.w.heroPose("command"), s.w.sound.whoosh(1.6)));
  s.at(HIT, () => {
    const at = s.mark(), p = s.w.particles, foot = root.position.clone().setY(0.3);
    s.w.impact(0.06, true);
    s.w.sound.blast(1.1);
    s.w.sound.boom();
    s.w.sound.smack(1.6);
    s.w.cam.shake(0.9);
    s.w.cam.kick(6);
    p.ring(foot.clone().setY(0.08), 9 * size, "#8fdcff", 0.5);
    p.ring(foot.clone().setY(0.1), 5 * size, "#ffffff", 0.35);
    p.burst({ at: foot, bit: "drop", count: 60, color: WATER, speed: 15, toward: Y, spread: 0.9, size: 0.55, gravity: 20, life: 1.1 });
    p.burst({ at: foot, bit: "puff", count: 12, color: ["#ffffff", "#d5f2ff"], speed: 9, size: 0.8, gravity: 0, drag: 3, grow: 1.6, life: 0.6 });
    s.hit(1, true, at);
  });
  s.at(HIT + 0.12, () => s.w.particles.burst({ at: root.localToWorld(new Vector3(2.5, 1.6, 0)), bit: "drop", count: 18, color: WATER, speed: 9, toward: Y, spread: 0.25, size: 0.4, gravity: 16, life: 0.9 }));
  s.at(SLAP, () => (s.w.sound.smack(1), s.w.particles.burst({ at: root.localToWorld(new Vector3(-4.6, 0.4, 0)), bit: "drop", count: 16, color: WATER, speed: 9, toward: Y, spread: 0.6, size: 0.4, gravity: 18, life: 0.8 })));
  s.at(SINK, () => s.w.sound.power("wave"));
  return () => {
    const t = s.t, u = clamp01((t - DROP) / (HIT - DROP)), age = t - HIT, down = ease((t - SINK) / 0.4);
    // Out of the sky, faster and faster, a little crooked, and straightened at the last moment.
    const bounce = age > 0 ? Math.exp(-age * 7) * Math.cos(age * 26) : 0;
    body.visible = t > DROP && t < END;
    body.position.set(0, age < 0 ? 1.05 + 13 * Math.pow(1 - u, 1.5) : 1.05 * (1 - 0.35 * Math.max(0, bounce)) - 3.2 * down, 0);
    body.rotation.set(0.2 * (1 - u), 0, age < 0 ? 0.3 * (1 - u) + Math.sin(t * 6) * 0.05 : 0);
    body.scale.set(1 + 0.12 * bounce, 1 - 0.3 * bounce, 1 + 0.12 * bounce);
    tail.rotation.z = age < 0 ? Math.sin(t * 9) * 0.3 : Math.sin(clamp01((t - SLAP + 0.18) / 0.2) * Math.PI) * 0.8;
    dark.visible = age < 0;
    const near = 0.2 + 0.8 * ease(t / HIT);
    dark.scale.set(3.6 * near, 1, 1.6 * near);
    dark.position.y = 0.09;
    const wet = age > 0 ? ease(age / 0.15) * (1 - ease((t - END + 0.2) / 0.2)) : 0;
    pool.scale.set(8.5 * wet + 0.001, 1, 4.5 * wet + 0.001);
    pool.position.y = 0.06;
    crown.nodes.forEach((n, i) => {
      const k = clamp01((age - i * 0.08) / 0.5), grow = age > 0 ? Math.sin(k * Math.PI) : 0;
      n.position.set(i ? -1.6 : 1.6, 0, 0);
      n.scale.set(2.4 * (0.6 + k), 2.2 * grow + 0.001, 2 * (0.6 + k));
    });
    crown.sync();
    s.w.squash(age > 0 ? 0.85 * Math.exp(-age * 3) : 0);
    return t > END;
  };
};
