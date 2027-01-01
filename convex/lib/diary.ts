import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import type { UsedWeapon } from "../../shared/power";
import type { Recipe } from "../../shared/recipe";

type Diary = Doc<"diaries">;

/**
 * What one seat has said so far. The casts know it too, but each of them carries a whole recipe, and reading those again at
 * every shout and at the end was a good part of what a match cost.
 */
export const diaryOf = (ctx: MutationCtx, duel: Doc<"duels">, seat: number): Promise<Diary | null> =>
  ctx.db.query("diaries").withIndex("by_duel", (q) => q.eq("duelId", duel._id).eq("seat", seat)).unique();

/** As much of it as the rules about variety look at. */
export const earlier = (diary: Diary | null): UsedWeapon[] =>
  (diary?.words ?? []).map(({ key, base, atk, boost }) => ({ key, name: key, recipe: { base, atk, boost } as Recipe }));

export async function note(ctx: MutationCtx, duel: Doc<"duels">, seat: number, diary: Diary | null, said: { key: string; recipe: Recipe; hurts: boolean }): Promise<void> {
  const { key, recipe: { base, atk, boost }, hurts } = said, word = { key, base, atk, ...(boost && { boost }), hurts, at: Date.now() };
  if (diary) await ctx.db.patch("diaries", diary._id, { words: [...diary.words, word].slice(-300) });
  else await ctx.db.insert("diaries", { duelId: duel._id, seat, words: [word] });
}

/** Of all seats, for the end of a match. */
export async function diaries(ctx: MutationCtx, duel: Doc<"duels">): Promise<Diary["words"][]> {
  const rows = await ctx.db.query("diaries").withIndex("by_duel", (q) => q.eq("duelId", duel._id)).take(duel.players.length);
  return duel.players.map((_, seat) => rows.find((r) => r.seat === seat)?.words ?? []);
}
