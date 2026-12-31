import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { BOSSES } from "../shared/bosses";
import { isDecent, safeNickname } from "../shared/decency";
import { cleanShout, findRepeat, ideaKey } from "../shared/idea";
import type { Recipe } from "../shared/recipe";
import { logShot } from "./lib/fightLog";
import { postEvent } from "./lib/feed";
import { tapeRun } from "./lib/reel";
import { guest, mayUse } from "./lib/network";
import { fromShelf } from "./lib/shelf";
import { bump } from "./lib/totals";
import { bossValidator, outfitValidator, recipeValidator, sourceValidator } from "./lib/validators";
import { limits } from "./limits";

/** Longer than any answer of the AI takes. */
const FORGE_MS = 20_000;

/** Loads a run and proves the caller owns it. */
export async function ownRun(ctx: MutationCtx, runId: Id<"runs">, me: string): Promise<Doc<"runs">> {
  const run = await ctx.db.get("runs", runId);
  if (!run || run.playerKey !== me) throw new ConvexError("This is not your run.");
  return run;
}

export const start = mutation({
  args: { me: v.string(), nickname: v.string(), mode: v.union(v.literal("trial"), v.literal("full")), outfit: v.optional(outfitValidator) },
  handler: async (ctx, { me, nickname, mode, outfit }) => {
    await guest(ctx, me);
    await limits.limit(ctx, "runPlayer", { key: me, throws: true });
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_player", (q) => q.eq("playerKey", me))
      .order("desc")
      .first();
    const runId = await ctx.db.insert("runs", {
      playerKey: me,
      nickname: safeNickname(nickname),
      mode,
      state: "live",
      bossId: "rustalot",
      usedKeys: [],
      damage: 0,
      ...(outfit ? { outfit } : {}),
      ...(room ? { roomId: room._id } : {}),
    });
    await bump(ctx, "games");
    if (room)
      await ctx.db.patch("rooms", room._id, {
        runId,
        duelId: undefined,
        phase: "fight",
        bossId: "rustalot",
        bossHealth: 1,
        health: 1,
        touchedAt: Date.now(),
      });
    return runId;
  },
});

type Claim =
  | { status: "ready"; recipe: Recipe; inventor: string; source: "starter" | "armory" }
  | { status: "repeat"; original: string }
  | { status: "refused" }
  | { status: "forge" | "busy"; refund: Id<"_scheduled_functions">; key: string; shout: string; inventor: string; calledBy?: string };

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
    if (run.state !== "live" || !(await limits.limit(ctx, "shoutPlayer", { key: args.me })).ok) return { status: "refused" };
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
    // The action that asks the AI can die on the way. Then the idea becomes free again by itself.
    const refund = await ctx.scheduler.runAfter(FORGE_MS, internal.runs.release, { runId: run._id, key });
    return {
      status: (await mayUse(ctx, "forge", args.me)) ? "forge" : "busy",
      refund,
      key,
      shout,
      inventor: calledBy ?? run.nickname,
      calledBy,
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
    calledBy: v.optional(v.string()),
  },
  handler: async (ctx, { runId, refund, ...said }) => {
    const run = await ctx.db.get("runs", runId);
    await ctx.scheduler.cancel(refund);
    if (run) await logShot(ctx, run, { ...said, recipe: said.recipe as Recipe });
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

const fell = async (ctx: MutationCtx, run: Doc<"runs">) =>
  (
    await ctx.db
      .query("shots")
      .withIndex("by_fight", (q) => q.eq("runId", run._id).eq("bossId", run.bossId))
      .order("desc")
      .take(200)
  ).some((s) => s.final);

/** Moves the show along: next boss, a loss, or the end. */
export const advance = mutation({
  args: { runId: v.id("runs"), me: v.string(), to: v.union(bossValidator, v.literal("lost"), v.literal("won"), v.literal("up")) },
  handler: async (ctx, { runId, me, to }) => {
    const run = await ownRun(ctx, runId, me);
    // Only getting up brings a finished run back.
    if (run.state !== "live" && to !== "up") return;
    if (to === "lost" || to === "won" || to === "up") {
      // The boss lives in the browser. A win counts once the fight log has seen it fall.
      if (to === "won" && !(await fell(ctx, run))) return;
      await ctx.db.patch("runs", runId, { state: to === "up" ? "live" : to });
      if (to === "lost") await tapeRun(ctx, run, false);
      if (to !== "up") await postEvent(ctx, run.roomId, { kind: to, text: BOSSES[run.bossId].name, by: run.nickname });
      return;
    }
    await ctx.db.patch("runs", runId, { bossId: to, state: "live" });
    await postEvent(ctx, run.roomId, { kind: "boss", text: BOSSES[to].name, by: run.nickname });
  },
});
