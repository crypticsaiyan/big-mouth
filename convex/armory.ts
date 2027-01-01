import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, query } from "./_generated/server";
import { recipeValidator } from "./lib/validators";
import { NEWSROOM } from "../shared/hotWords";
import { KIT } from "../shared/recipe";
import { senseOf } from "../shared/sense";
import { bump, total } from "./lib/totals";

/**
 * Puts a new idea in the world armory. Two players can forge the same word at the same moment: Convex runs these as
 * serialized transactions, so exactly one of them becomes the inventor and the other gets the inventor's weapon.
 */
export const invent = internalMutation({
  args: { needsJudgment: v.optional(v.boolean()), key: v.string(), recipe: recipeValidator, inventor: v.string(), forgeMs: v.number(), model: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("weapons")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .unique();
    if (existing?.needsJudgment && args.needsJudgment === false) {
      await ctx.db.patch("weapons", existing._id, { needsJudgment: undefined });
    }
    if (existing && (existing.kit ?? 1) < KIT) {
      // Same inventor, better weapon.
      await ctx.db.patch("weapons", existing._id, { recipe: args.recipe, forgeMs: args.forgeMs, model: args.model, kit: KIT });
      return { recipe: args.recipe, inventor: existing.inventor, worldFirst: false };
    }
    if (existing) return { recipe: existing.recipe, inventor: existing.inventor, worldFirst: false };
    await ctx.db.insert("weapons", { ...args, needsJudgment: args.needsJudgment || undefined, kit: KIT });
    await bump(ctx, "weapons");
    return { recipe: args.recipe, inventor: args.inventor, worldFirst: true };
  },
});

/** For the title screen: how much there is, and the newest invention. */
export const showcase = query({
  args: {},
  handler: async (ctx) => {
    // Only a name that is an attack without any doubt. The rest stays stored, but nobody has to see it.
    const real = (w: Doc<"weapons">) =>
      w.inventor !== NEWSROOM && senseOf(w.recipe.name) === "valid" && w.recipe.side !== "gift" && w.recipe.side !== "self";
    let latest: Doc<"weapons"> | null = null, looked = 0;
    for await (const w of ctx.db.query("weapons").order("desc")) {
      if (real(w)) latest = w;
      if (latest || ++looked === 30) break;
    }
    return {
      count: await total(ctx, "weapons"),
      // Until 28 December 2026 boss fights and matches had a total each.
      games: (await total(ctx, "games")) + (await total(ctx, "runs")) + (await total(ctx, "duels")),
      knockouts: await total(ctx, "knockouts"),
      latest: latest ? { name: latest.recipe.name, inventor: latest.inventor } : null,
    };
  },
});
