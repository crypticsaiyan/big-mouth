import { limits } from "../limits";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { REAL_MATCH } from "../../shared/requests";
import { byBot } from "./contenders";
import { tapeDuel } from "./reel";
import { bump } from "./totals";

/** Ends a match. */
export async function over(
  ctx: MutationCtx,
  duel: Doc<"duels">,
  winner: number | undefined,
  how: { lastWord?: string; walkover?: boolean },
): Promise<void> {
  if (duel.state === "over") return;
  const { players, keeper, last, halt, idle, usedKeys } = duel;
  await ctx.db.patch("duels", duel._id, {
    ...how, players, state: "over", winner, open: false,
    ...(duel.rumble && { keeper, last, halt, idle, usedKeys }),
  });
  if (how.walkover && winner !== undefined) {
    // Round changes reset since, so use the time the strangers first met.
    const key = duel.strangerNetworks?.[1 - winner];
    if (key && duel.pairedAt !== undefined && Date.now() - duel.pairedAt <= 20_000) {
      await limits.limit(ctx, "abandonedNetwork", { key });
    }
    return;
  }
  const casts = await ctx.db
    .query("casts")
    .withIndex("by_duel", (q) => q.eq("duelId", duel._id))
    .take(200);
  await tapeDuel(ctx, duel, winner, casts);
  await enroll(ctx, duel, casts);
  const kos = duel.rumble ? players.reduce((n, p) => n + (p.level ? 0 : p.kos), 0) : 1;
  if (kos) await bump(ctx, "knockouts", kos);
}

/** Whoever took a real part in this match may vote for new moves from now on. */
async function enroll(ctx: MutationCtx, duel: Doc<"duels">, casts: Doc<"casts">[]): Promise<void> {
  if (!casts[0] || Date.now() - casts[0]._creationTime < REAL_MATCH.ms) return;
  for (const [seat, { key }] of duel.players.entries()) {
    if (byBot(duel, seat)) continue;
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
