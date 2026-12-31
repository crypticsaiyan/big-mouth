// Developer helper: cuts fighters and bosses out of the game, and composes the cards of the title and the faces on the health bars from them.
// node scripts/portraits.mjs <folder for the single figures> [names]. Writes public/cards/*.webp.
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
const out = process.argv[2], only = process.argv[3]?.split(",");
// Pass "rumble" to take just the four hero pictures and leave the other cards alone.
const rumbleOnly = only?.length === 1 && only[0] === "rumble";
mkdirSync(out, { recursive: true });
mkdirSync("public/cards", { recursive: true });
// Who, dressed how, in which clip and how far into it, and from where: turn, height, distance, lens, and the height it looks at.
const SHOTS = {
  you: { q: "boss=none", clip: "call", at: 0.3, turn: 0.5, eye: 0.9, far: 5, fov: 32, look: 1.15 },
  shark: { q: "boss=none&head=shark&top=shark&legs=shark", clip: "call", at: 0.3, turn: -0.55, eye: 0.9, far: 5, fov: 32, look: 1.15 },
  popstar: { q: "boss=none&head=popstar&top=popstar&legs=popstar&tone=4&hat=crown", clip: null, turn: -0.4, eye: 1.0, far: 5, fov: 32, look: 1.2 },
  bot: { q: "boss=none&head=robot&top=robot&legs=robot", clip: null, turn: -0.35, eye: 1.2, far: 5, fov: 32, look: 1.1 },
  rustalot: { q: "boss=rustalot&talk=1", boss: true, turn: 0.3, eye: 3.2, far: 14, fov: 32, look: 3.3 },
  soup: { q: "boss=soup&talk=1", boss: true, turn: 0.25, eye: 3.2, far: 16, fov: 34, look: 3.8 },
  champion: { q: "boss=champion&talk=1", boss: true, turn: -0.3, eye: 3, far: 15, fov: 34, look: 3.9 },
};
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const jobs = Object.entries(SHOTS).filter(([n, shot]) => rumbleOnly ? !shot.boss : !only || only.includes(n));
const work = async () => {
  for (let job; (job = jobs.shift()); ) {
    const [name, s] = job, p = await b.newPage({ viewport: { width: 1000, height: 1000 } });
    p.on("pageerror", (e) => console.log(name, String(e).slice(0, 300)));
    await p.goto(`${process.env.GAME ?? "http://localhost:5199"}/lab.html?motion=${s.boss ? "boss" : "hero"}&${s.q}`);
    await p.waitForFunction(() => window.study && window.info, null, { timeout: 30000 });
    const shoot = (sky) => p.evaluate(async ([s, sky]) => {
      const { stage } = window.lab, st = window.study, who = s.boss ? st.boss : st.hero, { scene, camera } = stage;
      if (!window.posed) {
        window.posed = true;
        stage.renderer.setAnimationLoop(null);
        stage.hold(0);
        const root = who.root;
        root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
        const step = (n) => { for (let i = 0; i < n; i++) { st.t += 1 / 60; who.update(1 / 60, st.t); } };
        if (!s.boss && who.mouth !== undefined) who.mouth = 1;
        if (s.clip) st.clip(s.clip);
        step(s.clip ? Math.round(s.at * 60) : 90);
        root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
        const mine = new Set(); root.traverse((o) => mine.add(o));
        scene.traverse((o) => { if ("material" in o && !mine.has(o)) o.visible = false; });
        scene.fog = null;
      }
      camera.position.set(Math.sin(s.turn) * s.far, s.eye, Math.cos(s.turn) * s.far);
      camera.fov = s.fov; camera.updateProjectionMatrix(); camera.lookAt(0, s.look, 0); camera.updateMatrixWorld(true);
      scene.background = scene.background.clone().setScalar(sky);
      for (let i = 0; i < 3; i++) stage.render(0.016, 1);
      return stage.canvas.toDataURL("image/png");
    }, [s, sky]);
    for (const [sky, tag] of [[0, "b"], [0.5, "w"]]) writeFileSync(`${out}/${name}-${tag}.png`, Buffer.from((await shoot(sky)).split(",")[1], "base64"));
    await p.close();
    // Where the picture changes with the sky behind it, the sky shines through.
    execFileSync("python3", ["-I", "-c", `
import sys, numpy as np
from PIL import Image
f = sys.argv[1]
b, w = (np.asarray(Image.open(f"{f}-{t}.png").convert("RGB")).astype(float) for t in "bw")
sky = w[2:12, 2:12].reshape(-1, 3).mean(0) - b[2:12, 2:12].reshape(-1, 3).mean(0)
a = np.clip(1 - ((w - b) / sky).mean(2), 0, 1); a[a < .06] = 0; a[a > .94] = 1
rgb = np.where(a[..., None] > 0, b / np.maximum(a[..., None], .02), 0).clip(0, 255)
im = Image.fromarray(np.dstack([rgb, a * 255]).astype("uint8"))
box = im.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox(); im.crop(box).save(f"{f}.png"); print(f.split("/")[-1], box)
`, `${out}/${name}`], { stdio: "inherit" });
  }
};
await Promise.all([work(), work(), work()]);
await b.close();
// Each card is 480 wide with the figures cut at the lower edge: [figure, middle, top, height, mirrored], back to front. A face is a square around the head.
execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image, ImageOps
src, out, only = sys.argv[1:]
cards = {
  "player": [("shark", 345, 26, 520, 0), ("you", 140, 18, 540, 0)],
  "rumble": [("bot", 167, 24, 312, 1), ("popstar", 311, 4, 320, 0), ("you", 112, 114, 436, 1), ("shark", 358, 116, 448, 1)],
  "practice": [("bot", 240, 14, 520, 0)],
  "friend": [("popstar", 330, 34, 520, 0), ("you", 150, 60, 520, 0)],
  "boss": [("rustalot", 235, 10, 560, 0)],
  "show": [("soup", 118, 86, 400, 0), ("champion", 372, 36, 470, 0), ("rustalot", 240, 96, 440, 0)],
}
if only: cards = {"rumble": cards["rumble"]}
for name, figures in cards.items():
    im = Image.new("RGBA", (480, 400))
    for who, x, y, tall, flip in figures:
        f = Image.open(f"{src}/{who}.png"); f = ImageOps.mirror(f) if flip else f
        f = f.resize((round(f.width * tall / f.height), tall), Image.LANCZOS)
        im.alpha_composite(f, (max(0, x - f.width // 2), y), (max(0, f.width // 2 - x), 0))
    im.save(f"{out}/{name}.webp", quality=80, method=6)
if only: sys.exit()
for who, (x, y, side) in {"rustalot": (.44, .17, .33), "soup": (.42, .19, .42), "champion": (.5, .17, .33)}.items():
    f = Image.open(f"{src}/{who}.png"); r = side * f.height / 2; cx, cy = x * f.width, y * f.height
    f.crop(tuple(round(v) for v in (cx - r, cy - r, cx + r, cy + r))).resize((192, 192), Image.LANCZOS).save(f"{out}/{who}.webp", quality=82, method=6)
`, out, "public/cards", rumbleOnly ? "rumble" : ""], { stdio: "inherit" });
