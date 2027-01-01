import { ConeGeometry, CylinderGeometry, Group, MathUtils, Mesh, PlaneGeometry, SphereGeometry, Vector3, type BufferGeometry, type Material, type ShaderMaterial } from "three";
import type { Recipe } from "../../../../shared/recipe";
import { sheet, type Sheet } from "../../fx/sheets";
import { ELEMENT_COLOR } from "../../gfx/palette";
import type { ActWorld } from "../attacks";
import type { BuiltWeapon } from "../builder";
import { own } from "./props";

/**
 * A layer for everything one attack draws. It goes when the weapon goes, so an attack that somebody knocks out of the
 * hands leaves nothing hanging in the air.
 */
export function layered(world: ActWorld, weapon: BuiltWeapon): ActWorld {
  const root = new Group(), { dispose } = weapon;
  world.root.add(root);
  weapon.dispose = () => {
    dispose();
    clearProps(root);
  };
  return { ...world, root };
}

export const Y = new Vector3(0, 1, 0);
export const clamp01 = (k: number) => MathUtils.clamp(k, 0, 1);
export const out3 = (k: number) => 1 - Math.pow(1 - clamp01(k), 3);
export const rand = (by: number) => (Math.random() - 0.5) * by;

/** What flies up from a sandstone floor. */
export const EARTH = ["#e2c092", "#c79f72", "#f0d9b4"];

/** Everything a move needs while it plays. Whatever is added to `root` is freed at the end. */
export class MoveStage {
  readonly root = new Group();
  /** The color of the element, or a warm white for plain muscle. */
  readonly tint: string;
  t = 0;
  /** 1 against a giant, less against a person. */
  readonly big: number;
  private todo: { at: number; run: () => void }[] = [];

  constructor(readonly w: ActWorld, readonly weapon: BuiltWeapon, readonly r: Recipe) {
    this.tint = r.el === "none" ? "#ffe2b0" : ELEMENT_COLOR[r.el]!;
    // The final word looks the part.
    this.big = w.big * (w.boost > 1.5 ? 1.7 : 1);
    // The first frame of a drawing comes with its first step.
    this.root.visible = false;
    w.root.add(this.root);
  }

  /** Runs once, at this second of the move. */
  at(second: number, run: () => void): this {
    this.todo.push({ at: second, run });
    return this;
  }
  tick(dt: number): void {
    this.t += dt;
    this.root.visible = true;
    const due = this.todo.filter((x) => this.t >= x.at);
    this.todo = this.todo.filter((x) => this.t < x.at);
    for (const x of due) x.run();
    for (const run of this.every) run(dt);
  }

  /** On the floor under the target. */
  foot = () => this.w.foot(new Vector3()).setY(0);
  /** The middle of the target. */
  mark = () => this.w.bossAim(new Vector3());
  /** From the hero to the target, flat, one meter long. */
  ahead = () => this.w.facing(new Vector3()).negate();
  side = () => {
    const f = this.ahead();
    return new Vector3(-f.z, 0, f.x);
  };
  /** Where the hero stands right now, leap included. */
  me = () => this.w.heroBase(new Vector3()).add(this.w.heroOffset);
  hand = (s: "L" | "R" = "R") => this.w.joint(`hand${s}`).getWorldPosition(new Vector3());
  palms = () => this.hand("R").lerp(this.hand("L"), 0.5);
  mouth = () => this.w.joint("hood").getWorldPosition(new Vector3()).addScaledVector(this.ahead(), 0.35).add(new Vector3(0, 0.12, 0));
  /** Just in front of the target, where a blow is seen. */
  skin = (y = 0) => this.mark().addScaledVector(this.ahead(), -0.3 - this.big).add(new Vector3(0, y, 0));

  hit(share: number, last: boolean, at = this.skin()): void {
    this.w.strike(share, at, last);
  }

  /** A drawing in the scene. */
  draw(kind: Sheet, geometry: BufferGeometry, color = this.tint, order = 6): { mesh: Mesh; u: ShaderMaterial["uniforms"]; material: ShaderMaterial } {
    const material = sheet(kind, color);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    this.root.add(own(mesh));
    return { mesh, u: material.uniforms, material };
  }

  /** Empties the hands. What was in them flies on as something else. */
  letGo(): void {
    this.weapon.carry = undefined;
    this.weapon.root.visible = false;
  }

  /** The thing itself when the forge built one ("cheese fireball"), otherwise nothing. */
  get thing(): Group | null {
    return this.r.parts.length ? this.weapon.root : null;
  }

  dust(at: Vector3, count: number, speed = 6, size = 0.6): void {
    this.w.particles.burst({ at, bit: "puff", count, color: EARTH, speed, size: size * 0.5, gravity: 0, drag: 4.5, grow: 1.4, life: 0.4 });
  }
  rubble(at: Vector3, count: number, speed = 9, size = 0.32): void {
    this.w.particles.burst({ at, bit: "shard", count, color: ["#a87c55", "#c79f72", "#7d5a40"], speed, size, gravity: 22, life: 0.95, toward: Y.clone().multiplyScalar(0.5) });
  }
  sparks(at: Vector3, count: number, toward?: Vector3, color: string | string[] = [this.tint, "#ffffff"]): void {
    this.w.particles.burst({ at, bit: "star", count, color, speed: 11, size: 0.42, gravity: 10, life: 0.35, ...(toward && { toward, spread: 0.6 }) });
  }

  /** Fire, thunder and a black mark on the floor. `size` in meters to each side. */
  explosion(at: Vector3, size: number, tint = this.r.el === "none" ? "#ff8a2a" : this.tint): void {
    const { particles, sound, cam } = this.w;
    sound.blast(size / 3);
    cam.shake(0.25 + size * 0.1);
    cam.kick(3);
    particles.explode(at, size, tint, 0.95);
    particles.ring(at.clone().setY(0.07), size * 2.1, tint, 0.45);
    particles.burst({ at, bit: "flame", count: Math.round(size * 4), color: [tint, "#ffb03a"], speed: 9 + size, size: 0.34, gravity: -3, drag: 2.6, grow: 1.5, life: 0.7 });
    particles.burst({ at, bit: "star", count: 14, color: ["#fff1c8", tint], speed: 20, size: 0.5, gravity: 18, life: 0.7 });
    particles.burst({ at: at.clone().setY(0.3), bit: "puff", count: Math.round(3 + size * 2), color: ["#4a4048", "#6d6068"], speed: 5 + size, size: 0.6, gravity: -2.5, drag: 2.4, grow: 1.6, life: 1.1 });
    this.rubble(at.clone().setY(0.2), 9, 13);
    this.scorch(at, size * 0.95, tint);
  }

  /** A black star burnt into the floor. It fades with the act. */
  scorch(at: Vector3, size: number, tint = this.tint): void {
    const s = this.draw("scorch", flat(), tint, 1);
    s.mesh.position.set(at.x, 0.05 + Math.random() * 0.01, at.z);
    s.mesh.rotation.y = Math.random() * 6;
    s.mesh.scale.setScalar(size);
    const born = this.t;
    this.every.push(() => {
      const k = (this.t - born) / 1.5;
      s.u.uK!.value = clamp01(k);
      s.u.uOut!.value = clamp01((1 - k) * 4);
    });
  }

  /** Runs on every frame until the end. */
  readonly every: ((dt: number) => void)[] = [];

  /** The body goes to the target and is there at `arrive`. Afterwards `home` brings it back. */
  dash(arrive: number, arc = 0.35, start = 0.1): void {
    const far = this.w.heroBase(new Vector3()).setY(0).distanceTo(this.foot());
    const k = clamp01((this.t - start) / (arrive - start));
    const go = Math.max(0, far - 0.92 - 1.45 * this.big) * (k * k * (3 - 2 * k));
    this.w.heroOffset.copy(this.ahead()).multiplyScalar(go).setY(Math.sin(k * Math.PI) * arc);
  }
  /** True once the body is back on its spot. */
  home(from: number, time = 0.24): boolean {
    this.back ??= this.w.heroOffset.clone().setY(0);
    const k = clamp01((this.t - from) / time);
    this.w.heroOffset.copy(this.back).multiplyScalar(1 - k * k * (3 - 2 * k)).setY(Math.sin(k * Math.PI) * Math.min(0.9, this.back.length() * 0.16));
    return k >= 1;
  }
  private back: Vector3 | null = null;

  close(): void {
    this.w.squash(0);
    clearProps(this.root);
  }
}

/** An interrupted move leaves its props on the weapon's layer. */
export function clearProps(root: Group): void {
  root.removeFromParent();
  root.traverse((o) => {
    if (!(o instanceof Mesh) || !o.userData.own) return;
    if (!SHARED.has(o.geometry)) o.geometry.dispose();
    (o.material as Material).dispose();
  });
}

const SHARED = new Set<BufferGeometry>();
const once = <T extends BufferGeometry>(make: () => T) => {
  let g: T | null = null;
  return () => {
    if (!g) SHARED.add((g = make()));
    return g;
  };
};
/** Two meters wide, upright, facing +Z. */
export const card = once(() => new PlaneGeometry(2, 2));
/** The same, lying on the floor. */
export const flat = once(() => new PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
/** One meter of floor along +Z, one to each side. */
export const lane = once(() => new PlaneGeometry(2, 1).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, 0.5));
/** Thin at the origin, one meter wide one meter ahead. */
export const cone = once(() => new CylinderGeometry(1, 0.1, 1, 40, 14, true).rotateX(Math.PI / 2).translate(0, 0, 0.5));
export const funnel = once(() => {
  const g = new CylinderGeometry(1, 0.22, 1, 40, 18, true).translate(0, 0.5, 0);
  // Wide at the top, waisted like the real thing.
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 0.75 + 0.5 * y * y;
    p.setXYZ(i, p.getX(i) * k + Math.sin(y * 5) * 0.12 * y, y, p.getZ(i) * k + Math.cos(y * 4) * 0.1 * y);
  }
  g.computeVertexNormals();
  return g;
});
export const dome = once(() => new SphereGeometry(1, 40, 28));
export const tooth = once(() => new ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0));
export const upright = once(() => new PlaneGeometry(2, 1).translate(0, 0.5, 0));
