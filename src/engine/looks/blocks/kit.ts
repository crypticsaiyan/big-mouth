import type { BossId } from "../../../../shared/bosses";
import type { Body } from "../../actors/body";
import { PressDesk } from "../../world/pressDesk";
import type { Kit } from "../kit";
import { figure } from "./figure/figure";
import { BrickTown } from "./town";

/** Each boss is downloaded when it walks in. */
const BOSSES: Record<BossId, () => Promise<{ boss(): Body | Promise<Body> }>> = { rustalot: () => import("./bosses/rustalot"), soup: () => import("./bosses/soup"), champion: () => import("./bosses/champion") };

/** The town and the fighters build themselves. Only a sculpted boss is a file. */
export async function open(): Promise<Kit> {
  return { world: (scene) => new BrickTown(scene), desk: () => new PressDesk(), hero: async (o) => figure(o), boss: async (id) => (await BOSSES[id]()).boss() };
}
