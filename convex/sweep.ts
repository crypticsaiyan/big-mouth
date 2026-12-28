import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { dropDuel, dropRun } from "./lib/drop";

const STALE_MS = 24 * 60 * 60 * 1000;
const BATCH = 200;

/** Deletes rooms untouched for a day with their feed, in small batches so no transaction gets too big. */
export const rooms = internalMutation({
  args: {},
  handler: async (ctx) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_touched", (q) => q.lt("touchedAt", Date.now() - STALE_MS))
      .first();
    if (!room) return;
    const events = await ctx.db
      .query("events")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .take(BATCH);
    const shouts = await ctx.db
      .query("shouts")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .take(BATCH);
    for (const e of events) await ctx.db.delete("events", e._id);
    for (const s of shouts) await ctx.db.delete("shouts", s._id);
    if (events.length < BATCH && shouts.length < BATCH) await ctx.db.delete("rooms", room._id);
    await ctx.scheduler.runAfter(0, internal.sweep.rooms, {});
  },
});

const FORGOTTEN_MS = 60 * 60 * 1000;

/** Old feeds go, old matches lose their letters and positions, and nobody waits in public forever. */
export const matches = internalMutation({
  args: {},
  handler: async (ctx) => {
    const before = Date.now() - FORGOTTEN_MS;
    // The show may go on for days in the same room, its feed does not.
    const events = await ctx.db
      .query("events")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", Date.now() - STALE_MS))
      .take(BATCH);
    const shouts = await ctx.db
      .query("shouts")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", Date.now() - STALE_MS))
      .take(BATCH);
    for (const e of events) await ctx.db.delete("events", e._id);
    for (const s of shouts) await ctx.db.delete("shouts", s._id);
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
      [events, shouts].some((rows) => rows.length === BATCH) ||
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
    if (run) await dropRun(ctx, run._id);
    if (duel) await dropDuel(ctx, duel._id);
    if (run || duel) await ctx.scheduler.runAfter(0, internal.sweep.fights, {});
  },
});
