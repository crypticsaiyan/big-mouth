// The own domain and stopped time against a boss, and what attacks leave behind on it.
// node scripts/solo-realm.mjs <folder for pictures> [domain|stop]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [folder, part = "domain"] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
page.on("pageerror", (e) => console.log("PAGE ERROR", String(e.stack ?? e).slice(0, 500)));
await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
await page.waitForSelector("[data-go=boss]:not([disabled])");
await page.click("[data-go=boss]"); await page.click("[data-boss=rustalot]");
await page.waitForFunction(() => window.game.hud.get().phase === "fight", null, { timeout: 25000 });
await page.evaluate(() => { const t = setInterval(() => window.game.moves.brain.delay(3), 100); window.wake = () => clearInterval(t); });
let n = 0;
const shot = (name) => page.screenshot({ path: `${folder}/${++n}-${name}.jpg`, type: "jpeg", quality: 85 });
const state = (what) => page.evaluate(() => { const g = window.game, h = g.hud.get(); return JSON.stringify({ boss: h.bossHp, hp: h.hp, mana: h.mana, price: h.price, hype: h.hype, stopped: h.stopped, realm: h.realm && [h.realm.name, h.realm.left, h.realm.whole], ms: +g.frameMs.toFixed(1), phase: h.phase }); }).then((s) => console.log(what, s));
const until = (f, timeout = 20000) => page.waitForFunction(f, null, { timeout, polling: 40 }).catch(() => console.log("TIMEOUT", String(f)));
const say = (w) => page.evaluate((w) => window.game.shout(w), w);
/** The crowd's meter, filled at once. */
const thrill = () => page.evaluate(() => window.game.excite(100));
await state("start");
if (part === "stop") {
  await say("time stop");
  await page.waitForTimeout(400);
  await shot("locked");
  await state("locked");
  await thrill();
  await until(() => window.game.hud.get().mana >= 50);
  await page.evaluate(() => { window.wake(); window.game.moves.brain.delay(0); });
  await say("time stop");
  await until(() => window.game.hud.get().stopped);
  for (const i of [1, 2, 3]) {
    await page.waitForTimeout(700);
    await shot(`stop-${i}`);
    await state("stopped");
  }
  await say("fireball");
  await page.waitForTimeout(900);
  await shot("word-in-it");
  await state("a word at a statue");
  await until(() => !window.game.hud.get().stopped);
  await page.waitForTimeout(1200);
  await shot("again");
  await state("time runs");
  await browser.close();
  process.exit();
}
await say("fireball");
await page.waitForTimeout(3500);
await state("fireball and what it leaves");
await until(() => window.game.hud.get().mana >= 60);
await thrill();
await say("domain expansion");
await until(() => window.game.hud.get().realm);
await page.waitForTimeout(500);
await shot("domain");
await state("domain");
await say("uppercut");
await page.waitForTimeout(1600);
await shot("word-inside");
await state("uppercut inside");
await page.evaluate(() => { window.wake(); window.game.moves.brain.delay(0); });
await page.waitForTimeout(3500);
await shot("boss-inside");
await state("the boss fights back");
await until(() => !window.game.hud.get().realm);
await page.waitForTimeout(250);
await shot("over");
await page.waitForTimeout(1500);
await shot("arena-again");
await state("over");
await browser.close();
