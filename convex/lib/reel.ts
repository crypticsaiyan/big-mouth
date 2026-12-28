import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { BOSSES } from "../../shared/bosses";
import { noteOf } from "../../shared/tapes";
import { mayUse } from "./network";
import { hasSupermemory } from "./supermemory";

const MOST = 16;

async function file(ctx: MutationCtx, playerKey: string, id: string, rival: string, won: boolean, attacks: string[]): Promise<void> {
  if (!hasSupermemory() || attacks.length === 0 || !(await mayUse(ctx, "tapes", playerKey))) return;
  await ctx.scheduler.runAfter(0, internal.tapes.keep, { playerKey, id, note: noteOf(rival, won, attacks.slice(0, MOST), id) });
}

/** A fight against a boss is over: what the player hit with goes on tape. */
export async function tapeRun(ctx: MutationCtx, run: Doc<"runs">, won: boolean): Promise<void> {
  const shots = await ctx.db
    .query("shots")
    .withIndex("by_fight", (q) => q.eq("runId", run._id).eq("bossId", run.bossId))
    .take(200);
  await file(
    ctx,
    run.playerKey,
    `${run._id}_${run.bossId}`,
    BOSSES[run.bossId].name,
    won,
    shots.filter((s) => s.damage > 0).map((s) => s.key),
  );
}

/** The bosses watch matches between players as well. */
export async function tapeDuel(ctx: MutationCtx, duel: Doc<"duels">, winner: number): Promise<void> {
  const casts = await ctx.db
    .query("casts")
    .withIndex("by_duel", (q) => q.eq("duelId", duel._id))
    .take(200);
  for (const [seat, player] of duel.players.entries()) {
    if (duel.bot && seat === 1) continue;
    await file(
      ctx,
      player.key,
      duel._id,
      "another player",
      seat === winner,
      casts.filter((c) => c.seat === seat && (c.worth?.amount ?? 0) > 0).map((c) => c.key),
    );
  }
}
