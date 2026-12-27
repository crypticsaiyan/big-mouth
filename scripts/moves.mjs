// Films fighting moves frame by frame in a match against a bot that stands still, one contact sheet per move.
// node scripts/moves.mjs <folder> <look> "<shout>" ... [--side] [--every=3] [--gap=5]
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const args = process.argv.slice(2), flag = (n, d) => args.find((a) => a.startsWith(`--${n}`))?.split("=")[1] ?? (args.includes(`--${n}`) ? "yes" : d);
const [folder, look, ...shouts] = args.filter((a) => !a.startsWith("--"));
const every = Number(flag("every", 4)), gap = Number(flag("gap", 5));
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
const errors = new Set();
page.on("pageerror", (e) => errors.add(String(e.stack ?? e).slice(0, 600)));
page.on("console", (m) => ["error", "warning"].includes(m.type()) && !m.text().includes("GPU stall") && errors.add(m.text().slice(0, 500)));
await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/?look=${look}`);
await page.waitForSelector("[data-go=player]:not([disabled])");
await page.waitForTimeout(800);
await page.click("[data-go=friend]");
await page.waitForSelector(".lobby-link");
await page.click(".lobby .btn:text('Fight the bot')");
await page.waitForFunction(() => document.querySelector(".phase-fight"), null, { timeout: 25000 });
await page.waitForTimeout(3600);
await page.evaluate(async () => {
  window.moves = await import("/shared/moves.ts");
  window.boosts = await import("/shared/boosts.ts");
  window.worth = await import("/shared/duel.ts");
  const g = window.game, d = g.duel;
  d.bot.update = (dt, me) => { me.runner.want.x = me.runner.want.y = 0; };
  d.line.land = d.line.outplay = async () => {};
  d.rival.open = () => {};
  window.step = Object.getPrototypeOf(g).frame.bind(g);
  g.frame = () => {};
});
await page.addStyleTag({ content: "#root > * > *:not(canvas) { visibility: hidden !important; }" });
for (const shout of shouts) {
  const known = await page.evaluate(([shout, gap]) => {
    const recipe = window.moves.moveRecipe(shout) ?? window.boosts.boostRecipe(shout), d = window.game.duel;
    if (!recipe) return false;
    const z = gap / 2;
    for (const f of [d.me, d.rival]) { f.drop(); f.boosts.clear(); }
    d.me.runner.reset(0, z, Math.PI);
    d.rival.runner.reset(0, -z, 0);
    for (let i = 0; i < 90; i++) window.step(1 / 60);
    d.me.open(shout, { id: "x", seat: 0, round: d.score.round, key: shout, shout, state: "ready", final: false, recipe, worth: recipe.boost ? window.worth.duelHit(recipe, []) : { side: "foe", amount: 24, feeds: 0, stings: 0, heals: 6 }, landed: 0, source: "starter", inventor: "", worldFirst: false });
    return true;
  }, [shout, gap]);
  if (!known) {
    console.log(shout, "is not a move");
    continue;
  }
  const name = shout.replaceAll(" ", "-"), files = [];
  let ready = 0, after = 0;
  for (let i = 0; i < 60; i++) {
    const state = await page.evaluate(([n, side]) => {
      const g = window.game, d = g.duel;
      for (let i = 0; i < n; i++) window.step(1 / 60);
      const a = d.me.act ?? d.litter.at(-1);
      if (side) {
        // Seen from beside the two, to judge the body.
        const c = g.stage.camera, m = d.me.runner.at, r = d.rival.runner.at;
        c.position.set((m.x + r.x) / 2 + 5.2, 1.9, (m.z + r.z) / 2);
        c.lookAt((m.x + r.x) / 2, 1.2, (m.z + r.z) / 2);
        c.updateMatrixWorld();
        g.stage.render?.(0);
      }
      // A boost is worth watching on the move: it stays when the act is over.
      const lasting = !a && !d.me.forging && d.me.boosts.chips.length > 0;
      d.me.runner.want.x = lasting ? 0.9 : 0;
      return { lasting, act: Boolean(a), step: Boolean(a?.step), forging: Boolean(d.me.forging), ms: g.frameMs };
    }, [every, flag("side", "")]);
    if (!state.act && !state.forging && (!state.lasting || after++ > 5)) break;
    if (!state.step && !state.lasting && ready++ !== 6) continue;
    const file = `${folder}/${name}-${String(files.length).padStart(2, "0")}.jpg`;
    await page.screenshot({ path: file, type: "jpeg", quality: 84 });
    files.push(file);
  }
  execFileSync("magick", ["montage", ...files.slice(0, Number(flag("max", 16))), "-resize", "560x", "-tile", "4x", "-geometry", "+3+3", `${folder}/${name}.jpg`]);
  execFileSync("rm", files);
  console.log(shout, files.length, "pictures");
}
console.log([...errors].join("\n---\n"));
await browser.close();
