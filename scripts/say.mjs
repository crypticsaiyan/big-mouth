// says each word in one fight, pictures while it flies, prints side and effect: node scripts/say.mjs out "a,b,c"
import { chromium } from "playwright-core";
const [out, list, url = "http://localhost:5198/"] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan","--enable-features=Vulkan","--ignore-gpu-blocklist","--enable-gpu"] });
const p = await b.newPage({ viewport: { width: 1440, height: 810 } });
await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
p.on("pageerror", e => console.log("PAGE ERROR", String(e).slice(0, 300)));
await p.goto(url); await p.waitForFunction(() => window.game); await p.waitForTimeout(500);
await p.click("[data-go=boss]"); await p.click("[data-boss=rustalot]");
await p.waitForFunction(() => window.game.hud.get().phase === "fight", null, { timeout: 20000 });
await p.evaluate(() => { setInterval(() => { const h = window.game.hud.get(); window.game.moves.brain.delay(3); if (h.hp < 60) window.game.hud.set({ hp: 100 }); }, 100); });
let i = 0;
for (const w of list.split(",")) {
  const before = await p.evaluate(() => { const h = window.game.hud.get(); return { boss: h.bossHp, hp: h.hp }; });
  await p.keyboard.press("Enter"); await p.keyboard.type(w); await p.keyboard.press("Enter");
  await p.waitForFunction(() => window.game.act, null, { timeout: 9000 }).catch(() => console.log("no act for", w));
  const side = await p.evaluate(() => { const a = window.game.act; return a && { side: a.outcome.side, verdict: a.outcome.verdict, atk: a.recipe.atk, fx: a.recipe.fx?.join?.("+") ?? a.recipe.power, src: a.entry.source, ms: a.entry.forgeMs }; });
  await p.waitForFunction(() => !window.game.act || window.game.act.step, null, { timeout: 9000 }).catch(() => {});
  await p.waitForTimeout(500); await p.screenshot({ path: `${out}${String(i).padStart(2, "0")}a.jpg`, type: "jpeg" });
  await p.waitForTimeout(450); await p.screenshot({ path: `${out}${String(i++).padStart(2, "0")}b.jpg`, type: "jpeg" });
  await p.waitForFunction(() => !window.game.hud.get().busy, null, { timeout: 12000 }).catch(() => console.log("stuck", w));
  const after = await p.evaluate(() => { const h = window.game.hud.get(); return { boss: h.bossHp, hp: h.hp, anger: h.anger }; });
  console.log(w, JSON.stringify(side), "boss", after.boss - before.boss, "you", after.hp - before.hp, "anger", after.anger);
  if (await p.evaluate(() => window.game.hud.get().phase) === "final") break;
}
await b.close();
