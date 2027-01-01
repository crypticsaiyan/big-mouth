import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { seatFor } from "./lib/match";

/** Positions of one seat, well above what an honest page sends: so many a second, and so many at once. */
const RATE = 12, MOST = 16;

/**
 * The long way round for movement: a few times a second, only when the browsers cannot reach each other directly. It is by far
 * the most frequent call, so it looks at nothing but the seat and the row it writes, and that row counts for itself.
 */
export const put = mutation({
  args: { duelId: v.id("duels"), me: v.string(), data: v.string() },
  handler: async (ctx, { duelId, me, data }) => {
    const mine = await seatFor(ctx, duelId, me);
    if (!mine || data.length > (mine.rumble ? 8000 : 2000)) return;
    const { seat } = mine, at = Date.now();
    const row = await ctx.db
      .query("moves")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", seat))
      .unique();
    const left = Math.min(MOST, (row?.left ?? MOST) + ((at - (row?.at ?? at)) * RATE) / 1000) - 1;
    if (left < 0) return;
    if (row) await ctx.db.patch("moves", row._id, { data, at, left });
    else await ctx.db.insert("moves", { duelId, seat, data, at, left });
  },
});

/** Where somebody is. Without `me` everybody who listens to them shares one answer, see `watch` in duels.ts. */
export const latest = query({
  args: { duelId: v.id("duels"), me: v.optional(v.string()), of: v.optional(v.number()) },
  handler: async (ctx, { duelId, me, of }) => {
    let seat = of;
    if (me !== undefined) {
      const mine = await seatFor(ctx, duelId, me);
      if (!mine || (mine.rumble && of === mine.seat)) return null;
      if (!mine.rumble) seat = 1 - mine.seat;
    }
    if (seat === undefined) return null;
    const row = await ctx.db
      .query("moves")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", seat))
      .unique();
    return row?.data ?? null;
  },
});
