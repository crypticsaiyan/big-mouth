import { Group, Vector3 } from "three";
import { G, type Sculpt } from "../../gfx/sculpt";
import { crater, type Play } from "./body";
import { ease, piece } from "./gear-kit";
import { dye, shade, shineOf } from "./heavy-kit";
import { anchor, block, flock, land, mix, spike } from "./hunters-kit";
import { PLAYS } from "./plays";
import { clamp01, type MoveStage } from "./stage";

interface Fur { fur: string; skin: string; bear: boolean; scale: number }
const furOf = (s: MoveStage): Fur => {
  const { name } = s.r, d = (c: string) => dye(s, c, 0.45);
  if (/polar/i.test(name)) return { fur: "#f4f2ea", skin: "#2a2a30", bear: true, scale: 1 };
  if (/bear|grizzl/i.test(name)) return { fur: d("#7a4a26"), skin: "#c8945c", bear: true, scale: 1 };
  if (/yeti/i.test(name)) return { fur: "#eef4fb", skin: "#7fb0e0", bear: false, scale: 1.05 };
  if (/bigfoot/i.test(name)) return { fur: d("#7a5030"), skin: "#c89a70", bear: false, scale: 1 };
  if (/monkey/i.test(name)) return { fur: d("#9a6a34"), skin: "#f0c89a", bear: false, scale: 0.8 };
  return { fur: d("#454050"), skin: "#a3929c", bear: false, scale: /kong/i.test(name) ? 1.3 : 1 };
};

/** Legs, body and head of a heavy ape about three meters tall, looking along +Z. The arms come apart. */
function torso(g: Sculpt, c: Fur): void {
  const dark = mix(c.fur, "#000000", 0.3), light = mix(c.fur, "#ffffff", 0.35);
  for (const f of [-1, 1]) {
    block(g, c.fur, [f * 0.45, 0.45, 0], [0.6, 0.95, 0.65]);
    block(g, c.bear ? c.fur : c.skin, [f * 0.45, 0.08, 0.12], [0.62, 0.18, 0.85]);
  }
  block(g, c.fur, [0, 1.5, -0.05], [1.7, 1.35, 1.1]);
  block(g, c.fur, [0, 2.2, -0.1], [2.1, 0.62, 1.05]);
  block(g, c.bear ? light : c.skin, [0, 1.62, 0.5], [1.25, 0.75, 0.2]);
  if (!c.bear) block(g, "#a9a4b4", [0, 2.05, -0.62], [1.6, 0.4, 0.06]);
  block(g, c.fur, [0, 2.55, 0.35], [0.82, 0.74, 0.74]);
  if (c.bear) {
    block(g, light, [0, 2.45, 0.8], [0.46, 0.34, 0.34]);
    g.add(G.ball(10), { color: "#1a1218", gloss: 1, at: [0, 2.55, 0.98], scale: [0.2, 0.14, 0.12] });
    for (const f of [-1, 1]) g.add(G.ball(12), { color: c.fur, at: [f * 0.36, 2.95, 0.3], scale: [0.3, 0.3, 0.16] });
  } else {
    block(g, c.skin, [0, 2.5, 0.72], [0.66, 0.56, 0.14]);
    block(g, c.skin, [0, 2.36, 0.84], [0.5, 0.3, 0.26]);
    block(g, dark, [0, 2.72, 0.78], [0.78, 0.16, 0.26]);
    for (const f of [-1, 1]) g.add(G.ball(6), { color: "#1a1218", at: [f * 0.08, 2.44, 0.98], scale: [0.09, 0.06, 0.04] });
  }
  for (const f of [-1, 1]) {
    g.add(G.ball(10), { color: "#fffdf4", gloss: 1, at: [f * 0.17, 2.6, 0.8], scale: [0.18, 0.16, 0.06] });
    g.add(G.ball(8), { color: "#1a1218", at: [f * 0.17, 2.6, 0.83], scale: 0.08 });
    spike(g, "#fffbe8", [f * 0.14, 2.26, 0.96], [f * 0.14, 2.14, 0.98], 0.045);
  }
  block(g, "#3a1622", [0, 2.2, 0.92], [0.42, 0.16, 0.08]);
}
/** One arm, hanging from the shoulder at the origin to the fist at y -2. */
function arm(g: Sculpt, c: Fur): void {
  block(g, c.fur, [0, -0.45, 0], [0.55, 0.95, 0.6]);
  block(g, c.fur, [0, -1.25, 0.05], [0.6, 0.85, 0.66]);
  block(g, c.bear ? c.fur : c.skin, [0, -1.85, 0.08], [0.72, 0.55, 0.68]);
  for (let i = 0; i < 4; i++) {
    if (c.bear) spike(g, "#fffbe8", [-0.24 + i * 0.16, -2.05, 0.3], [-0.24 + i * 0.16, -2.25, 0.42], 0.045);
    else block(g, mix(c.skin, "#000000", 0.2), [-0.24 + i * 0.16, -2.08, 0.18], [0.14, 0.12, 0.3]);
  }
}

/** A great ape drops in behind the rival, beats its chest once, and brings both fists down. Bears roar instead. */
export const gorilla: Play = (s) => {
  const HIT = PLAYS.gorilla.lands!, DOWN = 0.26, UP = HIT + 0.34, END = HIT + 0.72, c = furOf(s), look = shineOf(s), size = (0.72 + 0.85 * s.big) * c.scale;
  const root = anchor(s, HIT, size), ape = new Group(), hips = new Group(), spot = new Vector3(0.85, 0, -1.45);
  s.letGo();
  s.w.heroPose("raise");
  s.w.sound.whoosh(1.8);
  root.add(ape);
  ape.rotation.y = Math.atan2(-spot.x, -spot.z);
  ape.add(hips);
  hips.position.y = 0.9;
  const body = piece(s, (g) => torso(g, c), look);
  body.position.y = -0.9;
  hips.add(body);
  const arms = flock(hips, (g) => arm(g, c), 2, look), dark = shade(s);
  root.add(dark);
  arms.nodes.forEach((n, i) => n.position.set(i ? 1.12 : -1.12, 1.25, 0));
  s.at(DOWN, () => {
    const at = root.localToWorld(spot.clone());
    s.w.sound.boom();
    s.w.sound.footstep(2);
    s.w.cam.shake(0.45);
    s.w.particles.ring(at.clone().setY(0.08), 3.2 * size, "#ffe2b0", 0.35);
    s.dust(at.setY(0.2), 8, 6, 0.8);
  });
  const beats = c.bear ? [] : [0.38, 0.47];
  for (const t of beats) s.at(t, () => (s.w.sound.smack(0.7), s.w.sound.hit("flesh", 0.8), s.w.cam.shake(0.12)));
  s.at(0.36, () => s.w.sound.roar(c.bear ? 1 : 0.6));
  s.at(HIT - 0.15, () => (s.w.heroPose("push"), s.w.sound.whoosh(1.6)));
  s.at(HIT, () => {
    const at = s.mark();
    land(s, at, 2.4, "stone");
    crater(s, s.foot(), 1.4 + s.big * 1.6);
    s.w.sound.boom();
    s.hit(1, true, at);
  });
  s.at(UP, () => s.w.sound.whoosh(1.4));
  return () => {
    const t = s.t, drop = clamp01(t / DOWN), since = t - DOWN, crouch = since > 0 ? Math.exp(-since * 9) * 0.35 : 0, leap = Math.max(0, t - UP);
    ape.position.copy(spot).setY(10 * (1 - drop * drop) * +(t < DOWN) + 30 * leap * leap + 3 * leap);
    ape.scale.set(1 + crouch * 0.3, 1 - crouch, 1 + crouch * 0.3);
    ape.visible = t < END;
    // Chest out for the beat, back for the wind-up, all of it forward into the blow.
    const lift = ease((t - 0.5) / 0.14), smash = Math.pow(clamp01((t - HIT + 0.12) / 0.12), 1.6), rest = ease((t - HIT - 0.18) / 0.16);
    hips.rotation.x = -0.12 * lift * (1 - smash) + 0.45 * smash * (1 - rest * 0.5) - 0.1 * leap;
    arms.nodes.forEach((n, i) => {
      const f = i ? 1 : -1, beat = beats.length ? Math.sin(clamp01((t - beats[i]! + 0.07) / 0.14) * Math.PI) : 0;
      const roar = c.bear ? ease((t - 0.3) / 0.12) * (1 - lift) : 0;
      const pitch = -0.25 - 1.25 * beat - 0.6 * roar - 2.7 * lift + (2.7 - 0.95) * smash - 0.4 * rest;
      n.rotation.set(t < DOWN ? -2.6 : pitch, 0, f * (0.12 + 0.95 * roar) - f * (0.75 * beat + 0.2 * lift * (1 - smash)), "XYZ");
    });
    arms.sync();
    dark.visible = t < DOWN;
    dark.position.copy(spot).setY(0.075);
    dark.scale.setScalar(1.4 * (0.3 + 0.7 * drop) + 0.001);
    s.w.squash(t > HIT && t < HIT + 0.3 ? 0.6 * Math.exp(-(t - HIT) * 6) : 0);
    return t > END;
  };
};
