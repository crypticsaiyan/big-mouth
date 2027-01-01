import type { BossId } from "../../../shared/bosses";
import type { Outfit } from "../../../shared/outfit";
import type { Body } from "../actors/body";
import type { WarriorSpec } from "../actors/warrior";
import type { Junk } from "../world/junk";
import type { WorldMaker } from "../world/world";
import { look, type LookId } from "./look";

/** Everything a look has to bring. Only the chosen one is downloaded. */
export interface Kit {
  world: WorldMaker;
  junk(): Junk;
  hero(outfit: Outfit): Promise<Body>;
  boss(id: BossId): Promise<Body>;
  /** Changes to a boss that is built differently here. */
  build?: Partial<Record<BossId, Partial<WarriorSpec>>>;
}

const KITS: Record<LookId, () => Promise<{ open(): Promise<Kit> }>> = {
  toon: () => import("./toon/kit"),
  blocks: () => import("./blocks/kit"),
  anime: () => import("./anime/kit"),
  legend: () => import("./legend/kit"),
};
export const loadKit = async (): Promise<Kit> => (await (import.meta.env.DEV ? KITS[look.id]() : import("./blocks/kit"))).open();
