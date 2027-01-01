import { defineConfig } from "vitest/config";
import { atHome } from "./src/net/home/plugin.ts";

export default defineConfig({ plugins: [atHome()], test: { environment: "edge-runtime", include: ["tests/**/*.test.ts"], testTimeout: 15000 } });
