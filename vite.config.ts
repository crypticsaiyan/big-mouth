import { globSync, rmSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

/** The title before any code has arrived, with the words and classes of src/ui/Title.tsx, so nothing moves when the real one takes over. */
const SHELL = `<style>#shell{z-index:-1}#shell~#root .loading{display:none}</style><div id="shell" class="show phase-title" aria-hidden="true" inert><main class="title">
<label class="nick"><i class="icon"></i><input disabled></label><nav class="tabs"><button class="tab" disabled></button></nav>
<div class="brand"><h1><span>Big</span><span>Mouth</span></h1><p class="tag">Say any attack and it happens. <b>But only once.</b></p><p class="played">&nbsp;</p></div>
<div class="modes"><button class="mode mode-player" disabled><img src="/cards/player.webp" alt=""><span><b>Warming up</b><small>Online, no login</small></span></button><button class="mode mode-rumble" disabled><img src="/cards/rumble.webp" alt=""><span><b>Royal Rumble</b><small>Six in one ring, last one stands</small></span></button><button class="mode mode-friend" disabled><img src="/cards/friend.webp" alt=""><span><b>Fight a friend</b><small>Send them a link</small></span></button><button class="mode mode-boss" disabled><img src="/cards/show.webp" alt=""><span><b>Fight a boss</b><small>Choose one of three</small></span></button><button class="mode mode-practice" disabled><img src="/cards/practice.webp" alt=""><span><b>Practice</b><small>Dummy, or a bot</small></span></button></div>
<footer></footer></main></div>`;

/**
 * Without this the browser learns about each file from the one before: page, app, engine, world. Here the page itself
 * names them all, so they come side by side, and the title is on the screen while they do.
 */
const early = (backend: string): Plugin => ({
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
      const links = [...[...wanted].map((f) => ["modulepreload", `/${f}`, ""]), ["preload", "/fonts/rubik.woff2", "font"], ["preload", "/fonts/rubik-800.json", "fetch"], ...(backend ? [["preconnect", backend, ""]] : [])];
      const script = `if(/^\\/(duel\\/|$)/.test(location.pathname)){document.documentElement.dataset.look="blocks";for(const[r,h,a]of ${JSON.stringify(links)}){const l=document.createElement("link");l.rel=r;if(a)l.as=a;l.crossOrigin="";l.href=h;document.head.append(l)}document.write(${JSON.stringify(SHELL).replaceAll("</", "<\\/")})}`;
      return html.replace('<div id="root">', `<script>${script}</script>\n    <div id="root">`);
    },
  },
});

/** Pictures of the looks nobody can pick yet (see LOOK_ORDER), and the fonts the 3D letters were made from, stay at home. */
const packLight: Plugin = {
  name: "pack-light",
  apply: "build",
  closeBundle() {
    for (const path of ["dist/looks/toon", "dist/looks/anime", "dist/looks/legend", ...globSync("dist/fonts/*.ttf")]) rmSync(path, { recursive: true, force: true });
  },
};

export default defineConfig(({ mode }) => {
  // Link previews need a full image address. The game is served from the same deployment it talks to.
  const site = loadEnv(mode, ".", "VITE_").VITE_CONVEX_URL?.replace(".convex.cloud", ".convex.site") ?? "";
  return {
    plugins: [react(), early(loadEnv(mode, ".", "VITE_").VITE_CONVEX_URL ?? ""), packLight, { name: "share-image", transformIndexHtml: (html: string) => html.replace('content="/og.jpg"', `content="${site}/og.jpg"`) }],
    // QUIET=1: a second server for scripts, whose pages do not reload while somebody edits.
    ...(process.env.QUIET && { cacheDir: "node_modules/.vite-quiet" }),
    server: { port: 5199, strictPort: true, ...(process.env.QUIET && { hmr: false as const }) },
    preview: { port: 5198, strictPort: true },
    build: { target: "es2022", chunkSizeWarningLimit: 1200 },
  };
});
