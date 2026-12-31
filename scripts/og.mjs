// Developer helper: share image from the real title screen.
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:5199";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"] });
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
await p.addInitScript(() => sessionStorage.setItem("voice", "type"));
await p.goto(base);
await p.waitForSelector("[data-go=trial]:not([disabled])");
await p.addStyleTag({ content: ".modes,.nick,.tabs,.title footer,.played,.corner{display:none!important}.title h1{font-size:12rem!important}.tag{font-size:2rem!important}" });
await p.waitForTimeout(900);
await p.screenshot({ path: "public/og.jpg", type: "jpeg", quality: 86 });
await b.close();
