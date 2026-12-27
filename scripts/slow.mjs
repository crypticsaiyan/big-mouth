// Does a match run at the right speed on a slow computer? Runs for a second at 60 and at 4 pictures a second.
// node scripts/slow.mjs
import { chromium } from "playwright-core";
const home = process.env.GAME ?? "http://localhost:5199";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const run = async (gap) => {
  const page = await (await browser.newContext({ viewport: { width: 800, height: 450 } })).newPage();
  await page.addInitScript(() => {
    sessionStorage.setItem("voice", "type");
    const real = window.requestAnimationFrame.bind(window);
    window.gap = 0; window.drawn = 0;
    window.requestAnimationFrame = (f) => (window.gap ? setTimeout(() => real((t) => { window.drawn++; f(t); }), window.gap) : real((t) => { window.drawn++; f(t); }));
  });
  page.on("pageerror", (e) => console.log("PAGE ERROR", String(e).slice(0, 200)));
  await page.goto(home);
  await page.waitForSelector("[data-go=player]:not([disabled])", { timeout: 40000 });
  await page.click("[data-go=player]");
  await page.waitForSelector(".phase-fight", { timeout: 30000 });
  await page.evaluate((g) => (window.gap = g), gap);
  const look = () => page.evaluate(() => { const { x, z } = window.game.duel.me.runner.at; return { x, z, t: performance.now(), drawn: window.drawn }; });
  await page.keyboard.down("KeyS"); await page.waitForTimeout(300);
  const a = await look(); await page.waitForTimeout(700); const b = await look();
  await page.keyboard.up("KeyS");
  const s = (b.t - a.t) / 1000;
  console.log(`${((b.drawn - a.drawn) / s).toFixed(0)} pictures a second: ran ${(Math.hypot(b.x - a.x, b.z - a.z) / s).toFixed(1)} m/s`);
  await page.close();
};
await Promise.all([run(0), run(240)]);
await browser.close();
