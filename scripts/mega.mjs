// Films big attacks in a running match, without waiting for the hype meter: the words are handed to the browser as if the server had sent them.
// node scripts/mega.mjs <folder> <words, comma separated> [who: me,bot] [feet of the target: still,run,bot]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [folder, words, who = "bot", feet = "still"] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1120, height: 630 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
page.on("pageerror", (e) => console.log("PAGE ERROR", String(e.stack ?? e).slice(0, 900)));
page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 300)));
await page.goto(process.env.GAME ?? "http://localhost:5199");
await page.waitForSelector("[data-go=player]:not([disabled])");
await page.click("[data-go=friend]");
await page.waitForSelector(".lobby-link");
await page.click(".lobby .btn:text('Fight the bot')");
await page.waitForFunction(() => document.querySelector(".phase-fight"), null, { timeout: 25000 });
await page.evaluate(async (feet) => {
  const d = window.game.duel, { wordWeapon } = await import("/shared/wordWeapon.ts"), { duelHit } = await import("/shared/duel.ts");
  const escape = d.bot.escape.bind(d.bot);
  d.bot.update = (dt, me, foe) => {
    me.runner.want.x = me.runner.want.y = 0;
    if (feet === "bot") escape(dt, me, foe, foe.runner.at, 0);
  };
  window.told = [];
  for (const k of ["land", "outplay", "say", "hit", "punch"]) d.line[k] = async (...a) => void window.told.push([k, ...a.slice(1)]);
  window.cast = (seat, w) => {
    const recipe = wordWeapon(w), f = seat === d.me.seat ? d.me : d.rival, z = d.me.seat === 0 ? 1 : -1;
    d.me.runner.at.set(0, 0, 4 * z);
    d.rival.runner.at.set(0, 0, -4 * z);
    window.told = [];
    const word = { id: `fake${Math.random()}`, seat, round: d.score.round, key: w, shout: w, state: "ready", final: false, recipe, worth: duelHit(recipe, []), landed: 0, spot: null, holder: null, used: 0, outcome: null, goesAt: d.line.now() + 1300, clash: false, source: "word", inventor: "", worldFirst: false };
    d.words([word]);
    window.fake = word;
    window.actor = f;
  };
}, feet);
for (const w of words.split(",")) {
  const seat = await page.evaluate((who) => (who === "me" ? window.game.duel.me.seat : 1 - window.game.duel.me.seat), who), name = w.replaceAll(" ", "-");
  await page.evaluate(([seat, w]) => window.cast(seat, w), [seat, w]);
  await page.waitForFunction(() => window.actor.act?.step, null, { timeout: 9000 }).catch(() => console.log("never began", w));
  if (feet === "run") await page.evaluate(() => { window.game.steer(1, 0.2); });
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < 9000 && (await page.evaluate(() => window.actor.act?.word.id === window.fake.id))) {
    await page.screenshot({ path: `${folder}/${name}-${String(++i).padStart(2, "0")}.jpg`, type: "jpeg", quality: 80 });
    await page.waitForTimeout(150);
  }
  if (feet === "run") await page.evaluate(() => window.game.steer(0, 0));
  console.log(w, ((Date.now() - t0) / 1000).toFixed(1), "s", await page.evaluate(() => JSON.stringify({ told: window.told, ms: +window.game.frameMs.toFixed(1), zones: window.actor.act?.zones?.length })));
  await page.waitForTimeout(700);
}
await browser.close();
