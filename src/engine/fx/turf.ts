import type { Vector3 } from "three";
import { LAWS, REALM } from "../../../shared/realm";
import type { Sound } from "../audio/sound";
import type { Stage } from "../gfx/stage";
import type { HudStore } from "../state";
import type { World } from "../world/world";
import type { Particles } from "./particles";
import { Domain } from "./realms";

/** Seconds a broken world needs to fall down. */
const GLASS = 1.05;

export interface Ground {
  /** Changes when another domain opens. */
  id: string;
  world: number;
  name: string;
  /** Read instead of what the law says. */
  tells?: string;
  mine: boolean;
  /** Seconds. */
  left: number;
  /** Health its owner has lost inside. */
  hurt: number;
  owner: Vector3;
  facing: Vector3;
}

/** Whose place the ring is right now. Shows the domain that stands, tells its law, and lets it fall in pieces. */
export class Turf {
  private domain: { id: string; view: Domain } | null = null;
  private glass = 0;
  /** A scene was just on, so the world is already there. */
  private came = false;

  constructor(private s: { stage: Stage; arena: World; particles: Particles; hud: HudStore; sound: Sound }) {}

  /** `hidden` while a scene or a struggle shows worlds of its own. */
  update(dt: number, on: Ground | null, hidden: boolean): void {
    const { stage, arena, particles, hud, sound } = this.s;
    if (this.domain && (hidden || on?.id !== this.domain.id)) {
      this.domain.view.end();
      this.domain = null;
      if (!hidden && !on) {
        stage.keepFrame();
        sound.power("shatter");
        this.glass = 0.001;
      }
    }
    if (on && !hidden && !this.domain) {
      this.domain = { id: on.id, view: new Domain(stage.scene, particles, on.world, on.facing, on.mine ? "#2fb4ff" : "#ff3b30", !this.came) };
      this.glass = 0;
      stage.cinema.reset();
    }
    this.came = hidden;
    if (this.glass) {
      this.glass += dt;
      if (hidden || this.glass > GLASS) {
        this.glass = 0;
        if (!hidden) stage.cinema.reset();
      } else stage.cinema.glass = this.glass;
    }
    arena.cover.gone = on !== null;
    if (on && this.domain) {
      arena.veil = 2;
      this.domain.view.update(dt, stage.camera.position, on.owner, on.left);
    }
    const left = on ? Math.ceil(on.left) : 0, old = hud.get().realm, whole = on ? Math.max(0, 1 - on.hurt / REALM.breaks) : 1;
    if (old?.id !== on?.id || old?.left !== left || old?.whole !== whole) hud.set({ realm: on && { id: on.id, name: on.name, law: LAWS[on.world]!.name, tells: on.tells ?? LAWS[on.world]!.tells, mine: on.mine, left, whole } });
  }

  clear(): void {
    this.domain?.view.end();
    this.domain = null;
    if (this.glass) this.s.stage.cinema.reset();
    this.glass = 0;
    this.s.arena.cover.gone = false;
    this.s.hud.set({ realm: null });
  }
}
