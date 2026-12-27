// A friend opens the duel link on a phone while a crowd phone yells. Pictures of every stage.
// node scripts/friend.mjs <folder> [look of the host] [look of the phone]
import { chromium } from "playwright-core";
const [folder, look = "blocks", other = "anime"] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const t0 = Date.now(), log = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s`, ...x);
const open = async (name, options, path) => {
  const ctx = await b.newContext(options);
  await ctx.addInitScript((n) => localStorage.setItem("nick", n), name);
  const p = await ctx.newPage();
  await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => log(name, "PAGE ERROR", String(e.stack ?? e).slice(0, 400)));
  p.on("console", (m) => m.type() === "error" && log(name, "console", m.text().slice(0, 300)));
  await p.goto(`http://localhost:5199${path}`);
  p.shot = (n) => p.screenshot({ path: `${folder}/${n}.jpg`, type: "jpeg", quality: 82 });
  return p;
};
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const host = await open("Ana", { viewport: { width: 1280, height: 720 } }, `/?look=${look}`);
await host.click("[data-go=friend]:not([disabled])");
await host.waitForFunction(() => /\/duel\/\w+/.test(document.querySelector(".lobby-link")?.textContent ?? ""));
const path = (await host.textContent(".lobby-link")).match(/\/duel\/\w+/)[0];
log("link", path);
await host.shot("lobby");
const guest = await open("Bo", phone, `${path}?look=${other}`);
await guest.waitForFunction(() => window.game?.duel);
log("friend in the ring");
await guest.waitForTimeout(1200);
await guest.shot("phone-intro");
await host.click(".chip-crowd", { force: true });
const code = await (await host.waitForFunction(() => document.querySelector(".chip-crowd")?.textContent?.match(/Crowd ([A-Z]{4})/)?.[1])).jsonValue();
const fan = await open("Fan", phone, `/crowd/${code}`);
await Promise.all([host, guest].map((p) => p.waitForFunction(() => window.game.hud.get().phase === "fight")));
await fan.fill(".yell .bubble input", "singing toaster");
await fan.click(".say");
await host.getByText(/singing toaster/i).first().waitFor();
log("yell arrived at the host");
await host.shot("host-crowd");
const say = (p, w) => p.evaluate((w) => window.game.shout(w), w);
await guest.tap(".bubble input");
await guest.fill(".bubble input", "grand piano");
await guest.tap(".say");
for (let i = 0; i < 4; i++) { await guest.waitForTimeout(750); await guest.shot(`phone-attack-${i}`); }
await say(guest, "nap");
const words = "frozen trout,wrecking ball,meteor,angry goose,steam roller,giant hammer,black hole,shark cannon,dynamite,catapult,ice storm,scorpion,volcano,chainsaw,harpoon,anvil".split(",");
let last = "", n = 0, next = 0;
while (Date.now() - t0 < 85000) {
  const s = await host.evaluate(() => { const h = window.game.hud.get(); return { phase: h.phase, foe: h.bossHp, hp: h.hp, busy: h.busy }; });
  if (s.phase !== last) { log((last = s.phase), s.hp, s.foe); await guest.shot(`phone-${s.phase}-${n}`); }
  if (s.phase === "recap") break;
  if (!s.busy && Date.now() > next && words[n] && ["fight", "final"].includes(s.phase) && (await say(host, words[n]))) { n++; next = Date.now() + 1800; if (n === 5) await fan.shot("crowd"); if (n === 4) await guest.shot("phone-hit"); }
  await host.waitForTimeout(120);
}
await guest.waitForTimeout(1200);
await Promise.all([guest.shot("phone-card"), host.shot("host-card"), fan.shot("crowd-end")]);
await guest.tap(".recap .btn-main");
await guest.waitForTimeout(4500);
await guest.shot("phone-interview");
log("end");
await b.close();
