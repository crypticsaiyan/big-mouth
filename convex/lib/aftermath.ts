import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { AFTER, dripping, reasonOf, type After } from "../../shared/reasons";
import { LAWS } from "../../shared/realm";
import type { Recipe } from "../../shared/recipe";
import { ailsOf, boostsOf, floorSpot, gain } from "./match";

/** A held weapon can outlast many newer words. */
export async function held(ctx: MutationCtx, duel: Doc<"duels">, seat: number) {
  const mine = await ctx.db
    .query("casts")
    .withIndex("by_holder", (q) => q.eq("duelId", duel._id).eq("holder", seat).gte("_creationTime", duel.since))
    .order("desc")
    .take(20);
  // Wings are held as well, but not in the hand.
  return mine.find((c) => !c.recipe?.boost) ?? null;
}

/**
 * What an attack does besides damage, in the same transaction as the damage. Fire sticks, a black hole empties the
 * mana bar, a hex moves a boost from one player to the other. The rules are in shared/reasons.ts.
 */
export async function aftermath(
  ctx: MutationCtx,
  duel: Doc<"duels">,
  target: number,
  recipe: Recipe,
  hit: { first: boolean; by?: number; spot?: number[] | undefined; small?: boolean },
): Promise<{ after: Partial<After>; left: Doc<"duels"> }> {
  const reason = reasonOf(recipe);
  if (!reason) return { after: {}, left: duel };
  const after = AFTER[reason];
  if (hit.small && !hit.first) return { after, left: duel };
  const now = Date.now(),
    boosts = boostsOf(duel, target),
    newest = boosts.at(-1);
  // Water puts out fire, and nothing sticks twice.
  const ails = ailsOf(duel, target).filter((a) => a.kind !== reason && !(after.wet && AFTER[a.kind].cure === AFTER.burn.cure));
  if (after.seconds) ails.push({ kind: reason, until: now + after.seconds * 1000 });
  const keeps = !hit.first
    ? boosts
    : after.ends === "all"
      ? []
      : after.ends === "steal"
        ? boosts.slice(0, -1)
        : boosts.filter((b) => !after.ends?.includes(b.kind));
  const players = duel.players.map((p, i) => {
    if (i === target) return { ...p, ails, boosts: keeps, ...(after.mana && hit.first && gain(duel, i, -after.mana)) };
    return (i === hit.by || !duel.rumble) && !p.place && after.ends === "steal" && hit.first && newest
      ? { ...p, boosts: [...boostsOf(duel, i).filter((b) => b.kind !== newest.kind), newest] }
      : p;
  });
  if (after.drops && hit.first) {
    const c = await held(ctx, duel, target);
    if (c) await ctx.db.patch("casts", c._id, { holder: undefined, spot: floorSpot(hit.spot) ?? c.spot ?? (duel.rumble ? [0, 0] : undefined) });
  }
  const left = { ...duel, players };
  // changeHealth writes these players with the damage.
  return { after, left: dripping(ails.map((a) => a.kind)) ? await startTicking(ctx, left) : left };
}

/** One clock per match, and only while something burns, poisons or heals. */
export async function startTicking(ctx: MutationCtx, duel: Doc<"duels">): Promise<Doc<"duels">> {
  const busy = duel.players.some((p, seat) => (p.realm && LAWS[p.realm.world]!.heals) || dripping(ailsOf(duel, seat).map((a) => a.kind)));
  if (duel.ticking || !busy) return duel;
  await ctx.db.patch("duels", duel._id, { ticking: true });
  await ctx.scheduler.runAfter(1000, internal.duelAils.tick, { duelId: duel._id, round: duel.round });
  return { ...duel, ticking: true };
}
