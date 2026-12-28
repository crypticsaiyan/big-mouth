import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { seated, seatFor } from "./lib/match";

/**
 * Two browsers introduce themselves here, then movement flows directly between them. Convex keeps everything that has
 * to be true: words, health, rounds. When a network forbids the direct line, `moves.ts` carries the movement too.
 */
export const send = mutation({
  args: { duelId: v.id("duels"), me: v.string(), data: v.string() },
  handler: async (ctx, { duelId, me, data }) => {
    const { seat } = await seated(ctx, duelId, me);
    if (data.length > 9000) return;
    const earlier = await ctx.db
      .query("signals")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId))
      .take(60);
    if (earlier.length < 60) await ctx.db.insert("signals", { duelId, from: seat, data });
  },
});

export const inbox = query({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    const seat = await seatFor(ctx, duelId, me);
    if (seat < 0) return [];
    const letters = await ctx.db
      .query("signals")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId))
      .take(60);
    return letters.filter((s) => s.from !== seat).map((s) => ({ id: s._id, data: s.data }));
  },
});
