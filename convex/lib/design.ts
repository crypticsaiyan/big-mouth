import { FORGE_PROMPT, JUDGE_PROMPT } from "../../shared/forgePrompt";
import { readRecipe } from "../../shared/readRecipe";
import type { Recipe } from "../../shared/recipe";
import { hinted, senseOf } from "../../shared/sense";
import { asAttack } from "../../shared/temper";
import { wordWeapon } from "../../shared/wordWeapon";
import { internal } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import { report } from "../reports";
import { ask, hasAssemblyAI } from "./assemblyai";

/** Small and cheap, because a player is waiting. `npm run bench` compares the candidates on speed, validity and variety. */
const MODEL = process.env.FORGE_MODEL ?? "qwen3.5-4b-32k-fast";
const GIVE_UP_MS = 4000;

export type Design = { recipe: Recipe; inventor: string; worldFirst: boolean; source: "forged" | "word"; aiMs: number };

/**
 * Turns an idea nobody has had before into a weapon. Only a recipe that passes readRecipe gets into the armory. If the
 * AI is slow, down or gives an unusable answer, the word itself becomes the weapon and is not saved, so the next player
 * gets a fair chance to invent it. `said` is the shout before cleaning, because "throw a piano" is an attack and "piano"
 * is not. Words that sense.ts is unsure about are judged by the AI first. "nonsense" means no attack, "refused" means
 * that nobody should say this.
 */
export async function design(
  ctx: ActionCtx,
  idea: { key: string; shout: string; said: string; inventor: string },
  askAi: boolean,
): Promise<Design | "refused" | "nonsense"> {
  const started = Date.now(),
    sense = senseOf(idea.said),
    sure = sense === "valid";
  if (sense === "nonsense") return "nonsense";
  if (askAi && hasAssemblyAI()) {
    try {
      const text = await ask({
        model: MODEL,
        system: sure ? FORGE_PROMPT : JUDGE_PROMPT,
        user: sure ? idea.shout : idea.said.slice(0, 80),
        maxTokens: 380,
        temperature: 0.6,
        timeoutMs: GIVE_UP_MS,
      });
      const parsed = readRecipe(text, idea.shout, sure);
      const aiMs = Date.now() - started;
      if (parsed.ok) {
        const made = await ctx.runMutation(internal.armory.invent, {
          key: idea.key,
          needsJudgment: sure && senseOf(idea.key) !== "valid",
          recipe: parsed.recipe,
          inventor: idea.inventor,
          forgeMs: aiMs,
          model: MODEL,
        });
        return { recipe: made.recipe as Recipe, inventor: made.inventor, worldFirst: made.worldFirst, source: "forged", aiMs };
      }
      if (parsed.reason !== "invalid") return parsed.reason;
      console.warn(`forge: unusable recipe for "${idea.shout}": ${parsed.detail}`);
    } catch (error) {
      await report(ctx, "forge", error);
    }
  }
  // Nobody could judge it. Without the smell of an attack it is none.
  if (!sure && !hinted(idea.said)) return "nonsense";
  return { recipe: asAttack(wordWeapon(idea.shout)), inventor: "", worldFirst: false, source: "word", aiMs: Date.now() - started };
}
