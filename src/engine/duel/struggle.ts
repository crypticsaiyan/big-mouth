import { Vector3 } from "three";
import { worldOf } from "../../../shared/realm";
import type { Element } from "../../../shared/recipe";
import { inside } from "../camera";
import { Place } from "../fx/realms";
import { shaft } from "../fx/shaft";
import { P } from "../gfx/palette";
import { glow } from "../weapons/moves/props";
import type { Studio } from "./studio";

/** Blue is always the player in front of this screen. */
const TINTS = ["#2fb4ff", "#ff3b30"] as const;
/** Seconds the winner needs to get through, and what follows. */
const THROUGH = 0.26, AFTER = 0.75;

export interface Camp {
  /** Null when this side brought no domain. */
  world: number | null;
  name: string;
  el: Element;
  chest(): Vector3;
}

/**
 * Two big attacks push against each other. Each side brings its world, and the ring is cut in two where they meet. The
 * border moves with every push of the players. Attacks that are no domains also send a ray. First is the own side.
 */
export class Clash {
  private places: Place[];
  private rays: ReturnType<typeof shaft>[][];
  private knot = glow("orb", "#ffffff", 0.7);
  private age = 0;
  private at = 0.5;
  /** Set when the server has decided: 1 the own side, 0 the rival, 0.5 nobody. */
  private goal: number | null = null;
  private done = 0;
  private landed = false;

  constructor(private s: Studio, private camps: readonly [Camp, Camp], private arrives: (own: boolean | null) => void) {
    const a = camps[0].chest(), b = camps[1].chest(), way = b.clone().sub(a).setY(0), gap = Math.max(4, way.length()), side = new Vector3(-way.z, 0, way.x).normalize(), mid = a.clone().lerp(b, 0.5);
    // The own side stands on the left, like the health bar.
    // Two different places, even when both opened the same one.
    const worlds = camps.map((c) => c.world ?? worldOf(c));
    if (worlds[0] === worlds[1]) worlds[1] = (worlds[1]! + 1) % 6;
    this.places = worlds.map((w) => new Place(s.weapons, w!, side));
    this.rays = camps.map((c, i) => (c.world === null ? [shaft(TINTS[i]!), shaft(TINTS[i]!)] : []));
    for (const ray of this.rays.flat()) s.weapons.add(ray);
    s.weapons.add(this.knot);
    const eye = mid.clone().addScaledVector(side, 4.4 + gap * 0.66).setY(1.35);
    s.cam.play(inside({ from: eye, to: eye.clone().addScaledVector(side, -2), look: mid.clone().setY(1.65), fov: 56, fovTo: 44, time: 5.4, hold: true }, s.arena.size));
    s.flash(0.6);
    s.sound.beam("light");
    s.sound.power("rift");
  }

  /** The player pushed. */
  kick(): void {
    this.s.cam.shake(0.05);
    const at = this.border(new Vector3());
    this.s.particles.burst({ at, bit: "star", count: 2, color: [TINTS[0], "#ffffff"], speed: 9, size: 0.36, gravity: 3, life: 0.3 });
  }
  finish(own: boolean | null): void {
    this.goal ??= own === null ? 0.5 : own ? 1 : 0;
  }
  get over(): boolean {
    return this.goal !== null;
  }
  private border = (out: Vector3): Vector3 => out.lerpVectors(this.camps[0].chest(), this.camps[1].chest(), this.at);

  /** `mine` is 0 to 1: how far the own side has come. True when everything is over. */
  update(dt: number, mine: number): boolean {
    const { s, camps } = this, { camera } = s.stage, a = camps[0].chest(), b = camps[1].chest(), way = b.clone().sub(a).setY(0).normalize();
    this.age += dt;
    s.arena.veil = 2;
    if (this.goal === null) this.at += (0.12 + mine * 0.76 + Math.sin(this.age * 9) * 0.008 - this.at) * (1 - Math.exp(-dt * 7));
    else {
      this.done += dt;
      const k = Math.min(1, this.done / THROUGH);
      if (this.goal !== 0.5) this.at += (this.goal - this.at) * k;
      if (k === 1 && !this.landed) {
        this.landed = true;
        const hit = this.goal === 0.5 ? this.border(new Vector3()) : this.goal ? b : a;
        s.particles.explode(hit, this.goal === 0.5 ? 3.6 : 3, this.goal === 0.5 ? P.tooth : TINTS[this.goal ? 0 : 1]);
        s.sound.power("shatter");
        s.sound.boom();
        s.cam.shake(0.8);
        s.impact(0.12, true);
        this.arrives(this.goal === 0.5 ? null : this.goal === 1);
      }
    }
    // The knife runs across the way between the two. Behind the loser it has left the picture.
    const past = this.goal === null || this.goal === 0.5 ? 0 : Math.min(1, this.done / THROUGH) ** 3 * 60, m = this.border(new Vector3()).addScaledVector(way, this.goal ? past : -past), off = m.x * way.x + m.z * way.z, open = Math.min(1, this.age / 0.5);
    this.places[0]!.cut.set(-way.x, 0, -way.z, off);
    this.places[1]!.cut.set(way.x, 0, way.z, -off);
    for (const p of this.places) p.update(dt, camera.position, open);
    const on = Math.min(1, this.age * 6), knot = this.border(new Vector3());
    this.rays.forEach((pair, i) => {
      const from = i ? b : a, end = knot, long = Math.max(0.01, from.distanceTo(end)), lost = this.landed && this.goal !== (i ? 0 : 1);
      pair.forEach((ray, k) => {
        const w = k ? 0.45 : 0.95;
        ray.position.copy(from);
        ray.lookAt(end);
        ray.scale.set(w, w, long);
        ray.visible = !lost;
        ray.material.uniforms.uK!.value = on * (this.landed ? Math.max(0, 1 - (this.done - THROUGH) * 5) : 1);
        ray.material.uniforms.uT!.value = this.age;
        ray.material.uniforms.uLong!.value = long;
      });
    });
    this.knot.position.copy(knot);
    this.knot.scale.setScalar(this.landed ? 0.001 : (0.75 + 0.3 * Math.sin(this.age * 31)) * on + 0.001);
    if (!this.landed) {
      s.cam.shake(0.07);
      if (Math.random() < dt * 90) {
        const high = knot.clone().setY(Math.random() * 3.6);
        s.particles.burst({ at: high, bit: Math.random() < 0.4 ? "bolt" : "star", count: 2, color: [TINTS[Math.random() < 0.5 ? 0 : 1], "#ffffff"], speed: 11, size: 0.36, gravity: 4, life: 0.4 });
      }
    }
    return this.done > THROUGH + AFTER;
  }

  end(): void {
    for (const p of this.places) p.end();
    // All rays share one geometry.
    for (const ray of this.rays.flat()) {
      ray.removeFromParent();
      ray.material.dispose();
    }
    this.knot.removeFromParent();
    this.knot.geometry.dispose();
    this.knot.material.dispose();
    this.s.cam.release();
  }
}
