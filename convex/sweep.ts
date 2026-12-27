import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

const STALE_MS = 24 * 60 * 60 * 1000;
const BATCH = 200;

/** Deletes rooms untouched for a day with their feed, in small batches so no transaction gets too big. */
export const rooms = internalMutation({
  args: {},
  handler: async (ctx) => {
    const room = await ctx.db.query("rooms").withIndex("by_touched", (q) => q.lt("touchedAt", Date.now() - STALE_MS)).first();
    if (!room) return;
    const events = await ctx.db.query("events").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(BATCH);
    const shouts = await ctx.db.query("shouts").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(BATCH);
    for (const e of events) await ctx.db.delete("events", e._id);
    for (const s of shouts) await ctx.db.delete("shouts", s._id);
    if (events.length < BATCH && shouts.length < BATCH) await ctx.db.delete("rooms", room._id);
    await ctx.scheduler.runAfter(0, internal.sweep.rooms, {});
  },
});

const FORGOTTEN_MS = 60 * 60 * 1000;

/** Old matches lose their letters and positions, and nobody waits in public forever. Words and results stay: interviews quote them. */
export const matches = internalMutation({
  args: {},
  handler: async (ctx) => {
    const before = Date.now() - FORGOTTEN_MS;
    const waiting = await ctx.db.query("duels").withIndex("by_open", (q) => q.eq("open", true).lt("_creationTime", before)).take(BATCH);
    for (const d of waiting) await ctx.db.patch("duels", d._id, { open: false, state: "over" });
    const letters = await ctx.db.query("signals").withIndex("by_creation_time", (q) => q.lt("_creationTime", before)).take(BATCH);
    const moves = await ctx.db.query("moves").withIndex("by_creation_time", (q) => q.lt("_creationTime", before)).take(BATCH);
    for (const l of letters) await ctx.db.delete("signals", l._id);
    for (const m of moves) await ctx.db.delete("moves", m._id);
    if (waiting.length === BATCH || letters.length === BATCH || moves.length === BATCH) await ctx.scheduler.runAfter(0, internal.sweep.matches, {});
  },
});
