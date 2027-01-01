import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { clayData } from "./src/engine/gfx/clayData.ts";
import { MODES, WARMING } from "./src/ui/modes.ts";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { atHome } from "./src/net/home/plugin.ts";

/** The title before any code has arrived, with the words and classes of src/ui/Title.tsx, so nothing moves when the real one takes over. */
const shell = (files: Record<string, string>) => `<style>#shell{z-index:-1}#shell~#root .loading{display:none}</style><div id="shell" class="show phase-title" aria-hidden="true" inert><main class="title">
<label class="nick"><i class="icon"></i><input disabled></label><nav class="tabs"><button class="tab" disabled></button></nav>
<div class="brand"><h1><span>Big</span><span>Mouth</span></h1><p class="tag">Say any attack and it happens. <b>But only once.</b></p><p class="played">&nbsp;</p></div>
<div class="modes">${MODES.map(({ go, art, name, tells }) => `<button class="mode mode-${go}" disabled><img src="${files[`/cards/${art}.webp`]}" alt=""><span><b>${go === "player" ? WARMING : name}</b><small>${tells}</small></span></button>`).join("")}</div>
<footer></footer></main></div>`;

/**
 * Without this the browser learns about each file from the one before: page, app, engine, world. Here the page itself
 * names them all, so they come side by side, and the title is on the screen while they do.
 */
const early = (backend: string, assets: Record<string, string>): Plugin => ({
  name: "early",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html, { bundle }) {
      const files = Object.values(bundle ?? {}), wanted = new Set<string>();
      const take = (name: string) => {
        const file = bundle?.[name];
        if (wanted.has(name) || file?.type !== "chunk" || file.isEntry) return;
        wanted.add(name);
        file.imports.forEach(take);
      };
      for (const f of files) if (f.type === "chunk" && /\/(ui\/Show\.tsx|looks\/blocks\/(kit|bosses\/rustalot)\.ts)$/.test(f.facadeModuleId ?? "")) take(f.fileName);
      const links = [...[...wanted].map((f) => ["modulepreload", `/${f}`, ""]), ["preload", assets["/fonts/rubik.woff2"], "font"], ["preload", assets["/fonts/rubik-800.json"], "fetch"], ...(backend ? [["preconnect", backend, ""]] : [])];
      const script = `if(/^\\/(duel\\/|$)/.test(location.pathname)){document.documentElement.dataset.look="blocks";for(const[r,h,a]of ${JSON.stringify(links)}){const l=document.createElement("link");l.rel=r;if(a)l.as=a;l.crossOrigin="";l.href=h;document.head.append(l)}document.write(${JSON.stringify(shell(assets)).replaceAll("</", "<\\/")})}`;
      const icon = readFileSync("public/icon.svg").toString("base64");
      return html.replace('href="/icon.svg"', `href="data:image/svg+xml;base64,${icon}"`).replace('<div id="root">', `<script>${script}</script>\n    <div id="root">`);
    },
  },
});

/** The host needs a non-letter in every hash, even when Vite happens to pick all letters. */
const names = { entryFileNames: "assets/[name]-0[hash].js", chunkFileNames: "assets/[name]-0[hash].js", assetFileNames: "assets/[name]-0[hash][extname]" };

function packed(path: string) {
  const source = readFileSync(`public/${path}`);
  if (path.endsWith(".json")) return gzipSync(source, { level: 9 });
  if (!path.endsWith(".clay")) return source;
  const raw = Uint8Array.from(gunzipSync(source));
  clayData(raw.buffer, "pack");
  return gzipSync(raw, { level: 9 });
}

/** Only Blocks is playable in production. Keep install icons and link previews at their old addresses. */
function packLight(assets: Record<string, string>): Plugin {
  const files = new Map<string, Buffer>();
  for (const path of globSync(["icon*", "manifest.json", "og.jpg"], { cwd: "public" })) files.set(path, readFileSync(`public/${path}`));
  for (const path of globSync(["cards/*.webp", "tex/*.webp", "fonts/*.woff2", "fonts/rubik-800.json", "looks/blocks/*.clay"], { cwd: "public", exclude: ["cards/boss.webp"] })) {
    const data = packed(path);
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 12);
    const ext = extname(path);
    const name = `assets/${basename(path, ext)}-0${hash}${ext === ".clay" || ext === ".json" ? ".bin" : ext}`;
    files.set(name, data);
    assets[`/${path}`] = `/${name}`;
  }
  return {
    name: "pack-light",
    buildStart() {
      for (const [fileName, source] of files) this.emitFile({ type: "asset", fileName, source });
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const backend = loadEnv(mode, ".", "VITE_").VITE_CONVEX_URL ?? "";
  const site = backend.replace(".convex.cloud", ".convex.site");
  const assets: Record<string, string> = {};
  const pack = command === "build" && packLight(assets);
  return {
    plugins: [atHome(), react(), pack, early(backend, assets), { name: "share-image", transformIndexHtml: (html: string) => html.replace('content="/og.jpg"', `content="${site}/og.jpg"`) }],
    define: { __ASSETS__: JSON.stringify(assets), __SENTRY_DEBUG__: false },
    experimental: { renderBuiltUrl: (file) => assets[`/${file}`] },
    worker: { rolldownOptions: { output: names } },
    // QUIET=1: a second server for scripts, whose pages do not reload while somebody edits.
    ...(process.env.QUIET && { cacheDir: "node_modules/.vite-quiet" }),
    server: { port: 5199, strictPort: true, ...(process.env.QUIET && { hmr: false as const }) },
    preview: { port: 5198, strictPort: true },
    build: {
      target: "es2022", copyPublicDir: false, chunkSizeWarningLimit: 1200,
      rolldownOptions: { output: { ...names, codeSplitting: { groups: [{ name: "three", test: /node_modules\/(three|postprocessing)\// }] } } },
    },
  };
});
