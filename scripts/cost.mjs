// What one still picture of a fight costs, always the same one, so two versions can be compared. About half a minute.
// GAME=http://localhost:5197 node scripts/cost.mjs [desktop|phone] [--count] [--list] [--shot=prefix]
// --count leaves the times out. Then several of these can run side by side.
import { chromium, devices } from "playwright-core";
const flags = process.argv.slice(2), phone = flags.includes("phone"), shot = flags.find((f) => f.startsWith("--shot="))?.slice(7);
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu", "--enable-webgl-developer-extensions", "--disable-frame-rate-limit", "--disable-gpu-vsync"] });
try {
  const p = await (await b.newContext(phone ? { ...devices["Pixel 7"], viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 } : { viewport: { width: 1920, height: 1080 } })).newPage();
  p.on("pageerror", (e) => console.error("PAGE ERROR", e.message));
  await p.addInitScript(() => {
    sessionStorage.setItem("voice", "type");
    let s = 7;
    Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  });
  await p.goto(`${process.env.GAME ?? "http://localhost:5199"}/`);
  await p.click("[data-go=boss]:not([disabled])", { timeout: 30000 }); await p.click("[data-boss=rustalot]");
  await p.waitForFunction(() => window.game?.hud.get().phase !== "title", null, { timeout: 30000 });
  // From here on the clock belongs to this script, so every run ends in the same pose.
  await p.evaluate(() => {
    const g = window.game;
    g.stage.renderer.setAnimationLoop(null);
    g.stopPulse();
    g.stage.speed.held = true;
  });
  await p.waitForFunction(() => !window.game.stage.warming, null, { timeout: 30000 });
  await p.evaluate(async () => {
    const g = window.game;
    let s = 11;
    Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1200 && g.hud.get().phase !== "fight"; i++) g.frame(1 / 60);
    // The lighter shapes come from a worker a moment after the first picture.
    for (let i = 0; i < 40; i++) {
      g.draw(1 / 60);
      await new Promise((done) => setTimeout(done, 30));
    }
  });
  const out = await p.evaluate(async ({ phone, count }) => {
    const g = window.game, { stage, arena, hero, boss } = g, r = stage.renderer, gl = r.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const e = gl.getExtension("WEBGL_debug_renderer_info"), result = { chip: gl.getParameter(e.UNMASKED_RENDERER_WEBGL), views: {} };
    hero.root.position.set(-1.5, 0, 7);
    boss.root.position.set(1, 0, -1);
    arena.center(hero.root.position, boss.root.position);
    r.info.autoReset = false;
    const direct = r.renderBufferDirect;
    let list = null;
    r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      if (list) {
        const n = (Math.min(geometry.drawRange.count, (geometry.index ?? geometry.attributes.position).count) / 3) * (object.isInstancedMesh ? object.count : 1);
        const name = `${camera.isOrthographicCamera && object.type !== "Mesh" || material.type === "MeshDepthMaterial" ? "shadow" : "picture"} ${(() => { const path = []; for (let o = object; o && o.type !== "Scene"; o = o.parent) path.unshift(o.name || o.type + (o.parent ? o.parent.children.indexOf(o) : "")); return path.join("/"); })()}`;
        list[name] = [Math.round(n), object.isInstancedMesh ? object.count : 1, (list[name]?.[2] ?? 0) + 1];
      }
      return direct.call(r, camera, scene, geometry, material, object, group);
    };
    const views = { fight: [[-2.2, 2.4, 13], [0.6, 1.6, 0]], wide: [[9, 7, 11], [0, 1, 0]] };
    for (const level of phone ? [1, 2, 4] : [0, 2]) for (const [view, [from, to]] of Object.entries(views)) {
      stage.hold(level);
      stage.camera.fov = 50;
      stage.camera.position.set(...from);
      stage.camera.lookAt(...to);
      stage.camera.updateProjectionMatrix();
      const cpu = [], gpu = [], open = [], calls = [], tris = [];
      const frame = () => {
        r.info.reset();
        arena.prepare(stage.camera, level);
        stage.render(0.016, 20);
        calls.push(r.info.render.calls);
        tris.push(r.info.render.triangles);
      };
      for (let i = 0; i < (count ? 12 : 40); i++) frame();
      if (!count) calls.length = tris.length = 0;
      const drain = async (all) => {
        while (open.length && (all || gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE))) {
          if (!gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) { await new Promise((d) => setTimeout(d, 2)); continue; }
          const q = open.shift();
          if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(q);
        }
      };
      for (let i = 0; i < (count ? 0 : 480); i++) {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        const t = performance.now();
        frame();
        cpu.push(performance.now() - t);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        open.push(q);
        if (i % 4 === 3) await new Promise((d) => requestAnimationFrame(d));
        await drain(false);
      }
      await drain(true);
      const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; }, mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
      result.views[`${level} ${view}`] = { gpuMean: +mean(gpu).toFixed(3), gpuMid: +(mid(gpu) ?? 0).toFixed(3), cpuMean: +mean(cpu).toFixed(3), calls: Math.round(mean(calls)), triangles: Math.round(mean(tris)), most: Math.max(...tris), pixels: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}` };
      if (view === "fight") {
        list = {};
        r.shadowMap.needsUpdate = true;
        stage.count = 0;
        frame();
        (result.lists ??= {})[level] = Object.entries(list).sort((a, b) => b[1][0] - a[1][0]);
        list = null;
      }
    }
    return result;
  }, { phone, count: flags.includes("--count") });
  console.log(out.chip);
  console.table(out.views);
  if (flags.includes("--list")) for (const [level, list] of Object.entries(out.lists)) {
    const sum = (k) => list.filter(([n]) => n.startsWith(k)).reduce((a, [, v]) => a + v[0], 0);
    console.log(`level ${level}: shadow ${sum("shadow")}, picture ${sum("picture")}`);
    const kinds = {};
    for (const [name, v] of list) {
      const kind = name.replace(/(Group\d+)\/(Group\d+|Mesh\d+)?.*/, (_, a, b) => (a === "Group0" ? `town ${b}` : a));
      kinds[kind] = (kinds[kind] ?? 0) + v[0];
    }
    console.log(Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 26).map(([k, v]) => `${k} ${v}`).join(", "));
    for (const [name, v] of list.slice(0, 12)) console.log(String(v[0]).padStart(8), `x${v[1]}`.padEnd(6), name);
  }
  if (shot) for (const level of phone ? [1, 2, 4] : [0, 2]) for (const [view, from, to] of [["fight", [-2.2, 2.4, 13], [0.6, 1.6, 0]], ["wide", [9, 7, 11], [0, 1, 0]], ["low", [4, 0.5, 9], [-2, 4, -10]], ["high", [2, 16, 18], [0, 0, 0]]]) {
    const url = await p.evaluate(({ level, from, to }) => {
      const { stage, arena } = window.game;
      stage.hold(level);
      stage.camera.position.set(...from);
      stage.camera.lookAt(...to);
      stage.camera.updateProjectionMatrix();
      for (let i = 0; i < 9; i++) { arena.prepare(stage.camera, level); stage.render(0.016, 20); }
      return stage.canvas.toDataURL("image/png");
    }, { level, from, to });
    (await import("node:fs")).writeFileSync(`${shot}-${level}-${view}.png`, Buffer.from(url.split(",")[1], "base64"));
  }
} finally {
  await b.close();
}
