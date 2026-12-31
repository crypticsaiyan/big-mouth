// Developer helper: takes the small pictures of the look picker from the running game. node scripts/cards.mjs
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
for (const id of ["toon", "blocks", "anime", "legend"]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
  page.on("pageerror", (e) => console.log(id, String(e).slice(0, 300)));
  await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/?look=${id}`);
  await page.waitForFunction(() => window.game, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.click("[data-go=boss]"); await page.click("[data-boss=rustalot]");
  await page.waitForFunction(() => document.querySelector(".phase-fight"), null, { timeout: 15000 });
  await page.evaluate(() => {
    const g = window.game;
    if (g.brain) g.brain.update = () => null;
    const at = (x, y, z) => g.stage.camera.position.clone().set(x, y, z);
    g.cam.play({ from: at(-5.4, 1.4, 12.6), to: at(-5.4, 1.4, 12.6), look: at(-0.9, 4.1, 0), fov: 40, time: 0.1, hold: true });
  });
  await page.addStyleTag({ content: ".show > :not(canvas) { display: none !important; }" });
  await page.waitForTimeout(500);
  const shot = `${tmpdir()}/card-${id}.png`;
  await page.screenshot({ path: shot });
  execFileSync("magick", [shot, "-resize", "320x190^", "-gravity", "center", "-extent", "320x190", "-quality", "82", `public/looks/${id}/card.webp`]);
  await page.close();
}
await browser.close();
