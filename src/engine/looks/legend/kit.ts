import { loadRelics } from "../../weapons/relics";
import type { Kit } from "../kit";
import { paintedBoss, paintedHero } from "../painted";
import { findRuins } from "./arena";
import { ScribeDesk } from "./desk";

export async function open(): Promise<Kit> {
  void loadRelics();
  return { world: await findRuins(), desk: () => new ScribeDesk(), hero: paintedHero, boss: paintedBoss };
}
