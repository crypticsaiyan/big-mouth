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
import { byBot, realmAgainst } from "./contenders";
import { countdown } from "./bigOnes";
import { diaryOf, earlier, note } from "./diary";
import { boostsOf, editPlayer, gain } from "./match";
import { over } from "./verdict";

/** The crowd does not want a big attack from this player yet. `filled` is how far they are, 0 to 1, and `spent` says that there will be no more. */
export type Locked = { status: "locked"; name: string; filled: number; spent: boolean };

export const mayBig = (duel: Doc<"duels">, seat: number) =>
  !(duel.rumble && (duel.players[seat]!.charge?.at ?? 0) > Date.now()) &&
  unlocked(duel.players[seat]!.hype ?? CALM, !duel.rumble && (duel.players[1 - seat]!.charge?.at ?? 0) > Date.now());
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
  const hot = hotIn(cast.key, duel.hot ?? [], duel.usedKeys) !== null;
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
  const diary = duel.training ? null : await diaryOf(ctx, duel, cast.seat),
    worth = duelHit(made.recipe, earlier(diary), power);
  if (hot && worth.amount > 0) worth.hot = true;
  worth.cost = priceIn(worth.cost, realm, realmAgainst(duel, cast.seat), now);
  if (speaker.edge && worth.amount > 0) duel = await editPlayer(ctx, duel, cast.seat, { edge: false });
  if (!cast.final && duel.state === "live") {
    const have = manaNow(speaker.mana, duel.since, Date.now());
    // Nobody knew what a new idea would cost. It takes what is there, and is worth as much.
    if (have < worth.cost) worth.amount = Math.round(worth.amount * Math.max(0.4, have / worth.cost));
    duel = await editPlayer(ctx, duel, cast.seat, gain(duel, cast.seat, -worth.cost, worth.variety > 2 ? HYPE.varied : 0));
    if (worth.big && !duel.training) duel = await editPlayer(ctx, duel, cast.seat, { hype: spendHype(duel.players[cast.seat]!.hype ?? CALM) });
  }
  if (!duel.training) await note(ctx, duel, cast.seat, diary, { key: cast.key, recipe: made.recipe, hurts: worth.amount > 0 });
  await ctx.db.patch("casts", cast._id, {
    state: "ready",
    readyAt: now,
    round: duel.round,
    worth,
    ...made,
    worldFirst: made.worldFirst && !byBot(duel, cast.seat),
    recipe: made.recipe as never,
    ...(made.recipe.boost === "fly" && { holder: cast.seat }),
  });
  if (worth.big && !cast.final && duel.state === "live")
    duel = await countdown(ctx, duel, { ...cast, worth, recipe: made.recipe as never });
  if (cast.final && duel.state === "final") await over(ctx, duel, cast.seat, { lastWord: made.recipe.name });
}
