import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { isQuiet } from "../shared/duel";
import { reasonOf } from "../shared/reasons";
import { isDomain } from "../shared/realm";
import type { Recipe } from "../shared/recipe";
import { breakthrough, lead, STRUGGLE, winnerOf } from "../shared/struggle";
import { aftermath, startTicking } from "./lib/aftermath";
import { openRealm, stopTime } from "./lib/bigOnes";
import { changeHealth, editPlayer, hurtBoth, seated, damageShare } from "./lib/match";

/** The end of a struggle, decided once and for both: who broke through, how much of it arrives, and whose domain stands. */
async function settle(ctx: MutationCtx, duel: Doc<"duels">): Promise<void> {
  const struggle = duel.struggle!,
    by = lead(struggle.start, struggle.force),
    won = winnerOf(by);
  if (won === null) {
    duel = { ...duel, struggle: { ...struggle, won: -1, by, hurts: STRUGGLE.tie } };
    return hurtBoth(ctx, duel, STRUGGLE.tie);
  }
  const side = struggle.sides[won]!,
    cast = (await ctx.db.get("casts", side.cast))!,
    recipe = cast.recipe as Recipe,
    loser = 1 - won;
  // A domain takes the arena and a stopped clock the next seconds. Only attacks take health.
  const hurts = isQuiet(recipe) ? 0 : Math.round(breakthrough(side.amount, by) * damageShare(duel, loser, recipe));
  duel = { ...duel, struggle: { ...struggle, won, by, hurts } };
  if (isDomain(recipe)) {
    duel = await editPlayer(ctx, await editPlayer(ctx, duel, loser, { realm: undefined }), won, {
      realm: openRealm(cast, Date.now() + 700, 0),
    });
    duel = await startTicking(ctx, duel);
  }
  if (reasonOf(recipe) === "halt") duel = await stopTime(ctx, duel, cast, Date.now() + 400);
  if (!hurts) return void (await ctx.db.patch("duels", duel._id, { struggle: duel.struggle }));
  await ctx.db.patch("casts", cast._id, { landed: cast.landed - hurts });
  const { left } = await aftermath(ctx, duel, loser, recipe, { first: true });
  await changeHealth(ctx, left, loser, -hurts);
}

/** How hard somebody has pushed so far. Counted here with a limit, so the fastest finger is still a finger. */
export const push = mutation({
  args: { duelId: v.id("duels"), me: v.string(), bot: v.boolean(), force: v.number(), at: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { duel, seat: mine } = await seated(ctx, args.duelId, args.me),
      { struggle } = duel,
      seat = args.bot && duel.bot ? 1 : mine,
      now = Date.now();
    if (args.at !== undefined && args.at !== struggle?.at) return;
    if (
      !struggle ||
      struggle.won !== undefined ||
      duel.state !== "live" ||
      now < struggle.at - 200 ||
      now > struggle.at + STRUGGLE.ms + STRUGGLE.late ||
      !Number.isFinite(args.force)
    )
      return;
    const most = ((Math.min(now, struggle.at + STRUGGLE.ms) - struggle.at) / 1000) * STRUGGLE.most + 3;
    const force = struggle.force.map((f, i) => (i === seat ? Math.max(f, Math.min(most, args.force)) : f)),
      pushed = { ...duel, struggle: { ...struggle, force } };
    if (Math.abs(lead(struggle.start, force)) >= STRUGGLE.gap) await settle(ctx, pushed);
    else await ctx.db.patch("duels", duel._id, { struggle: pushed.struggle });
  },
});

/** Time is up. */
export const close = internalMutation({
  args: { duelId: v.id("duels"), at: v.number() },
  handler: async (ctx, { duelId, at }) => {
    const duel = await ctx.db.get("duels", duelId);
    if (duel?.struggle?.at === at && duel.struggle.won === undefined && duel.state === "live") await settle(ctx, duel);
  },
});
