import "./ui/fonts.css";
import "./ui/styles.css";
import "./ui/themes/toon.css";
import "./ui/themes/blocks.css";
import "./ui/themes/legend.css";
import "./ui/phone.css";
import "./ui/phone-menus.css";
import { createRoot } from "react-dom/client";
import { look } from "./engine/looks/look";
import { crashHandler, SafetyNet } from "./net/watchdog";
import { App } from "./ui/App";

document.documentElement.dataset.look = look.id;

createRoot(document.getElementById("root")!, { onUncaughtError: crashHandler, onRecoverableError: crashHandler }).render(
  <SafetyNet
    fallback={
      <main className="page door" ref={() => document.getElementById("shell")?.remove()}>
        <h1>The show tripped over a cable</h1>
        <a className="btn btn-main" href="/">Start again</a>
      </main>
    }
  >
    <App />
  </SafetyNet>,
);
