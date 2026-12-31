// Developer helper: plays a scripted fight and takes screenshots. node scripts/play.mjs <outPrefix> <title|rustalot|soup|champion> <WxH> "<action;action;...>"
// actions: until:<js> wait for a condition, c:<selector> click, s:<ms> wait, w:<word> shout, p:<name> screenshot, e:<js> evaluate, burst:<name>:<n>:<gap>
import { chromium } from "playwright-core";
const [prefix, mode, size, script, url = `${process.env.GAME ?? "http://localhost:5199"}/`] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600, deviceScaleFactor: width < 600 ? 2 : 1 })).newPage();
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
const errors = new Set();
page.on("console", (m) => ["error", "warning"].includes(m.type()) && !m.text().includes("GPU stall") && errors.add(m.text().slice(0, 500)));
page.on("pageerror", (e) => errors.add(String(e.stack ?? e).slice(0, 700)));
await page.goto(url);
await page.waitForFunction(() => window.game, null, { timeout: 15000 });
await page.waitForTimeout(500);
if (mode !== "title") { await page.click("[data-go=boss]"); await page.click(`[data-boss=${mode}]`); }
for (const step of script.split(";")) {
  const [k, ...rest] = step.trim().split(":");
  const v = rest.join(":");
  if (k === "until") await page.waitForFunction(v, null, { timeout: 9000 }).catch(() => console.log("TIMEOUT", v));
  if (k === "c") await page.click(v);
  if (k === "s") await page.waitForTimeout(Number(v));
  if (k === "w") await page.evaluate((x) => window.game.shout(x), v);
  if (k === "p") await page.screenshot({ path: `${prefix}${v}.png` });
  if (k === "e") console.log(JSON.stringify(await page.evaluate(v)));
  if (k === "burst") { const [n, c, g] = v.split(":"); for (let i = 0; i < Number(c); i++) { await page.screenshot({ path: `${prefix}${n}${i}.png` }); await page.waitForTimeout(Number(g)); } }
}
console.log([...errors].slice(0, 8).join("\n---\n"));
await browser.close();
