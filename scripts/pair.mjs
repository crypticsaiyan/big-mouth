// Two browsers find each other and fight. Checks that both see the same match, and how far apart they are.
// node scripts/pair.mjs <folder for pictures> [relay: forbid the direct line] [leave: the second one closes the page] [still: the second one only watches, for a short match] [boosts: a minute of boosts, parries and rolls, no rematch] [items: the same with things to pick up]
import { chromium } from "playwright-core";
const [folder, ...flags] = process.argv.slice(2);
const args = ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"];
const browser = await chromium.launch({ channel: "chrome", headless: true, args });
const people = [["Ana", "toon", "frozen trout,wrecking ball,meteor,lava lamp,angry goose,steam roller,giant hammer,black hole,shark cannon,barbed wire,dynamite,catapult,ice storm,scorpion"], ["Bo", "blocks", "frozen trout,chainsaw,cactus,laser pointer,bowling ball,bee cannon,garden gnome,harpoon,typewriter,tornado,wasp nest,crocodile,anvil,stapler"]];
if (flags.includes("boosts")) {
  people[0][2] = "dragon wings,steam roller,iron armor,meteor,energy drink,uppercut,cactus suit,fireball,decoy,laser beam";
  people[1][2] = "super saiyan,chainsaw,invisibility cloak,lightning strike,grow giant,roundhouse kick,vampire,shark cannon,slow motion,tornado";
}
if (flags.includes("items")) {
  people[0][2] = "sword,pistol,dragon wings,axe,shotgun,katana,laser gun,minigun";
  people[1][2] = "machine gun,hammer,rocket launcher,bow,jetpack,dagger,sniper rifle,spear";
}
const pages = [];
for (const [name, look] of people) {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 576 } });
  await ctx.addInitScript(([n, relay]) => { localStorage.setItem("nick", n); localStorage.setItem("outfit", JSON.stringify(n === "Bo" ? { head: "shark", top: "popstar", legs: "agent", hat: "crown", back: "jetpack", tone: 4, headDye: 0, topDye: 2, legsDye: 0 } : null)); if (relay) delete window.RTCPeerConnection; }, [name, flags.includes("relay")]);
  const page = await ctx.newPage();
  await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
  page.on("pageerror", (e) => console.log(name, "PAGE ERROR", String(e.stack ?? e).slice(0, 400)));
  page.on("console", (m) => m.type() === "error" && console.log(name, "console", m.text().slice(0, 300)));
  await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/?look=${look}`);
  await page.waitForSelector("[data-go=player]:not([disabled])");
  pages.push(page);
}
const [ana, bo] = pages, t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
let shots = 0;
const shoot = async (name) => { shots++; await Promise.all(pages.map((p, i) => p.screenshot({ path: `${folder}/${String(shots).padStart(2, "0")}-${name}-${"ab"[i]}.jpg`, type: "jpeg", quality: 80 }).catch(() => {}))); };
await ana.click("[data-go=player]");
await ana.waitForTimeout(700);
await bo.click("[data-go=player]");
await Promise.all(pages.map((p) => p.waitForFunction(() => window.game.duel, null, { timeout: 15000 })));
console.log(at(), "matched");
if (!flags.includes("items")) for (const p of pages) if (p === ana || !flags.includes("still")) await p.evaluate((boosts) => {
  const g = window.game;
  let t = Math.random() * 9;
  setInterval(() => { t += 0.1; g.steer(Math.sin(t * 0.5), Math.sin(t * 0.31) * 0.6); if (Math.random() < 0.02) g.roll(); if (boosts && Math.random() < 0.06) g.parry(); if (boosts) g.climb(Math.sin(t) > -0.5); }, 100);
}, flags.includes("boosts"));
// Hands that do something all the time, and feet that go for whatever lies around.
if (flags.includes("items")) for (const p of pages) await p.evaluate(() => {
  const g = window.game, d = g.duel, b = d.brawl;
  setInterval(() => {
    if (g.hud.get().phase !== "fight") return;
    const lies = b.things.held(d.me) ? null : b.things.near(d.me.runner.at, 30), to = lies ? lies.at : d.rival.runner.at, at = d.me.runner.at, x = to.x - at.x, z = to.z - at.z, far = Math.hypot(x, z) || 1, y = g.cam.yaw;
    if (lies || far > 2) g.steer((z * Math.sin(y) - x * Math.cos(y)) / far, (x * Math.sin(y) + z * Math.cos(y)) / far);
    g.climb(true);
    g.attack(Math.random() < 0.5);
    if (Math.random() < 0.05) g.parry();
  }, 100);
});
const state = (p) => p.evaluate(() => { const h = window.game.hud.get(), d = window.game.duel; const v = (r) => [r.at.x, r.at.z].map((n) => +n.toFixed(2)); return d && { phase: h.phase, hp: h.hp, foe: h.bossHp, won: h.duel?.won, me: v(d.me.runner), him: v(d.rival.runner), round: h.duel?.round, k: h.duel?.mine, ms: window.game.frameMs, spent: h.duel?.spent.length, on: h.boosts.map((c) => c.title).join(), his: h.rivalBoosts.map((c) => c.title).join(), hold: [d.me, d.rival].map((f) => { const t = d.brawl.things.held(f); return t ? `${t.recipe.name} ${t.used}` : "-"; }) }; });
let gaps = [], last = "", next = [0, flags.includes("still") ? 1e9 : 700], said = [0, 0], limit = 85;
if (flags.includes("leave")) limit = 45;
if (flags.includes("boosts") || flags.includes("items")) limit = 60;
while (Date.now() - t0 < limit * 1000) {
  const [a, b] = await Promise.all(pages.map((p) => state(p).catch(() => null)));
  if (!a) break;
  if (b && a.phase === "fight") gaps.push(Math.hypot(a.him[0] - b.me[0], a.him[1] - b.me[1]));
  const line = `${a.phase}/${b?.phase} r${a.round} hp ${a.hp}/${b?.foe} foe ${a.foe}/${b?.hp} words ${a.spent}/${b?.spent}${a.on || a.his || b?.on || b?.his ? ` | Ana has ${a.on || "-"}, Bo sees ${b?.his || "-"}; Bo has ${b?.on || "-"}, Ana sees ${a.his || "-"}` : ""}${flags.includes("items") ? ` | Ana holds ${a.hold[0]} (Bo sees ${b?.hold[1]}), Bo holds ${b?.hold[0]} (Ana sees ${a.hold[1]})` : ""}`;
  if (line !== last) console.log(at(), (last = line));
  for (const [i, s] of [a, b].entries()) {
    if (!s || (s.phase !== "fight" && !(s.phase === "final" && s.won)) || Date.now() - t0 < next[i]) continue;
    next[i] = Date.now() - t0 + (flags.includes("still") ? 2300 : 3600) + i * 500;
    const word = people[i][2].split(",")[said[i]];
    if (word && (await pages[i].evaluate((w) => !window.game.hud.get().busy && window.game.shout(w), word))) said[i]++;
  }
  if (flags.includes("leave") && Date.now() - t0 > 15000 && b) { await bo.close(); pages.pop(); console.log(at(), "Bo closed the page"); }
  if (Math.random() < 0.08 && shots < 8) await shoot(a.phase);
  if (a.phase === "recap" && (!b || b.phase === "recap")) { await ana.waitForTimeout(900); await shoot("recap"); break; }
  await ana.waitForTimeout(150);
}
gaps.sort((x, y) => x - y);
console.log("distance between where Bo is and where Ana sees Bo, meters: median", gaps[gaps.length >> 1]?.toFixed(2), "p95", gaps[Math.floor(gaps.length * 0.95)]?.toFixed(2));
if (!flags.includes("leave") && !flags.includes("boosts") && !flags.includes("items")) {
  for (const p of pages) await p.click(".recap .btn-main").catch(() => {});
  await ana.waitForTimeout(6000);
  await shoot("interview");
  await ana.waitForTimeout(6000);
  for (const p of pages) await p.click(".press-bar .btn:last-child").catch(() => {});
  await ana.click(".recap .btn:text('Rematch')").catch((e) => console.log(String(e).slice(0, 100)));
  await ana.waitForTimeout(1200);
  await shoot("rematch");
  await bo.click(".recap .btn:text('Rematch')").catch((e) => console.log(String(e).slice(0, 100)));
  await ana.waitForTimeout(5000);
  console.log("rematch", (await state(ana))?.phase, (await state(bo))?.phase);
  await shoot("rematch");
}
await browser.close();
