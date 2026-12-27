import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { readTapes, type Tapes } from "../shared/tapes";
import { forgetAll, hasSupermemory, recall, remember, spaceOf } from "./lib/supermemory";
import { tapesValidator } from "./lib/validators";
import { limits } from "./limits";
import { report } from "./reports";

/** How many earlier fights a boss watches. */
const REEL = 10;

/** Files a finished fight in the player's own space at Supermemory: who it was against and the attacks. No name, no voice. */
export const keep = internalAction({
  args: { playerKey: v.string(), id: v.string(), note: v.string() },
  handler: async (ctx, { playerKey, id, note }) => {
    try {
      await remember(await spaceOf(playerKey), id, note);
    } catch (error) {
      await report(ctx, "tapes", error);
    }
  },
});

/** Before the first bell the boss watches how this player fought on earlier visits, and trains for the favorite attacks. */
export const study = action({
  args: { runId: v.id("runs"), me: v.string() },
  handler: async (ctx, { runId, me }): Promise<Tapes | null> => {
    const run = await ctx.runQuery(internal.tapes.known, { runId, me });
    if (!run.mine || run.tapes || !hasSupermemory()) return run.tapes;
    try {
      const tapes = readTapes(await recall(await spaceOf(me), "My attacks in the fights I fought", REEL));
      await ctx.runMutation(internal.tapes.pin, { runId, tapes });
      return tapes;
    } catch (error) {
      await report(ctx, "tapes", error);
      return null;
    }
  },
});

export const known = internalQuery({
  args: { runId: v.id("runs"), me: v.string() },
  handler: async (ctx, { runId, me }) => {
    const run = await ctx.db.get("runs", runId), mine = run?.playerKey === me;
    return { mine, tapes: (mine && run.tapes) || null };
  },
});

/** On the run, so the server counts the damage by the same rules as the browser. */
export const pin = internalMutation({
  args: { runId: v.id("runs"), tapes: tapesValidator },
  handler: async (ctx, { runId, tapes }) => ctx.db.patch("runs", runId, { tapes }),
});

/** The player wants to be a stranger again. */
export const forget = action({
  args: { me: v.string() },
  handler: async (ctx, { me }): Promise<boolean> => {
    if (!hasSupermemory() || !(await limits.limit(ctx, "forgetPlayer", { key: me })).ok) return false;
    await forgetAll(await spaceOf(me));
    return true;
  },
});
