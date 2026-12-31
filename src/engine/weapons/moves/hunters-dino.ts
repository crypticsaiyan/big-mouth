import { Group, Vector3 } from "three";
import type { Play } from "./body";
import { ease, piece } from "./gear-kit";
import { dye, shineOf } from "./heavy-kit";
import { type Dino, type Hide, jaw, leg, skull, trunk } from "./hunters-dino-model";
import { anchor, flock, land } from "./hunters-kit";
import { PLAYS } from "./plays";
import { clamp01, Y, type MoveStage } from "./stage";

interface Way { reach: number; bow: number; nod: number; hop: number; steps: number }
const WAYS: Record<Dino, Way> = {
  rex: { reach: 2.45, bow: 0.36, nod: 0.72, hop: 0, steps: 3 },
  raptor: { reach: 2.2, bow: 0.25, nod: 0.5, hop: 0.9, steps: 5 },
  zilla: { reach: 2.25, bow: 0.42, nod: 0.95, hop: 0, steps: 3 },
  trike: { reach: 3.15, bow: 0, nod: 0.35, hop: 0, steps: 6 },
};
const hideOf = (s: MoveStage): Hide => {
  const { name } = s.r;
  if (/raptor/i.test(name)) return { kind: "raptor", skin: dye(s, "#c98a3a"), belly: "#f0d9a8", back: "#6b3a1a", eye: "#ffd23f", scale: 0.66 };
  if (/tricera/i.test(name)) return { kind: "trike", skin: dye(s, "#4f86c6"), belly: "#cfe3f5", back: "#ff8a2a", eye: "#ffd23f", scale: 0.95 };
  if (/godzilla/i.test(name)) return { kind: "zilla", skin: dye(s, "#3f4b4a", 0.3), belly: "#6f7f6a", back: s.r.el === "none" ? "#5ce1ff" : s.tint, eye: "#ffef5a", scale: 1.18 };
  return { kind: "rex", skin: dye(s, "#4f9a3a"), belly: "#ead67a", back: "#2f6a2a", eye: "#ffb01f", scale: 1 };
};

/** A toy dinosaur stomps in beside the rival, roars, and bites down on them. The one with horns charges instead. */
export const trex: Play = (s) => {
  const HIT = PLAYS.trex.lands!, LEAVE = HIT + 0.42, END = HIT + 0.82, c = hideOf(s), w = WAYS[c.kind], horns = c.kind === "trike";
  const size = 0.75 + 0.9 * s.big, look = shineOf(s), root = anchor(s, HIT, size), dino = new Group(), hips = new Group(), neck = new Group(), hinge = new Group();
  root.add(dino);
  dino.add(hips);
  dino.scale.setScalar(c.scale);
  hips.position.set(0, 1.75, 0);
  const body = piece(s, (g) => trunk(g, c), look), head = piece(s, (g) => skull(g, c), look), chin = piece(s, (g) => jaw(g, c), look);
  hips.add(body, neck);
  body.position.y = -1.75;
  neck.add(head, hinge);
  hinge.add(chin);
  neck.position.set(0, horns ? -0.15 : 1.55, horns ? 1.35 : 1.3);
  hinge.position.set(0, -0.05, horns ? 0.75 : 0.25);
  const legs = flock(dino, (g) => leg(g, c), horns ? 4 : 2, look);
  // From behind the rival and to the right, so the head comes down in the open.
  const dir = new Vector3(horns ? 1 : 0.92, 0, horns ? -0.2 : -0.4).normalize(), stop = dir.clone().multiplyScalar(w.reach * c.scale), from = dir.clone().multiplyScalar(w.reach * c.scale + 6);
  dino.rotation.y = Math.atan2(-dir.x, -dir.z);
  const ARRIVE = horns ? HIT : 0.5;
  s.letGo();
  s.w.heroPose("command");
  s.w.sound.roar(0.3);
  for (let i = 0; i < w.steps; i++) s.at(0.06 + (i * (ARRIVE - 0.1)) / w.steps, () => {
    s.w.sound.footstep(0.8 + c.scale);
    s.w.cam.shake(0.12 * c.scale);
    s.dust(root.localToWorld(dino.position.clone()).setY(0.15), 3, 5, 0.7 * c.scale);
  });
  if (!horns) s.at(0.5, () => {
    s.w.sound.roar(1);
    s.w.cam.shake(0.3);
    if (c.kind === "zilla") s.w.particles.burst({ at: root.localToWorld(new Vector3(0, 3.6, 0).applyMatrix4(dino.matrix)), bit: "star", count: 14, color: [c.back, "#ffffff"], speed: 6, toward: Y, spread: 0.8, size: 0.4, gravity: -2, life: 0.5 });
  });
  s.at(HIT - 0.2, () => (s.w.heroPose("push"), s.w.sound.whoosh(1.4)));
  s.at(HIT, () => {
    const at = s.mark();
    land(s, at, 2.2 + c.scale * 0.4);
    s.w.sound.power("crack");
    s.hit(1, true, at);
  });
  s.at(LEAVE, () => s.w.sound.footstep(1.4));
  const walk = new Vector3();
  return () => {
    const t = s.t, come = horns ? Math.pow(clamp01(t / HIT), 1.6) : ease(t / ARRIVE), go = ease((t - LEAVE) / (END - LEAVE - 0.08));
    walk.lerpVectors(from, stop, come - go);
    const moving = (t < ARRIVE + 0.02 || t > LEAVE) && t < END ? 1 : 0, beat = t * (horns ? 30 : c.kind === "raptor" ? 26 : 19);
    const rear = horns ? 0 : ease((t - 0.46) / 0.14), bite = ease((t - HIT + 0.2) / 0.2) * (1 - ease((t - HIT - 0.28) / 0.2)), shake = t > HIT && t < HIT + 0.28 ? Math.sin(t * 46) * (1 - (t - HIT) / 0.28) : 0;
    const toss = horns ? ease((t - HIT) / 0.08) * (1 - ease((t - HIT - 0.2) / 0.25)) : 0;
    dino.position.copy(walk).setY(moving * Math.abs(Math.sin(beat)) * 0.08 + w.hop * Math.sin(clamp01((t - HIT + 0.24) / 0.4) * Math.PI));
    dino.scale.setScalar(c.scale * (t < END - 0.1 ? 1 : Math.max(0.001, (END - t) / 0.1)));
    hips.rotation.set(-0.08 * rear * (1 - bite) + w.bow * bite + (horns ? 0.12 * moving : 0), 0, moving * Math.sin(beat) * 0.04, "YXZ");
    neck.rotation.set(-0.55 * rear * (1 - bite) + w.nod * bite + (horns ? 0.35 * come - 0.9 * toss : 0), shake * 0.25, shake * 0.2, "YXZ");
    hinge.rotation.x = horns ? 0 : 0.95 * ease((t - 0.46) / 0.1) * (1 - ease((t - HIT + 0.05) / 0.05)) + 0.5 * ease((t - HIT - 0.3) / 0.08) * (1 - go);
    legs.nodes.forEach((n, i) => {
      const f = i % 2 ? 1 : -1, back = i > 1 ? -1 : 1;
      if (horns) n.position.set(f * 0.62, 1.05, back * 0.85);
      else n.position.set(f * 0.62, 1.75, -0.15);
      n.rotation.x = moving * Math.sin(beat + (i % 2) * Math.PI + (i > 1 ? 1.3 : 0)) * 0.5;
      n.scale.setScalar(horns ? 0.6 : 1);
    });
    legs.sync();
    s.w.squash(t > HIT && t < HIT + 0.3 ? 0.3 + 0.1 * shake : 0);
    return t > END;
  };
};
