// A phone with a slow processor against a computer. Both must see the same fight. node scripts/mixed.mjs <folder>
import { mkdirSync } from "node:fs";
import { chromium, devices } from "playwright-core";
const home = process.env.GAME ?? "http://localhost:5199", out = process.argv[2];
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
let bad = 0;
const check = (ok, what) => { console.log(ok ? "ok  " : "BAD ", what); if (!ok) bad++; };
try {
  const open = async (name, how) => {
    const p = await (await b.newContext(how)).newPage();
    await p.addInitScript((n) => { sessionStorage.setItem("voice", "type"); localStorage.setItem("nick", n); }, name);
    p.on("pageerror", (e) => check(false, `${name}: ${String(e).slice(0, 300)}`));
    await p.goto(home);
    await p.waitForSelector("[data-go=friend]:not([disabled])", { timeout: 40000 });
    return p;
  };
  const [desk, phone] = await Promise.all([open("Desk", { viewport: { width: 960, height: 540 } }), open("Phone", { userAgent: devices["Pixel 7"].userAgent, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })]);
  const cdp = await phone.context().newCDPSession(phone);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await desk.click("[data-go=friend]");
  const link = await desk.waitForFunction(() => /duel\/[A-Z]{5}/.exec(document.querySelector(".lobby-link")?.textContent ?? "")?.[0]);
  await phone.goto(`${home}/${await link.jsonValue()}`);
  await Promise.all([desk, phone].map((p) => p.waitForSelector(".phase-fight", { timeout: 40000 })));
  const read = (p) => p.evaluate(() => { const n = (s) => Number(document.querySelector(s)?.getAttribute("aria-valuenow") ?? NaN); return { you: n('[aria-label="Your health"]'), rival: n('.plate-rival [aria-label^="Health of"]') }; });
  const touch = (type, ...points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  const box = await phone.locator(".move-hit").boundingBox(), hit = [box.x + box.width / 2, box.y + box.height / 2];
  // Forward with the left thumb, punches with the right one. The camera looks at the rival, so forward is towards them.
  await touch("touchStart", [1, 150, 260]); await touch("touchMove", [1, 150, 195]);
  for (let i = 0; i < 30; i++) {
    await touch("touchStart", [1, 150, 195], [2, ...hit]); await phone.waitForTimeout(90);
    await touch("touchEnd", [2, ...hit]); await phone.waitForTimeout(160);
    if ((await read(desk)).you < 85) break;
  }
  await phone.screenshot({ path: `${out}/phone.png` });
  await touch("touchEnd"); await phone.waitForTimeout(900);
  let [d, p] = await Promise.all([read(desk), read(phone)]);
  check(d.you < 100, `the thumbs of the phone hurt the computer (${d.you} left)`);
  check(d.you === p.rival && d.rival === p.you, `same health on both: ${JSON.stringify(d)} ${JSON.stringify(p)}`);
  for (const w of ["fireball", "ice spikes", "lightning strike"]) { await desk.keyboard.press("Enter"); await desk.keyboard.type(w); await desk.keyboard.press("Enter"); await desk.waitForTimeout(2600); }
  await phone.fill(".bubble input", "laser beam"); await phone.tap(".say"); await phone.waitForTimeout(3200);
  await desk.screenshot({ path: `${out}/desk.png` });
  [d, p] = await Promise.all([read(desk), read(phone)]);
  check(p.you < 100, `the words of the computer hurt the phone (${p.you} left)`);
  check(d.you === p.rival && d.rival === p.you, `same health on both: ${JSON.stringify(d)} ${JSON.stringify(p)}`);
  const seen = await phone.evaluate(() => { const g = window.game; return g ? { ms: Math.round(g.stage.frameMs * 10) / 10, level: g.stage.level } : null; });
  console.log("phone draws", seen);
} finally {
  await b.close();
}
console.log(bad ? `${bad} bad` : "all good");
process.exit(bad ? 1 : 0);
