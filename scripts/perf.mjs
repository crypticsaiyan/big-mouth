// What a busy fight really costs per frame, with the frame cap off. node scripts/perf.mjs <vulkan|gl|gl-egl> <cpuSlowdown> [WxH] [level 0-4, or auto] [dpr] [touch]
// `cpu` is the work of our own code and three.js, `gpu` is read from the timer of the graphics chip. Small chips raise
// their clock under load, so compare milliseconds only together with the clock (nvidia-smi, intel_gpu_top).
import { chromium, devices } from "playwright-core";
const [backend = "vulkan", slow = "1", size = "1920x1080", level = "0", dpr = "1", touch] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
const args = ["--ignore-gpu-blocklist", "--enable-gpu", "--enable-webgl-developer-extensions", `--use-angle=${backend}`, ...(backend === "vulkan" ? ["--enable-features=Vulkan"] : []), ...(level === "auto" ? [] : ["--disable-frame-rate-limit", "--disable-gpu-vsync"])];
const b = await chromium.launch({ channel: "chrome", headless: true, args });
try {
  const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: Number(dpr), ...(touch === "touch" && { hasTouch: true, isMobile: true, userAgent: devices["Pixel 7"].userAgent }) });
  p.on("pageerror", (error) => console.error(error.message));
  await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
  const t0 = Date.now();
  await p.goto(process.env.URL ?? `${process.env.GAME ?? "http://localhost:5199"}/`);
  await p.waitForSelector("[data-go=boss]:not([disabled])");
  const load = Date.now() - t0;
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(slow) });
  await p.click("[data-go=boss]"); await p.click("[data-boss=rustalot]");
  await p.waitForSelector(".bubble input", { timeout: 30000 });
  const memory = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    const { usedSize } = await cdp.send("Runtime.getHeapUsage");
    return { heapMB: +(usedSize / 1e6).toFixed(1), ...await p.evaluate(() => window.game.stage.renderer.info.memory) };
  };
  if (level !== "auto") await p.evaluate((n) => window.game.stage.hold(n), Number(level));
  await p.waitForTimeout(500);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  const before = await memory(), startLevel = await p.evaluate(() => window.game.stage.level);
  await p.evaluate(() => {
    const g = window.game, r = g.stage.renderer, gl = r.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const m = (window.__m = { cpu: [], gpu: [], gap: [], calls: [], triangles: [] }), open = [], frame = g.frame.bind(g);
    let last = 0;
    r.info.autoReset = false;
    g.frame = (dt) => {
      if (g.blind) return frame(dt);
      const t = performance.now(), q = ext && open.length < 60 ? gl.createQuery() : null;
      r.info.reset();
      if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      frame(dt);
      if (q) open.push((gl.endQuery(ext.TIME_ELAPSED_EXT), q));
      m.cpu.push(performance.now() - t);
      if (last) m.gap.push(t - last);
      last = t;
      m.calls.push(r.info.render.calls);
      m.triangles.push(r.info.render.triangles);
      while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) {
        const done = open.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) m.gpu.push(gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(done);
      }
    };
  });
  for (const w of ["bee cannon", "fireball", "rubber duck"]) {
    await p.fill(".bubble input", w);
    await p.keyboard.press("Enter");
    await p.waitForTimeout(5000);
  }
  const out = await p.evaluate(() => {
    const m = window.__m, r = window.game.stage.renderer, gl = r.getContext(), e = gl.getExtension("WEBGL_debug_renderer_info");
    const show = (a, digits = 2) => { const s = [...a].sort((x, y) => x - y); return s.length ? { median: +s[s.length >> 1].toFixed(digits), p95: +s[Math.floor(s.length * 0.95)].toFixed(digits), worst: +s.at(-1).toFixed(digits) } : null; };
    return { used: window.game.hud.get().used.map((u) => u.key), pixels: [gl.drawingBufferWidth, gl.drawingBufferHeight], chip: gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER), frames: m.cpu.length, cpu: show(m.cpu), gpu: show(m.gpu), between: show(m.gap, 1), over50: m.gap.filter((v) => v > 50).length, calls: show(m.calls, 0)?.median, triangles: show(m.triangles, 0)?.median, programs: r.info.programs.length, quality: window.game.stage.quality };
  });
  console.log(JSON.stringify({ backend, slow, size, level, dpr, touch, load, startLevel, before, after: await memory(), ...out }, null, 1));
} finally {
  await b.close();
}
