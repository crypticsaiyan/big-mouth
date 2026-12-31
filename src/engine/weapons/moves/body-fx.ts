import { Vector3 } from "three";
import { ELEMENT_BIT } from "../../fx/particles";
import { G } from "../../gfx/sculpt";
import { ease, piece } from "./gear-kit";
import { box, knobs, shineOf } from "./heavy-kit";
import { card, clamp01, EARTH, flat, out3, rand, upright, Y, type MoveStage } from "./stage";

/** Keep the striking limb lined up with the moving target. */
export function rush(s: MoveStage, arrive: number, lift: number, gap = 0.92, across = 0) {
  const side = new Vector3(), f = new Vector3(), base = new Vector3(), foot = new Vector3();
  return () => {
    s.w.facing(f).negate();
    side.set(-f.z, 0, f.x);
    const far = s.w.heroBase(base).setY(0).distanceTo(s.w.foot(foot).setY(0));
    const k = clamp01((s.t - 0.1) / (arrive - 0.1)), go = ease(k);
    s.w.heroOffset.copy(f).multiplyScalar(Math.max(0, far - gap - 1.45 * s.big) * go)
      .addScaledVector(side, across * go).setY(Math.sin(Math.PI * k) * lift);
  };
}

/** Leave the middle clear so the player can see the striking limb. */
export function wake(s: MoveStage, until: number, size = 1): void {
  const lines = piece(s, (g) => {
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9;
      g.add(G.cone(5), { color: i % 2 ? s.tint : "#ffffff", glow: 0.7, rot: [-90, 0, 0],
        at: [Math.cos(a) * 0.68, Math.sin(a) * 0.79, -0.72 - (i % 3) * 0.26], scale: [0.045, 1.25 + (i % 4) * 0.23, 0.045] });
    }
  });
  lines.traverse((o) => (o.castShadow = false));
  const f = new Vector3(), base = new Vector3();
  s.every.push(() => {
    const k = (s.t - 0.085) / (until - 0.085);
    lines.visible = k > 0 && k < 1;
    if (!lines.visible) return;
    s.w.facing(f).negate();
    lines.position.copy(s.w.heroBase(base)).add(s.w.heroOffset).addScaledVector(Y, 1.03);
    lines.rotation.y = Math.atan2(f.x, f.z);
    lines.scale.set(size, size, Math.sin(k * Math.PI) * Math.min(1, s.w.heroOffset.length() + 0.1));
  });
}

/** A cuff, thumb and studded knuckles. Frost grows out of the glove. */
export function glove(s: MoveStage) {
  const color = s.r.el === "none" ? "#ef2536" : s.tint, frost = s.r.el === "ice";
  return piece(s, (g) => {
    box(g, "#1a203c", [0, 0, -0.2], [0.39, 0.37, 0.22]);
    box(g, "#fff1c9", [0, 0, -0.22], [0.41, 0.39, 0.09]);
    box(g, color, [0, 0, 0.07], [0.54, 0.47, 0.48], {}, 0.13);
    box(g, color, [-0.22, -0.09, 0], [0.22, 0.22, 0.3], {}, 0.08);
    knobs(g, color, [0, 0.23, 0.07], 2, 1, 0.21);
    if (frost) for (const d of [-1, 0, 1]) g.add(G.cone(5), { color: "#c5f7ff", glow: 0.32, at: [d * 0.17, 0.13, 0.28], scale: [0.18, d ? 0.28 : 0.46, 0.18], rot: [68, d * 15, 0] });
  }, shineOf(s));
}

/** The blow itself: a star, a hoop that flies out behind, dust from the floor. */
export function blow(s: MoveStage, size: number, up = false): void {
  const at = s.skin(0.15), f = s.ahead(), { particles, cam } = s.w;
  s.w.sound.smack(0.8 + size * 0.25);
  cam.shake(0.2 + size * 0.14);
  cam.kick(2 + size * 2);
  const { mesh, u } = s.draw("hoop", card(), s.tint, 8);
  const born = s.t, from = at.clone(), way = up ? Y.clone() : f;
  mesh.lookAt(way);
  s.every.push(() => {
    const k = clamp01((s.t - born) / 0.32);
    mesh.visible = k < 1;
    mesh.position.copy(from).addScaledVector(way, k * 1.9 * size);
    mesh.scale.setScalar(size * (0.35 + out3(k) * 1.5));
    u.uK!.value = k;
    u.uT!.value = s.t;
  });
  s.sparks(at, Math.round(8 * size), up ? Y : f);
  s.dust(s.foot().setY(0.15), Math.round(3 + 3 * size), 5 * size, 0.5);
  if (s.r.el !== "none") particles.element(s.r.el, at, Math.round(6 * size), 1.1);
  if (s.r.el === "electric") bolts(s, 3);
  if (s.r.el === "fire") particles.explode(at, 1.1 * size, s.tint, 0.6);
}

/** Small lightning that jumps out of the target to the floor. */
export function bolts(s: MoveStage, count: number): void {
  const born = s.t;
  for (let i = 0; i < count; i++) {
    const { mesh, u } = s.draw("lightning", upright(), s.tint, 8), foot = s.foot(), turn = (i / count) * 6.28 + Math.random();
    foot.add(new Vector3(Math.sin(turn) * 0.9, 0, Math.cos(turn) * 0.9));
    s.every.push(() => {
      const k = clamp01((s.t - born - i * 0.05) / 0.3);
      mesh.visible = k > 0 && k < 1;
      mesh.position.copy(foot);
      mesh.quaternion.copy(s.w.camera.quaternion);
      mesh.scale.set(0.7, 3.4, 1);
      mesh.rotateZ(rand(0.02) + (i - count / 2) * 0.25);
      u.uK!.value = k;
      u.uT!.value = s.t + i;
    });
  }
}

/** One small piece of the element, left behind in the air. */
function mote(s: MoveStage, at: Vector3, size: number, count: number) {
  const { bit, color, gravity } = ELEMENT_BIT[s.r.el];
  return { at, bit, color, count, speed: 1.6, size, gravity: gravity * 0.3, drag: 2, grow: bit === "flame" || bit === "puff" ? 1.1 : 0, life: 0.32 };
}
export function lick(s: MoveStage, at: Vector3, size: number, count = 1): void {
  s.w.particles.burst(mote(s, at, size, count));
}

/** The trail of a hand or a foot: a crescent in front of the target, facing the lens. */
export function arc(s: MoveStage, at: number, tilt: number, size: number, y = 0, kind: "slash" | "cut" = "slash", duration = 0.34): void {
  const { mesh, u } = s.draw(kind, card(), s.tint, 9);
  // A person is a smaller canvas than a giant.
  size *= 0.5 + 0.5 * s.big;
  mesh.visible = false;
  const f = new Vector3();
  s.every.push(() => {
    const k = (s.t - at) / duration;
    mesh.visible = k > 0 && k < 1;
    if (!mesh.visible) return;
    s.w.bossAim(mesh.position).addScaledVector(s.w.facing(f), 0.3 + s.big).addScaledVector(Y, y);
    mesh.quaternion.copy(s.w.camera.quaternion);
    mesh.rotateZ(tilt);
    mesh.scale.set(size, size * (kind === "cut" ? 0.16 : 1), 1);
    u.uK!.value = k;
    u.uT!.value = s.t;
  });
}

/** Fire or frost that streams off a hand on its way. */
export function streak(s: MoveStage, joint: string, until: number, size: number): void {
  if (s.r.el === "none") return;
  const { mesh, u } = s.draw("comet", card(), s.tint, 7), trail = mote(s, mesh.position, 0.24, 1);
  s.every.push(() => {
    mesh.visible = s.t < until;
    if (!mesh.visible) return;
    s.w.joint(joint).getWorldPosition(mesh.position);
    mesh.quaternion.copy(s.w.camera.quaternion);
    mesh.scale.setScalar(size);
    u.uMode!.value = 0;
    u.uT!.value = s.t;
    if (Math.random() < 0.7) s.w.particles.burst(trail);
  });
}

/** The floor gives way: cracks, stones that jump, a wall of dust. */
export function crater(s: MoveStage, at: Vector3, size: number): void {
  const { mesh, u, material } = s.draw("crack", flat(), s.tint, 1), born = s.t;
  material.depthTest = true;
  mesh.position.set(at.x, 0.06, at.z);
  mesh.rotation.y = Math.random() * 6;
  mesh.scale.setScalar(size * 1.25);
  s.every.push(() => {
    u.uK!.value = clamp01((s.t - born) / 0.12);
    u.uOut!.value = 1;
  });
  s.scorch(at, size * 0.62);
  s.w.cam.shake(0.45);
  s.w.particles.ring(at.clone().setY(0.07), size * 2.4, s.tint, 0.45);
  s.rubble(at.clone().setY(0.2), 14, 11, 0.42);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    s.w.particles.burst({ at: at.clone().add(new Vector3(Math.sin(a) * size * 0.5, 0.2, Math.cos(a) * size * 0.5)), bit: "puff", count: 1, color: EARTH, speed: 7, toward: new Vector3(Math.sin(a), 0.1, Math.cos(a)), spread: 0.2, size: 0.75, gravity: 0, drag: 3, grow: 1.6, life: 0.7 });
  }
}
