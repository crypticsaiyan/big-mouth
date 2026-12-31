import { RUMBLE } from "../../shared/rumble";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

/**
 * Signs of life have rows of their own. Both browsers watch the match, so a heartbeat written into it would send the whole
 * scoreboard to both of them every time, and get in the way of the hits.
 */
export async function alive(ctx: MutationCtx, duel: Doc<"duels">, seat: number, now: number): Promise<void> {
  const row = await ctx.db
    .query("heartbeats")
    .withIndex("by_duel", (q) => q.eq("duelId", duel._id).eq("seat", seat))
    .unique();
  if (row) await ctx.db.patch("heartbeats", row._id, { at: now });
  else await ctx.db.insert("heartbeats", { duelId: duel._id, seat, at: now });
}

/** When each player was heard from last. The practice bot lives and dies with the browser that plays it. */
export async function seen(ctx: MutationCtx, duel: Doc<"duels">): Promise<number[]> {
  const rows = await ctx.db
    .query("heartbeats")
    .withIndex("by_duel", (q) => q.eq("duelId", duel._id))
    .take(RUMBLE.seats);
  const at = duel.players.map((p, seat) => Math.max(p.seenAt, rows.find((r) => r.seat === seat)?.at ?? 0));
  return duel.bot ? at.map(() => at[0]!) : at;
}
