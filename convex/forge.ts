import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation, query } from "./_generated/server";
import { isDecent, safeNickname } from "../shared/decency";
import { cleanShout, ideaKey } from "../shared/idea";
import type { Recipe } from "../shared/recipe";
import { senseOf } from "../shared/sense";
import { design, type Design } from "./lib/design";
import { mayUse } from "./lib/network";
import { fromShelf } from "./lib/shelf";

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
  args: { runId: v.id("runs"), me: v.string(), shout: v.string(), final: v.boolean() },
  handler: async (ctx, args): Promise<Answer> => {
    if (isDecent(args.shout) && senseOf(args.shout) === "nonsense") return { status: "nonsense" };
    const claim = await ctx.runMutation(internal.runs.claim, args);
    if (claim.status === "ready") return { ...claim, worldFirst: false, aiMs: 0 };
    if (claim.status === "repeat" || claim.status === "refused") return claim;
    const { key, refund } = claim;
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
    });
    return { status: "ready", ...made };
  },
});

const wordOf = (said: string) => {
  const shout = cleanShout(said), key = ideaKey(shout);
  return key.length > 1 && said.length <= 200 && isDecent(shout) ? { key, shout } : null;
};

/** A weapon that the world has already, for matches that run in the browser. Everybody who asks for the same word shares one cached answer. */
export const known = query({
  args: { said: v.string() },
  handler: async (ctx, { said }) => {
    const word = wordOf(said);
    return word && fromShelf(ctx, word.key, word.shout, said);
  },
});

export const admit = internalMutation({
  args: { me: v.string() },
  handler: async (ctx, { me }): Promise<boolean> => {
    if (me.length < 20 || me.length > 100) throw new ConvexError("Bad player key.");
    return mayUse(ctx, "forge", me);
  },
});

/** A new idea from a match that runs in the browser. */
export const imagine = action({
  args: { me: v.string(), said: v.string(), nickname: v.string() },
  handler: async (ctx, { me, said, nickname }): Promise<Design | "refused" | "nonsense"> => {
    const word = wordOf(said);
    if (!word) return "refused";
    return design(ctx, { ...word, said, inventor: safeNickname(nickname) }, await ctx.runMutation(internal.forge.admit, { me }));
  },
});
