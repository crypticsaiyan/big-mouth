// Plays a match against the practice bot like a person would: runs, rolls, types words. Reports what happened.
// node scripts/duel.mjs <folder for pictures> [look] [stop after seconds] [say a word every N seconds, 0 for silent] [still: never moves, so the bot wins]
import { chromium } from "playwright-core";
const [folder, look = "blocks", stop = "75", every = "4", feet = "run"] = process.argv.slice(2);
const words = "uppercut,fireball,machine gun,lightning strike,roundhouse kick,ice spikes,rocket launcher,sword slash,shark attack,tornado,body slam,laser beam,water cannon,grenade,shuriken,dimension slash,thunder punch,air strike,flamethrower,acid spray,punch combo,poison gas,sniper shot,earthquake,meteor strike,missile barrage,sonic boom,claw slash,spear throw,shadow slash,flying kick,fire breath,headbutt,boulder,blizzard,frozen trout,grand piano,chainsaw,bee cannon,monster truck,dimension slash,wet sock,cactus,lightning storm,bowling ball,volcano,garden gnome,harpoon,meteor,angry librarian,typewriter,trampoline,laser pointer,avalanche,sledgehammer,wasp nest,boxing glove,crocodile,hot sauce,stapler,submarine".split(",");
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
page.on("pageerror", (e) => console.log("PAGE ERROR", String(e.stack ?? e).slice(0, 500)));
page.on("console", (m) => m.type() === "error" && console.log("console", m.text().slice(0, 300)));
await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/?look=${look}`);
await page.waitForSelector("[data-go=player]:not([disabled])");
const t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
let shots = 0;
const shoot = (name) => page.screenshot({ path: `${folder}/${String(++shots).padStart(2, "0")}-${name}.jpg`, type: "jpeg", quality: 82 });
await page.click("[data-go=friend]");
await page.waitForSelector(".lobby-link");
await page.waitForTimeout(900);
await shoot("lobby");
await page.click(".lobby .btn:text('Fight the bot')");
await page.waitForFunction(() => window.game.duel, null, { timeout: 20000 });
if (feet === "still") console.log("standing still");
// The feet: keeps running sideways, rolls out of most attacks.
else await page.evaluate(() => {
  const g = window.game;
  let side = 1, seen = null, reads = false;
  setInterval(() => {
    const d = g.duel;
    if (!d) return;
    const a = d.rival.act?.step ? d.rival.act : null;
    if (a !== seen) {
      seen = a;
      reads = a && Math.random() < 0.55;
      if (Math.random() < 0.4) side = -side;
    }
    g.steer(side * (a ? 1 : 0.7), 0);
    if (a && reads) {
      reads = false;
      setTimeout(() => g.roll(), 230);
    }
  }, 60);
});
let last = "", said = 0, next = 0, hp = "";
while (Date.now() - t0 < Number(stop) * 1000) {
  const h = await page.evaluate(() => { const h = window.game.hud.get(), d = window.game.duel; return { phase: h.phase, hp: h.hp, foe: h.bossHp, r: h.duel?.round, k: h.duel && `${h.duel.mine}:${h.duel.rival.kos}`, won: h.duel?.won, busy: h.busy, act: d?.me.act?.word.recipe.atk, his: d?.rival.act?.word.recipe.atk, step: !!(d?.me.act?.step || d?.rival.act?.step), ms: window.game.frameMs }; });
  if (h.phase !== last) {
    console.log(at(), h.phase, `round ${h.r} ${h.k} hp ${h.hp} foe ${h.foe}`);
    last = h.phase;
    await page.waitForTimeout(500);
    await shoot(h.phase);
  }
  const now = `${h.hp}/${h.foe}`;
  if (now !== hp) console.log(at(), "  hp", (hp = now), h.act ?? "-", h.his ?? "-", `${h.ms.toFixed(1)} ms`);
  if (h.step && shots < 40 && Math.random() < 0.3) await shoot(`${h.act ?? "none"}-vs-${h.his ?? "none"}`);
  if (Number(every) && (h.phase === "fight" || (h.phase === "final" && h.won)) && !h.busy && Date.now() > next && said < words.length) {
    await page.keyboard.press("Enter");
    await page.keyboard.type(words[said++]);
    await page.keyboard.press("Enter");
    next = Date.now() + Number(every) * 1000;
  }
  if (h.phase === "recap") {
    await page.waitForTimeout(700);
    await shoot("card");
    const talk = await page.$(".recap .btn-main:text-matches('explain', 'i')");
    if (!talk) break;
    await talk.click();
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(3500);
      await shoot("interview");
    }
    console.log(at(), "said", await page.evaluate(() => document.querySelector(".subtitle")?.textContent));
    await page.click(".press-bar .btn:last-child");
    await page.waitForTimeout(900);
    await shoot("after");
    break;
  }
  await page.waitForTimeout(120);
}
console.log(at(), "end");
await browser.close();
