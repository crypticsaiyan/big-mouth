import { Vector3 } from "three";
import { G, type Sculpt } from "../../gfx/sculpt";
import type { Play } from "./body";
import { ease, pop } from "./gear-kit";
import { STEEL } from "./heavy-kit";
import { anchor, block, flock, land, poof, shares } from "./hunters-kit";
import { PLAYS } from "./plays";
import { card, clamp01, type MoveStage } from "./stage";

interface Garb { suit: string; trim: string; band: string; samurai: boolean }
const garbOf = (s: MoveStage): Garb => {
  const band = s.r.el === "none" ? "#e8342c" : s.tint;
  return /samurai/i.test(s.r.name) ? { suit: "#b8202a", trim: "#ffc22a", band, samurai: true } : { suit: "#22232e", trim: "#3a3c4e", band, samurai: false };
};

/** A fighter about 1.8 meters tall in a crouch, looking along +Z. The sword comes apart. */
function fighter(g: Sculpt, c: Garb): void {
  for (const f of [-1, 1]) {
    block(g, c.suit, [f * 0.2, 0.4, f * 0.12], [0.26, 0.8, 0.3], [f * 10, 0, 0]);
    block(g, "#15161c", [f * 0.2, 0.06, f * 0.12 + 0.06], [0.28, 0.12, 0.38]);
    block(g, c.suit, [f * 0.47, 1.12, 0.12], [0.2, 0.5, 0.22], [-40, 0, f * 10]);
  }
  block(g, c.suit, [0, 1.12, 0], [0.66, 0.68, 0.4]);
  block(g, c.band, [0, 0.86, 0], [0.7, 0.12, 0.44]);
  block(g, c.suit, [0, 1.6, 0.04], [0.52, 0.5, 0.5]);
  if (c.samurai) {
    for (const f of [-1, 1]) block(g, c.trim, [f * 0.45, 1.36, 0], [0.3, 0.16, 0.5], [0, 0, f * -24]);
    block(g, c.suit, [0, 0.62, 0], [0.74, 0.34, 0.46]);
    for (let i = 0; i < 3; i++) block(g, c.trim, [0, 0.52 + i * 0.12, 0.24], [0.76, 0.03, 0.03]);
    block(g, "#ffd6a8", [0, 1.56, 0.27], [0.4, 0.3, 0.04]);
    block(g, "#1a1218", [0, 1.66, 0.3], [0.32, 0.05, 0.03]);
    block(g, c.suit, [0, 1.88, 0.02], [0.66, 0.16, 0.62]);
    for (const f of [-1, 1]) block(g, c.trim, [f * 0.18, 2.06, 0.22], [0.06, 0.34, 0.06], [0, 0, f * -30]);
  } else {
    block(g, "#ffd6a8", [0, 1.62, 0.27], [0.48, 0.14, 0.04]);
    block(g, c.band, [0, 1.78, 0.02], [0.55, 0.08, 0.54]);
    block(g, c.band, [0.05, 1.74, -0.38], [0.08, 0.06, 0.34], [30, 0, 0]);
  }
  for (const f of [-1, 1]) g.add(G.ball(6), { color: "#15161c", at: [f * 0.1, c.samurai ? 1.6 : 1.62, 0.3], scale: [0.07, 0.07, 0.03] });
}
/** A katana from the grip at the origin, the blade along +Y. */
function katana(g: Sculpt): void {
  block(g, "#2a1a3a", [0, -0.08, 0], [0.06, 0.28, 0.06]);
  block(g, "#ffc22a", [0, 0.07, 0], [0.16, 0.03, 0.16]);
  block(g, STEEL.color, [0, 0.7, 0], [0.035, 1.22, 0.1]);
}

const SLOTS = [-132, 100, 172].map((a) => (a * Math.PI) / 180);
const TILTS = [0.65, -0.65, 1.57];

/** Smoke, three ninjas around the rival, three cuts across each other, a bow, and smoke again. */
export const ninja: Play = (s) => {
  const HIT = PLAYS.ninja.lands!, c = garbOf(s), count = c.samurai ? 1 : 3, cuts = [HIT, HIT + 0.08, HIT + 0.16], BOW = HIT + 0.26, GONE = HIT + 0.5, END = GONE + 0.1;
  const size = (0.9 + 0.9 * s.big) * (c.samurai ? 1.2 : 1), root = anchor(s, HIT, size), part = shares(3, 0.4);
  const men = flock(root, (g) => fighter(g, c), count), blades = flock(root, katana, count, { aura: 0.6, auraColor: c.band });
  men.nodes.forEach((n, i) => {
    n.add(blades.nodes[i]!);
    blades.nodes[i]!.position.set(0.5, 0.95, 0.4);
  });
  const trails = cuts.map(() => s.draw("slash", card(), c.band, 9));
  s.letGo();
  s.w.heroPose("call");
  s.w.sound.power("clones");
  // Who runs which cut, along which line, from which end. The samurai runs all three, back and forth.
  const runs = cuts.map((T, k) => ({ T, who: c.samurai ? 0 : k, a: SLOTS[c.samurai ? 1 : k]!, from: c.samurai && k % 2 ? -1.5 : 1.5 }));
  const appear = c.samurai ? [0.08] : [0.06, 0.13, 0.2];
  appear.forEach((t, i) => s.at(t, () => (poof(s, root.localToWorld(spot(runs[i]!.a, 1.5, new Vector3()).setY(0.9)), 1.3 * size), s.w.sound.whoosh(0.7))));
  cuts.forEach((t, k) => {
    s.at(t - 0.05, () => (s.w.sound.blade(), s.w.sound.power("slash")));
    s.at(t, () => {
      const at = s.mark(), last = k === cuts.length - 1;
      if (last) land(s, at, 1.6, "metal");
      else {
        s.w.particles.impact(at, 1.2, c.band);
        s.sparks(at, 8);
        s.w.cam.shake(0.25);
        s.w.sound.smack(0.8);
      }
      s.hit(part[k]!, last, at);
    });
  });
  s.at(BOW, () => s.w.sound.tink());
  s.at(GONE, () => men.nodes.forEach((n) => poof(s, root.localToWorld(n.position.clone().setY(0.9)), 1.2 * size)));
  const at = new Vector3(), to = new Vector3();
  return () => {
    const t = s.t;
    for (let i = 0; i < count; i++) {
      const n = men.nodes[i]!, mine = runs.filter((r) => r.who === i), run = mine.find((r) => t > r.T - 0.05 && t < r.T + 0.03);
      const done = mine.filter((r) => t >= r.T + 0.03), last = done.at(-1);
      if (run) {
        // Through the rival to the other side in a blink.
        spot(run.a, run.from, at);
        spot(run.a, -run.from, to);
        n.position.lerpVectors(at, to, clamp01((t - run.T + 0.05) / 0.08));
        n.rotation.set(0.5, Math.atan2(to.x - at.x, to.z - at.z), 0, "YXZ");
      } else {
        spot(last ? last.a : mine[0]!.a, last ? -last.from : mine[0]!.from, at);
        n.position.copy(at);
        // Ready and facing in. After the last cut the back is turned, then a bow to the one who called.
        const over = done.length === mine.length, turn = ease((t - BOW + 0.06) / 0.08), bow = Math.sin(clamp01((t - BOW) / 0.22) * Math.PI);
        const away = Math.atan2(at.x, at.z), home = Math.atan2(-at.x, 3 - at.z);
        n.rotation.set(over ? 0.6 * bow : 0.25, over ? away + (home - away) * turn : Math.atan2(-at.x, -at.z), 0, "YXZ");
      }
      n.scale.setScalar(t > GONE ? 0.001 : pop((t - appear[i]!) / 0.12) + 0.001);
      const swing = run ? clamp01((t - run.T + 0.05) / 0.08) : last ? 1 : 0;
      blades.nodes[i]!.rotation.set(-2.4 + 2.6 * swing, 0, -0.4 + 0.8 * swing);
    }
    men.sync();
    blades.sync();
    trails.forEach((tr, k) => {
      const age = (t - cuts[k]! + 0.04) / 0.36;
      tr.mesh.visible = age > 0 && age < 1;
      tr.mesh.position.copy(s.mark());
      tr.mesh.quaternion.copy(s.w.camera.quaternion);
      tr.mesh.rotateZ(TILTS[k]!);
      tr.mesh.scale.setScalar(1.5 * size);
      tr.u.uK!.value = clamp01(age);
      tr.u.uT!.value = t;
    });
    s.w.squash(t > HIT && t < BOW ? 0.12 : 0);
    return t > END;
  };
};

const spot = (a: number, r: number, out: Vector3) => out.set(Math.sin(a) * r, 0, Math.cos(a) * r);
