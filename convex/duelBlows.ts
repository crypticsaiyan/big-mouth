import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { boostShare } from "../shared/boosts";
import { RIPOSTE } from "../shared/duel";
import { HYPE } from "../shared/hype";
import { MANA } from "../shared/mana";
import { itemOf } from "../shared/items";
import { earliest, HEAL_MS, held, TAKE_MS } from "../shared/pace";
import type { Recipe } from "../shared/recipe";
import { aftermath } from "./lib/aftermath";
import { boostsOf, changeHealth, editPlayer, fighting, frozen, gain, nimble, parry, quick, seated, damageShare } from "./lib/match";

interface Blow {
  duel: Doc<"duels">;
  cast: Doc<"casts">;
  worth: NonNullable<Doc<"casts">["worth"]>;
  /** The seat it struck. */
  target: number;
}

/** The word that struck and the seat it struck, if this browser may speak for that seat. */
async function blow(ctx: MutationCtx, args: { duelId: Id<"duels">; me: string; castId: Id<"casts"> }): Promise<Blow | null> {
  const { duel, seat } = await seated(ctx, args.duelId, args.me);
  const cast = await ctx.db.get("casts", args.castId);
  if (!cast?.worth || cast.duelId !== duel._id || cast.round !== duel.round || !fighting(duel, Date.now())) return null;
  // Stopped in time, broken, pushing against another one, or still counting down.
  if (frozen(duel, cast.seat) || cast.outcome === "broken" || cast.clash || Date.now() < (cast.goesAt ?? 0)) return null;
  // A thing to hold counts swing by swing, see duelItems.ts.
  if (!cast.recipe?.boost && itemOf(cast.recipe as Recipe, cast.worth.amount)) return null;
  const { side, heals } = cast.worth;
  // A guard or a boost helps the speaker, a word that turns around hurts them. Everything else happens to the rival.
  const target = side === "self" || side === "boost" || heals > 0 ? cast.seat : 1 - cast.seat;
  // The practice bot has no browser of its own.
  if (target !== seat && !(duel.bot && target === 1)) return null;
  return { duel, cast, worth: cast.worth, target };
}

/**
 * How much of a word arrived, from 0 to 1. The browser of the player whose health changes reports it, because that is
 * where a dodge happens. The server knows what the word is worth, counts each part once and never lets it exceed that.
 * Armor, thorns and vampire teeth are worked out here too, from boosts that only the server hands out.
 */
export const land = mutation({
  args: { duelId: v.id("duels"), me: v.string(), castId: v.id("casts"), share: v.number(), spot: v.optional(v.array(v.number())) },
  handler: async (ctx, args) => {
    const hit = await blow(ctx, args);
    if (!hit) return;
    const { duel, cast, worth, target } = hit,
      { side, amount, feeds, stings, heals } = worth,
      boost = cast.recipe?.boost;
    // A power can hit several zones. Dodging one does not dodge them all.
    if (!Number.isFinite(args.share) || args.share <= 0 || (cast.outcome && cast.recipe?.atk !== "power")) return;
    // Nobody keeps a heal in the pocket for a worse moment, and a boost runs from when it could have been put on.
    const now = Date.now(),
      since = cast.readyAt === undefined ? now : cast.readyAt + held(cast.readyAt, duel.halt, duel.struggle);
    if (heals > 0 && now > since + HEAL_MS) return;
    if (boost) {
      if (cast.outcome) return;
      const until = Math.min(now, since + TAKE_MS) + (worth.seconds ?? 0) * 1000;
      await ctx.db.patch("casts", cast._id, { outcome: "taken", landed: heals });
      const stronger = await editPlayer(ctx, duel, target, {
        boosts: [...boostsOf(duel, target).filter((b) => b.kind !== boost), { kind: boost, until }],
        ...(boost === "blink" && { edge: true }),
      });
      if (heals) await changeHealth(ctx, stronger, target, heals);
      return;
    }
    const attack = side === "foe" && heals === 0;
    const mine = boostsOf(duel, target).map((b) => b.kind),
      theirs = boostsOf(duel, 1 - target).map((b) => b.kind);
    const whole =
      side === "self" ? -stings : side === "gift" ? feeds : heals > 0 ? heals : -amount * damageShare(duel, target, cast.recipe as Recipe);
    // Reports are cumulative. Apply today's armor only to the part that just arrived.
    const reported = Math.min(1, args.share);
    if (reported <= (cast.reported ?? 0)) return;
    const step = Math.round(whole * reported) - (cast.reported === undefined ? cast.landed : Math.round(whole * cast.reported));
    if (step * whole < 0) return;
    await ctx.db.patch("casts", cast._id, { landed: cast.landed + step, reported });
    if (!step) return;
    if (!attack) return changeHealth(ctx, duel, target, step);
    const { after, left } = await aftermath(ctx, duel, target, cast.recipe as Recipe, { first: cast.landed === 0, spot: args.spot });
    await changeHealth(
      ctx,
      left,
      target,
      step,
      Math.round(-step * (boostShare(theirs, "drinks") - boostShare(mine, "stings") + (after.feeds ?? 0) - (after.self ?? 0))),
      after.strain,
    );
  },
});

/**
 * Skill, reported by the browser of whoever showed it: a perfect dodge sharpens the next word, a parry sends part of the
 * attack back. Timing happens on that screen, so the server cannot check it. It caps it: once per attack, never before the
 * attack can have got there, never a parry against what fills the arena, never by somebody stunned, and no more often than
 * a hand can.
 */
export const outplay = mutation({
  args: { duelId: v.id("duels"), me: v.string(), castId: v.id("casts"), how: v.union(v.literal("dodge"), v.literal("parry")) },
  handler: async (ctx, args) => {
    const hit = await blow(ctx, args);
    if (
      !hit ||
      hit.cast.outcome ||
      hit.cast.final ||
      hit.worth.side !== "foe" ||
      hit.worth.amount === 0 ||
      hit.worth.heals ||
      frozen(hit.duel, hit.target) ||
      Date.now() < earliest(hit.cast.readyAt, hit.cast.recipe as Recipe)
    )
      return;
    if (hit.cast.reported === 1 || (hit.cast.landed && hit.cast.recipe?.atk !== "power" && args.how === "dodge")) return;
    // What fills the arena, like a tsunami, cannot be slapped back. It has to be dodged.
    if (args.how === "parry" && hit.cast.recipe?.atk === "power") return;
    const { cast, worth, target } = hit;
    const prize = args.how === "parry" ? parry(hit.duel, target) : nimble(hit.duel, target) ? { edge: true } : null;
    if (!prize || !(await quick(ctx, hit.duel, target))) return;
    const duel = await editPlayer(ctx, hit.duel, target, { ...gain(hit.duel, target, MANA.skill, HYPE.skill), ...prize });
    await ctx.db.patch("casts", cast._id, { outcome: args.how });
    if (args.how === "parry") await changeHealth(ctx, duel, 1 - target, -Math.round(worth.amount * RIPOSTE));
  },
});
