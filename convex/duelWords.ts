import { v, type Infer, type ObjectType } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalAction, internalMutation, mutation, query, type ActionCtx, type MutationCtx } from "./_generated/server";
import { isDecent } from "../shared/decency";
import { LAST_WORD_MS, PAGE, REPEAT_STING } from "../shared/duel";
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
import { recipeValidator, refusalValidator, sourceValidator } from "./lib/validators";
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
  | { status: "forge" | "busy"; castId: Id<"casts">; refund: Id<"_scheduled_functions">; key: string; shout: string; inventor: string };

const shouted = {
  duelId: v.id("duels"),
  me: v.string(),
  shout: v.string(),
  bot: v.boolean(),
  as: v.optional(v.number()),
  target: v.optional(v.number()),
  spot: v.optional(v.array(v.number())),
};

/**
 * One transaction decides who had an idea first. Both players share one list of spent words, so of two people shouting
 * "piano" in the same instant exactly one gets the piano.
 */
async function take(ctx: MutationCtx, args: ObjectType<typeof shouted>): Promise<Claim> {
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
  const said = duel.said ?? 0;
  await ctx.db.patch("duels", duel._id, { usedKeys: spent.usedKeys, said: said + 1 });
  const castId = await ctx.db.insert("casts", {
    duelId: duel._id,
    page: Math.floor(said / PAGE),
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
  const refund = await ctx.scheduler.runAt(final ? duel.since + LAST_WORD_MS : now + FORGE_MS, internal.duelWords.armed, { castId, made: null });
  const inventor = byBot(duel, seat) ? "the house" : duel.players[seat]!.nickname;
  return { status: (await mayUse(ctx, "forge", args.me)) ? "forge" : "busy", castId, refund, key, shout, inventor };
}

export const claim = internalMutation({ args: shouted, handler: take });

type Refusal = Infer<typeof refusalValidator>;

/** The AI has answered, or never will. Tells why a word came to nothing. */
export const armed = internalMutation({
  args: {
    castId: v.id("casts"),
    refund: v.optional(v.id("_scheduled_functions")),
    made: v.union(v.null(), v.object({ recipe: recipeValidator, source: sourceValidator, inventor: v.string(), worldFirst: v.boolean() })),
    nonsense: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    { castId, refund, made, nonsense },
  ): Promise<Refusal | null> => {
    if (refund) await ctx.scheduler.cancel(refund);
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
      // A browser that plays by itself learns only now that the armory has this word, and what it costs.
      need = priceIn(made?.source === "armory" ? manaCost(made.recipe as Recipe) : MANA.least, speaker.realm, realmAgainst(duel, cast.seat), Date.now());
    const dry = made && !cast.final && manaNow(speaker.mana, duel.since, Date.now()) < need - 1;
    if (made && !early && !late && !dry) {
      await arm(ctx, duel, cast, { ...made, recipe: made.recipe as Recipe });
      return null;
    }
    // Refused, so it does not count as said.
    const answer: Refusal = late
      ? { status: "closed" }
      : dry
        ? { status: "dry", name: made.recipe.name, need }
        : early
          ? locked(duel, cast.seat, made.recipe.name)
          : { status: nonsense ? "nonsense" : "refused" };
    await ctx.db.patch("casts", castId, { state: "refused", answer });
    await ctx.db.patch("duels", duel._id, { usedKeys: duel.usedKeys.filter((k) => k !== cast.key) });
    if (nonsense && !cast.final && !late) await waste(ctx, duel, cast.seat);
    return answer;
  },
});

type Said = { status: "said" } | Refusal | Exclude<Claim, { status: "ready" | "forge" | "busy" }>;

/** Asks the AI for a word that is claimed, and arms it. */
const forge = async (ctx: ActionCtx, claim: Extract<Claim, { castId: Id<"casts"> }>, said: string): Promise<Said> => {
  const answer = await design(ctx, { ...claim, said }, claim.status === "forge"),
    made = typeof answer === "string" ? null : answer;
  const refused = await ctx.runMutation(internal.duelWords.armed, {
    castId: claim.castId,
    refund: claim.refund,
    made: made && { recipe: made.recipe, source: made.source, inventor: made.inventor, worldFirst: made.worldFirst },
    nonsense: answer === "nonsense",
  });
  return refused ?? { status: "said" };
};

/**
 * Says a word in a match, in a single transaction if the armory knows it. Otherwise the AI is asked afterwards, and what
 * comes of `castId` arrives through `recent` like the weapon itself.
 */
export const call = mutation({
  args: shouted,
  handler: async (ctx, args): Promise<Said | { status: "forging"; castId: Id<"casts"> }> => {
    const claim = await take(ctx, args);
    if (claim.status === "ready") return { status: "said" };
    if (!("castId" in claim)) return claim;
    await ctx.scheduler.runAfter(0, internal.duelWords.later, { claim, said: args.shout });
    return { status: "forging", castId: claim.castId };
  },
});

export const later = internalAction({
  args: { claim: v.object({ status: v.union(v.literal("forge"), v.literal("busy")), castId: v.id("casts"), refund: v.id("_scheduled_functions"), key: v.string(), shout: v.string(), inventor: v.string() }), said: v.string() },
  handler: async (ctx, { claim, said }): Promise<void> => void (await forge(ctx, claim, said)),
});

/** The way pages from before January 2027 say a word: an action that waits for the AI. */
export const say = action({
  args: shouted,
  handler: async (ctx, args): Promise<Said> => {
    const claim: Claim = await ctx.runMutation(internal.duelWords.claim, args);
    if (claim.status === "ready") return { status: "said" };
    return "castId" in claim ? forge(ctx, claim, args.shout) : claim;
  },
});

/** The newest words of a match, enough for a browser that missed a few, and everything that somebody can still pick up or hold. For pages from before January 2027, new ones read `page`. */
export const recent = query({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    if (!(await seatFor(ctx, duelId, me))) return [];
    const casts: Doc<"casts">[] = [];
    let looked = 0;
    const newest = ctx.db
      .query("casts")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId))
      .order("desc");
    for await (const c of newest) {
      const count = c.fates ? 24 : 12;
      // A round has no time limit, so this list needs one.
      if (++looked > MOST_WORDS) break;
      if (casts.length >= count && c.round !== casts[0]!.round) break;
      // A slow word can finish or be refused after a dozen quicker ones.
      const pending = c.source !== "starter" && c.source !== "armory" && c._creationTime >= (casts[0]?._creationTime ?? 0) - FORGE_MS;
      // Send the last use too, so both browsers can remove a broken or discarded weapon.
      if (casts.length < count || pending || c.goesAt || c.final || (c.worth && c.recipe && itemOf(c.recipe as Recipe, c.worth.amount)))
        casts.push(c);
    }
    return casts.reverse().filter(plain).map(shown);
  },
});

/** Nobody sees a word before it is clear that it is one. Whoever said it has the letters on their own screen anyway. */
const plain = (c: Doc<"casts">): boolean => c.state !== "forging" || senseOf(c.shout) !== "unsure";
const shown = (c: Doc<"casts">) => ({
  id: c._id,
  seat: c.seat,
  round: c.round,
  key: c.key,
  shout: c.shout,
  state: c.state,
  answer: c.answer ?? null,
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
});

/** A few words of a match in the order they were said. `said` and `opens` in `watch` tell which pages there are. Everybody in the ring shares one answer. */
export const page = query({
  args: { duelId: v.id("duels"), page: v.number() },
  handler: async (ctx, { duelId, page }) => {
    const casts = await ctx.db
      .query("casts")
      .withIndex("by_page", (q) => q.eq("duelId", duelId).eq("page", page))
      .take(PAGE);
    // A match that began before pages existed, for whoever reloads in the middle of it.
    if (!page) casts.unshift(...(await ctx.db.query("casts").withIndex("by_page", (q) => q.eq("duelId", duelId).eq("page", undefined)).order("desc").take(24)).reverse());
    return casts.filter(plain).map(shown);
  },
});
