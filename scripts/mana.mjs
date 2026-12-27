// Checks the strategy around big attacks against the real server: too little mana, the countdown, breaking one, two that clash, and bracing.
// node scripts/mana.mjs <folder for pictures> [look] [steps: dry,big,break,clash,threat]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [folder, look = "blocks", only = ""] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
page.on("pageerror", (e) => console.log("PAGE ERROR", String(e.stack ?? e).slice(0, 500)));
await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/?look=${look}`);
await page.waitForSelector("[data-go=player]:not([disabled])");
await page.click("[data-go=friend]");
await page.waitForSelector(".lobby-link");
await page.click(".lobby .btn:text('Fight the bot')");
await page.waitForFunction(() => document.querySelector(".phase-fight"), null, { timeout: 25000 });
await page.evaluate(() => {
  const d = window.game.duel;
  d.bot.update = (dt, me) => { me.runner.want.x = me.runner.want.y = 0; };
  window.stand = (gap) => {
    const z = d.me.seat === 0 ? 1 : -1;
    d.me.runner.at.set(0, 0, (gap / 2) * z);
    d.rival.runner.at.set(0, 0, (-gap / 2) * z);
  };
  window.log = [];
  let was = "";
  setInterval(() => {
    const h = window.game.hud.get(), c = h.charge, now = JSON.stringify([c && `${c.mine ? "my" : "their"} ${c.name} ${c.left}${c.strain ? ` strain ${c.strain.toFixed(1)}` : ""}${c.clash ? " clash" : ""}`, h.hp, h.bossHp, h.banner?.text]);
    if (now !== was) window.log.push(`${((performance.now() % 1e6) / 1000).toFixed(1)}s ${now} mana ${h.mana}/${h.rivalMana}`);
    was = now;
  }, 50);
});
let n = 0;
const shot = (name) => page.screenshot({ path: `${folder}/${String(++n).padStart(2, "0")}-${name}.jpg`, type: "jpeg", quality: 85 });
const me = (w) => page.evaluate((w) => window.game.shout(w), w);
const bot = (w) => page.evaluate((w) => { const d = window.game.duel; void d.utter(d.rival, w); }, w);
const until = (what, timeout = 9000) => page.waitForFunction(what, null, { timeout, polling: 30 }).catch(() => console.log("TIMEOUT", String(what)));
const mana = (whose, much) => page.waitForFunction(([k, m]) => window.game.hud.get()[k] >= m, [whose, much], { timeout: 25000 });
const calm = () => until(() => { const d = window.game.duel; return !d.me.busy && !d.rival.busy; }, 14000);
/** Kicks until the crowd wants a big one from both. */
const fill = async () => {
  for (let i = 0; i < 60; i++) {
    const open = await page.evaluate(() => {
      const g = window.game, h = g.hud.get();
      if (!h.hype.ready) void g.duel.line.punch(3, true);
      if (!h.rivalHype.ready) void g.duel.line.punch(3, false);
      return !h.hype.ready || !h.rivalHype.ready;
    });
    if (!open) return;
    await page.waitForTimeout(620);
  }
};
const steps = {
  async dry() {
    await me("domain expansion");
    await page.waitForTimeout(250);
    await shot("too-expensive");
  },
  async big() {
    await fill();
    await mana("mana", 60);
    await page.evaluate(() => window.stand(6));
    await me("domain expansion");
    for (const left of [3, 2, 1]) {
      await page.waitForFunction((left) => window.game.hud.get().charge?.left === left, left, { timeout: 6000, polling: 30 });
      await page.waitForTimeout(350);
      await shot(`countdown-${left}`);
    }
    await until(() => window.game.duel.me.act?.step);
    await page.waitForTimeout(2600);
    await shot("domain");
    await calm();
  },
  async break() {
    await fill();
    await mana("rivalMana", 60);
    await page.evaluate(() => window.stand(2.4));
    await bot("meteor strike");
    await until(() => window.game.hud.get().charge?.left === 3);
    await page.waitForTimeout(300);
    await shot("their-countdown");
    await me("uppercut");
    await until(() => /broke/.test(window.game.hud.get().banner?.top ?? ""), 5000);
    await page.waitForTimeout(120);
    await shot("broken");
    await calm();
  },
  async clash() {
    await fill();
    await mana("mana", 60);
    await mana("rivalMana", 60);
    await page.evaluate(() => window.stand(7));
    await bot("dimension slash");
    await until(() => window.game.hud.get().charge);
    await me("spirit bomb");
    await until(() => window.game.duel.me.act?.step);
    await page.waitForTimeout(700);
    await shot("clash");
    await page.waitForTimeout(1050);
    await shot("clash-ends");
    await calm();
  },
  async threat() {
    await fill();
    await mana("rivalMana", 60);
    await page.evaluate(() => window.stand(6));
    await bot("giant fist");
    await until(() => window.game.duel.rival.act?.step);
    await page.evaluate(() => window.game.roll());
    await page.waitForTimeout(300);
    await calm();
  },
};
for (const [name, step] of Object.entries(steps)) if (!only || only.split(",").includes(name)) await step();
await page.waitForTimeout(500);
console.log((await page.evaluate(() => window.log)).join("\n"));
await browser.close();
