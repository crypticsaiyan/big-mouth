// Somebody looks at another tab in the middle of a match. They have to be hit all the same.
// node scripts/away.mjs [seconds]
import { chromium } from "playwright-core";
const home = process.env.GAME ?? "http://localhost:5199", seconds = Number(process.argv[2] ?? 22);
const flags = ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"];
// Playwright keeps every tab awake. These are the switches it does that with.
const awake = ["--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"];
const open = async (name) => {
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: flags, ignoreDefaultArgs: awake });
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  await page.addInitScript((n) => { sessionStorage.setItem("voice", "type"); localStorage.setItem("nick", n); window.frames_ = 0; const f = () => { window.frames_++; requestAnimationFrame(f); }; f(); }, name);
  page.on("pageerror", (e) => console.log(name, "PAGE ERROR", String(e.stack ?? e).slice(0, 300)));
  await page.goto(home);
  await page.waitForSelector("[data-go=friend]:not([disabled])", { timeout: 40000 });
  return { browser, page };
};
const a = await open("Away"), b = await open("Bo");
await a.page.click("[data-go=friend]");
const link = await a.page.waitForFunction(() => /duel\/[A-Z]{5}/.exec(document.querySelector(".lobby-link")?.textContent ?? "")?.[0]);
await b.page.goto(`${home}/${await link.jsonValue()}`);
await b.page.waitForSelector(".phase-fight", { timeout: 20000 });
// A real hidden tab: the window goes down to the task bar.
const cdp = await a.page.context().newCDPSession(a.page);
await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: false }).catch(() => {});
const { windowId } = await cdp.send("Browser.getWindowForTarget");
await cdp.send("Browser.setWindowBounds", { windowId, bounds: { windowState: "minimized" } });
// ASLEEP=1: not a single frame any more, as in a covered tab.
if (process.env.ASLEEP) await a.page.evaluate(() => { window.requestAnimationFrame = () => 0; });
await a.page.waitForTimeout(600);
const look = () => a.page.evaluate(() => ({ seen: document.visibilityState, frames: window.frames_, hp: window.game?.hud.get().hp, z: window.game?.duel?.me.runner.at.z.toFixed(1) }));
const before = await look();
console.log("away:", JSON.stringify(before));
const words = ["fireball", "uppercut", "lightning strike", "ice spikes", "machine gun", "boulder", "flying kick", "poison gas"];
for (let t = 0, i = 0; t < seconds; t += 3) {
  await b.page.keyboard.press("Enter");
  await b.page.keyboard.type(words[i++ % words.length]);
  await b.page.keyboard.press("Enter");
  await b.page.waitForTimeout(3000);
  const rival = await b.page.evaluate(() => { const h = window.game?.hud.get(); return h && { rival: h.bossHp, kos: h.duel?.mine, phase: h.phase, mana: h.mana, said: [...document.querySelectorAll(".toast, .hint, .refusal, [role=status], [role=alert]")].map((e) => e.textContent).join(" / ").slice(0, 120) }; });
  console.log(words[(i - 1) % words.length].padEnd(18), "attacker sees", JSON.stringify(rival), "| away", JSON.stringify(await look()));
}
const after = await look();
console.log(after.frames - before.frames < 10 ? "The tab was really asleep." : `The tab was NOT asleep: ${after.frames - before.frames} frames.`);
await Promise.all([a.browser.close(), b.browser.close()]);
