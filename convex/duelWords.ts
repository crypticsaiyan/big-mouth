import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalMutation, query } from "./_generated/server";
import { isDecent } from "../shared/decency";
import { LAST_WORD_MS, REPEAT_STING } from "../shared/duel";
import { cleanShout, findRepeat, ideaKey, titleOf } from "../shared/idea";
import { halted } from "../shared/halt";
import { itemOf } from "../shared/items";
import { isBig } from "../shared/power";
import { soundsLikePower } from "../shared/scene";
import { MANA, manaCost, manaNow } from "../shared/mana";
import { priceIn } from "../shared/realm";
import type { Recipe } from "../shared/recipe";
import { senseOf } from "../shared/sense";
import { arm, locked, mayBig, waste, type Locked } from "./lib/arm";
import { byBot, realmAgainst, speaker, targetOf } from "./lib/contenders";
import { design } from "./lib/design";
import { changeHealth, fighting, floorSpot, lastCall, seated, seatFor, struggling } from "./lib/match";
import { mayUse } from "./lib/network";
import { fromShelf } from "./lib/shelf";
import { recipeValidator, sourceValidator } from "./lib/validators";
import { limits } from "./limits";

const FORGE_MS = 20_000;
/** The newest words of a match, refused ones included. Older ones have long left the arena. */
const MOST_WORDS = 300;

type Claim =
  | { status: "ready" }
  | Locked
  | { status: "refused" | "nonsense" | "closed" }
  /** `mine` is false when the rival said it first. */
  | { status: "repeat"; original: string; mine: boolean }
  | { status: "dry"; name: string; need: number }
  | { status: "forge" | "busy"; castId: Id<"casts">; key: string; shout: string; inventor: string };

/**
 * One transaction decides who had an idea first. Both players share one list of spent words, so of two people shouting
 * "piano" in the same instant exactly one gets the piano.
 */
export const claim = internalMutation({
  args: {
    duelId: v.id("duels"),
    me: v.string(),
    shout: v.string(),
    bot: v.boolean(),
    as: v.optional(v.number()),
    target: v.optional(v.number()),
    spot: v.optional(v.array(v.number())),
  },
  handler: async (ctx, args): Promise<Claim> => {
    const { duel, seat: mine } = await seated(ctx, args.duelId, args.me);
    const seat = speaker(duel, mine, args);
    if (seat < 0) return { status: "closed" };
    const now = Date.now(),
      final = lastCall(duel, now) && duel.winner === seat;
    if (!final && (!fighting(duel, now) || halted(duel.halt, seat, now) || struggling(duel, now))) return { status: "closed" };
    if (!(await limits.limit(ctx, "shoutPlayer", { key: `${args.me} ${seat}` })).ok) return { status: "refused" };
    const shout = cleanShout(args.shout),
      key = ideaKey(shout);
    if (key.length < 2 || !isDecent(shout)) return { status: "refused" };
    // As it was said, because cleaning takes the "throw" away from "throw a piano".
    if (senseOf(args.shout) === "nonsense") {
      await waste(ctx, duel, seat);
      return { status: "nonsense" };
    }
    const repeat = duel.training ? null : findRepeat(key, duel.usedKeys);
    if (repeat) {
      const first = (
        await ctx.db
          .query("casts")
          .withIndex("by_word", (q) => q.eq("duelId", duel._id).eq("key", repeat))
          .take(20)
      ).find((c) => c.state !== "refused");
      // Two people with the same thought in the same moment: the slower one is only told.
      const photoFinish = first && first.seat !== seat && first._creationTime > Date.now() - 3000;
      if (!final && !photoFinish) await changeHealth(ctx, duel, seat, -REPEAT_STING);
      return { status: "repeat", original: first?.recipe?.name ?? first?.shout ?? repeat, mine: first?.seat === seat };
    }
    const known = await fromShelf(ctx, key, shout, args.shout),
      need = priceIn(known ? manaCost(known.recipe) : MANA.least, duel.players[seat]!.realm, realmAgainst(duel, seat), Date.now());
    if (!final && (known ? isBig(known.recipe) : soundsLikePower(shout)) && !mayBig(duel, seat))
      return locked(duel, seat, known?.recipe.name ?? titleOf(shout));
    // Too tired for this word. It stays free, for both.
    if (!final && manaNow(duel.players[seat]!.mana, duel.since, Date.now()) < need - 1)
      return { status: "dry", name: known?.recipe.name ?? titleOf(shout), need };
    const spent = duel.training ? duel : { ...duel, usedKeys: [...duel.usedKeys, key] };
    await ctx.db.patch("duels", duel._id, { usedKeys: spent.usedKeys });
    const castId = await ctx.db.insert("casts", {
      duelId: duel._id,
      seat,
      round: duel.round,
      key,
      shout,
      state: "forging",
      final,
      landed: 0,
      ...(duel.rumble && { target: targetOf(duel, seat, args.target), fates: duel.players.map(() => ({ landed: 0 })) }),
      spot: floorSpot(args.spot),
    });
    if (known) {
      await arm(ctx, spent, (await ctx.db.get("casts", castId))!, { ...known, worldFirst: false });
      return { status: "ready" };
    }
    // The action can disappear between claim and armed. Only a word still being made can be refused.
    await ctx.scheduler.runAt(final ? duel.since + LAST_WORD_MS : now + FORGE_MS, internal.duelWords.armed, { castId, made: null });
    const inventor = byBot(duel, seat) ? "the house" : duel.players[seat]!.nickname;
    return { status: (await mayUse(ctx, "forge", args.me)) ? "forge" : "busy", castId, key, shout, inventor };
  },
});

export const armed = internalMutation({
  args: {
    castId: v.id("casts"),
    made: v.union(v.null(), v.object({ recipe: recipeValidator, source: sourceValidator, inventor: v.string(), worldFirst: v.boolean() })),
    nonsense: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    { castId, made, nonsense },
  ): Promise<Locked | { status: "closed" } | { status: "dry"; name: string; need: number } | null> => {
    const cast = await ctx.db.get("casts", castId);
    if (cast?.state !== "forging") return { status: "closed" };
    const duel = await ctx.db.get("duels", cast.duelId);
    if (!duel) return { status: "closed" };
    // Nobody knew how big this idea is. It stays in the armory for later.
    const early = made !== null && !cast.final && duel.state === "live" && isBig(made.recipe as Recipe) && !mayBig(duel, cast.seat);
    // Check the deadline here too, in case the answer beats a delayed cleanup.
    const now = Date.now();
    const late = cast.final
      ? !lastCall(duel, now)
      : !!duel.players[cast.seat]!.place || now >= cast._creationTime + FORGE_MS || cast.round !== duel.round || !fighting(duel, now) || struggling(duel, now);
    // Another word may have spent the minimum while this one was being made.
    const speaker = duel.players[cast.seat]!,
      need = priceIn(MANA.least, speaker.realm, realmAgainst(duel, cast.seat), Date.now());
    const dry = made && !cast.final && manaNow(speaker.mana, duel.since, Date.now()) < need - 1;
    if (made && !early && !late && !dry) {
      await arm(ctx, duel, cast, { ...made, recipe: made.recipe as Recipe });
      return null;
    }
    // Refused, so it does not count as said.
    await ctx.db.patch("casts", castId, { state: "refused" });
    await ctx.db.patch("duels", duel._id, { usedKeys: duel.usedKeys.filter((k) => k !== cast.key) });
    if (nonsense && !cast.final && !late) await waste(ctx, duel, cast.seat);
    if (late) return { status: "closed" };
    if (dry) return { status: "dry", name: made.recipe.name, need };
    return early ? locked(duel, cast.seat, made.recipe.name) : null;
  },
});

/** Says a word in a match. The weapon itself arrives through `recent`, for both players at once. */
export const say = action({
  args: {
    duelId: v.id("duels"),
    me: v.string(),
    shout: v.string(),
    bot: v.boolean(),
    as: v.optional(v.number()),
    target: v.optional(v.number()),
    spot: v.optional(v.array(v.number())),
  },
  handler: async (ctx, args): Promise<{ status: "said" | "nonsense" } | Exclude<Claim, { status: "ready" | "forge" | "busy" }>> => {
    const claim = await ctx.runMutation(internal.duelWords.claim, args);
    if (claim.status === "ready") return { status: "said" };
    if (!("castId" in claim)) return claim;
    const answer = await design(ctx, { ...claim, said: args.shout }, claim.status === "forge"),
      made = typeof answer === "string" ? null : answer;
    const refused = await ctx.runMutation(internal.duelWords.armed, {
      castId: claim.castId,
      made: made && { recipe: made.recipe, source: made.source, inventor: made.inventor, worldFirst: made.worldFirst },
      nonsense: answer === "nonsense",
    });
    return refused ?? { status: typeof answer === "string" ? answer : "said" };
  },
});

/** The newest words of a match, enough for a browser that missed a few, and everything that somebody can still pick up or hold. */
export const recent = query({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    const mine = await seatFor(ctx, duelId, me);
    if (!mine) return [];
    const count = mine.rumble ? 24 : 12;
    const casts: Doc<"casts">[] = [];
    let looked = 0;
    const newest = ctx.db
      .query("casts")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId))
      .order("desc");
    for await (const c of newest) {
      // A round has no time limit, so this list needs one.
      if (++looked > MOST_WORDS) break;
      if (casts.length >= count && c.round !== casts[0]!.round) break;
      // A slow word can finish or be refused after a dozen quicker ones.
      const pending = c.source !== "starter" && c.source !== "armory" && c._creationTime >= (casts[0]?._creationTime ?? 0) - FORGE_MS;
      // Send the last use too, so both browsers can remove a broken or discarded weapon.
      if (casts.length < count || pending || c.goesAt || c.final || (c.worth && c.recipe && itemOf(c.recipe as Recipe, c.worth.amount)))
        casts.push(c);
    }
    // Nobody sees a word before it is clear that it is one. Whoever said it has the letters on their own screen anyway.
    return casts
      .reverse()
      .filter((c) => c.state !== "forging" || senseOf(c.shout) !== "unsure")
      .map((c) => ({
        id: c._id,
        seat: c.seat,
        round: c.round,
        key: c.key,
        shout: c.shout,
        state: c.state,
        final: c.final,
        landed: c.landed,
        target: c.target ?? null,
        fates: c.fates?.map(({ landed, outcome }) => ({ landed, outcome: outcome ?? null })) ?? null,
        spot: c.spot ?? null,
        holder: c.holder ?? null,
        used: c.used ?? 0,
        readyAt: c.readyAt ?? null,
        outcome: c.outcome ?? null,
        goesAt: c.goesAt ?? null,
        clash: c.clash !== undefined,
        recipe: c.recipe ?? null,
        worth: c.worth ?? null,
        source: c.source ?? "word",
        inventor: c.inventor ?? "",
        worldFirst: c.worldFirst ?? false,
      }));
  },
});
