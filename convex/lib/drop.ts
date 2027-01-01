import { RUMBLE } from "../../shared/rumble";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

/** Rows per transaction, far below the limits of Convex. */
const BATCH = 200;

/** Deletes a boss fight with its log. False when there was more than fits in one transaction, so call it again. */
export async function dropRun(ctx: MutationCtx, runId: Id<"runs">): Promise<boolean> {
  const shots = await ctx.db
    .query("shots")
    .withIndex("by_run", (q) => q.eq("runId", runId))
    .take(BATCH);
  for (const s of shots) await ctx.db.delete("shots", s._id);
  if (shots.length === BATCH) return false;
  await ctx.db.delete("runs", runId);
  return true;
}

/** The same for a match, its words, diaries, seats, heartbeats and sightings. */
export async function dropDuel(ctx: MutationCtx, duelId: Id<"duels">): Promise<boolean> {
  const casts = await ctx.db
    .query("casts")
    .withIndex("by_duel", (q) => q.eq("duelId", duelId))
    .take(BATCH);
  for (const c of casts) await ctx.db.delete("casts", c._id);
  if (casts.length === BATCH) return false;
  for (const s of await ctx.db
    .query("seats")
    .withIndex("by_player", (q) => q.eq("duelId", duelId))
    .take(RUMBLE.seats))
    await ctx.db.delete("seats", s._id);
  for (const d of await ctx.db
    .query("diaries")
    .withIndex("by_duel", (q) => q.eq("duelId", duelId))
    .take(RUMBLE.seats))
    await ctx.db.delete("diaries", d._id);
  for (const h of await ctx.db
    .query("heartbeats")
    .withIndex("by_duel", (q) => q.eq("duelId", duelId))
    .take(RUMBLE.seats))
    await ctx.db.delete("heartbeats", h._id);
  for (const s of await ctx.db
    .query("sightings")
    .withIndex("by_duel", (q) => q.eq("duelId", duelId))
    .take(RUMBLE.seats * (RUMBLE.seats - 1)))
    await ctx.db.delete("sightings", s._id);
  await ctx.db.delete("duels", duelId);
  return true;
}
