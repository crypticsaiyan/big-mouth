import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { tapeDuel } from "./reel";
import { bump } from "./totals";

/** Ends a match. */
export async function over(ctx: MutationCtx, duel: Doc<"duels">, winner: number, how: { lastWord?: string; walkover?: boolean }): Promise<void> {
  await ctx.db.patch("duels", duel._id, { ...how, players: duel.players, state: "over", winner, open: false });
  if (how.walkover) return;
  await tapeDuel(ctx, duel, winner);
  await bump(ctx, "knockouts");
}
