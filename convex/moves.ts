import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { seated } from "./lib/match";

/** The long way round for movement: a few times a second, only when the browsers cannot reach each other directly. */
export const put = mutation({
  args: { duelId: v.id("duels"), me: v.string(), data: v.string() },
  handler: async (ctx, { duelId, me, data }) => {
    const { seat } = await seated(ctx, duelId, me);
    if (data.length > 2000) return;
    const row = await ctx.db.query("moves").withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", seat)).unique();
    if (row) await ctx.db.patch("moves", row._id, { data });
    else await ctx.db.insert("moves", { duelId, seat, data });
  },
});

export const latest = query({
  args: { duelId: v.id("duels"), seat: v.number() },
  handler: async (ctx, { duelId, seat }) => (await ctx.db.query("moves").withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", seat)).unique())?.data ?? null,
});
