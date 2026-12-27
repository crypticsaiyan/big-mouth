import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { limits } from "../limits";
import { openInterview } from "./pressRoom";
import { tapeDuel } from "./reel";
import { bump } from "./totals";

/** Ends a match. If the winner landed anything at all, the loser has to explain it to the reporters. */
export async function over(ctx: MutationCtx, duel: Doc<"duels">, winner: number, how: { lastWord?: string; walkover?: boolean }): Promise<void> {
  await ctx.db.patch("duels", duel._id, { ...how, players: duel.players, state: "over", winner, open: false });
  if (how.walkover) return;
  await tapeDuel(ctx, duel, winner);
  await bump(ctx, "knockouts");
  const loser = duel.players[1 - winner]!, champion = duel.players[winner]!;
  const payer = duel.players[0]!.key;
  if (!(await limits.limit(ctx, "interviewPlayer", { key: payer })).ok || !(await limits.limit(ctx, "interviewWorld")).ok) return;
  const interviewId = await openInterview(ctx, { duelId: duel._id, nickname: champion.nickname, loser: { nickname: loser.nickname, outfit: loser.outfit } });
  await ctx.db.patch("duels", duel._id, { interviewId });
}
