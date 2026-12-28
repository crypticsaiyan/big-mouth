import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action } from "./_generated/server";
import { isDecent } from "../shared/decency";
import type { Recipe } from "../shared/recipe";
import { senseOf } from "../shared/sense";
import { design } from "./lib/design";

export type Answer =
  | {
      status: "ready";
      recipe: Recipe;
      inventor: string;
      worldFirst: boolean;
      source: "starter" | "armory" | "forged" | "word";
      aiMs: number;
    }
  | { status: "repeat"; original: string }
  /** No attack at all, or something nobody should say. */
  | { status: "nonsense" | "refused" };

/** One shout in the boss show in, one weapon out. A known idea is a single database transaction, a new one goes to the AI. */
export const say = action({
  args: { runId: v.id("runs"), me: v.string(), shout: v.string(), final: v.boolean(), shoutId: v.optional(v.id("shouts")) },
  handler: async (ctx, args): Promise<Answer> => {
    if (isDecent(args.shout) && senseOf(args.shout) === "nonsense") return { status: "nonsense" };
    const claim = await ctx.runMutation(internal.runs.claim, args);
    if (claim.status === "ready") return { ...claim, worldFirst: false, aiMs: 0 };
    if (claim.status === "repeat" || claim.status === "refused") return claim;
    const { key, calledBy, refund } = claim;
    const made = await design(ctx, { ...claim, said: args.shout }, claim.status === "forge");
    if (typeof made === "string") {
      await ctx.runMutation(internal.runs.release, { runId: args.runId, refund, key });
      return { status: made };
    }
    await ctx.runMutation(internal.runs.land, {
      runId: args.runId,
      refund,
      key,
      recipe: made.recipe,
      source: made.source,
      final: args.final,
      calledBy,
    });
    return { status: "ready", ...made };
  },
});
