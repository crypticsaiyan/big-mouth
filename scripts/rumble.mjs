// A royal rumble with one or more browsers; bots fill up the rest. Prints who falls when, and how fast the pictures come.
// node scripts/rumble.mjs <folder for pictures> [2: that many people] [relay: forbid the direct line] [phone: portrait] [slow: a processor four times slower] [idle: they only stand there] [leave: the first one, who plays the bots, closes the page after 20 s] [reload: the first one reloads after 20 s]
import { chromium } from "playwright-core";
const [folder, ...flags] = process.argv.slice(2), has = (f) => flags.includes(f);
const count = Number(flags.find((f) => /^[1-6]$/.test(f)) ?? 1), limit = Number(flags.find((f) => /^\d\d+$/.test(f)) ?? 200);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const WORDS = "frozen trout,wrecking ball,sword,lava lamp,angry goose,pistol,giant hammer,shark cannon,barbed wire,dynamite,catapult,ice storm,scorpion,chainsaw,cactus,laser pointer,bowling ball,bee cannon,garden gnome,harpoon,typewriter,tornado,wasp nest,crocodile,anvil,stapler,uppercut,fireball,dragon wings,iron armor".split(",");
const pages = [], t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
for (let i = 0; i < count; i++) {
  const ctx = await browser.newContext(has("phone") ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1024, height: 576 } });
  const name = ["Ana", "Bo", "Cy", "Di", "Ed", "Flo"][i];
  await ctx.addInitScript(([n, relay]) => { localStorage.setItem("nick", n); if (relay) delete window.RTCPeerConnection; }, [name, has("relay")]);
  const page = await ctx.newPage();
  page.who = name;
  if (has("slow")) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => sessionStorage.setItem("voice", "type"));
  page.on("pageerror", (e) => console.log(name, "PAGE ERROR", String(e.stack ?? e).slice(0, 500)));
  page.on("console", (m) => m.type() === "error" && console.log(name, "console", m.text().slice(0, 300)));
  await page.goto(`${process.env.GAME ?? "http://localhost:5199"}/?look=blocks`);
  await page.waitForSelector("[data-go=rumble]:not([disabled])", { timeout: 60000 });
  pages.push(page);
}
let shots = 0;
const shoot = async (name) => { shots++; await Promise.all(pages.map((p) => p.screenshot({ path: `${folder}/${String(shots).padStart(2, "0")}-${name}-${p.who}.jpg`, type: "jpeg", quality: 80 }).catch(() => {}))); };
await shoot("title");
for (const p of pages) await p.click("[data-go=rumble]");
await pages[0].waitForTimeout(1500);
await shoot("lobby");
const play = (p) => p.evaluate(([words, idle, off]) => {
  let n = off, t = Math.random() * 9;
  setInterval(() => {
    const g = window.game, d = g.duel, { phase, busy } = g.hud.get();
    if (!d || idle || (phase !== "fight" && phase !== "final")) return;
    t += 0.1;
    const a = d.me.runner.at, r = d.rival.runner.at, x = r.x - a.x, z = r.z - a.z, far = Math.hypot(x, z) || 1, y = g.cam.yaw, go = far > 2 ? 1 : 0.1;
    g.steer(go * (z * Math.sin(y) - x * Math.cos(y)) / far + Math.sin(t) * 0.4, go * (x * Math.sin(y) + z * Math.cos(y)) / far);
    g.attack(Math.random() < 0.4);
    if (Math.random() < 0.04) g.parry();
    if (Math.random() < 0.03) g.roll();
    if (!busy && Math.random() < 0.03) g.shout(words[(n += 5) % words.length]);
  }, 100);
}, [WORDS, has("idle"), pages.indexOf(p) * 7]);
await Promise.all(pages.map((p) => p.waitForFunction(() => window.game.duel, null, { timeout: 60000 })));
console.log(at(), "all in the ring");
await shoot("opening");
for (const p of pages) await play(p);
const state = (p) => p.evaluate(() => { const h = window.game.hud.get(), d = window.game.duel, r = h.duel?.rumble; return r && { phase: h.phase, hp: h.hp, place: r.place, by: r.by, focus: h.duel.rival.name, all: r.all.map((c) => `${c.focus ? ">" : ""}${c.name.replace("Bot ", "b.")} ${Math.round(c.hp)}${c.place ? `#${c.place}` : ""}${c.kos ? `*${c.kos}` : ""}`).join("  "), at: d.all.map((f) => [f.runner.at.x, f.runner.at.z]), ms: window.game.frameMs, direct: window.line?.direct }; });
let last = "", next = 0, gone = false, seen = new Set();
const ms = [], gaps = [];
while (Date.now() - t0 < limit * 1000) {
  const all = await Promise.all(pages.map((p) => state(p).catch(() => null))), a = all[0];
  if (a) {
    ms.push(a.ms);
    for (const b of all.slice(1)) if (b && a.phase === "fight" && b.phase === "fight") b.at.forEach((q, i) => gaps.push(Math.hypot(q[0] - a.at[i][0], q[1] - a.at[i][1])));
    const line = `${all.map((s) => s?.phase).join("/")} hp ${all.map((s) => s?.hp).join("/")} | ${a.all}`;
    if (line !== last && Date.now() > next) { console.log(at(), (last = line)); next = Date.now() + 1500; }
    for (const s of all) if (s && !seen.has(s.phase)) { seen.add(s.phase); await shoot(s.phase); }
    if (a.phase === "fight" && shots < 14 && Math.random() < 0.02) await shoot("fight");
    if (all.every((s) => !s || s.phase === "recap")) { await pages[0].waitForTimeout(1500); await shoot("recap"); break; }
  }
  if (!gone && Date.now() - t0 > 45000 && (has("leave") || has("reload"))) {
    gone = true;
    console.log(at(), has("leave") ? "Ana closes the page" : "Ana reloads");
    if (has("leave")) await pages.shift().close();
    else {
      await pages[0].reload();
      await pages[0].waitForFunction(() => window.game?.duel, null, { timeout: 30000 }).catch(() => console.log("no way back"));
      await play(pages[0]);
      await shoot("back");
    }
  }
  await (pages[0] ?? { waitForTimeout: async () => {} }).waitForTimeout(200);
}
const mid = (list, k) => list.sort((x, y) => x - y)[Math.floor(list.length * k)]?.toFixed(2);
console.log("frame ms median", mid(ms, 0.5), "p95", mid(ms, 0.95), gaps.length ? `| meters between two pictures of the same fighter: median ${mid(gaps, 0.5)} p95 ${mid(gaps, 0.95)}` : "");
await browser.close();
