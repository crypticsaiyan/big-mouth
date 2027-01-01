import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { limits } from "./limits";
import { seated, seatFor } from "./lib/match";

/**
 * Two browsers introduce themselves here, then movement flows directly between them. Convex keeps everything that has
 * to be true: words, health, rounds. When a network forbids the direct line, `moves.ts` carries the movement too.
 */
export const send = mutation({
  args: { duelId: v.id("duels"), me: v.string(), data: v.string(), to: v.optional(v.number()) },
  handler: async (ctx, { duelId, me, data, to }) => {
    const { duel, seat } = await seated(ctx, duelId, me);
    if (duel.rumble) {
      if (duel.state === "waiting" || duel.players[seat]!.gone || to === undefined || to === seat || !duel.players[to] || duel.players[to]!.level) return;
    } else to = undefined;
    if (data.length > 9000) return;
    if (!(await limits.limit(ctx, "signalSeat", { key: `${duelId}:${seat}` })).ok) return;
    const earlier = await ctx.db
      .query("signals")
      .withIndex("by_sender", (q) => q.eq("duelId", duelId).eq("from", seat).eq("to", to))
      .take(60);
    // An answer or a new offer replaces what came before, so nobody reads old letters again and again.
    for (const letter of earlier) await ctx.db.delete("signals", letter._id);
    await ctx.db.insert("signals", { duelId, from: seat, to, data });
  },
});

export const inbox = query({
  args: { duelId: v.id("duels"), me: v.string(), from: v.optional(v.number()) },
  handler: async (ctx, { duelId, me, from }) => {
    const mine = await seatFor(ctx, duelId, me);
    if (!mine) return [];
    const sender = mine.rumble ? from : 1 - mine.seat;
    if (sender === undefined || sender === mine.seat) return [];
    const letters = await ctx.db
      .query("signals")
      .withIndex("by_sender", (q) => q.eq("duelId", duelId).eq("from", sender).eq("to", mine.rumble ? mine.seat : undefined))
      .take(60);
    return letters.map((s) => ({ id: s._id, data: s.data }));
  },
});
