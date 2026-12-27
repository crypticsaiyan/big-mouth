import { v } from "convex/values";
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
  args: { key: v.string(), recipe: recipeValidator, inventor: v.string(), forgeMs: v.number(), model: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("weapons").withIndex("by_key", (q) => q.eq("key", args.key)).unique();
    if (existing && (existing.kit ?? 1) < KIT) {
      // Same inventor, better weapon.
      await ctx.db.patch("weapons", existing._id, { recipe: args.recipe, forgeMs: args.forgeMs, model: args.model, kit: KIT });
      return { recipe: args.recipe, inventor: existing.inventor, worldFirst: false };
    }
    if (existing) return { recipe: existing.recipe, inventor: existing.inventor, worldFirst: false };
    await ctx.db.insert("weapons", { ...args, uses: 0, kit: KIT });
    await bump(ctx, "weapons");
    return { recipe: args.recipe, inventor: args.inventor, worldFirst: true };
  },
});

/** For the title screen: how big the armory is, what was just invented, what everyone keeps saying. */
export const showcase = query({
  args: {},
  handler: async (ctx) => {
    const tidy = (w: { recipe: { name: string; line: string }; inventor: string; uses: number }) => ({ name: w.recipe.name, line: w.recipe.line, inventor: w.inventor, uses: w.uses });
    // Old entries that are no attack stay stored, but nobody has to see them. So look at a few more than are shown.
    const real = (w: { inventor: string; recipe: { name: string; side?: string } }) => w.inventor !== NEWSROOM && senseOf(w.recipe.name) !== "nonsense" && w.recipe.side !== "gift" && w.recipe.side !== "self";
    const newest = (await ctx.db.query("weapons").order("desc").take(80)).filter(real).slice(0, 12);
    const favorites = (await ctx.db.query("weapons").withIndex("by_uses").order("desc").take(60)).filter(real).slice(0, 6);
    return { count: await total(ctx, "weapons"), knockouts: await total(ctx, "knockouts"), newest: newest.map(tidy), favorites: favorites.map(tidy) };
  },
});
