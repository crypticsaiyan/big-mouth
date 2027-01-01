import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { BOSSES } from "../../shared/bosses";
import { hotIn } from "../../shared/hotWords";
import { resolveHit } from "../../shared/power";
import type { Recipe } from "../../shared/recipe";
import { tapeRun } from "./reel";
import { bump } from "./totals";

export interface Said {
  key: string;
  recipe: Recipe;
  final: boolean;
}

/** The rest may have been punches and swings, which only the browser sees. */
const BY_WORDS = 0.2;

/** The newest ones are enough to judge variety. */
const KEPT = 80;

/**
 * Adds one shot to the fight log. The server works the damage out itself with the same rules the game uses. The boss lives
 * in the browser, so the browser says when it is down, and that counts only if the words so far can explain it.
 */
export function addShot(run: Doc<"runs">, said: Said): Doc<"runs"> {
  const log = run.log ?? [], { base, atk } = said.recipe;
  const past = log.map((s) => ({ key: s.key, name: s.key, recipe: s as unknown as Recipe }));
  const hot = hotIn(said.key, run.hot ?? [], run.usedKeys) !== null;
  const outcome = resolveHit(said.recipe, BOSSES[run.bossId], past, { hot, guarded: run.tapes?.favorites.includes(said.key) });
  // A kind last word knocks nobody out: the boss gets back up and the fight goes on.
  const attack = outcome.side === "foe";
  // Nobody falls twice.
  const final = said.final && attack && run.damage >= BOSSES[run.bossId].hp * BY_WORDS && !run.fell;
  const damage = final ? Math.max(outcome.amount * 3, 999) : outcome.amount;
  return { ...run, log: [...log, { key: said.key, base, atk, damage }].slice(-KEPT), damage: run.damage + damage, ...(final && { fell: true }) };
}

/** Saves what `addShot` made of a run. */
export async function saveLog(ctx: MutationCtx, before: Doc<"runs">, run: Doc<"runs">): Promise<void> {
  const { log, damage, fell, usedKeys } = run;
  await ctx.db.patch("runs", run._id, { log, damage, usedKeys, ...(fell && { fell }) });
  if (!fell || before.fell) return;
  await tapeRun(ctx, run, true);
  await bump(ctx, "knockouts");
}
