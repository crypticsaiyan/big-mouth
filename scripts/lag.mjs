// How long after somebody is hit does the attacker see it? node scripts/lag.mjs
import { chromium } from "playwright-core";
const home = process.env.GAME ?? "http://localhost:5199";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const open = async (name) => {
  const page = await (await browser.newContext({ viewport: { width: 800, height: 450 } })).newPage();
  await page.addInitScript((n) => { sessionStorage.setItem("voice", "type"); localStorage.setItem("nick", n); }, name);
  page.on("pageerror", (e) => console.log(name, "PAGE ERROR", String(e).slice(0, 200)));
  await page.goto(home);
  await page.waitForSelector("[data-go=friend]:not([disabled])", { timeout: 40000 });
  return page;
};
const [a, b] = await Promise.all([open("Ana"), open("Bo")]);
await a.click("[data-go=friend]");
const link = await a.waitForFunction(() => /duel\/[A-Z]{5}/.exec(document.querySelector(".lobby-link")?.textContent ?? "")?.[0]);
await b.goto(`${home}/${await link.jsonValue()}`);
await Promise.all([a, b].map((p) => p.waitForSelector(".phase-fight", { timeout: 30000 })));
for (const word of ["laser beam", "fireball", "machine gun", "lightning strike"]) {
  await a.waitForFunction(() => window.game.hud.get().mana >= 40 && !window.game.duel.me.busy, null, { timeout: 15000 }).catch(() => {});
  const falls = (page, key) => page.evaluate((k) => new Promise((done) => {
    const from = window.game.hud.get()[k], t0 = Date.now();
    const t = setInterval(() => { if (window.game.hud.get()[k] < from - 0.5 || Date.now() - t0 > 7000) { clearInterval(t); done(Date.now() - t0 > 7000 ? null : Date.now()); } }, 10);
  }), key);
  const both = Promise.all([falls(b, "hp"), falls(a, "bossHp")]);
  await a.evaluate((w) => window.game.shout(w), word);
  const [felt, seen] = await both;
  console.log(word.padEnd(18), felt && seen ? `attacker sees it ${seen - felt} ms later` : `missed (${felt} ${seen})`);
}
await browser.close();
