import { loadRelics } from "../../weapons/relics";
import type { Kit } from "../kit";
import { paintedBoss, paintedHero } from "../painted";
import { findRuins } from "./arena";
import { RuinJunk } from "./junk";

export async function open(): Promise<Kit> {
  void loadRelics();
  return { world: await findRuins(), junk: () => new RuinJunk(), hero: paintedHero, boss: paintedBoss };
}
