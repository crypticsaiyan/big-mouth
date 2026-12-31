// Plays with real touch points: several thumbs at once, full screen, turning the phone, the keyboard. node scripts/phone.mjs <folder>
import { mkdirSync } from "node:fs";
import { chromium, devices } from "playwright-core";
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
let failed = 0;
const check = (name, ok, more = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, more);
};
try {
  const p = await (await b.newContext({ userAgent: devices["Pixel 7"].userAgent, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
  await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
  p.on("pageerror", (e) => check("no page error", false, String(e).slice(0, 300)));
  await p.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
  const fight = async () => {
    await p.tap("[data-go=boss]:not([disabled])", { timeout: 30000 }); await p.tap("[data-boss=rustalot]");
    await p.waitForFunction(() => window.game.hud.get().phase === "fight", null, { timeout: 20000 });
    // The boss may not end the test.
    await p.evaluate(() => { const g = window.game, set = g.hud.set.bind(g.hud); g.hud.set = (x) => (("hp" in x && (g.hp = 100)), set(x)); });
  };
  const full = () => p.evaluate(() => !!document.fullscreenElement);
  await fight();
  check("full screen comes with the first button", await full());
  const cdp = await p.context().newCDPSession(p);
  // "touchEnd" lifts the fingers it names, or all of them.
  const touch = async (type, ...points) => {
    await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    await p.waitForTimeout(60);
  };
  const now = () => p.evaluate(() => { const { runner, cam } = window.game; return { x: runner.want.x, y: runner.want.y, yaw: cam.yaw, at: runner.at.toArray() }; });
  const box = (s) => p.locator(s).boundingBox().then((r) => [r.x + r.width / 2, r.y + r.height / 2]);

  await touch("touchStart", [1, 150, 260]); await touch("touchMove", [1, 150, 190]);
  let s = await now();
  check("stick up runs forward at full speed", s.y > 0.98 && Math.abs(s.x) < 0.05, `${s.x.toFixed(2)} ${s.y.toFixed(2)}`);
  await touch("touchStart", [1, 150, 190], [2, 80, 300]); await touch("touchMove", [1, 150, 190], [2, 60, 340]);
  s = await now();
  check("a second finger on that side changes nothing", s.y > 0.98 && Math.abs(s.x) < 0.05, `${s.x.toFixed(2)} ${s.y.toFixed(2)}`);
  await touch("touchEnd", [2, 60, 340]);
  s = await now();
  check("and lifting it neither", s.y > 0.98);
  const hit = await box(".move-hit");
  await p.evaluate(() => { window.pulls = []; const g = window.game, a = g.attack.bind(g); g.attack = (d) => (window.pulls.push(d), a(d)); });
  const before = await now();
  await touch("touchStart", [1, 150, 190], [3, ...hit]); await touch("touchMove", [1, 150, 190], [3, hit[0] - 120, hit[1] - 10]);
  s = await now();
  check("sliding on the big button looks around, still running", Math.abs(s.yaw - before.yaw) > 0.4 && s.y > 0.98, (s.yaw - before.yaw).toFixed(2));
  await p.screenshot({ path: `${out}/thumbs.png` });
  await touch("touchEnd", [3, hit[0] - 120, hit[1] - 10]);
  check("pressed once and let go once", (await p.evaluate(() => window.pulls.join())) === "true,false", await p.evaluate(() => window.pulls.join()));
  await touch("touchEnd");
  s = await now();
  check("letting go stops", s.x === 0 && s.y === 0 && (await p.locator(".stick").isHidden()));
  const jump = await box(".move-jump");
  await touch("touchStart", [4, ...jump]); await p.waitForTimeout(200);
  check("jump leaves the ground", (await now()).at[1] > 0.2); await touch("touchEnd");

  // The keyboard covers the lower part of the page without changing its size.
  await p.tap(".bubble input");
  await p.evaluate(() => { Object.defineProperty(visualViewport, "height", { configurable: true, get: () => 170 }); visualViewport.dispatchEvent(new Event("resize")); });
  const line = await p.locator(".bubble").boundingBox();
  check("the speech line stands on the keyboard", line.y > 0 && line.y + line.height <= 170, `${Math.round(line.y)} to ${Math.round(line.y + line.height)} of 170`);
  await p.fill(".bubble input", "lightning"); await p.screenshot({ path: `${out}/keyboard.png` });
  await p.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event("resize")); });
  await p.tap(".say");
  check("saying it closes the keyboard", await p.evaluate(() => document.activeElement !== document.querySelector(".bubble input")));

  // Turning the phone with a thumb on the glass.
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500);
  const fits = () => p.evaluate(() => { const c = document.querySelector("canvas"); return Math.abs(c.width / c.height - innerWidth / innerHeight) < 0.02 && Math.abs(window.game.stage.camera.aspect - innerWidth / innerHeight) < 0.02; });
  check("upright: the picture has the new shape", await fits()); await p.screenshot({ path: `${out}/upright.png` });
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(500);
  check("sideways again", await fits());

  // A thumb that stays down through the end of the fight must not keep running in the next one.
  await touch("touchStart", [1, 150, 260]); await touch("touchMove", [1, 150, 190]);
  await p.evaluate(() => window.game.title()); await p.waitForTimeout(300);
  s = await now();
  check("the end of the fight lets go of everything", s.x === 0 && s.y === 0, `${s.x} ${s.y}`);
  await touch("touchEnd");

  await p.tap(".corner [title='Full screen']"); await p.waitForTimeout(300);
  check("the corner button leaves full screen", !(await full()));
  await fight();
  check("and the next fight respects that", !(await full()));
} finally {
  await b.close();
}
console.log(failed ? `${failed} failed` : "all good");
process.exit(failed ? 1 : 0);
