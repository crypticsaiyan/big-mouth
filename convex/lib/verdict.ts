import { limits } from "../limits";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { REAL_MATCH } from "../../shared/requests";
import { byBot } from "./contenders";
import { diaries } from "./diary";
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
  const said = await diaries(ctx, duel);
  await tapeDuel(ctx, duel, winner, said);
  await enroll(ctx, duel, said);
  const kos = duel.rumble ? players.reduce((n, p) => n + (p.level ? 0 : p.kos), 0) : 1;
  if (kos) await bump(ctx, "knockouts", kos);
}

/** Whoever took a real part in this match may vote for new moves from now on. */
async function enroll(ctx: MutationCtx, duel: Doc<"duels">, said: Doc<"diaries">["words"][]): Promise<void> {
  if (Date.now() - Math.min(...said.flatMap((words) => words[0]?.at ?? Infinity)) < REAL_MATCH.ms || said.every((words) => !words.length)) return;
  for (const [seat, { key }] of duel.players.entries()) {
    if (byBot(duel, seat)) continue;
    if (said[seat]!.length < REAL_MATCH.words) continue;
    if (
      !(await ctx.db
        .query("regulars")
        .withIndex("by_player", (q) => q.eq("playerKey", key))
        .first())
    )
      await ctx.db.insert("regulars", { playerKey: key });
  }
}
