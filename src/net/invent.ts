import { api } from "../../convex/_generated/api";
import type { ForgeAnswer, NoAnswer } from "../engine/game";
import { convex, me } from "./backend";

/** A word that is no known move. Somebody in the world may have invented it, and that answer costs next to nothing. Otherwise the AI does now. */
export async function invent(said: string, nickname: string): Promise<ForgeAnswer | NoAnswer> {
  const known = await convex.query(api.forge.known, { said });
  return known ? { ...known, worldFirst: false } : convex.action(api.forge.imagine, { me, said, nickname });
}
