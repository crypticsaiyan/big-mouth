import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { FISTS, itemOf } from "../shared/items";
import { DISPUTE, disputed } from "../shared/pace";
import type { Recipe } from "../shared/recipe";
import { RUMBLE } from "../shared/rumble";
import { byBot, fateOf, splash, standing } from "./lib/contenders";
import { knockout } from "./lib/knockout";
import { fighting, seated } from "./lib/match";

/** Blows one report may tell of, and the newest ones that are compared. */
const MOST = 16,
  KEPT = 40;
/** Health bare hands can take in a second at the very most. */
const FISTS_A_SECOND = Math.max(...FISTS.map((f) => f.hurts / f.pace));

/** Before a match is called off, the other browser gets this long to tell what is still on its way. */
const APPEAL_MS = 4000;
// Five rivals share one life. Allow a little more than one fifth of it per witness for bad connections.
const RUMBLE_DENIED = 25;

/** Health a cast has taken from the rival of `by`, and how much it should have been if `seen` of it landed. */
function compare(cast: Doc<"casts">, by: number, seat: number, seen: number): { felt: number; due: number } | null {
  if (!cast.worth || !cast.recipe || cast.worth.side !== "foe" || cast.worth.heals > 0 || cast.clash || cast.final) return null;
  // Dodged, parried or broken in time: both agree that something else happened.
  const fate = fateOf(cast, seat);
  if (cast.outcome || fate.outcome) return null;
  const takes = cast.fates ? RUMBLE.takes : 1;
  const item = itemOf(cast.recipe as Recipe, cast.worth.amount);
  if (item) {
    if (cast.fates && cast.holder !== by && !fate.damageBySeat?.[by]) return null;
    const damage = fate.damageBySeat?.[by] ?? 0;
    return { felt: damage, due: Math.min(seen, item.uses) * item.each * takes };
  }
  if (cast.seat !== by) return null;
  return { felt: -fate.landed, due: Math.min(1, seen) * cast.worth.amount * takes * splash(cast, seat) };
}

type Story = Pick<Doc<"sightings">, "seat" | "by" | "casts" | "fists">;

/** Do the two stories about what happened to `seat` have nothing in common? Looks only at words with news, or with a question left open, unless it looks at `all`. */
async function apart(ctx: MutationCtx, duel: Doc<"duels">, row: Story, all = false): Promise<boolean> {
  const { seat } = row;
  const by = row.by ?? 1 - seat;
  let denied = 0,
    admitted = 0;
  const weigh = (felt: number, due: number) => {
    if (felt < due * DISPUTE.felt) denied += due - felt;
    admitted += Math.max(0, felt);
  };
  const attacker = duel.players[by]!;
  weigh(attacker.struckEach?.[seat] ?? attacker.struck ?? 0, row.fists);
  for (const told of row.casts) {
    if (all || told.due === undefined || told.felt! < told.due * DISPUTE.felt) {
      const cast = await ctx.db.get("casts", told.cast);
      const both = cast?.duelId === duel._id ? compare(cast, by, seat, told.seen) : null;
      told.felt = both?.felt ?? 0;
      told.due = both?.due ?? 0;
    }
    if (told.due) weigh(told.felt!, told.due);
  }
  return duel.rumble ? denied >= RUMBLE_DENIED && admitted < denied * DISPUTE.admitted : disputed(denied, admitted);
}

/**
 * What a player saw land on the rival, told a few seconds later. It takes no health: only the browser of whoever was hit
 * does that, because that is where a dodge happens. But somebody who never admits a hit cannot be beaten, so when the
 * two stories have nothing in common any more a duel ends. A rumble needs independent witnesses and continues without that seat.
 */
export const saw = mutation({
  args: {
    duelId: v.id("duels"),
    me: v.string(),
    target: v.optional(v.number()),
    /** `seen` is the part of a word that landed, or the number of swings and shots. */
    casts: v.array(v.object({ cast: v.id("casts"), seen: v.number() })),
    /** Health the bare hands took. */
    fists: v.number(),
  },
  handler: async (ctx, { duelId, me, casts, fists, target }) => {
    const { duel, seat } = await seated(ctx, duelId, me);
    const now = Date.now();
    if (duel.bot || duel.training || !fighting(duel, now) || casts.length > MOST) return;
    if (!(fists >= 0) || !Number.isFinite(fists) || !casts.every((c) => c.seen > 0 && Number.isFinite(c.seen))) return;
    const victim = duel.rumble ? target : 1 - seat;
    if (victim === undefined || victim === seat || !standing(duel, victim) || !standing(duel, seat)) return;
    if (byBot(duel, victim) && seat === duel.keeper) return;
    const by = duel.rumble ? seat : undefined;
    const row = await ctx.db
      .query("sightings")
      .withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", victim).eq("by", by))
      .unique();
    const all = new Map((row?.casts ?? []).map((c) => [c.cast, c]));
    for (const { cast, seen } of casts) all.set(cast, { cast, seen: (all.get(cast)?.seen ?? 0) + seen });
    const told = {
      casts: [...all.values()].slice(-KEPT),
      fists: Math.min((row?.fists ?? 0) + fists, ((now - (duel.rumble ? duel.since : duel._creationTime)) / 1000) * FISTS_A_SECOND),
    };
    const record = { duelId, seat: victim, by, ...told };
    const disputedNow = row?.appealAt === undefined && await apart(ctx, duel, record);
    const appeal = disputedNow && duel.rumble ? { appealAt: now + APPEAL_MS } : {};
    if (row) await ctx.db.patch("sightings", row._id, { ...told, ...appeal });
    else await ctx.db.insert("sightings", { ...record, ...appeal });
    if (disputedNow) await ctx.scheduler.runAfter(APPEAL_MS, internal.witness.judge, { duelId, seat: victim });
  },
});

/** The second look. By now everything that was slow has arrived. */
export const judge = internalMutation({
  args: { duelId: v.id("duels"), seat: v.number() },
  handler: async (ctx, { duelId, seat }: { duelId: Id<"duels">; seat: number }) => {
    const duel = await ctx.db.get("duels", duelId);
    if (duel?.state !== "live" || !standing(duel, seat)) return;
    const rows = await ctx.db.query("sightings").withIndex("by_duel", (q) => q.eq("duelId", duelId).eq("seat", seat)).take(RUMBLE.seats - 1);
    if (!duel.rumble) {
      if (rows[0] && await apart(ctx, duel, rows[0], true))
        await ctx.db.patch("duels", duelId, { state: "over", open: false, walkover: true, disputed: true });
      return;
    }
    // Every witness must have allowed a full appeal, even if the first one spoke much earlier.
    const bot = byBot(duel, seat);
    const accusers = new Set<number>();
    for (const row of rows) {
      if (row.by === undefined || row.appealAt === undefined || row.appealAt > Date.now()) continue;
      if (byBot(duel, row.by) || (bot && row.by === duel.keeper)) continue;
      if (await apart(ctx, duel, row, true)) accusers.add(row.by);
      else await ctx.db.patch("sightings", row._id, { appealAt: undefined });
    }
    if (accusers.size >= (bot ? 1 : 2)) await knockout(ctx, duel, [seat]);
  },
});
