// Real cost of a frame with the frame cap off, and what each pass adds. node scripts/gpu.mjs [WxH]
import { chromium } from "playwright-core";
const [width, height] = (process.argv[2] ?? "1440x810").split("x").map(Number);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu", "--disable-frame-rate-limit", "--disable-gpu-vsync"] });
const p = await b.newPage({ viewport: { width, height } });
await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
await p.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
await p.waitForSelector("[data-go=boss]:not([disabled])");
await p.click("[data-go=boss]"); await p.click("[data-boss=rustalot]");
await p.waitForSelector(".bubble");
const measure = async (name, js) => {
  await p.evaluate(js);
  await p.waitForTimeout(300);
  const ms = await p.evaluate(async () => {
    const gl = window.game.stage.renderer.getContext(); const px = new Uint8Array(4);
    let n = 0; const t = performance.now();
    while (performance.now() - t < 1500) { window.game.stage.composer.render(0.016); n++; if (n % 5 === 0) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    return (performance.now() - t) / n;
  });
  console.log(name.padEnd(22), ms.toFixed(2), "ms");
};
// Passes: 0 the scene, 1 contact shadows with bloom and colors, 2 camcorder, 3 cinema, 4 smooth edges.
await p.evaluate(() => { window.g = window.game; g.stage.hold(0); g.stage.renderer.setAnimationLoop(null); });
await measure("everything", "0");
await measure("no smooth edges", "g.stage.composer.passes[4].enabled=false; g.stage.composer.passes[1].renderToScreen=true");
await measure("+ no shadows", "g.stage.renderer.shadowMap.autoUpdate=false");
await measure("+ no crowd", "g.arena.crowd.root.visible=false");
await measure("+ no scene at all", "g.stage.scene.visible=false");
await b.close();
