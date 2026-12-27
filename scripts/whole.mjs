// One whole match between two browsers, with the things real people do: look away, reload, ask for a rematch.
// It only reads the page, so it also works on the live site. GAME=https://... node scripts/whole.mjs [folder]
import { chromium } from "playwright-core";
const home = process.env.GAME ?? "http://localhost:5199", folder = process.argv[2], began = Date.now();
const say = (...x) => console.log(`${((Date.now() - began) / 1000).toFixed(0)}s`.padStart(4), ...x);
const flags = ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"];
let bad = 0;
const check = (ok, what) => { say(ok ? "ok  " : "BAD ", what); if (!ok) bad++; };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: flags });
const open = async (name) => {
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  await page.addInitScript((n) => {
    sessionStorage.setItem("voice", "type"); localStorage.setItem("nick", n);
    const real = window.requestAnimationFrame.bind(window), kept = [];
    window.away = false;
    window.requestAnimationFrame = (f) => (window.away ? kept.push(f) : real(f));
    window.back = () => { window.away = false; for (const f of kept.splice(0)) real(f); };
  }, name);
  page.on("pageerror", (e) => { bad++; say(name, "PAGE ERROR", String(e.stack ?? e).slice(0, 300)); });
  page.on("console", (m) => m.type() === "error" && say(name, "console", m.text().slice(0, 200)));
  await page.goto(home);
  await page.waitForSelector("[data-go=friend]:not([disabled])", { timeout: 40000 });
  return page;
};
const [ana, bo] = await Promise.all([open("Ana"), open("Bo")]);
const read = (p) => p.evaluate(() => {
  const q = (s) => document.querySelector(s), n = (s) => Number(q(s)?.getAttribute("aria-valuenow") ?? NaN);
  return { phase: q(".show")?.className.match(/phase-(\w+)/)?.[1], you: n('[aria-label="Your health"]'), rival: n('.plate-rival [aria-label^="Health of"]'), card: q(".card.recap")?.innerText.replace(/\s+/g, " ") ?? "", mine: document.querySelectorAll(".plate-you .kos .on").length, theirs: document.querySelectorAll(".plate-rival .kos .on").length };
});
await ana.click("[data-go=friend]");
const link = await ana.waitForFunction(() => /duel\/[A-Z]{5}/.exec(document.querySelector(".lobby-link")?.textContent ?? "")?.[0]);
await bo.goto(`${home}/${await link.jsonValue()}`);
await Promise.all([ana, bo].map((p) => p.waitForSelector(".phase-fight", { timeout: 30000 })));
say("fight");
const speak = async (page, word) => { await page.keyboard.press("Enter"); await page.keyboard.type(word); await page.keyboard.press("Enter"); };
const words = ["fireball", "uppercut", "lightning strike", "ice spikes", "boulder", "flying kick", "poison gas", "laser beam", "tornado", "thunder punch", "shark attack", "rocket launcher", "grenade", "avalanche", "headbutt", "geyser", "bees", "acid spray", "steam roller", "sword rain", "frost beam", "anvil", "body slam", "roundhouse kick"];
let i = 0, next = 0, away = 0, loaded = false, low = 100;
await bo.evaluate(() => (window.away = true)); away = Date.now(); say("Bo looks away");
while (Date.now() - began < 100000) {
  const [a, b] = await Promise.all([read(ana), read(bo)]);
  if (a.card && b.card) break;
  if (away && (Date.now() - away > 9000 || a.mine)) {
    const lost = a.rival; away = 0; await bo.evaluate(() => window.back()); await bo.waitForTimeout(500);
    check(lost < 100 || a.mine, `Bo was hurt while looking away (${lost} left)`);
  }
  if (!loaded && a.mine === 1 && a.phase === "fight" && a.rival < 90) {
    loaded = true; const before = a.rival;
    await bo.reload();
    await bo.waitForFunction(() => /phase-(fight|final|recap|ko)/.test(document.querySelector(".show")?.className ?? ""), null, { timeout: 11000 }).catch(() => {});
    await bo.waitForTimeout(700);
    const [x, y] = await Promise.all([read(ana), read(bo)]);
    check(y.phase === x.phase && Math.abs(y.you - x.rival) < 3 && y.theirs === 1, `Bo reloaded into the same fight (${x.phase}/${y.phase}, health ${before} then ${x.rival}/${y.you})`);
  }
  if (["fight", "final"].includes(a.phase) && Date.now() > next && i < words.length) { next = Date.now() + 2300; await speak(ana, words[i++]); }
  low = Math.min(low, a.rival);
  await ana.waitForTimeout(200);
}
let [a, b] = await Promise.all([read(ana), read(bo)]);
check(a.card.startsWith("You win") && b.card.startsWith("Ana wins"), `cards: ${a.card.slice(0, 60)} | ${b.card.slice(0, 60)}`);
if (folder) await Promise.all([ana.screenshot({ path: `${folder}/ana.png` }), bo.screenshot({ path: `${folder}/bo.png` })]);
await ana.click(".recap .btn:text('Rematch')");
await bo.waitForSelector("text=wants a rematch", { timeout: 6000 }).then(() => check(true, "Bo sees the request"), () => check(false, "Bo sees the request"));
if (folder) await bo.screenshot({ path: `${folder}/asked.png` });
await bo.click(".recap .btn:text('Rematch')");
await Promise.all([ana, bo].map((p) => p.waitForSelector(".phase-fight", { timeout: 15000 }))).then(() => check(true, "the rematch began"), () => check(false, "the rematch began"));
[a, b] = await Promise.all([read(ana), read(bo)]);
check(a.you === 100 && a.rival === 100 && b.you === 100 && a.mine === 0, `fresh health ${a.you}/${a.rival}`);
say(bad ? `${bad} problems` : "all good");
await browser.close();
process.exit(bad ? 1 : 0);
