// Developer helper: how often the interview writer passes its own checks, and how it reads.
// ASSEMBLYAI_API_KEY=... npm run bench:rants -- [model]
import { BOSSES } from "../shared/bosses";
import { checkScript, type Exhibit } from "../shared/interview";
import { rantFacts, rantPrompt } from "../shared/rantPrompt";
import { ask } from "../convex/lib/assemblyai";
const FIGHTS = [["Rubber Chicken", "Grandma's Slipper", "Angry Wasps"], ["Disco Ball", "Fire Hose"], ["Haunted Teddy Bear", "Tax Audit", "Leaf Blower"]];
const model = process.argv[2] ?? "qwen3.5-4b-32k-fast";
let good = 0;
const jobs = Object.values(BOSSES).flatMap((boss) => FIGHTS.map((names) => ({ boss, names })));
await Promise.all(jobs.map(async ({ boss, names }, i) => {
  await new Promise((r) => setTimeout(r, i * 400));
  const exhibits: Exhibit[] = names.map((name, n) => ({ name, damage: 100, verdict: n === 1 ? "weak" : "normal", final: n === 0 }));
  const t = Date.now();
  const text = await ask({ model, system: rantPrompt(boss, "Loudmouth 71"), user: rantFacts(exhibits), maxTokens: 200, temperature: 0.7, timeoutMs: 8000 }).catch(String);
  const r = checkScript(text.split("\n"), exhibits, boss);
  if (r.ok) good++;
  console.log(`\n${boss.name}, ${Date.now() - t} ms, ${r.ok ? "PASS" : `REJECTED: ${r.why}`}\n  ${(r.ok ? r.lines : text.split("\n")).join("\n  ")}`);
}));
console.log(`\n${good}/${jobs.length} passed`);
