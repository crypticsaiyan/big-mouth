// The attacks that nobody dodges, on cue: rolled away from, jumped over, parried, and stopped. Also that nothing heals.
// node scripts/violet.mjs <folder> [rustalot|soup|champion] [hunt|quake]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [out, who = "rustalot", kind = who === "soup" ? "quake" : "hunt"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on("pageerror", (e) => console.log("PAGE ERROR", String(e).slice(0, 400)));
  await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
  await p.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
  await p.click("[data-go=boss]:not([disabled])", { timeout: 30000 });
  await p.click(`[data-boss=${who}]`);
  await p.waitForFunction(() => window.game?.hud.get().phase === "fight", null, { timeout: 20000 });
  // The boss does nothing by itself, and starts the attack when told.
  const attack = async (name, how) => {
    await p.evaluate(([kind, how]) => {
      const g = window.game, m = g.moves;
      m.brain.update = () => null;
      m.stop();
      g.safe = g.parryRest = 0;
      g.breath = 1;
      g.hud.set({ hp: 100, shield: 0 });
      m.start(kind);
      clearInterval(window.feet);
      window.feet = setInterval(() => {
        const a = m.now;
        if (!a) return;
        g.breath = 1;
        const shot = a.shots.find((s) => !s.done)?.node.position, wave = a.waves[0], at = g.runner.at;
        const left = shot ? Math.hypot(shot.x - at.x, shot.z - at.z) : wave ? Math.hypot(at.x - a.from.x, at.z - a.from.z) - (1 + (a.t - wave.at) * 13) : 99;
        g.steer(how === "stand" || how === "parry" ? 0 : 1, 0);
        if (how === "roll") g.roll();
        if (how === "jump") g.jump();
        if (how === "parry" && left < 3) g.parry();
      }, 16);
    }, [kind, how]);
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/${who}-${kind}-${name}-1.png` });
    await p.waitForFunction(() => window.game.moves.now?.hit || !window.game.moves.now, null, { timeout: 8000 });
    await p.waitForTimeout(120);
    await p.screenshot({ path: `${out}/${who}-${kind}-${name}-2.png` });
    await p.waitForFunction(() => !window.game.moves.now, null, { timeout: 8000 });
    console.log(who, kind, name, "left with", await p.evaluate(() => window.game.hud.get().hp));
  };
  for (const how of ["stand", "roll", "jump", "parry"]) await attack(how, how);
  // Whatever heals in a match does not heal here.
  const heals = await p.evaluate(async () => {
    const g = window.game, wait = (ms) => new Promise((r) => setTimeout(r, ms)), said = {};
    for (const word of ["health potion", "vampire", "vampire bite", "shield", "iron armor"]) {
      g.hud.set({ hp: 40, shield: 0 });
      g.mana = 100;
      const before = g.hud.get().used.length;
      g.shout(word);
      await wait(4200);
      const h = g.hud.get();
      said[word] = { hp: h.hp, taken: h.used.length > before, mana: Math.round(g.mana), shield: h.shield > 0 };
    }
    return said;
  });
  console.log(JSON.stringify(heals));
  // Zero is the end, and the next try starts whole.
  await p.evaluate(() => { clearInterval(window.feet); window.game.safe = 0; window.game.hurtHero(500, null); });
  await p.waitForSelector(".lost");
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${who}-lost.png` });
  await p.click(".lost .btn-main");
  await p.waitForFunction(() => window.game.hud.get().phase === "fight", null, { timeout: 9000 });
  console.log("again", JSON.stringify(await p.evaluate(() => { const h = window.game.hud.get(); return { hp: h.hp, boss: h.bossId, full: h.bossHp === h.bossHpMax, used: h.used.length }; })));
} finally {
  await b.close();
}
