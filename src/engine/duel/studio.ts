import type { Group } from "three";
import type { Cast } from "../actors/cast";
import type { Sound } from "../audio/sound";
import type { CameraMan } from "../camera";
import type { Marks } from "../fx/marks";
import type { Particles } from "../fx/particles";
import type { Popups } from "../fx/popups";
import type { Stage } from "../gfx/stage";
import type { HudStore } from "../state";
import type { World } from "../world/world";

/** What the game lends to a match: the place, the tools, and the tricks of the picture. */
export interface Studio {
  stage: Stage;
  arena: World;
  cam: CameraMan;
  cast: Cast;
  hud: HudStore;
  sound: Sound;
  particles: Particles;
  popups: Popups;
  marks: Marks;
  weapons: Group;
  impact(seconds: number, flip?: boolean): void;
  flash(amount: number): void;
  rays(amount: number): void;
  /** Holds the picture for a moment, so a hit is felt. */
  freeze(seconds: number): void;
  slowDown(rate: number, seconds: number): void;
  /** Gives breath back, 0 to 1. */
  breathe(amount: number): void;
  /** Red edges when the player is hurt. */
  pain(amount: number): void;
  banner(top: string, text: string, tone?: string, sub?: string, quiet?: boolean): void;
}
