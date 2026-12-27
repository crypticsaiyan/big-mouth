// Developer helper: screenshots of the running game. node scripts/shot.mjs out.png "<path>" [WxH] [waitMs]
import { chromium } from "playwright-core";
const jobs = [];
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i += 4) jobs.push(a.slice(i, i + 4));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
// Two pages at a time: each one holds a whole world in memory.
const work = async ([out, path, size = "1440x810", wait = "1500"]) => {
  const [width, height] = size.split("x").map(Number);
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && !m.text().includes("GPU stall") && errors.push(m.text().slice(0, 600)));
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 600)));
  await page.goto(`http://localhost:5199${path}`);
  if (path.startsWith("/lab")) await page.waitForFunction(() => window.info, null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(Number(wait));
  await page.screenshot({ path: out });
  console.log(out, JSON.stringify(await page.evaluate(() => window.info ?? null)), [...new Set(errors)].slice(0, 6).join("\n"));
  await page.close();
};
await Promise.all([0, 1].map(async () => {
  for (let job; (job = jobs.shift()); ) await work(job);
}));
await browser.close();
