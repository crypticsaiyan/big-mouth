import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { product } from "../../shared/boosts";
import { duelHit, EDGE } from "../../shared/duel";
import { HOT, hotIn } from "../../shared/hotWords";
import { CALM, filled, HYPE, spendHype, unlocked } from "../../shared/hype";
import { MANA, manaNow } from "../../shared/mana";
import { despair } from "../../shared/reasons";
import { LAWS, priceIn, REALM, stands } from "../../shared/realm";
import type { Recipe } from "../../shared/recipe";
import { latest } from "../hotWords";
import { countdown } from "./bigOnes";
import { postEvent } from "./feed";
import { boostsOf, editPlayer, gain } from "./match";
import { over } from "./verdict";

/** The crowd does not want a big attack from this player yet. `filled` is how far they are, 0 to 1, and `spent` says that there will be no more. */
export type Locked = { status: "locked"; name: string; filled: number; spent: boolean };

/** Variety uses the last four words. Only one older match is needed for the stale penalty. */
async function earlier(ctx: MutationCtx, duel: Doc<"duels">, seat: number, recipe: Recipe) {
  const casts = () => ctx.db.query("casts");
  const recent = recipe.boost
    ? []
    : await casts()
        .withIndex("by_speaker", (q) => q.eq("duelId", duel._id).eq("seat", seat).eq("state", "ready"))
        .order("desc")
        .take(4);
  if (recipe.boost || (recent.length === 4 && !recent.some((c) => c.recipe?.base === recipe.base))) {
    const same = await (
      recipe.boost
        ? casts().withIndex("by_boost", (q) =>
            q.eq("duelId", duel._id).eq("seat", seat).eq("state", "ready").eq("recipe.boost", recipe.boost),
          )
        : casts().withIndex("by_base", (q) => q.eq("duelId", duel._id).eq("seat", seat).eq("state", "ready").eq("recipe.base", recipe.base))
    ).first();
    if (same) recent.push(same);
  }
  return recent.reverse().flatMap((c) => (c.recipe ? [{ key: c.key, name: c.recipe.name, recipe: c.recipe as Recipe }] : []));
}

/** Records belong to people. What the practice bot thinks up counts for the house. */
export const byBot = (duel: Doc<"duels">, seat: number) => duel.bot && seat === 1;

export const mayBig = (duel: Doc<"duels">, seat: number) =>
  unlocked(duel.players[seat]!.hype ?? CALM, (duel.players[1 - seat]!.charge?.at ?? 0) > Date.now());
export const locked = (duel: Doc<"duels">, seat: number, name: string): Locked => {
  const hype = duel.players[seat]!.hype ?? CALM;
  return { status: "locked", name, filled: filled(hype), spent: hype.used >= HYPE.most };
};

/** It was no attack. The word stays free, but the breath is gone. */
export const waste = async (ctx: MutationCtx, duel: Doc<"duels">, seat: number): Promise<Doc<"duels">> =>
  duel.state === "live" ? editPlayer(ctx, duel, seat, gain(duel, seat, -MANA.waste)) : duel;

/** The weapon is known. From here on both browsers see it and play it. */
export async function arm(
  ctx: MutationCtx,
  duel: Doc<"duels">,
  cast: Doc<"casts">,
  made: { recipe: Recipe; source: "starter" | "armory" | "forged" | "word"; inventor: string; worldFirst: boolean },
) {
  const speaker = duel.players[cast.seat]!;
  const now = Date.now(),
    { realm } = speaker,
    place = stands(realm, now) ? (LAWS[realm.world]!.deals ?? REALM.deals) : 1;
  const hot =
    hotIn(
      cast.key,
      (await latest(ctx)).map((h) => h.word),
      duel.usedKeys,
    ) !== null;
  const power =
    product(
      boostsOf(duel, cast.seat).map((b) => b.kind),
      "deals",
    ) *
    (speaker.edge ? EDGE : 1) *
    place *
    (hot ? HOT.duel : 1) *
    despair(made.recipe, speaker.hp);
  // In training a word is worth the same every time.
  const worth = duelHit(made.recipe, duel.training ? [] : await earlier(ctx, duel, cast.seat, made.recipe), power);
  if (hot && worth.amount > 0) worth.hot = true;
  worth.cost = priceIn(worth.cost, realm, duel.players[1 - cast.seat]!.realm, now);
  if (speaker.edge && worth.amount > 0) duel = await editPlayer(ctx, duel, cast.seat, { edge: false });
  if (!cast.final && duel.state === "live") {
    const have = manaNow(speaker.mana, duel.since, Date.now());
    // Nobody knew what a new idea would cost. It takes what is there, and is worth as much.
    if (have < worth.cost) worth.amount = Math.round(worth.amount * Math.max(0.4, have / worth.cost));
    duel = await editPlayer(ctx, duel, cast.seat, gain(duel, cast.seat, -worth.cost, worth.variety > 2 ? HYPE.varied : 0));
    if (worth.big && !duel.training) duel = await editPlayer(ctx, duel, cast.seat, { hype: spendHype(duel.players[cast.seat]!.hype ?? CALM) });
  }
  await ctx.db.patch("casts", cast._id, {
    state: "ready",
    round: duel.round,
    worth,
    ...made,
    worldFirst: made.worldFirst && !byBot(duel, cast.seat),
    recipe: made.recipe as never,
    ...(made.recipe.boost === "fly" && { holder: cast.seat }),
  });
  if (worth.big && !cast.final && duel.state === "live")
    duel = await countdown(ctx, duel, { ...cast, worth, recipe: made.recipe as never });
  const { nickname } = speaker;
  for (const p of duel.players) {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_player", (q) => q.eq("playerKey", p.key))
      .order("desc")
      .first();
    if (room?.duelId === duel._id)
      await postEvent(ctx, room._id, { kind: cast.final ? "ko" : "said", text: made.recipe.name, by: nickname });
  }
  if (cast.final && duel.state === "final") await over(ctx, duel, cast.seat, { lastWord: made.recipe.name });
}
