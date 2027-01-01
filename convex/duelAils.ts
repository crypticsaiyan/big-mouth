import { v } from "convex/values";
import { internalMutation, mutation } from "./_generated/server";
import { AFTER, dripping, has } from "../shared/reasons";
import { standsStill, STOP_MS } from "../shared/halt";
import { LAWS, stands } from "../shared/realm";
import { manaNow, OPENING_MS } from "../shared/mana";
import { BURN_MS } from "../shared/pace";
import { speaker } from "./lib/contenders";
import { startTicking } from "./lib/aftermath";
import { openRealm, stopTime } from "./lib/bigOnes";
import { ailsOf, changeHealth, editPlayer, endRound, fighting, frozen, seated } from "./lib/match";
import { internal } from "./_generated/api";

/** Once a second while it matters: fire and poison take health, a domain may heal its owner. Ends itself when nothing is left to do. */
export const tick = internalMutation({
  args: { duelId: v.id("duels"), round: v.optional(v.number()) },
  handler: async (ctx, { duelId, round }) => {
    let duel = await ctx.db.get("duels", duelId);
    if (!duel || (round !== undefined && round !== duel.round)) return;
    const now = Date.now();
    const changes = duel.players.map(({ realm, hp }, seat) => {
      const kinds = ailsOf(duel!, seat).map((a) => a.kind),
        drip = dripping(kinds);
      const heals = stands(realm, now) && !has(kinds, "sick") ? (LAWS[realm.world]!.heals ?? 0) : 0;
      // Is there anything left to do a second from now?
      const later = ailsOf(duel!, seat).some((a) => AFTER[a.kind].dot && a.until > now + 1000) || (realm && LAWS[realm.world]!.heals && now + 1000 < realm.until);
      return { seat, change: heals - drip, lethal: hp + heals <= drip, busy: later };
    });
    if (fighting(duel, now) && !standsStill(duel.halt, now)) {
      // Both clocks tick together. Apply a survivor's change before a knockout resets the round.
      if (!duel.rumble && changes.every((c) => c.lethal)) {
        await endRound(ctx, duel, null);
        return ctx.db.patch("duels", duelId, { ticking: false });
      }
      for (const { seat, change } of changes.sort((a, b) => Number(a.lethal) - Number(b.lethal))) {
        if (!fighting(duel, now)) break;
        if (!change) continue;
        await changeHealth(ctx, duel, seat, change);
        duel = (await ctx.db.get("duels", duelId))!;
      }
    }
    if (changes.some((c) => c.busy) && fighting(duel, now))
      await ctx.scheduler.runAfter(1000, internal.duelAils.tick, { duelId, round: duel.round });
    else await ctx.db.patch("duels", duelId, { ticking: false });
  },
});

/** A rumble has one domain at a time. A broken countdown never takes the arena. */
export const open = internalMutation({
  args: { duelId: v.id("duels"), castId: v.id("casts") },
  handler: async (ctx, { duelId, castId }): Promise<void> => {
    const duel = await ctx.db.get("duels", duelId);
    if (!duel?.rumble || !fighting(duel, Date.now())) return;
    const cast = await ctx.db.get("casts", castId);
    if (!cast?.goesAt || cast.goesAt > Date.now() || duel.players[cast.seat]!.charge?.cast !== castId) return;
    const realm = openRealm(cast, cast.goesAt, OPENING_MS);
    const players = duel.players.map((p, i) => ({ ...p, realm: i === cast.seat ? realm : undefined }));
    await ctx.db.patch("duels", duelId, { players });
    await startTicking(ctx, { ...duel, players });
  },
});

/** A second stop can be broken or answered while it waits for the first. */
export const nextStop = internalMutation({
  args: { duelId: v.id("duels"), castId: v.id("casts") },
  handler: async (ctx, { duelId, castId }) => {
    const duel = await ctx.db.get("duels", duelId);
    if (!duel || !fighting(duel, Date.now())) return;
    const cast = await ctx.db.get("casts", castId);
    if (!cast?.goesAt || duel.players[cast.seat]!.charge?.cast !== castId) return;
    await stopTime(ctx, duel, cast, cast.goesAt);
  },
});

/**
 * Time stands still from now on, so whatever runs out runs out later: what sticks to both, the domains, and everything
 * that makes the frozen player strong. They get no mana for standing around either.
 */
export const pause = internalMutation({
  args: { duelId: v.id("duels"), castId: v.id("casts") },
  handler: async (ctx, { duelId, castId }) => {
    const duel = await ctx.db.get("duels", duelId),
      { halt } = duel ?? {};
    if (!duel || halt?.cast !== castId || duel.state !== "live") return;
    const later = <T extends { until: number }>(list: T[]) =>
      list.filter((x) => x.until > halt.from).map((x) => ({ ...x, until: x.until + STOP_MS }));
    const players = duel.players.map((p, seat) => ({
      ...p,
      ails: later(p.ails ?? []),
      ...(p.realm && { realm: later([p.realm])[0] }),
      ...(seat !== halt.by && { boosts: later(p.boosts ?? []), mana: { left: manaNow(p.mana, duel.since, halt.from), at: halt.until } }),
    }));
    await ctx.db.patch("duels", duelId, { players });
  },
});

/** Stop, drop and roll: a roll puts out the fire, but not before it has burned for a moment. Told by the browser of whoever rolled. */
export const putOut = mutation({
  args: { duelId: v.id("duels"), me: v.string(), as: v.optional(v.number()), bot: v.boolean(), round: v.optional(v.number()) },
  handler: async (ctx, { duelId, me, bot, as, round }) => {
    const { duel, seat: mine } = await seated(ctx, duelId, me),
      seat = speaker(duel, mine, { bot, as });
    if (seat < 0 || (round !== undefined && round !== duel.round) || !fighting(duel, Date.now()) || frozen(duel, seat)) return;
    const now = Date.now();
    const ails = ailsOf(duel, seat).map((a) =>
      (a.kind === "burn" || a.kind === "scorch") && !a.doused
        ? { ...a, until: Math.max(now, a.until - AFTER[a.kind].seconds * 1000 + BURN_MS), doused: true }
        : a,
    );
    await editPlayer(ctx, duel, seat, { ails: ails.filter((a) => a.until > now) });
  },
});
