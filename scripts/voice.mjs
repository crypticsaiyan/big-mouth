// Developer helper: real speech, end to end. Chrome hears a WAV file as its microphone and we time each shout.
// node scripts/voice.mjs /abs/shouts.wav [seconds] [screenshotPrefix]
import { chromium } from "playwright-core";
const [wav, seconds = "42", shots] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [
  "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu",
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${wav}%noloop`,
] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 810 }, permissions: ["microphone"] })).newPage();
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
page.on("console", (m) => ["error", "warning"].includes(m.type()) && !m.text().includes("GPU stall") && console.log("browser:", m.text().slice(0, 300)));
page.on("pageerror", (e) => console.log("browser:", String(e).slice(0, 300)));
await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
await page.waitForFunction(() => window.game, null, { timeout: 15000 });
await page.waitForTimeout(500);
await page.click("[data-go=trial]");
await page.waitForSelector(".mic", { timeout: 15000 });
await page.evaluate(() => {
  const g = window.game;
  const log = (window.log = []);
  let quiet = 0;
  let seen = null;
  const shout = g.shout.bind(g);
  g.shout = (text) => {
    const now = performance.now();
    log.push({ text, heard: Math.round(now - quiet), quiet });
    return shout(text);
  };
  setInterval(() => {
    if (g.loudness > 0.135) quiet = performance.now();
    const f = g.forging;
    if (f?.answer && f !== seen) {
      seen = f;
      const row = log.findLast((r) => !r.weapon);
      if (row) Object.assign(row, { weapon: f.answer.recipe?.name ?? f.answer.status, source: f.answer.source, ai: f.answer.aiMs, total: Math.round(performance.now() - row.quiet) });
    }
  }, 8);
});
await page.click(".mic");
const from = Date.now();
let n = 0;
let filmed = 0;
let filler = 0;
const typed = ["fire hose", "uppercut", "grand piano", "car battery", "monster truck", "snowman"];
while (Date.now() - from < Number(seconds) * 1000) {
  await page.waitForTimeout(1000);
  const made = await page.evaluate(() => window.log.filter((r) => r.weapon).length);
  const phase = await page.evaluate(() => document.querySelector(".show")?.className.match(/phase-(\w+)/)?.[1]);
  // The spoken part is over: type until the boss is down.
  if (/fight|final/.test(phase) && Date.now() - from > 36_000) await page.evaluate((w) => window.game.shout(w), typed[filler++ % typed.length]);
  if (phase === "recap") await page.click(".recap .btn-main", { timeout: 800 }).catch(() => {});
  if (phase === "interview" && filmed < 3) {
    const sound = await page.evaluate(() => [...document.querySelectorAll("audio,video")].map((a) => ({ playing: !a.paused, at: a.currentTime, long: a.duration })));
    console.log(`${((Date.now() - from) / 1000).toFixed(0)}s interview`, JSON.stringify(sound));
    if (shots) await page.screenshot({ path: `${shots}-interview${filmed}.png` });
    filmed++;
    await page.waitForTimeout(2500);
  }
  if (shots && made > n) await page.screenshot({ path: `${shots}${(n = made)}.png` });
}
for (const r of await page.evaluate(() => window.log)) console.log(JSON.stringify({ ...r, quiet: undefined }));
console.log("ended in phase:", await page.evaluate(() => document.querySelector(".show")?.className));
await browser.close();
