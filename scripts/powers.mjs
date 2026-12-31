// Developer helper: plays powers without the AI and takes a strip of screenshots of each.
// node scripts/powers.mjs <outDir> "<shout>[=beat;beat]" ... [--phone]
import { chromium } from "playwright-core";
const args = process.argv.slice(2);
const phone = args.includes("--phone");
const [dir, ...powers] = args.filter((a) => a !== "--phone");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
const errors = new Set();
page.on("console", (m) => ["error", "warning"].includes(m.type()) && !m.text().includes("GPU stall") && errors.add(m.text().slice(0, 700)));
page.on("pageerror", (e) => errors.add(String(e.stack ?? e).slice(0, 500)));
await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
await page.waitForFunction(() => window.game, null, { timeout: 15000 });
await page.waitForTimeout(400);
await page.click("[data-go=boss]"); await page.click("[data-boss=rustalot]");
await page.waitForFunction(() => document.querySelector(".phase-fight"), null, { timeout: 15000 });
await page.evaluate(async () => {
  const { wordWeapon } = await import("/shared/wordWeapon.ts");
  const { direct } = await import("/shared/scene.ts");
  window.beats = {};
  const g = window.game;
  g.brain.update = () => null;
  g.hooks.forge = async (shout) => {
    const recipe = wordWeapon(shout);
    if (window.beats[shout]) Object.assign(recipe, { atk: "power", scene: direct(window.beats[shout], shout, recipe.el) });
    window.scene = recipe.scene;
    return { recipe, inventor: "", worldFirst: false, source: "word" };
  };
});
for (const power of powers) {
  const [shout, beats] = power.split("=");
  await page.evaluate(([s, b]) => {
    if (b) window.beats[s] = b.split(";");
    const g = window.game;
    g.clock = 60;
    g.hud.set({ bossHp: 1200, hp: 100 });
    g.shout(s);
  }, [shout, beats]);
  await page.waitForFunction(() => window.game.act?.step, null, { timeout: 8000 });
  const name = shout.replaceAll(" ", "-");
  const t0 = Date.now();
  let i = 0;
  while (await page.evaluate(() => Boolean(window.game.act)) && i < 40) {
    await page.screenshot({ path: `${dir}/${name}-${String(i++).padStart(2, "0")}.jpg`, type: "jpeg", quality: 80 });
    await page.waitForTimeout(130);
  }
  console.log(shout, `${Date.now() - t0} ms, ${i} shots,`, await page.evaluate(() => (window.scene ?? []).map((b) => b.fx).join(" > ")), `slowest frame ${await page.evaluate(() => Math.round(window.game.frameMs))} ms`);
  await page.waitForTimeout(500);
}
console.log([...errors].join("\n---\n"));
await browser.close();
