// Two real browsers that must see the same end. rays, domains: both answer a big one with a big one and push.
// stop: one stops time and the other tries to walk. fist: one drops a giant fist, the other runs off the mark.
// node scripts/clash-pair.mjs <folder for pictures> <rays|domains|stop|fist> [relay: forbid the direct line]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [folder, part = "rays", relay] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const pages = await Promise.all(["Ana", "Bo"].map(async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 576 } });
  await ctx.addInitScript(([n, r]) => { localStorage.setItem("nick", n); if (r) delete window.RTCPeerConnection; }, [name, relay === "relay"]);
  const page = await ctx.newPage();
  await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
  page.on("pageerror", (e) => console.log(name, "PAGE ERROR", String(e.stack ?? e).slice(0, 400)));
  page.on("console", (m) => m.type() === "error" && console.log(name, "console", m.text().slice(0, 300)));
  await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
  await page.waitForSelector("[data-go=player]:not([disabled])");
  return page;
}));
const [ana, bo] = pages, both = (f, arg) => Promise.all(pages.map((p) => p.evaluate(f, arg)));
await ana.click("[data-go=player]");
await ana.waitForTimeout(600);
await bo.click("[data-go=player]");
await Promise.all(pages.map((p) => p.waitForFunction(() => window.game.hud.get().phase === "fight", null, { timeout: 25000 })));
let n = 0;
const shot = async (name) => { n++; await Promise.all(pages.map((p, i) => p.screenshot({ path: `${folder}/${n}-${name}-${"ab"[i]}.jpg`, type: "jpeg", quality: 82 }))); };
const until = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 20000, polling: 40 }).catch(() => console.log("TIMEOUT", String(f)));
const tell = async (what) => console.log(what, ...(await both(() => { const h = window.game.hud.get(), s = window.game.duel.score.struggle; return JSON.stringify({ hp: [h.hp, h.bossHp], realm: h.realm && [h.realm.name, h.realm.mine], struggle: h.struggle && [h.struggle.pos, h.struggle.why], won: s?.won, by: s?.by, hurts: s?.hurts, ails: [h.ails, h.rivalAils], ms: +window.game.frameMs.toFixed(1) }); })));
/** Hammers, `each` milliseconds between two pushes. */
const hammer = async (p, each) => {
  await until(p, () => window.game.duel.pushing);
  while (await p.evaluate(() => window.game.duel.pushing && window.game.duel.score.struggle?.won === undefined)) {
    await p.keyboard.press("Space");
    await p.waitForTimeout(each);
  }
};
/** Both report kicks that hit them until the crowd wants a big one from both. */
const fill = async () => {
  for (let i = 0; i < 40; i++) {
    const ready = await both(() => { void window.game.duel.line.punch(3, false); return window.game.hud.get().hype.ready; });
    if (ready.every(Boolean)) return;
    await ana.waitForTimeout(620);
  }
  console.log("never ready");
};
async function meet(what, first, second, wait, paces) {
  await fill();
  await Promise.all(pages.map((p) => until(p, () => window.game.hud.get().mana >= 60)));
  await ana.evaluate((w) => window.game.shout(w), first);
  await wait();
  await bo.evaluate((w) => window.game.shout(w), second);
  await Promise.all([hammer(ana, paces[0]), hammer(bo, paces[1]), until(ana, () => window.game.duel.pushing).then(() => ana.waitForTimeout(1300)).then(() => shot(what)).then(() => tell(what))]);
  await ana.waitForTimeout(1400);
  await shot(`${what}-end`);
  await tell(`${what} end`);
}
if (part === "rays") await meet("rays", "spirit bomb", "tsunami", () => ana.waitForTimeout(800), [95, 260]);
if (part === "domains") await meet("domains", "domain expansion", "frozen realm", () => until(bo, () => window.game.hud.get().realm && !window.game.duel.locked), [230, 80]);
const places = async (what) => console.log(what, ...(await both(() => { const d = window.game.duel, r = (v) => +v.toFixed(1), at = (f) => [r(f.runner.at.x), r(f.runner.at.z)]; return JSON.stringify({ me: at(d.me), rival: at(d.rival) }); })));
if (part === "stop") {
  await fill();
  await until(ana, () => window.game.hud.get().mana >= 50);
  await bo.keyboard.down("a");
  await ana.evaluate(() => window.game.shout("time stop"));
  await until(bo, () => window.game.hud.get().stopped);
  await bo.waitForTimeout(300);
  await tell("stopped");
  await places("stopped");
  await ana.keyboard.down("w");
  await ana.waitForTimeout(1600);
  await shot("stopped");
  await places("later");
  await bo.evaluate(() => window.game.shout("fireball"));
  await ana.keyboard.up("w");
  await until(bo, () => !window.game.hud.get().stopped);
  await bo.waitForTimeout(500);
  await places("time runs");
  await tell("time runs");
}
if (part === "fist") {
  await fill();
  await until(ana, () => window.game.hud.get().mana >= 50);
  await tell("before");
  await ana.evaluate(() => window.game.shout("giant fist"));
  await until(bo, () => window.game.hud.get().escape);
  await bo.keyboard.down("a");
  await bo.waitForTimeout(350);
  await shot("mark");
  await bo.waitForTimeout(700);
  await shot("fist");
  await bo.waitForTimeout(1200);
  await tell("ran away");
  await places("ran away");
}
await browser.close();
