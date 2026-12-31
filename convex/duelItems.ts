import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { RUMBLE } from "../shared/rumble";
import { editFate, fateOf, speaker, standing } from "./lib/contenders";
import { boostShare } from "../shared/boosts";
import { BARE, FIST, FISTS, FROM_ABOVE, itemHurt, itemOf, type Item } from "../shared/items";
import { HYPE } from "../shared/hype";
import { MANA } from "../shared/mana";
import { FIRST_GRAB_MS, SERIES_MS, SLACK_MS, usesBy } from "../shared/pace";
import { knuckles } from "../shared/realm";
import type { Recipe } from "../shared/recipe";
import { aftermath, held } from "./lib/aftermath";
import {
  boostsOf,
  changeHealth,
  editPlayer,
  fighting,
  floorSpot,
  frozen,
  gain,
  nimble,
  parry,
  quick,
  seated,
  damageShare,
} from "./lib/match";

const who = { duelId: v.id("duels"), me: v.string(), as: v.optional(v.number()), castId: v.id("casts") };

interface Thing {
  duel: Doc<"duels">;
  /** Of the caller, who may not be the one that holds it. */
  seat: number;
  cast: Doc<"casts">;
  item: Item;
  used: number;
  /** The most uses that can be gone by now. */
  most: number;
}

/** A word of this round that became a thing, and how much is left in it. */
async function thing(ctx: MutationCtx, args: { duelId: Id<"duels">; me: string; as?: number; bot?: boolean; castId: Id<"casts"> }): Promise<Thing | null> {
  const { duel, seat: mine } = await seated(ctx, args.duelId, args.me);
  const cast = await ctx.db.get("casts", args.castId);
  if (!cast?.worth || !cast.recipe || cast.final || cast.duelId !== duel._id || !fighting(duel, Date.now()) || cast.round !== duel.round)
    return null;
  const seat = speaker(duel, mine, args, duel.bot && cast.holder !== undefined ? 1 - cast.holder : mine);
  if (seat < 0 || seat === cast.holder) return null;
  const item = itemOf(cast.recipe as Recipe, cast.worth.amount),
    used = cast.holder === undefined ? cast.used ?? 0 : fateOf(cast, seat).used ?? 0;
  if (cast.holder !== undefined && frozen(duel, cast.holder)) return null;
  // Leave time for the last dive to land.
  if (
    item?.grip === "wings" &&
    (!cast.outcome || !duel.players[cast.seat]!.boosts?.some((b) => b.kind === "fly" && b.until + item.pace * 1000 > Date.now()))
  )
    return null;
  const most = item ? usesBy(item, cast.takenAt ?? cast.readyAt, Date.now()) : 0;
  return item && used < item.uses ? { duel, seat, cast, item, used, most } : null;
}

/**
 * Two people reach for the same sword. This is one transaction, so exactly one of them gets it. Whoever said the word has
 * a moment in which only they can, because the server does not see how far away somebody stands.
 */
export const take = mutation({
  args: { ...who, bot: v.boolean() },
  handler: async (ctx, args): Promise<boolean> => {
    const found = await thing(ctx, args);
    if (!found || found.item.grip === "wings" || found.cast.holder !== undefined) return false;
    const { duel, cast, seat } = found;
    if (frozen(duel, seat)) return false;
    if (seat !== cast.seat && cast.takenAt === undefined && Date.now() < (cast.readyAt ?? 0) + FIRST_GRAB_MS) return false;
    // Hands are for one thing at a time: the old one is thrown away.
    const old = await held(ctx, duel, seat);
    if (old) await ctx.db.patch("casts", old._id, { holder: undefined, used: 999 });
    await ctx.db.patch("casts", cast._id, {
      holder: seat,
      ...(cast.takenAt === undefined && cast.readyAt !== undefined && { takenAt: Date.now() }),
      // A new holder cannot replay swings made before the weapon fell.
      ...(cast.fates && cast.used && { fates: cast.fates.map((f) => ({ ...f, used: cast.used })) }),
    });
    return true;
  },
});

/** Swings and shots that arrived, told by the browser of whoever was hit. `upto` is the number of the latest one, and each counts once. No thing is used faster than its pace. */
export const hit = mutation({
  args: { ...who, hits: v.number(), upto: v.number(), spot: v.optional(v.array(v.number())) },
  handler: async (ctx, args) => {
    const found = await thing(ctx, args);
    if (!found || found.cast.holder === undefined) return;
    const { duel, seat: target, cast, item, used, most } = found,
      holder = found.cast.holder,
      fate = fateOf(cast, target);
    if (!Number.isSafeInteger(args.upto) || !Number.isSafeInteger(args.hits)) return;
    const upto = Math.min(most, args.upto),
      hits = Math.min(args.hits, upto - used);
    if (!(hits > 0)) return;
    const mine = boostsOf(duel, target).map((b) => b.kind),
      theirs = boostsOf(duel, holder).map((b) => b.kind);
    const above = theirs.includes("fly") && item.grip !== "wings" ? FROM_ABOVE : 1;
    // Small shots add up in fractions, health is lost in whole points.
    const landed = fate.landed - itemHurt(item, hits, above * damageShare(duel, target, cast.recipe as Recipe)),
      step = Math.round(landed) - Math.round(fate.landed);
    const damageBySeat = fate.damageBySeat ?? duel.players.map(() => 0);
    damageBySeat[holder] = damageBySeat[holder]! - step;
    await ctx.db.patch("casts", cast._id, editFate(cast, target, { landed, used: upto, damageBySeat }));
    if (!step) return;
    // Every cut of a burning sword burns. Of a machine gun only the first bullet counts.
    const { after, left } = await aftermath(ctx, duel, target, cast.recipe as Recipe, {
      by: holder,
      first: fate.landed === 0,
      spot: args.spot,
      small: item.uses > 12,
    });
    await changeHealth(ctx, left, target, step, {
      attacker: holder,
      spot: args.spot,
      weight: after.strain,
      back: Math.round(-step * (boostShare(theirs, "drinks") - boostShare(mine, "stings") + (after.feeds ?? 0) - (after.self ?? 0))),
    });
  },
});

/**
 * Skill against something in the hand, told by whoever showed it. A perfect dodge sharpens the next word, once per thing.
 * A parried swing knocks the weapon away, and it lies there for whoever is faster. A parried dive hurts the diver.
 */
export const outplay = mutation({
  args: { ...who, how: v.union(v.literal("dodge"), v.literal("parry")), upto: v.number(), spot: v.array(v.number()) },
  handler: async (ctx, args) => {
    const found = await thing(ctx, args);
    if (!found || found.cast.holder === undefined) return;
    const { duel, seat: target, cast, item, used, most } = found,
      holder = found.cast.holder,
      fate = fateOf(cast, target);
    if (frozen(duel, target) || !Number.isSafeInteger(args.upto) || args.upto <= used || args.upto > most) return;
    const upto = args.upto;
    if (args.how === "dodge") {
      if (fate.outcome === "dodge" || !nimble(duel, target) || !(await quick(ctx, duel, target))) return;
      await ctx.db.patch("casts", cast._id, editFate(cast, target, { outcome: "dodge", used: upto }));
      await editPlayer(ctx, duel, target, { edge: true, ...gain(duel, target, MANA.skill, HYPE.skill) });
      return;
    }
    const defense = parry(duel, target);
    // Bullets only stop. A blade falls out of the hand and a dive hurts the diver, so those have a limit.
    if (!defense || (item.grip !== "gun" && !(await quick(ctx, duel, target)))) return;
    const parried = editFate(cast, target, { used: upto, ...(cast.fates && fate.outcome !== "dodge" && { outcome: "parry" }) });
    if (item.grip === "melee") {
      await ctx.db.patch("casts", cast._id, { ...parried, holder: undefined, spot: floorSpot(args.spot) });
      await editPlayer(ctx, duel, target, { ...gain(duel, target, MANA.skill, HYPE.skill), ...defense });
    } else {
      await ctx.db.patch("casts", cast._id, parried);
      const left = defense.boosts ? await editPlayer(ctx, duel, target, defense) : duel;
      if (item.grip === "wings") await changeHealth(ctx, left, holder, -Math.round(item.each * (duel.rumble ? RUMBLE.takes : 1)), { attacker: target });
    }
  },
});

/**
 * Bare hands. They need no word, so the server only knows how often somebody can swing, and lets nobody count faster. Early
 * news is fine, but it is not forgotten: in the end no more blows count than the hands had time for. Only a series ends in a kick.
 */
export const punch = mutation({
  args: { duelId: v.id("duels"), me: v.string(), step: v.number(), as: v.optional(v.number()), by: v.optional(v.number()), bot: v.boolean(), round: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { duel, seat } = await seated(ctx, args.duelId, args.me),
      target = speaker(duel, seat, args),
      by = duel.rumble ? args.by : 1 - target,
      blow = FISTS[args.step],
      now = Date.now();
    if (target < 0 || by === undefined || by === target || !standing(duel, by)) return;
    if (args.round !== undefined && args.round !== duel.round) return;
    if (!blow || !fighting(duel, now) || frozen(duel, by) || now < (duel.players[by]!.fist ?? 0) - SLACK_MS) return;
    const kick = args.step === FISTS.length - 1;
    if (kick && now < (duel.players[by]!.kick ?? 0)) return;
    const mine = boostsOf(duel, target).map((b) => b.kind),
      theirs = boostsOf(duel, by).map((b) => b.kind);
    const step = Math.round(blow.hurts * damageShare(duel, target, BARE) * knuckles(duel.players[by]!.realm, now));
    const attacker = duel.players[by]!;
    const struckEach = attacker.struckEach ?? duel.players.map(() => 0);
    struckEach[target] = struckEach[target]! + step;
    Object.assign(attacker, gain(duel, by, FIST.mana, kick ? HYPE.combo : 0), {
      fist: Math.max(now, attacker.fist ?? 0) + blow.pace * 1000,
      ...(kick && { kick: now + SERIES_MS }),
      ...(duel.rumble ? { struckEach } : { struck: (attacker.struck ?? 0) + step }),
    });
    await changeHealth(ctx, duel, target, -step, {
      attacker: by, back: Math.round(step * (boostShare(theirs, "drinks") - boostShare(mine, "stings"))),
    });
  },
});
