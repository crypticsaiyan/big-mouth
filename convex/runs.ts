import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { isDecent, safeNickname } from "../shared/decency";
import { cleanShout, findRepeat, ideaKey } from "../shared/idea";
import type { Recipe } from "../shared/recipe";
import { senseOf } from "../shared/sense";
import { asAttack } from "../shared/temper";
import { wordWeapon } from "../shared/wordWeapon";
import { latest } from "./hotWords";
import { addShot, saveLog } from "./lib/fightLog";
import { tapeRun } from "./lib/reel";
import { guest, mayUse } from "./lib/network";
import { fromShelf } from "./lib/shelf";
import { bump } from "./lib/totals";
import { bossValidator, outfitValidator, recipeValidator, sourceValidator } from "./lib/validators";
import { limits } from "./limits";

/** Nobody says more in one fight. */
const MOST_WORDS = 80;
/** Longer than any answer of the AI takes. */
const FORGE_MS = 20_000;

/** Loads a run and proves the caller owns it. */
export async function ownRun(ctx: MutationCtx, runId: Id<"runs">, me: string): Promise<Doc<"runs">> {
  const run = await ctx.db.get("runs", runId);
  if (!run || run.playerKey !== me) throw new ConvexError("This is not your run.");
  return run;
}

export const start = mutation({
  args: { me: v.string(), nickname: v.string(), boss: bossValidator, outfit: v.optional(outfitValidator) },
  handler: async (ctx, { me, nickname, boss, outfit }) => {
    await guest(ctx, me);
    await limits.limit(ctx, "runPlayer", { key: me, throws: true });
    const runId = await ctx.db.insert("runs", {
      playerKey: me,
      nickname: safeNickname(nickname),
      state: "live",
      bossId: boss,
      usedKeys: [],
      hot: (await latest(ctx)).map((h) => h.word),
      damage: 0,
      ...(outfit ? { outfit } : {}),
    });
    await bump(ctx, "games");
    return runId;
  },
});

type Claim =
  | { status: "ready"; recipe: Recipe; inventor: string; source: "starter" | "armory" }
  | { status: "repeat"; original: string }
  | { status: "refused" }
  | { status: "forge" | "busy"; refund: Id<"_scheduled_functions">; key: string; shout: string; inventor: string };

/**
 * Step one of every shout, in one transaction: is it decent, is it new to this run, does the world already have it?
 * The idea is marked as spent here, so two quick shouts of the same word can never both land.
 */
export const claim = internalMutation({
  args: { runId: v.id("runs"), me: v.string(), shout: v.string(), final: v.boolean() },
  handler: async (ctx, args): Promise<Claim> => {
    const run = await ownRun(ctx, args.runId, args.me);
    const shout = cleanShout(args.shout);
    const key = ideaKey(shout);
    if (run.state !== "live" || !(await limits.limit(ctx, "shoutPlayer", { key: args.me })).ok) return { status: "refused" };
    if (key.length < 2 || !isDecent(shout)) return { status: "refused" };
    const repeat = findRepeat(key, run.usedKeys);
    if (repeat) return { status: "repeat", original: repeat };

    const spent = { ...run, usedKeys: [...run.usedKeys, key].slice(-200) };
    const known = await fromShelf(ctx, key, shout, args.shout);
    if (known) {
      await saveLog(ctx, run, addShot(spent, { key, recipe: known.recipe, final: args.final }));
      return { status: "ready", ...known };
    }
    await ctx.db.patch("runs", run._id, { usedKeys: spent.usedKeys });
    // The action that asks the AI can die on the way. Then the idea becomes free again by itself.
    const refund = await ctx.scheduler.runAfter(FORGE_MS, internal.runs.release, { runId: run._id, key });
    return {
      status: (await mayUse(ctx, "forge", args.me)) ? "forge" : "busy",
      refund,
      key,
      shout,
      inventor: run.nickname,
    };
  },
});

/** Step two, once the weapon exists: write it to the fight log. */
export const land = internalMutation({
  args: {
    runId: v.id("runs"),
    refund: v.id("_scheduled_functions"),
    key: v.string(),
    recipe: recipeValidator,
    source: sourceValidator,
    final: v.boolean(),
  },
  handler: async (ctx, { runId, refund, key, recipe, final }) => {
    const run = await ctx.db.get("runs", runId);
    await ctx.scheduler.cancel(refund);
    if (run) await saveLog(ctx, run, addShot(run, { key, final, recipe: recipe as Recipe }));
  },
});

/** The model refused the idea or never answered, so it does not count as said. */
export const release = internalMutation({
  args: { runId: v.id("runs"), refund: v.optional(v.id("_scheduled_functions")), key: v.string() },
  handler: async (ctx, { runId, refund, key }) => {
    if (refund) await ctx.scheduler.cancel(refund);
    const run = await ctx.db.get("runs", runId);
    if (run) await ctx.db.patch("runs", runId, { usedKeys: run.usedKeys.filter((k) => k !== key) });
  },
});

/**
 * What was said in a fight, all at once: after the last word, or when it is over. The fight itself runs in the browser and
 * needs no answer. The server looks every word up again and counts by its own rules.
 */
export const report = mutation({
  args: { runId: v.id("runs"), me: v.string(), words: v.array(v.object({ said: v.string(), final: v.boolean() })), to: v.optional(v.union(v.literal("lost"), v.literal("won"))) },
  handler: async (ctx, { runId, me, words, to }) => {
    const before = await ownRun(ctx, runId, me);
    if (before.state !== "live") return;
    let run = before;
    for (const { said, final } of words.slice(-MOST_WORDS)) {
      const shout = cleanShout(said),
        key = ideaKey(shout);
      if (key.length < 2 || !isDecent(shout) || senseOf(said) === "nonsense" || findRepeat(key, run.usedKeys)) continue;
      const recipe = (await fromShelf(ctx, key, shout, said))?.recipe ?? asAttack(wordWeapon(shout));
      run = addShot({ ...run, usedKeys: [...run.usedKeys, key].slice(-200) }, { key, recipe, final });
    }
    if (run !== before) await saveLog(ctx, before, run);
    if (to) await close(ctx, run, to);
  },
});

async function close(ctx: MutationCtx, run: Doc<"runs">, to: "lost" | "won"): Promise<void> {
  // The boss lives in the browser. A win counts once the fight log has seen it fall.
  if (to === "won" && !run.fell) return;
  await ctx.db.patch("runs", run._id, { state: to });
  if (to === "lost") await tapeRun(ctx, run, false);
}

/** How the fight ended. */
export const advance = mutation({
  args: { runId: v.id("runs"), me: v.string(), to: v.union(v.literal("lost"), v.literal("won")) },
  handler: async (ctx, { runId, me, to }) => {
    const run = await ownRun(ctx, runId, me);
    if (run.state === "live") await close(ctx, run, to);
  },
});
