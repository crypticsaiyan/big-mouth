import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { limits } from "./limits";
import { seated, seatFor } from "./lib/match";

/** The long way round for movement: a few times a second, only when the browsers cannot reach each other directly. */
export const put = mutation({
  args: { duelId: v.id("duels"), me: v.string(), data: v.string() },
  handler: async (ctx, { duelId, me, data }) => {
    const { seat } = await seated(ctx, duelId, me);
    if (data.length > 2000) return;
    if (!(await limits.limit(ctx, "moveSeat", { key: `${duelId}:${seat}` })).ok) return;
    const row = await ctx.db
      .query("moves")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", seat))
      .unique();
    if (row) await ctx.db.patch("moves", row._id, { data });
    else await ctx.db.insert("moves", { duelId, seat, data });
  },
});

/** Where the rival is. Only for the two who play. */
export const latest = query({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    const mine = await seatFor(ctx, duelId, me);
    if (mine < 0) return null;
    return (
      (
        await ctx.db
          .query("moves")
          .withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", 1 - mine))
          .unique()
      )?.data ?? null
    );
  },
});
