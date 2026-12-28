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

/** The rest may have been punches and swings, which only the browser sees. */
const BY_WORDS = 0.2;

/**
 * Writes one shot to the fight log. The server works the damage out itself with the same rules the game uses. The boss
 * lives in the browser, so the browser says when it is down, and that counts only if the words so far can explain it.
 */
export async function logShot(ctx: MutationCtx, run: Doc<"runs">, said: Said): Promise<void> {
  // The newest ones are enough to judge variety. What this boss has suffered is a question of its own.
  const history = (
    await ctx.db
      .query("shots")
      .withIndex("by_run", (q) => q.eq("runId", run._id))
      .order("desc")
      .take(80)
  ).reverse();
  const fight = await ctx.db
    .query("shots")
    .withIndex("by_fight", (q) => q.eq("runId", run._id).eq("bossId", run.bossId))
    .take(200);
  const past = history.map((s) => ({ key: s.key, name: s.recipe.name, recipe: s.recipe as Recipe }));
  const hot =
    hotIn(
      said.key,
      (await latest(ctx)).map((h) => h.word),
      run.usedKeys,
    ) !== null;
  const outcome = resolveHit(said.recipe, BOSSES[run.bossId], past, { hot, guarded: run.tapes?.favorites.includes(said.key) });
  // A kind last word knocks nobody out: the boss gets back up and the fight goes on.
  const attack = outcome.side === "foe";
  const dealt = fight.reduce((sum, s) => sum + s.damage, 0);
  // Nobody falls twice.
  const final = said.final && attack && dealt >= BOSSES[run.bossId].hp * BY_WORDS && !fight.some((s) => s.final);
  const damage = final ? Math.max(outcome.amount * 3, 999) : outcome.amount;
  await ctx.db.insert("shots", {
    runId: run._id,
    bossId: run.bossId,
    key: said.key,
    recipe: said.recipe as never,
    damage,
    verdict: outcome.verdict,
    final,
    source: said.source,
    ...(said.calledBy ? { calledBy: said.calledBy } : {}),
  });
  await ctx.db.patch("runs", run._id, { damage: run.damage + damage });
  if (final) {
    await tapeRun(ctx, run, true);
    await bump(ctx, "knockouts");
  }
  await postEvent(ctx, run.roomId, {
    kind: final ? "ko" : said.calledBy ? "caught" : "said",
    text: said.recipe.name,
    by: said.calledBy ?? run.nickname,
    damage,
  });
}
