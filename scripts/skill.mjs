// Checks skill and boosts against the real server: a parry, a perfect dodge, a punch under somebody who flies, armor.
// node scripts/skill.mjs <folder for pictures> [look]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [folder, look = "blocks"] = process.argv.slice(2);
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
  /** The rival says something. `early` seconds before it lands the player does `move`. */
  window.attack = (word, early, move) => new Promise((done) => {
    const { me, rival } = d;
    rival.runner.at.set(0, 0, me.runner.at.z > 0 ? me.runner.at.z - 4 : me.runner.at.z + 4);
    me.runner.at.x = 0;
    const lands = { uppercut: 0.37, "roundhouse kick": 0.36, "lightning strike": 0.55, headbutt: 0.38 }[word];
    void d.utter(rival, word);
    let at = null, moved = false;
    const t = setInterval(() => {
      if (at === null && rival.act?.step) at = performance.now();
      if (at === null) return;
      const s = (performance.now() - at) / 1000;
      if (!moved && s > lands - early) {
        moved = true;
        if (move) window.game[move]();
      }
      if (s > lands + 1.4) {
        clearInterval(t);
        done();
      }
    }, 5);
  });
});
const shot = (name) => page.screenshot({ path: `${folder}/${name}.jpg`, type: "jpeg", quality: 85 });
const state = () => page.evaluate(() => { const g = window.game, h = g.hud.get(), s = g.duel.score; return { hud: [h.hp, h.bossHp], server: s.players.map((p) => p.hp), edge: h.edge, boosts: h.boosts.map((b) => b.title), y: +g.duel.me.runner.at.y.toFixed(1), ms: +g.frameMs.toFixed(1) }; });
const say = async (w) => {
  await page.keyboard.press("Enter");
  await page.keyboard.type(w);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1900);
};
const attack = async (word, early, move, name) => {
  const going = page.evaluate(([w, e, m]) => window.attack(w, e, m), [word, early, move]);
  if (name) await page.waitForFunction(() => window.game.duel.returns.length || window.game.hud.get().edge, null, { timeout: 6000, polling: 20 }).then(() => shot(name), () => console.log("nothing happened:", name));
  await going;
};
console.log("start", JSON.stringify(await state()));
await attack("uppercut", 0.12, "parry", "parry");
console.log("parried uppercut", JSON.stringify(await state()));
await attack("lightning strike", 0.09, "roll", "perfect");
console.log("perfect dodge", JSON.stringify(await state()));
await shot("edge");
await say("jetpack");
await page.keyboard.down("Space");
await page.waitForTimeout(1100);
await shot("flying");
await attack("headbutt", 0, null);
await page.keyboard.up("Space");
console.log("flew over a headbutt", JSON.stringify(await state()));
await say("iron armor");
await attack("roundhouse kick", 0, null);
await shot("armor");
console.log("kick against armor", JSON.stringify(await state()));
await browser.close();
