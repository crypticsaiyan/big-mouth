// Films body movement frame by frame from the side.
// node scripts/motion.mjs <out.jpg> <hero|boss> "<js run before filming>" [frames=12] [gap seconds=0.06] [boss id] [side]
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const [out, who = "hero", code = "", frames = "12", gap = "0.06", boss = "none", side = "1"] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const p = await b.newPage({ viewport: { width: 480, height: 480 } });
p.on("pageerror", (e) => console.log("PAGE ERROR", String(e).slice(0, 400)));
p.on("console", (m) => m.type() === "error" && console.log(m.text().slice(0, 300)));
await p.goto(`${process.env.GAME ?? "http://localhost:5199"}/lab.html?motion=${who}&boss=${boss}&side=${side}`);
await p.waitForFunction(() => window.study, null, { timeout: 20000 });
await p.waitForTimeout(600);
await p.evaluate(`(() => { const s = window.study; ${code} })()`);
const dir = mkdtempSync(`${tmpdir()}/motion-`);
const names = [];
for (let i = 0; i < Number(frames); i++) {
  await p.evaluate((g) => window.study.run(g), Number(gap));
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  names.push(`${dir}/${String(i).padStart(2, "0")}.png`);
  await p.screenshot({ path: names.at(-1) });
}
await b.close();
execFileSync("magick", ["montage", ...names, "-tile", "6x", "-geometry", "320x320+2+2", out]);
