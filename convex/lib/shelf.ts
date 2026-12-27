import { STARTER_BY_KEY } from "../../shared/armoryStarter";
import { boostRecipe } from "../../shared/boosts";
import { moveRecipe } from "../../shared/moves";
import { KIT, type Recipe } from "../../shared/recipe";
import { senseOf } from "../../shared/sense";
import { asAttack } from "../../shared/temper";
import type { MutationCtx } from "../_generated/server";
import { limits } from "../limits";

/**
 * What needs no inventing: a real fighting move, a known boost, a weapon somebody has invented before, or one from the
 * starter set. The armory still holds things from the days when every word was a weapon. Those stay on the shelf.
 * `said` is the shout before cleaning, see sense.ts.
 */
export async function fromShelf(ctx: MutationCtx, key: string, shout: string, said = shout): Promise<{ recipe: Recipe; inventor: string; source: "starter" | "armory" } | null> {
  const sense = senseOf(said);
  if (sense === "nonsense") return null;
  const real = moveRecipe(shout) ?? boostRecipe(shout);
  if (real) return { recipe: real, inventor: "", source: "starter" };
  const known = await ctx.db.query("weapons").withIndex("by_key", (q) => q.eq("key", key)).unique();
  const starter = STARTER_BY_KEY.get(key);
  if (!starter && (!known || (known.kit ?? 1) < KIT)) return null;
  const recipe = (known?.recipe ?? starter) as Recipe;
  // It was a present or a mishap back then. Said as an attack it hurts, otherwise the AI has another look.
  if (sense === "unsure" && (recipe.side === "gift" || recipe.side === "self")) return null;
  return { recipe: asAttack(recipe), inventor: known?.inventor ?? "", source: known ? "armory" : "starter" };
}

/** May this player ask the AI for a new weapon right now? */
export async function mayInvent(ctx: MutationCtx, me: string): Promise<boolean> {
  return (await limits.limit(ctx, "forgePlayer", { key: me })).ok && (await limits.limit(ctx, "forgeWorld")).ok;
}
