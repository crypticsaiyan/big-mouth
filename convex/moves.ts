import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { limits } from "./limits";
import { seated, seatFor } from "./lib/match";

/** The long way round for movement: a few times a second, only when the browsers cannot reach each other directly. */
export const put = mutation({
  args: { duelId: v.id("duels"), me: v.string(), data: v.string() },
  handler: async (ctx, { duelId, me, data }) => {
    const { seat, duel } = await seated(ctx, duelId, me);
    if (duel.players[seat]!.gone || (duel.rumble && duel.state === "waiting") || data.length > (duel.rumble ? 8000 : 2000)) return;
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
  args: { duelId: v.id("duels"), me: v.string(), of: v.optional(v.number()) },
  handler: async (ctx, { duelId, me, of }) => {
    const mine = await seatFor(ctx, duelId, me);
    if (!mine) return null;
    const seat = mine.rumble ? of : 1 - mine.seat;
    if (seat === undefined || seat === mine.seat) return null;
    return (
      (
        await ctx.db
          .query("moves")
          .withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", seat))
          .unique()
      )?.data ?? null
    );
  },
});
