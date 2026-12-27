// Checks domains and struggles against the real server: a domain that stays, its law, two that fight for the ring, and stopped time. The meter for big attacks is filled the honest way, with kicks.
// node scripts/clash.mjs <folder for pictures> [look] [steps: domain,versus,rays,stop,fists,after]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [folder, look = "blocks", only = ""] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
page.on("pageerror", (e) => console.log("PAGE ERROR", String(e.stack ?? e).slice(0, 600)));
page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 300)));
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
});
/** Kicks until the crowd wants a big one from both, or from one of them. */
const fill = async (...who) => {
  for (let i = 0; i < 60; i++) {
    const open = await page.evaluate((who) => {
      const g = window.game, d = g.duel, h = g.hud.get();
      const left = who.filter((w) => !(w === "me" ? h.hype : h.rivalHype).ready);
      for (const w of left) void d.line.punch(3, w === "me");
      return left.length;
    }, who);
    if (!open) return console.log("ready after", i, "kicks");
    await page.waitForTimeout(620);
  }
  console.log("never ready");
};
let n = 0;
const shot = (name) => page.screenshot({ path: `${folder}/${String(++n).padStart(2, "0")}-${name}.jpg`, type: "jpeg", quality: 85 });
const me = (w) => page.evaluate((w) => window.game.shout(w), w);
const bot = (w) => page.evaluate((w) => { const d = window.game.duel; void d.utter(d.rival, w); }, w);
const until = (what, timeout = 14000) => page.waitForFunction(what, null, { timeout, polling: 30 }).catch(() => console.log("TIMEOUT", String(what)));
const mana = (whose, much) => page.waitForFunction(([k, m]) => window.game.hud.get()[k] >= m, [whose, much], { timeout: 25000 });
const state = (what) => page.evaluate(() => {
  const g = window.game, h = g.hud.get();
  return JSON.stringify({ hp: [h.hp, h.bossHp], hype: [h.hype, h.rivalHype], stopped: h.stopped, time: h.timeLeft, mana: [h.mana, h.rivalMana], price: h.price, realm: h.realm && [h.realm.name, h.realm.law, h.realm.mine, h.realm.left, +h.realm.whole.toFixed(2)], ails: [h.ails, h.rivalAils], struggle: h.struggle, banner: h.banner && [h.banner.top, h.banner.text], ms: +g.frameMs.toFixed(1) });
}).then((s) => console.log(what, s));
const steps = {
  async fists() {
    await page.evaluate(() => window.stand(1.6));
    await page.keyboard.down("r");
    for (const i of [1, 2, 3, 4]) {
      await page.waitForTimeout(i === 1 ? 110 : 290);
      await shot(`fist-${i}`);
    }
    await page.waitForTimeout(500);
    await page.keyboard.up("r");
    await state("fists");
  },
  async domain() {
    await me("domain expansion");
    await page.waitForTimeout(400);
    await shot("locked");
    await state("not yet");
    await fill("me", "bot");
    await page.evaluate(() => window.stand(6));
    await me("domain expansion");
    await until(() => window.game.hud.get().realm);
    await page.waitForTimeout(300);
    await shot("my-domain");
    await state("my domain");
    await me("fireball");
    await until(() => window.game.duel.score.players[1].ails.length, 6000);
    await page.waitForTimeout(200);
    await shot("burning-in-it");
    await state("a word in it");
  },
  async versus() {
    await fill("me", "bot");
    await page.evaluate(() => window.stand(6));
    await me("domain expansion");
    await until(() => window.game.hud.get().realm, 9000);
    await bot("frozen realm");
    await until(() => window.game.duel.pushing);
    await page.waitForTimeout(500);
    await shot("two-worlds");
    for (let i = 0; i < 36 && (await page.evaluate(() => window.game.duel.pushing)); i++) {
      await page.keyboard.press("Space");
      await page.waitForTimeout(40);
      if (i === 18) {
        await shot("pushing");
        await state("pushing");
      }
    }
    await until(() => !window.game.duel.pushing || window.game.duel.score.struggle?.won !== undefined);
    await page.waitForTimeout(350);
    await shot("through");
    await page.waitForTimeout(1100);
    await shot("after");
    await state("after the struggle");
  },
  async rays() {
    await fill("me", "bot");
    await until(() => !window.game.duel.locked);
    await me("spirit bomb");
    await page.waitForTimeout(700);
    await bot("meteor strike");
    await until(() => window.game.duel.pushing);
    await page.waitForTimeout(900);
    await shot("rays");
    await until(() => window.game.duel.score.struggle?.won !== undefined);
    await page.waitForTimeout(500);
    await shot("lost");
    await state("without pushing");
  },
  async stop() {
    await fill("me");
    await page.evaluate(() => window.stand(5));
    await me("time stop");
    await until(() => window.game.hud.get().charge);
    await shot("countdown");
    await until(() => window.game.duel.me.act?.step);
    await page.waitForTimeout(250);
    await shot("name");
    await until(() => window.game.hud.get().stopped);
    await state("stopped");
    // The rival was on its way somewhere.
    await page.evaluate(() => window.game.steer(0, 1));
    for (const i of [1, 2, 3, 4]) {
      await page.waitForTimeout(i === 1 ? 350 : 500);
      if (i === 2) {
        await page.evaluate(() => window.game.steer(0, 0));
        await page.keyboard.down("r");
      }
      await shot(`stop-${i}`);
    }
    await state("hitting a statue");
    await page.keyboard.up("r");
    await until(() => !window.game.hud.get().stopped);
    await page.waitForTimeout(300);
    await shot("again");
    await state("time runs");
  },
  async after() {
    for (const w of ["water blast", "lightning strike", "poison gas", "flash bang"]) {
      await mana("rivalMana", 26);
      await until(() => !window.game.duel.rival.busy);
      await page.evaluate(() => window.stand(5));
      await bot(w);
      await until(() => window.game.duel.me.runner.at.length() > 0 && window.game.duel.rival.act?.struck, 5000);
      await page.waitForTimeout(350);
      await shot(w.replace(" ", "-"));
      await state(w);
    }
  },
};
for (const [name, run] of Object.entries(steps)) if (!only || only.split(",").includes(name)) await run();
await browser.close();
