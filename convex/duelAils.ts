import { v } from "convex/values";
import { internalMutation, mutation } from "./_generated/server";
import { dripping, has } from "../shared/reasons";
import { standsStill, STOP_MS } from "../shared/halt";
import { LAWS, stands } from "../shared/realm";
import { manaNow } from "../shared/mana";
import { ailsOf, changeHealth, editPlayer, endRound, fighting, frozen, seated } from "./lib/match";
import { internal } from "./_generated/api";

/** Once a second while it matters: fire and poison take health, a domain may heal its owner. Ends itself when nothing is left to do. */
export const tick = internalMutation({
  args: { duelId: v.id("duels") },
  handler: async (ctx, { duelId }) => {
    let duel = await ctx.db.get("duels", duelId);
    if (!duel) return;
    const now = Date.now();
    const changes = duel.players.map(({ realm, hp }, seat) => {
      const kinds = ailsOf(duel!, seat).map((a) => a.kind), drip = dripping(kinds);
      const heals = stands(realm, now) && !has(kinds, "sick") ? LAWS[realm.world]!.heals ?? 0 : 0;
      return { seat, change: heals - drip, lethal: hp + heals <= drip, busy: drip > 0 || (realm && now < realm.until) };
    });
    if (fighting(duel, now) && !standsStill(duel.halt, now)) {
      // Both clocks tick together. Apply a survivor's change before a knockout resets the round.
      if (changes.every((c) => c.lethal)) {
        await endRound(ctx, duel, null);
        return ctx.db.patch("duels", duelId, { ticking: false });
      }
      for (const { seat, change } of changes.sort((a, b) => Number(a.lethal) - Number(b.lethal))) {
        if (!change) continue;
        await changeHealth(ctx, duel, seat, change);
        duel = (await ctx.db.get("duels", duelId))!;
      }
    }
    if (changes.some((c) => c.busy) && fighting(duel, now)) await ctx.scheduler.runAfter(1000, internal.duelAils.tick, { duelId });
    else await ctx.db.patch("duels", duelId, { ticking: false });
  },
});

/**
 * Time stands still from now on, so whatever runs out runs out later: what sticks to both, the domains, and everything
 * that makes the frozen player strong. They get no mana for standing around either.
 */
export const pause = internalMutation({
  args: { duelId: v.id("duels"), castId: v.id("casts") },
  handler: async (ctx, { duelId, castId }) => {
    const duel = await ctx.db.get("duels", duelId), { halt } = duel ?? {};
    if (!duel || halt?.cast !== castId || duel.state !== "live") return;
    const later = <T extends { until: number }>(list: T[]) => list.filter((x) => x.until > halt.from).map((x) => ({ ...x, until: x.until + STOP_MS }));
    const players = duel.players.map((p, seat) => ({
      ...p, ails: later(p.ails ?? []), ...(p.realm && { realm: later([p.realm])[0] }),
      ...(seat !== halt.by && { boosts: later(p.boosts ?? []), mana: { left: manaNow(p.mana, duel.since, halt.from), at: halt.until } }),
    }));
    await ctx.db.patch("duels", duelId, { players });
  },
});

/** Stop, drop and roll: a roll puts out the fire. Told by the browser of whoever rolled. */
export const putOut = mutation({
  args: { duelId: v.id("duels"), me: v.string(), bot: v.boolean() },
  handler: async (ctx, { duelId, me, bot }) => {
    const { duel, seat: mine } = await seated(ctx, duelId, me), seat = bot && duel.bot ? 1 : mine;
    if (!fighting(duel, Date.now()) || frozen(duel, seat)) return;
    await editPlayer(ctx, duel, seat, { ails: ailsOf(duel, seat).filter((a) => a.kind !== "burn" && a.kind !== "scorch") });
  },
});
