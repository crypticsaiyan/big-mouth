// Developer helper: screenshots of the flat pages. node scripts/pages.mjs <crowdCode>
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome", headless: true });
for (const [path, w, h, name] of [["/wall", 1440, 810, "wall"], ["/wall", 390, 844, "wallm"], [`/crowd/${process.argv[2]}`, 390, 844, "crowd"], ["/crowd", 390, 844, "door"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on("pageerror", (e) => console.log(name, String(e).slice(0, 300)));
  await p.goto(`http://localhost:5199${path}`);
  await p.waitForTimeout(2500);
  if (name === "crowd") { await p.fill(".yell .bubble input", "frozen trout"); await p.click(".say"); await p.waitForTimeout(1200); }
  await p.screenshot({ path: `.shots/pg-${name}.png` });
}
await b.close();
