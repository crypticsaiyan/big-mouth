import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { isQuiet } from "../../shared/duel";
import { STOP_INTRO_MS, STOP_MS } from "../../shared/halt";
import { COUNTDOWN_MS, lullOf, MEET_MS, OPENING_MS } from "../../shared/mana";
import { isDomain, REALM, stands, worldOf } from "../../shared/realm";
import type { Recipe } from "../../shared/recipe";
import { headStart, matchup, STRUGGLE } from "../../shared/struggle";
import { startTicking } from "./aftermath";
import { reasonOf } from "../../shared/reasons";
import { editPlayer, struggling, unstop } from "./match";

const sideOf = (cast: Doc<"casts">) => {
  const recipe = cast.recipe as Recipe;
  return {
    cast: cast._id,
    name: recipe.name,
    el: recipe.el,
    amount: isQuiet(recipe) ? STRUGGLE.quiet : cast.worth!.amount,
    world: isDomain(recipe) ? worldOf(recipe) : null,
  };
};

/** Two attacks will meet at `at`. From then on both players push. The server closes it, whatever the browsers do. */
async function meet(ctx: MutationCtx, duel: Doc<"duels">, a: Doc<"casts">, b: Doc<"casts">, at: number): Promise<Doc<"duels">> {
  const sides = (a.seat === 0 ? [a, b] : [b, a]).map(sideOf),
    [x, y] = sides as [(typeof sides)[0], (typeof sides)[0]];
  const struggle = { at, sides, start: headStart(x, y), why: matchup(x.el, y.el).why, force: [0, 0] };
  await ctx.db.patch("duels", duel._id, { struggle });
  await ctx.scheduler.runAt(at + STRUGGLE.ms + STRUGGLE.late, internal.duelClash.close, { duelId: duel._id, at });
  return { ...duel, struggle };
}

/**
 * Starts the three seconds of a big attack. Both browsers count down to the same moment, because the server names it.
 * If the rival is counting down as well, the two attacks will meet and nobody can break them any more. Whoever opens a
 * domain inside the domain of the rival has to fight for the place.
 */
export async function countdown(ctx: MutationCtx, duel: Doc<"duels">, cast: Doc<"casts">): Promise<Doc<"duels">> {
  const now = Date.now(),
    other = duel.rumble ? -1 : 1 - cast.seat,
    theirs = duel.players[other]?.charge,
    domain = isDomain(cast.recipe as Recipe);
  const answered = theirs && theirs.at > now ? await ctx.db.get("casts", theirs.cast) : null;
  if (theirs && answered?.worth) {
    const goesAt = Math.max(theirs.at, now + MEET_MS),
      waits = unstop(duel, answered._id);
    await ctx.db.patch("casts", cast._id, { goesAt, clash: answered._id });
    await ctx.db.patch("casts", answered._id, { goesAt, clash: cast._id });
    // A domain that has to fight does not stand yet.
    const { realm } = duel.players[other]!;
    await ctx.db.patch("duels", duel._id, waits);
    duel = await editPlayer(ctx, { ...duel, ...waits }, other, {
      charge: undefined,
      ...(realm?.cast === answered._id && { realm: undefined }),
    });
    return meet(ctx, duel, cast, answered, goesAt);
  }
  // Nobody has to look at two things at once, so the clock waits until the last big one is over.
  const free = duel.rumble
    ? Math.max(...duel.players.map(({ charge }) => charge ? charge.at + (charge.lull ?? 0) : 0))
    : theirs ? theirs.at + (theirs.lull ?? 0) : struggling(duel, now) ? duel.struggle!.at + STRUGGLE.ms + 1200 : 0;
  // Nothing big happens while time stands still: whoever is frozen could not get away from it.
  const goesAt = Math.max(now, free, duel.halt?.until ?? 0) + COUNTDOWN_MS;
  const standing = duel.players[other]?.realm,
    owner = domain && stands(standing, goesAt) ? await ctx.db.get("casts", standing.cast) : null;
  await ctx.db.patch("casts", cast._id, { goesAt, ...(owner && { clash: owner._id }) });
  duel = await editPlayer(ctx, duel, cast.seat, {
    charge: { cast: cast._id, at: goesAt, hurt: 0, lull: owner ? 0 : lullOf(cast.recipe as Recipe) },
    ...(domain && !duel.rumble && !owner && { realm: openRealm(cast, goesAt, OPENING_MS) }),
  });
  if (domain && duel.rumble) {
    // Until it actually opens this domain can still be broken, leaving the old one standing.
    await ctx.scheduler.runAt(goesAt, internal.duelAils.open, { duelId: duel._id, castId: cast._id });
    return duel;
  }
  if (owner) return meet(ctx, duel, cast, owner, goesAt);
  if (reasonOf(cast.recipe as Recipe) === "halt") {
    if (!duel.halt || duel.halt.until <= now) return stopTime(ctx, duel, cast, goesAt);
    // Keep the first stop on the clock until both players can move again.
    await ctx.scheduler.runAt(duel.rumble ? goesAt : duel.halt.until, internal.duelAils.nextStop, { duelId: duel._id, castId: cast._id });
    return duel;
  }
  return domain ? startTicking(ctx, duel) : duel;
}

/** From `at` on only the speaker moves. The clock of the round makes up for it. */
export async function stopTime(ctx: MutationCtx, duel: Doc<"duels">, cast: Doc<"casts">, at: number): Promise<Doc<"duels">> {
  const from = at + STOP_INTRO_MS,
    stop = { halt: { by: cast.seat, cast: cast._id, from, until: from + STOP_MS }, idle: (duel.idle ?? 0) + STOP_MS };
  await ctx.db.patch("duels", duel._id, stop);
  await ctx.scheduler.runAt(from, internal.duelAils.pause, { duelId: duel._id, castId: cast._id });
  return { ...duel, ...stop };
}

/** A domain, from the moment it opens. */
export const openRealm = (cast: Doc<"casts">, from: number, scene: number) => ({
  cast: cast._id,
  world: worldOf(cast.recipe as Recipe),
  name: cast.recipe!.name,
  from,
  until: from + scene + REALM.seconds * 1000,
  hurt: 0,
});
