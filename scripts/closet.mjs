// Developer helper: walks through the dressing room into a fight. node scripts/closet.mjs <outDir> <width> <height> <look>...
import { chromium } from "playwright-core";
const [dir, w, h, ...looks] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const run = async (id) => {
  const phone = +w < 600;
  const p = await (await b.newContext({ viewport: { width: +w, height: +h }, hasTouch: phone, isMobile: phone })).newPage();
  await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
  p.on("pageerror", (e) => console.log(id, String(e.stack).slice(0, 400)));
  p.on("console", (m) => m.type() === "error" && console.log(id, m.text().slice(0, 300)));
  await p.goto(`${process.env.GAME ?? "http://localhost:5199"}/?look=${id}`);
  await p.waitForFunction(() => window.game, null, { timeout: 30000 });
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${dir}/c-${id}-0.png` });
  await p.click(".open-closet");
  const hit = async (l, n) => { for (let i = 0; i < n; i++) await p.click(`[aria-label="${l}"]`); };
  if (["toon", "blocks"].includes(id)) { await hit("Next head", 2); await hit("Next top", 4); await hit("Next legs", 1); await p.click('[aria-label="Legs color 5"]'); }
  else await p.click('[aria-label="Top color 5"]');
  await hit("Next hat", 2); await hit("Next back", 4);
  if (id !== "legend") await p.click('[aria-label="Skin color 6"]');
  await p.waitForTimeout(3600);
  await p.screenshot({ path: `${dir}/c-${id}-1.png` });
  await p.click(".closet .btn-main");
  await p.waitForTimeout(900);
  await p.click("[data-go=boss]"); await p.click("[data-boss=rustalot]");
  await p.waitForFunction(() => document.querySelector(".phase-fight"), null, { timeout: 15000 });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${dir}/c-${id}-2.png` });
  await p.evaluate(() => window.game.hud.set({ cut: { id: 99, kind: "call", big: "Dimension Slash", small: "", tone: "#19c9c4" } }));
  await p.waitForTimeout(450);
  await p.screenshot({ path: `${dir}/c-${id}-3.png` });
  await p.close();
};
await Promise.all([0, 1].map(async () => { for (let l; (l = looks.shift()); ) await run(l); }));
await b.close();
