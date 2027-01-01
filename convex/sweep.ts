import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { dropDuel, dropRun } from "./lib/drop";

const STALE_MS = 24 * 60 * 60 * 1000;
const BATCH = 200;

const FORGOTTEN_MS = 60 * 60 * 1000;

/** Old matches lose their letters and positions, and nobody waits in public forever. */
export const matches = internalMutation({
  args: {},
  handler: async (ctx) => {
    const before = Date.now() - FORGOTTEN_MS;
    const waiting = await ctx.db
      .query("duels")
      .withIndex("by_open", (q) => q.eq("open", true).lt("_creationTime", before))
      .take(BATCH);
    for (const d of waiting) await ctx.db.patch("duels", d._id, { open: false, state: "over" });
    const letters = await ctx.db
      .query("signals")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", before))
      .take(BATCH);
    const moves = await ctx.db
      .query("moves")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", before))
      .take(BATCH);
    for (const l of letters) await ctx.db.delete("signals", l._id);
    for (const m of moves) await ctx.db.delete("moves", m._id);
    if (
      waiting.length === BATCH ||
      letters.length === BATCH ||
      moves.length === BATCH
    )
      await ctx.scheduler.runAfter(0, internal.sweep.matches, {});
  },
});

/** A finished fight is worthless after a day: what lasts is in the armory, the totals and the tapes. One boss fight and one match per transaction. */
export const fights = internalMutation({
  args: {},
  handler: async (ctx): Promise<void> => {
    const before = Date.now() - STALE_MS;
    const run = await ctx.db
      .query("runs")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", before))
      .first();
    const duel = await ctx.db
      .query("duels")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", before))
      .first();
    const practices = await ctx.db
      .query("practices")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", before))
      .take(BATCH);
    for (const p of practices) await ctx.db.delete("practices", p._id);
    if (run) await dropRun(ctx, run._id);
    if (duel) await dropDuel(ctx, duel._id);
    if (run || duel || practices.length === BATCH) await ctx.scheduler.runAfter(0, internal.sweep.fights, {});
  },
});
