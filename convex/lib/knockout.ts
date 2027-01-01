import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { FULL, LAST_WORD_MS } from "../../shared/duel";
import { STOP_MS } from "../../shared/halt";
import { RUMBLE } from "../../shared/rumble";
import { limits } from "../limits";
import { over } from "./verdict";

type Match = Doc<"duels">;

/** A late burn still counts, but a knockout never brings the attacker back to life. */
export async function knockout(ctx: MutationCtx, duel: Match, seats: number[], gone = false): Promise<Match | null> {
  const now = Date.now(), players = duel.players.map((p) => ({ ...p }));
  let { last, halt, idle, usedKeys } = duel;
  let left = players.filter((p) => !p.place).length;
  for (const seat of seats) {
    const p = players[seat]!;
    if (gone) p.gone = true;
    if (p.place) continue;
    const key = duel.strangerNetworks?.[seat];
    if (gone && key && duel.pairedAt !== undefined && now - duel.pairedAt <= 20_000)
      await limits.limit(ctx, "abandonedNetwork", { key });
    // Everybody left at once: whoever was heard last has won, there or not.
    if (left === 1) continue;

    last = seat;
    p.place = left--;
    p.hp = 0;
    if (p.credit && now - p.credit.at <= RUMBLE.creditMs) {
      p.by = p.credit.seat;
      const attacker = players[p.by]!;
      attacker.kos++;
      if (!attacker.place) attacker.hp = Math.min(FULL, attacker.hp + RUMBLE.prize);
    }
    if (p.charge && p.charge.at > now) {
      await ctx.db.patch("casts", p.charge.cast, { outcome: "broken" });
      if (halt?.cast === p.charge.cast) {
        halt = undefined;
        idle = (idle ?? 0) - STOP_MS;
      }
    }
    p.charge = p.realm = undefined;
    p.ails = [];
    p.boosts = [];
    p.edge = false;
    const held = await ctx.db.query("casts").withIndex("by_holder", (q) => q.eq("duelId", duel._id).eq("holder", seat)).take(20);
    for (const c of held) await ctx.db.patch("casts", c._id, { holder: undefined, spot: p.spot ?? c.spot ?? [0, 0] });
    const pending = await ctx.db.query("casts").withIndex("by_speaker", (q) =>
      q.eq("duelId", duel._id).eq("seat", seat).eq("state", "forging")).take(60);
    for (const c of pending) await ctx.db.patch("casts", c._id, { state: "refused" });
    if (pending.length) usedKeys = usedKeys.filter((key) => !pending.some((c) => c.key === key));
  }
  const keeper = players.findIndex((p) => !p.level && !p.gone);
  const patch = { players, keeper, last, halt, idle, usedKeys };
  const standing = players.flatMap((p, i) => p.place ? [] : [i]);
  if (standing.every((i) => players[i]!.level)) {
    standing.sort((a, b) => players[b]!.hp - players[a]!.hp || players[b]!.kos - players[a]!.kos);
    standing.forEach((i, rank) => { players[i]!.place = rank + 1; });
    await over(ctx, { ...duel, ...patch }, standing[0], {});
    return null;
  }
  if (left === 1) {
    const winner = standing[0]!;
    players[winner]!.place = 1;
    const final = { ...patch, state: "final" as const, winner, since: now };
    await ctx.db.patch("duels", duel._id, final);
    await ctx.scheduler.runAfter(LAST_WORD_MS, internal.duels.deserted, { duelId: duel._id });
    return { ...duel, ...final };
  }
  await ctx.db.patch("duels", duel._id, patch);
  return { ...duel, ...patch };
}
