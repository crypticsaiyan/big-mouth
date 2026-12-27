// Developer helper: measures how fast each gateway model answers and how many recipes pass the validator.
// Bundle and run: ASSEMBLYAI_API_KEY=... npm run bench -- [model,model]
import { FORGE_PROMPT } from "../shared/forgePrompt";
import { writeFileSync } from "node:fs";
import { cleanShout } from "../shared/idea";
import { readRecipe } from "../shared/readRecipe";
import type { Recipe } from "../shared/recipe";
import { ask } from "../convex/lib/assemblyai";

const WORDS = process.argv[3]?.split(",") ?? [
  "angry ducks", "lawnmower", "my ex's playlist", "cheese grater", "tax audit", "chainsaw", "ghost pepper", "bowling ball",
  "octopus in a jetpack", "disappointment", "toaster", "medieval catapult", "bubble wrap", "a really long scarf", "laser pointer",
  "wifi router", "wasabi", "tornado", "garden gnome", "vacuum cleaner", "alarm clock", "pineapple pizza", "black hole", "karaoke machine",
];
const models = (process.argv[2] ?? "qwen3.5-4b-32k-fast").split(",");
const at = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;

for (const model of models) {
  const times: number[] = [];
  const recipes: Recipe[] = [];
  const problems: string[] = [];
  const queue = [...WORDS];
  // Three at a time: quick to run, and still close to what one player at a time would see.
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let word = queue.shift(); word; word = queue.shift()) {
      const t = Date.now();
      try {
        const answer = await ask({ model, system: FORGE_PROMPT, user: cleanShout(word), maxTokens: 380, temperature: 0.6, timeoutMs: 15_000 });
        const parsed = readRecipe(answer, cleanShout(word));
        times.push(Date.now() - t);
        if (parsed.ok) recipes.push(parsed.recipe);
        else problems.push(`${word}: ${parsed.reason} ${parsed.detail}: ${answer.slice(-240)}`);
      } catch (e) {
        problems.push(`${word}: ${String(e).slice(0, 120)}`);
      }
    }
  }));
  times.sort((a, b) => a - b);
  const kinds = (pick: (r: Recipe) => string) => new Set(recipes.map(pick)).size;
  console.log(`\n${model}: valid ${recipes.length}/${WORDS.length}, median ${at(times, 0.5)} ms, p90 ${at(times, 0.9)} ms, slowest ${times.at(-1)} ms`);
  console.log(`  variety: ${kinds((r) => r.atk)} attacks, ${kinds((r) => r.el)} elements, ${kinds((r) => r.parts.map((p) => p.shape).sort().join())} different builds, ${(recipes.reduce((n, r) => n + r.parts.length, 0) / Math.max(1, recipes.length)).toFixed(1)} parts each`);
  // lab.html?weapons=bench shows these as models.
  writeFileSync("node_modules/.cache/forge-bench.json", JSON.stringify(recipes));
  for (const p of problems) console.log(`  ! ${p}`);
  for (const r of recipes) console.log(`  ${r.name} | ${r.boost ? `boost ${r.boost}` : r.side ?? r.atk} ${r.el} | ${r.parts.map((p) => p.shape).join(" ")} | ${r.scene ? r.scene.map((b) => `${b.fx} ${b.color} ${b.size}x${b.n}`).join(" > ") + " | " : ""}${r.line}`);
}
