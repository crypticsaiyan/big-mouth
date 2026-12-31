// Every screen as a phone shows it. node scripts/pocket.mjs <folder> [WxH] [tour|fight|duel]
import { mkdirSync } from "node:fs";
import { chromium, devices } from "playwright-core";
const [out, size = "844x390", part = "tour"] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
try {
  const p = await (await b.newContext({ userAgent: devices["Pixel 7"].userAgent, viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", String(e).slice(0, 300)));
  // What is cut off, too small for a thumb, or lies on top of another button.
  const look = async (name) => {
    await p.screenshot({ path: `${out}/${name}-${size}.png` });
    const bad = await p.evaluate(() => {
      const all = [...document.querySelectorAll("button, a, input")].map((e) => ({ e, r: e.getBoundingClientRect(), n: (e.textContent || e.placeholder || e.ariaLabel || e.tagName).trim().slice(0, 24) })).filter(({ e, r }) => r.width && !e.closest("[aria-hidden=true]") && getComputedStyle(e).visibility !== "hidden");
      const said = [];
      for (const { r, n, e } of all) {
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) said.push(`outside: ${n}`);
        else {
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (hit && !e.contains(hit) && !hit.contains(e)) said.push(`covered: ${n} by ${hit.className || hit.tagName}`);
        }
        if (r.height < 36) said.push(`small: ${n} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return said;
    });
    console.log(name, bad.length ? bad : "fine");
  };
  const open = async (voice) => {
    if (voice) await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
    await p.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
    await p.waitForSelector("[data-go=boss]:not([disabled])", { timeout: 40000 });
    await p.waitForTimeout(900);
  };
  if (part === "tour") {
    await open(false);
    await look("title");
    await p.tap("[data-go=howto]"); await p.waitForTimeout(500); await look("howto");
    await open(false);
    await p.tap(".open-closet"); await p.waitForTimeout(900); await look("closet");
    await open(false);
    await p.tap("[data-go=boss]"); await p.waitForTimeout(500); await look("bosses"); await p.tap("[data-boss=rustalot]"); await p.waitForTimeout(500); await look("mic");
    await open(true);
    await p.tap("[data-go=friend]"); await p.waitForTimeout(2500); await look("lobby");
  } else {
    await open(true);
    if (part === "duel") {
      await p.evaluate(() => (window.game.stage.speed.held = true));
      await p.tap("[data-go=friend]"); await p.waitForTimeout(1500);
      await p.locator(".lobby button", { hasText: /bot/i }).first().tap();
    } else {
      await p.tap("[data-go=boss]");
      await p.tap("[data-boss=rustalot]");
    }
    await p.waitForFunction(() => window.game.hud.get().phase === "intro", null, { timeout: 30000 }); await p.waitForTimeout(900); await look(`${part}-intro`);
    await p.waitForFunction(() => window.game.hud.get().phase === "fight", null, { timeout: 30000 }); await p.waitForTimeout(700); await look(`${part}-start`);
    await p.waitForTimeout(3500); await look(`${part}-hints`);
    await p.fill(".bubble input", "grand piano"); await look(`${part}-typing`); await p.tap(".say"); await p.waitForTimeout(1500); await look(`${part}-attack`);
    await p.waitForFunction(() => ["recap", "lost"].includes(window.game.hud.get().phase), null, { timeout: 100000 }).catch(() => {}); await p.waitForTimeout(1500); await look(`${part}-end`);
  }
} finally {
  await b.close();
}
