import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { BOSSES } from "../shared/bosses";
import { isDecent, safeNickname } from "../shared/decency";
import { cleanShout, findRepeat, ideaKey } from "../shared/idea";
import type { Recipe } from "../shared/recipe";
import { logShot } from "./lib/fightLog";
import { postEvent } from "./lib/feed";
import { tapeRun } from "./lib/reel";
import { fromShelf, mayInvent } from "./lib/shelf";
import { bump } from "./lib/totals";
import { bossValidator, outfitValidator, recipeValidator, sourceValidator } from "./lib/validators";
import { limits } from "./limits";

/** Loads a run and proves the caller owns it. */
export async function ownRun(ctx: MutationCtx, runId: Id<"runs">, me: string): Promise<Doc<"runs">> {
  const run = await ctx.db.get("runs", runId);
  if (!run || run.playerKey !== me) throw new ConvexError("This is not your run.");
  return run;
}

export const start = mutation({
  args: { me: v.string(), nickname: v.string(), mode: v.union(v.literal("trial"), v.literal("full")), outfit: v.optional(outfitValidator) },
  handler: async (ctx, { me, nickname, mode, outfit }) => {
    if (me.length < 20) throw new ConvexError("Bad player key.");
    await limits.limit(ctx, "runPlayer", { key: me, throws: true });
    const room = await ctx.db.query("rooms").withIndex("by_player", (q) => q.eq("playerKey", me)).order("desc").first();
    const runId = await ctx.db.insert("runs", {
      playerKey: me, nickname: safeNickname(nickname), mode, state: "live", bossId: "rustalot", usedKeys: [], damage: 0, ...(outfit ? { outfit } : {}), ...(room ? { roomId: room._id } : {}),
    });
    if (room) await ctx.db.patch("rooms", room._id, { runId, duelId: undefined, phase: "fight", bossId: "rustalot", bossHealth: 1, health: 1, touchedAt: Date.now() });
    await bump(ctx, "runs");
    return runId;
  },
});

type Claim =
  | { status: "ready"; recipe: Recipe; inventor: string; source: "starter" | "armory" }
  | { status: "repeat"; original: string }
  | { status: "refused" }
  | { status: "forge" | "busy"; key: string; shout: string; inventor: string; calledBy?: string };

/**
 * Step one of every shout, in one transaction: is it decent, is it new to this run, does the world already have it?
 * The idea is marked as spent here, so two quick shouts of the same word can never both land.
 */
export const claim = internalMutation({
  args: { runId: v.id("runs"), me: v.string(), shout: v.string(), final: v.boolean(), shoutId: v.optional(v.id("shouts")) },
  handler: async (ctx, args): Promise<Claim> => {
    const run = await ownRun(ctx, args.runId, args.me);
    const shout = cleanShout(args.shout);
    const key = ideaKey(shout);
    if (key.length < 2 || !isDecent(shout)) return { status: "refused" };
    const repeat = findRepeat(key, run.usedKeys);
    if (repeat) {
      await postEvent(ctx, run.roomId, { kind: "repeat", text: shout, by: run.nickname });
      return { status: "repeat", original: repeat };
    }

    const fan = args.shoutId ? await ctx.db.get("shouts", args.shoutId) : null;
    const calledBy = fan && fan.roomId === run.roomId ? fan.nickname : undefined;
    const spent = { ...run, usedKeys: [...run.usedKeys, key].slice(-200) };
    const known = await fromShelf(ctx, key, shout, args.shout);
    await ctx.db.patch("runs", run._id, { usedKeys: spent.usedKeys });
    if (known) {
      await logShot(ctx, spent, { key, recipe: known.recipe, source: known.source, final: args.final, calledBy });
      return { status: "ready", ...known };
    }
    return { status: (await mayInvent(ctx, args.me)) ? "forge" : "busy", key, shout, inventor: calledBy ?? run.nickname, calledBy };
  },
});

/** Step two, once the weapon exists: write it to the fight log. */
export const land = internalMutation({
  args: { runId: v.id("runs"), key: v.string(), recipe: recipeValidator, source: sourceValidator, final: v.boolean(), calledBy: v.optional(v.string()) },
  handler: async (ctx, { runId, ...said }) => {
    const run = await ctx.db.get("runs", runId);
    if (run) await logShot(ctx, run, { ...said, recipe: said.recipe as Recipe });
  },
});

/** The model refused the idea, so it does not count as said. */
export const release = internalMutation({
  args: { runId: v.id("runs"), key: v.string() },
  handler: async (ctx, { runId, key }) => {
    const run = await ctx.db.get("runs", runId);
    if (run) await ctx.db.patch("runs", runId, { usedKeys: run.usedKeys.filter((k) => k !== key) });
  },
});

/** Moves the show along: next boss, a loss, or the end. */
export const advance = mutation({
  args: { runId: v.id("runs"), me: v.string(), to: v.union(bossValidator, v.literal("lost"), v.literal("won"), v.literal("up")) },
  handler: async (ctx, { runId, me, to }) => {
    const run = await ownRun(ctx, runId, me);
    if (to === "lost" || to === "won" || to === "up") {
      await ctx.db.patch("runs", runId, { state: to === "up" ? "live" : to });
      if (to === "lost") await tapeRun(ctx, run, false);
      if (to === "won") await bump(ctx, "shows");
      if (to !== "up") await postEvent(ctx, run.roomId, { kind: to, text: BOSSES[run.bossId].name, by: run.nickname });
      return;
    }
    await ctx.db.patch("runs", runId, { bossId: to, state: "live" });
    await postEvent(ctx, run.roomId, { kind: "boss", text: BOSSES[to].name, by: run.nickname });
  },
});
