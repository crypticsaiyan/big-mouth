import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { BOSSES } from "../../shared/bosses";
import { hotIn } from "../../shared/hotWords";
import { resolveHit } from "../../shared/power";
import type { Recipe } from "../../shared/recipe";
import { latest } from "../hotWords";
import { postEvent } from "./feed";
import { tapeRun } from "./reel";
import { bump } from "./totals";

export interface Said {
  key: string;
  recipe: Recipe;
  source: "starter" | "armory" | "forged" | "word";
  final: boolean;
  calledBy?: string;
}

/**
 * Writes one shot to the fight log. The server works the damage out itself with the same rules the game uses,
 * so nothing the browser claims about its own strength is ever trusted.
 */
export async function logShot(ctx: MutationCtx, run: Doc<"runs">, said: Said): Promise<void> {
  const history = await ctx.db.query("shots").withIndex("by_run", (q) => q.eq("runId", run._id)).take(80);
  const past = history.map((s) => ({ key: s.key, name: s.recipe.name, recipe: s.recipe as Recipe }));
  const hot = hotIn(said.key, (await latest(ctx)).map((h) => h.word), run.usedKeys) !== null;
  const outcome = resolveHit(said.recipe, BOSSES[run.bossId], past, { hot, guarded: run.tapes?.favorites.includes(said.key) });
  // A kind last word knocks nobody out: the boss gets back up and the fight goes on.
  const attack = outcome.side === "foe";
  const final = said.final && attack;
  const damage = final ? Math.max(outcome.amount * 3, 999) : outcome.amount;
  await ctx.db.insert("shots", {
    runId: run._id, bossId: run.bossId, key: said.key, recipe: said.recipe as never, damage, verdict: outcome.verdict, final, source: said.source,
    ...(said.calledBy ? { calledBy: said.calledBy } : {}),
  });
  await ctx.db.patch("runs", run._id, { damage: run.damage + damage });
  if (final) {
    await tapeRun(ctx, run, true);
    await bump(ctx, "knockouts");
  }
  const stored = await ctx.db.query("weapons").withIndex("by_key", (q) => q.eq("key", said.key)).unique();
  if (stored) await ctx.db.patch("weapons", stored._id, { uses: stored.uses + 1 });
  await postEvent(ctx, run.roomId, { kind: final ? "ko" : said.calledBy ? "caught" : "said", text: said.recipe.name, by: said.calledBy ?? run.nickname, damage });
}
