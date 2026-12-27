// Checks things to hold against the real server: say it, pick it up, swing, get parried, aim a gun, a rocket, dive out of the air, and the bot helping itself.
// node scripts/items.mjs <folder for pictures> [look] [short: without the bot, full: with it] [steps: sword,gun,...]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const [folder, look = "blocks"] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
page.on("pageerror", (e) => console.log("PAGE ERROR", String(e.stack ?? e).slice(0, 500)));
await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/?look=${look}`);
await page.waitForSelector("[data-go=player]:not([disabled])");
await page.click("[data-go=friend]");
await page.waitForSelector(".lobby-link");
await page.click(".lobby .btn:text('Fight the bot')");
await page.waitForFunction(() => document.querySelector(".phase-fight"), null, { timeout: 25000 });
await page.mouse.click(640, 300);
await page.waitForTimeout(200);
const locked = await page.evaluate(() => document.pointerLockElement !== null);
console.log("mouse caught:", locked);
await page.evaluate((locked) => {
  const g = window.game, d = g.duel;
  if (!locked) g.aim(true);
  window.still = d.bot.update;
  d.bot.update = (dt, me) => { me.runner.want.x = me.runner.want.y = 0; };
  /** Stands both `gap` meters apart and turns the lens. `off` is how far the crosshair misses, in radians. */
  window.stand = (gap, off = 0) => {
    const { me, rival } = d, z = me.seat === 0 ? 1 : -1;
    me.runner.at.set(0, 0, 3 * z);
    rival.runner.at.set(0, 0, (3 - gap) * z);
    window.point(off);
  };
  /** Moves the mouse until the crosshair is on the chest of the rival. */
  window.point = (off = 0) => new Promise((done) => {
    let n = 0;
    const t = setInterval(() => {
      const c = g.cam, r = c.ray(), to = d.rival.runner.at.clone().setY(d.rival.runner.at.y + 1.1).sub(r.origin).normalize();
      const yaw = Math.atan2(to.x, to.z) - Math.atan2(r.direction.x, r.direction.z), pitch = Math.asin(r.direction.y) - Math.asin(to.y);
      g.look(-Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 0.5, pitch * 0.5);
      if (++n < 45) return;
      clearInterval(t);
      if (off) g.look(off, 0);
      setTimeout(done, 200);
    }, 16);
  });
}, locked);
let n = 0;
const shot = (name) => page.screenshot({ path: `${folder}/${String(++n).padStart(2, "0")}-${name}.jpg`, type: "jpeg", quality: 85 });
const state = () => page.evaluate(() => { const g = window.game, h = g.hud.get(), s = g.duel.score, m = g.duel.mine; return JSON.stringify({ hud: [h.hp, h.bossHp], server: s.players.map((p) => p.hp), held: h.held && `${h.held.name} ${h.held.left}/${h.held.uses}`, on: m.on, y: +g.duel.me.runner.at.y.toFixed(1), ms: +g.frameMs.toFixed(1), round: s.round }); });
const say = async (w, wait = 1500) => {
  await page.evaluate((w) => window.game.shout(w), w);
  await page.waitForTimeout(wait);
};
const click = async (hold = 40) => {
  await page.evaluate(() => window.game.attack(true));
  await page.waitForTimeout(hold);
  await page.evaluate(() => window.game.attack(false));
};
const fetch_ = () => page.evaluate(() => { const d = window.game.duel, t = [...d.brawl.things.all.values()].find((x) => !x.holder); if (t) d.me.runner.at.copy(t.at); return !!t; });
const only = process.argv[5]?.split(",");
const steps = {
  async sword() {
    await page.evaluate(() => window.stand(6));
    await page.waitForTimeout(900);
    await say("sword", 700);
    await shot("sword-falls");
    await page.waitForTimeout(500);
    console.log("lies there", await fetch_(), await state());
    await page.waitForTimeout(400);
    await page.evaluate(() => window.stand(1.9));
    await page.waitForTimeout(950);
    await shot("sword-held");
    for (let i = 0; i < 3; i++) {
      await click();
      await page.waitForTimeout(150);
      await shot(`swing-${i}`);
      await page.waitForTimeout(500);
    }
    console.log("three swings", await state());
  },
  async parry() {
    await page.evaluate(() => window.stand(1.9));
    await page.waitForTimeout(950);
    await page.evaluate(() => { const d = window.game.duel; window.game.attack(true); setTimeout(() => { window.game.attack(false); d.rival.parry(); }, 70); });
    await page.waitForTimeout(260);
    await shot("disarmed");
    await page.waitForTimeout(700);
    console.log("parried", await state());
  },
  async gun() {
    await page.evaluate(() => window.stand(7));
    await say("pistol", 1300);
    await fetch_();
    // The sword from before may still be on its way into the hand.
    await page.waitForTimeout(700);
    await fetch_();
    await page.waitForTimeout(120);
    await shot("swap");
    await page.keyboard.press("e");
    await page.waitForTimeout(300);
    await page.evaluate(() => window.stand(7));
    await page.waitForTimeout(1000);
    await shot("pistol-aimed");
    await click();
    await shot("pistol-fires");
    await page.waitForTimeout(700);
    console.log("one good shot", await state());
    await page.evaluate(() => window.point(0.12));
    await click();
    await page.waitForTimeout(700);
    console.log("one bad shot", await state());
  },
  async rocket() {
    await page.evaluate(() => { const d = window.game.duel; for (const t of d.brawl.things.all.values()) d.brawl.things.remove(t); return window.stand(7); });
    await say("rocket launcher", 1300);
    await page.evaluate(() => window.game.duel.me.runner.at.copy([...window.game.duel.brawl.things.all.values()].find((x) => !x.holder)?.at ?? window.game.duel.me.runner.at));
    await page.waitForTimeout(200);
    await page.evaluate(() => window.game.grab());
    await page.waitForTimeout(300);
    await page.evaluate(() => window.stand(8));
    await page.waitForTimeout(1000);
    await click();
    await page.waitForTimeout(160);
    await shot("rocket");
    await page.waitForTimeout(700);
    console.log("rocket", await state());
  },
  async dive() {
    await page.evaluate(() => window.game.duel.brawl.things.clear());
    await page.evaluate(() => window.stand(6));
    await say("jetpack", 1500);
    await page.evaluate(() => { window.game.climb(true); window.point(); });
    await page.waitForTimeout(1200);
    await shot("up-there");
    await click();
    await page.waitForTimeout(260);
    await shot("dive");
    await page.waitForTimeout(200);
    await shot("dive-lands");
    await page.waitForTimeout(700);
    console.log("dive", await state());
  },
  /** The same words, once at the rival and once beside them. Then a blade of the bot against raised arms. */
  async aim() {
    for (const [word, off] of [["fireball", 0], ["uppercut", 0.9], ["laser beam", 0.5], ["lightning strike", 0]]) {
      await page.evaluate(([off]) => { window.stand(6, off); }, [off]);
      await page.waitForTimeout(1100);
      const before = await page.evaluate(() => window.game.hud.get().bossHp);
      await say(word, 1300);
      await shot(`aim-${word.replace(" ", "-")}`);
      await page.waitForTimeout(1500);
      console.log(word, off ? "beside:" : "at the rival:", await page.evaluate((b) => window.game.hud.get().bossHp - b, before));
    }
    await page.evaluate(() => {
      const d = window.game.duel;
      window.stand(2);
      d.rival.runner.at.x = 0.1;
      void d.utter(d.rival, "katana");
    });
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const d = window.game.duel, t = [...d.brawl.things.all.values()].find((x) => x.recipe.name === "Katana");
      if (t && !t.holder) d.rival.runner.at.copy(t.at);
    });
    await page.waitForTimeout(400);
    await page.evaluate(() => { const d = window.game.duel, a = d.rival.runner.at; d.me.runner.at.set(a.x, 0, a.z + (d.me.seat ? -2 : 2)); d.brawl.pull(d.rival, true); setTimeout(() => { d.brawl.pull(d.rival, false); window.game.parry(); }, 80); });
    await page.waitForTimeout(230);
    await shot("i-parry");
    await page.waitForTimeout(500);
    console.log("bot held a katana, now:", await page.evaluate(() => { const d = window.game.duel; return d.brawl.things.held(d.rival)?.recipe.name ?? "nothing"; }), await state());
  },
  async bot() {
    if (process.argv[4] === "short") return;
    await page.evaluate(() => { const d = window.game.duel; window.game.climb(false); window.game.aim(false); d.bot.update = window.still; });
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(3500);
      if (i === 1) await say("axe", 300);
      await shot("bot");
      console.log("bot", await page.evaluate(() => { const b = window.game.duel.brawl, d = window.game.duel; return b.things.held(d.rival)?.recipe.name ?? "empty hands"; }), await state());
    }
  },
};
for (const [name, run] of Object.entries(steps)) if (!only || only.includes(name)) await run().catch((e) => console.log(name, "failed:", String(e).slice(0, 300)));
await browser.close();
