// The microphone step before the first match, and the microphone in the match after it.
// node scripts/mic.mjs <folder> <denied|quiet|broken|speech> [/abs/sound.wav] [phone]
// "denied", "quiet" and "broken" cost nothing. "speech" opens two sessions at the speech service. The file should say "fireball" after a second and another word later.
import { chromium } from "playwright-core";
const [folder, mode, wav, size] = process.argv.slice(2), phone = size === "phone";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [
  "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu", "--use-fake-device-for-media-stream", ...(wav ? [`--use-file-for-fake-audio-capture=${wav}%noloop`] : []),
] });
const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, isMobile: phone, hasTouch: phone, permissions: mode === "denied" ? [] : ["microphone"] });
const page = await ctx.newPage();
const lines = [], home = process.env.GAME ?? "http://localhost:5199";
page.on("pageerror", (e) => console.log("PAGE ERROR", String(e.stack ?? e).slice(0, 400)));
page.on("websocket", (w) => w.url().includes("assemblyai") && lines.push(Date.now()));
// A service that hangs up at once, without calling the real one.
if (mode === "broken") await page.routeWebSocket(/assemblyai/, (w) => w.close({ code: 4000 }));
const shot = (n) => page.screenshot({ path: `${folder}/${mode}${phone ? "-phone" : ""}-${n}.jpg`, type: "jpeg", quality: 86 });
const card = () => page.evaluate(() => ({ title: document.querySelector("#mic-title")?.textContent ?? null, text: document.querySelector("#mic-text")?.textContent ?? null, focus: document.activeElement?.textContent?.slice(0, 30) }));
const say = async (what) => console.log(what.padEnd(22), JSON.stringify(await card()));
await page.goto(home);
await page.waitForSelector("[data-go=boss]:not([disabled])");
await page.click("[data-go=boss]"); await page.click("[data-boss=rustalot]");
await page.waitForSelector(".mic-check");
await page.waitForTimeout(500);
await say("asked");
await shot("ask");
if (mode === "denied") {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await say("Escape");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".mic-check");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#mic-title")?.textContent === "The microphone is off");
  await say("denied");
  await shot("no");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".phase-fight", { timeout: 15000 });
  console.log("typing, saved as", await page.evaluate(() => sessionStorage.getItem("voice")));
  await page.evaluate(() => window.game.title());
  await page.click("[data-go=friend]");
  await page.waitForSelector(".lobby-link");
  console.log("second match: not asked again");
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${home}/duel/ABCDE`);
  await page.waitForSelector(".mic-check");
  await say("link from a friend");
  await page.click("[data-go=type]");
  await page.waitForSelector(".lobby");
  console.log("after the link:", await page.textContent(".lobby h2"), new URL(page.url()).pathname);
} else {
  await page.click("[data-go=mic]");
  await page.waitForFunction(() => document.querySelector("#mic-title")?.textContent !== "Your mouth is your weapon");
  await say("allowed");
  let best = 0;
  for (let i = 0; i < 46; i++) {
    const s = await page.evaluate(() => ({ lit: Number(document.querySelector(".mic-meter")?.style.getPropertyValue("--lit") ?? 0), heard: Boolean(document.querySelector(".is-heard")), failed: document.querySelector("#mic-title")?.textContent === "The microphone is off" }));
    if (s.lit > best + 2) { best = s.lit; await shot("loud"); }
    if (s.heard || s.failed) break;
    await page.waitForTimeout(100);
  }
  await say("result");
  console.log("brightest", best, "of 14, lines opened", lines.length);
  await shot("result");
  if (mode === "speech") {
    await page.waitForFunction(() => window.game.hud.get().phase === "intro", null, { timeout: 6000 });
    console.log("went on by itself");
    await page.waitForSelector(".phase-fight", { timeout: 15000 });
    console.log("at the bell the microphone is", await page.evaluate(() => document.querySelector(".mic").className));
    await page.waitForFunction(() => window.game.hud.get().used.length > 0, null, { timeout: 14000 }).catch(() => console.log("no word arrived"));
    console.log("words in the match", JSON.stringify(await page.evaluate(() => window.game.hud.get().used.map((u) => u.name))), "lines opened", lines.length);
    await shot("match");
    await page.click(".mic");
    await page.waitForTimeout(300);
    console.log("turned off:", await page.evaluate(() => [document.querySelector(".mic").className, sessionStorage.getItem("voice")].join(" ")));
  }
}
await browser.close();
