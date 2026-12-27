import type { Group, Vector3 } from "three";
import type { BossId } from "../../../shared/bosses";
import type { Matter } from "../gfx/matter";
import type { Legs } from "./legs";
import type { Clip, Rig } from "./rig";

/** What the fight needs from any boss body. */
export interface BossActor {
  id: BossId;
  root: Group;
  rig: Rig;
  skin: Matter[];
  /** World height of the chest, where projectiles aim. */
  aim: number;
  height: number;
  /** 0 to 1 */
  talk: number;
  /** Feet and steps. */
  legs: Legs;
  /** What the eyes follow, in the world. */
  look: Vector3 | null;
  clips: Record<"slam" | "sweep" | "toss" | "stomp" | "charge" | "leap" | "hurt" | "bigHurt" | "taunt" | "dizzy" | "fall" | "enter" | "sit" | "catch", Clip>;
  /** 0 fresh, 1 battered, 2 nearly done: parts fall off. */
  damage(stage: 0 | 1 | 2): void;
  /** Hide or show whatever they hold. The Champion only has fists. */
  arm?(armed: boolean): void;
  /** World position something is thrown from. */
  hand(out: Vector3): Vector3;
  update(dt: number, t: number): void;
}
