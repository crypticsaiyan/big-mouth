// Plays a boss fight in a browser like a person: types words with real keys, reads each attack and answers it, or fails to.
// node scripts/full.mjs [url] [folder for pictures] [skill 0 to 1] [rustalot|soup|champion] [stop after seconds]
import { chromium } from "playwright-core";
const [url = `${process.env.GAME ?? "http://localhost:5199"}/`, folder = "", skill = "0.7", who = "rustalot", most = "700"] = process.argv.slice(2);
const words = "uppercut,fireball,machine gun,lightning strike,roundhouse kick,ice spikes,rocket launcher,sword slash,shark attack,tornado,body slam,laser beam,water cannon,grenade,shuriken,thunder punch,air strike,flamethrower,acid spray,punch combo,poison gas,sniper shot,earthquake,missile barrage,sonic boom,claw slash,spear throw,shadow slash,flying kick,fire breath,headbutt,boulder,blizzard,bee swarm,cannonball,avalanche,rasengan,dragon punch,axe kick,ice punch,volcano,landslide,harpoon,sledgehammer,boomerang,crossbow,plasma cannon,arrow rain,elbow drop,dropkick,wind blade,lava,sandstorm,wolf bite,hammer throw,dynamite,chainsaw,whip,knee strike,backflip kick,snowball,throwing knives,photon beam,thunder clap,rock throw,palm strike".split(",");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
page.on("pageerror", (e) => console.log("PAGE ERROR", String(e).slice(0, 300)));
await page.goto(url);
await page.waitForSelector("[data-go=boss]:not([disabled])");
const t0 = Date.now();
const at = () => `${((Date.now() - t0) / 1000).toFixed(0)}s`;
await page.click("[data-go=boss]");
await page.click(`[data-boss=${who}]`);
// The hands: once per attack it decides whether it reads this one right, then steers, jumps and rolls through the public controls.
await page.evaluate((skill) => {
  const g = window.game, log = (window.bot = { taken: {}, seen: {}, dazed: 0, dark: 0 });
  let move = null, good = false, side = 1, hp = 100, acted = false;
  setInterval(() => {
    const h = g.hud.get();
    if (h.phase !== "fight") return void (hp = h.hp);
    const m = g.moves.now, r = g.runner;
    if (m !== move) {
      if (m) {
        log.seen[m.kind] = (log.seen[m.kind] ?? 0) + 1;
        good = Math.random() < skill;
        side = Math.random() < 0.5 ? -1 : 1;
        acted = false;
      }
      if (!m) g.steer(0, 0);
      move = m;
    }
    if (g.moves.dazed > 0) log.dazed += 0.05;
    if (h.hp < hp) log.taken[m?.kind ?? "own"] = (log.taken[m?.kind ?? "own"] ?? 0) + hp - h.hp;
    hp = h.hp;
    if (!m) {
      // Between attacks it drifts, as people do while thinking of a word.
      const gap = Math.hypot(r.at.x - g.boss.root.position.x, r.at.z - g.boss.root.position.z);
      return g.steer(Math.sin(performance.now() / 1700) * 0.7, gap < 5 ? -0.7 : gap > 9 ? 0.5 : 0);
    }
    if (!good) return;
    if (m.kind === "hunt" || m.kind === "quake") {
      // Nobody dodges these. A parry in the last moment softens them.
      const shot = m.shots.find((s) => !s.done)?.node.position, wave = m.waves[0];
      const near = shot ? Math.hypot(shot.x - r.at.x, shot.z - r.at.z) < 4.5 : wave && !wave.hit && Math.hypot(r.at.x - m.from.x, r.at.z - m.from.z) - (1 + (m.t - wave.at) * 13) < 2.2;
      if (near && !acted) acted = (g.parry(), true);
      return;
    }
    const HIT = { slam: 1.05, sweep: 1.13, toss: 0.95, stomp: 0.8, charge: 0.85, leap: 1.3 }[m.kind], left = HIT - m.t;
    if (m.kind === "sweep") {
      if (left < 0.22 && !acted) acted = (g.jump(), true);
    } else if (m.kind === "stomp") {
      const d = Math.hypot(r.at.x - m.from.x, r.at.z - m.from.z);
      for (const w of m.waves) if (!w.hit && m.t > w.at && d - (1 + (m.t - w.at) * 10.5) < 2 && d - (1 + (m.t - w.at) * 10.5) > 0) g.jump();
      g.steer(side, 0);
    } else {
      g.steer(side, m.kind === "leap" ? -1 : 0);
      if (left < 0.16 && !acted) acted = (g.roll(), true);
    }
  }, 50);
}, Number(skill));
const limit = Number(most) * 1000;
let i = 0, last = "", shots = 0, began = 0, from = 0;
const shoot = (name) => folder && page.screenshot({ path: `${folder}/${String(++shots).padStart(3, "0")}-${name}.jpg`, type: "jpeg", quality: 80 });
while (Date.now() - t0 < limit) {
  const { phase, hp, boss, anger } = await page.evaluate(() => { const h = window.game.hud.get(); return { phase: h.phase, hp: h.hp, boss: h.bossHp, anger: h.anger }; });
  if (phase !== last) {
    console.log(at(), phase, "hp", hp, "boss", boss, "words", i);
    if (phase === "fight" && last === "intro") [began, from] = [Date.now(), i];
    if (phase === "ko" || phase === "lost") console.log(at(), `RESULT ${who} ${phase === "ko" ? "won" : "lost"} in ${((Date.now() - began) / 1000).toFixed(0)} s, ${i - from} words, hp ${hp}, boss ${boss}, anger ${anger}`, JSON.stringify(await page.evaluate(() => window.bot)));
    last = phase;
    if (folder) await page.waitForTimeout(700);
    await shoot(phase);
  }
  if (await page.locator(".finale").count()) { await page.waitForTimeout(1500); await shoot("finale"); console.log(at(), "FINALE", (await page.locator(".finale").innerText()).replace(/\n/g, " | ")); break; }
  if (phase === "fight" || phase === "final") {
    if (!(await page.locator(".bubble-busy").count())) {
      const word = words[i++ % words.length];
      await page.waitForTimeout(700);
      await page.keyboard.press("Enter");
      await page.keyboard.type(word, { delay: 75 });
      await page.keyboard.press("Enter");
      if (folder) { await page.waitForTimeout(1300); await shoot(`${word.replaceAll(" ", "_")}-${boss}`); }
    }
  } else if (phase === "lost") break;
  else if (phase === "recap") await page.click(".recap .btn-main", { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(200);
}
console.log(at(), "end", JSON.stringify(await page.evaluate(() => { const g = window.game, h = g.hud.get(); return { ...window.bot, phase: h.phase, hp: h.hp, boss: h.bossHp, busy: h.busy, act: !!g.act, forging: !!g.forging, returning: !!g.returning, move: g.moves.now?.kind, t: g.moves.now?.t, frozen: g.frozen, freeze: g.freeze, at: g.runner.at }; })));
await browser.close();
