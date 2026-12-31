import { limits } from "../limits";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { REAL_MATCH } from "../../shared/requests";
import { tapeDuel } from "./reel";
import { bump } from "./totals";

/** Ends a match. */
export async function over(
  ctx: MutationCtx,
  duel: Doc<"duels">,
  winner: number,
  how: { lastWord?: string; walkover?: boolean },
): Promise<void> {
  await ctx.db.patch("duels", duel._id, { ...how, players: duel.players, state: "over", winner, open: false });
  if (how.walkover) {
    // Round changes reset since, so use the time the strangers first met.
    const key = duel.strangerNetworks?.[1 - winner];
    if (key && duel.pairedAt !== undefined && Date.now() - duel.pairedAt <= 20_000) {
      await limits.limit(ctx, "abandonedNetwork", { key });
    }
    return;
  }
  await tapeDuel(ctx, duel, winner);
  await enroll(ctx, duel);
  await bump(ctx, "knockouts");
}

/** Whoever took a real part in this match may vote for new moves from now on. */
async function enroll(ctx: MutationCtx, duel: Doc<"duels">): Promise<void> {
  const casts = await ctx.db
    .query("casts")
    .withIndex("by_duel", (q) => q.eq("duelId", duel._id))
    .take(200);
  if (!casts[0] || Date.now() - casts[0]._creationTime < REAL_MATCH.ms) return;
  for (const [seat, { key }] of duel.players.entries()) {
    if (duel.bot && seat === 1) continue;
    if (casts.filter((c) => c.seat === seat && c.state === "ready").length < REAL_MATCH.words) continue;
    if (
      !(await ctx.db
        .query("regulars")
        .withIndex("by_player", (q) => q.eq("playerKey", key))
        .first())
    )
      await ctx.db.insert("regulars", { playerKey: key });
  }
}
