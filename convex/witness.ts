import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { FISTS, itemOf } from "../shared/items";
import { DISPUTE, disputed } from "../shared/pace";
import type { Recipe } from "../shared/recipe";
import { fighting, seated } from "./lib/match";

/** Blows one report may tell of, and the newest ones that are compared. */
const MOST = 16,
  KEPT = 40;
/** Health bare hands can take in a second at the very most. */
const FISTS_A_SECOND = Math.max(...FISTS.map((f) => f.hurts / f.pace));

/** Before a match is called off, the other browser gets this long to tell what is still on its way. */
const APPEAL_MS = 4000;

/** Health a cast has taken from the rival of `by`, and how much it should have been if `seen` of it landed. */
function compare(cast: Doc<"casts">, by: number, seen: number): { felt: number; due: number } | null {
  if (!cast.worth || !cast.recipe || cast.worth.side !== "foe" || cast.worth.heals > 0 || cast.clash || cast.final) return null;
  // Dodged, parried or broken in time: both agree that something else happened.
  if (cast.outcome) return null;
  const item = itemOf(cast.recipe as Recipe, cast.worth.amount);
  if (item) return { felt: -(cast.damageBySeat?.[by] ?? 0), due: Math.min(seen, item.uses) * item.each };
  if (cast.seat !== by) return null;
  return { felt: -cast.landed, due: Math.min(1, seen) * cast.worth.amount };
}

/** Do the two stories about what happened to `seat` have nothing in common? */
async function apart(ctx: MutationCtx, duel: Doc<"duels">, seat: number): Promise<boolean> {
  const by = 1 - seat;
  const row = await ctx.db
    .query("sightings")
    .withIndex("by_duel", (q) => q.eq("duelId", duel._id).eq("seat", seat))
    .unique();
  if (!row) return false;
  let denied = 0,
    admitted = 0;
  const weigh = (felt: number, due: number) => {
    if (felt < due * DISPUTE.felt) denied += due - felt;
    admitted += Math.max(0, felt);
  };
  weigh(duel.players[by]!.struck ?? 0, row.fists);
  for (const { cast: id, seen } of row.casts) {
    const cast = await ctx.db.get("casts", id);
    const both = cast?.duelId === duel._id ? compare(cast, by, seen) : null;
    if (both) weigh(both.felt, both.due);
  }
  return disputed(denied, admitted);
}

/**
 * What a player saw land on the rival, told a few seconds later. It takes no health: only the browser of whoever was hit
 * does that, because that is where a dodge happens. But somebody who never admits a hit cannot be beaten, so when the
 * two stories have nothing in common any more the match is called off and nobody wins it. See DISPUTE in shared/pace.ts.
 */
export const saw = mutation({
  args: {
    duelId: v.id("duels"),
    me: v.string(),
    /** `seen` is the part of a word that landed, or the number of swings and shots. */
    casts: v.array(v.object({ cast: v.id("casts"), seen: v.number() })),
    /** Health the bare hands took. */
    fists: v.number(),
  },
  handler: async (ctx, { duelId, me, casts, fists }) => {
    const { duel, seat } = await seated(ctx, duelId, me);
    const now = Date.now();
    if (duel.bot || duel.training || !fighting(duel, now) || casts.length > MOST) return;
    if (!(fists >= 0) || !Number.isFinite(fists) || !casts.every((c) => c.seen > 0 && Number.isFinite(c.seen))) return;
    const row = await ctx.db
      .query("sightings")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", 1 - seat))
      .unique();
    const all = new Map((row?.casts ?? []).map((c) => [c.cast, c.seen]));
    for (const c of casts) all.set(c.cast, (all.get(c.cast) ?? 0) + c.seen);
    const told = {
      casts: [...all].slice(-KEPT).map(([cast, seen]) => ({ cast, seen })),
      fists: Math.min((row?.fists ?? 0) + fists, ((now - duel._creationTime) / 1000) * FISTS_A_SECOND),
    };
    if (row) await ctx.db.patch("sightings", row._id, told);
    else await ctx.db.insert("sightings", { duelId, seat: 1 - seat, ...told });
    if (await apart(ctx, duel, 1 - seat)) await ctx.scheduler.runAfter(APPEAL_MS, internal.witness.judge, { duelId, seat: 1 - seat });
  },
});

/** The second look. By now everything that was slow has arrived. */
export const judge = internalMutation({
  args: { duelId: v.id("duels"), seat: v.number() },
  handler: async (ctx, { duelId, seat }: { duelId: Id<"duels">; seat: number }) => {
    const duel = await ctx.db.get("duels", duelId);
    if (duel?.state === "live" && (await apart(ctx, duel, seat))) await ctx.db.patch("duels", duelId, { state: "over", open: false, walkover: true, disputed: true });
  },
});
