import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { BOSSES } from "../../shared/bosses";
import { noteOf } from "../../shared/tapes";
import { byBot } from "./contenders";
import { mayUse } from "./network";
import { hasSupermemory } from "./supermemory";

const MOST = 16;

export async function file(ctx: MutationCtx, playerKey: string, id: string, rival: string, won: boolean, attacks: string[]): Promise<void> {
  if (!hasSupermemory() || attacks.length === 0 || !(await mayUse(ctx, "tapes", playerKey))) return;
  await ctx.scheduler.runAfter(0, internal.tapes.keep, { playerKey, id, note: noteOf(rival, won, attacks.slice(0, MOST), id) });
}

/** A fight against a boss is over: what the player hit with goes on tape. */
export const tapeRun = (ctx: MutationCtx, run: Doc<"runs">, won: boolean): Promise<void> =>
  file(ctx, run.playerKey, `${run._id}_${run.bossId}`, BOSSES[run.bossId].name, won, (run.log ?? []).filter((s) => s.damage > 0).map((s) => s.key));

/** The bosses watch matches between players as well. */
export async function tapeDuel(ctx: MutationCtx, duel: Doc<"duels">, winner: number | undefined, said: Doc<"diaries">["words"][]): Promise<void> {
  for (const [seat, player] of duel.players.entries()) {
    if (byBot(duel, seat)) continue;
    await file(ctx, player.key, duel._id, "another player", seat === winner, said[seat]!.filter((w) => w.hurts).map((w) => w.key));
  }
}
