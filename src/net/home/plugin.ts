import type { Plugin } from "vite";

const TAIL = "?home";
/** What the rules of a match import from the server, and what the browser puts in its place. See stage.ts. */
const STAGED = /(^|\/)(_generated\/server|limits|hotWords|lib\/design|design|network|reel)$/;

/**
 * `import "../../../convex/duels.ts?home"` loads a server module as a second copy for the browser: the same rules, with
 * everything around them taken from stage.ts. The copy passes the mark on to whatever it imports from convex/.
 */
export const atHome = (): Plugin => ({
  name: "at-home",
  enforce: "pre",
  async resolveId(source, importer) {
    const inside = importer?.endsWith(TAIL) ?? false;
    if (!inside && !source.endsWith(TAIL)) return null;
    const from = importer?.replace(TAIL, ""), wanted = source.replace(TAIL, "");
    if (inside && !wanted.includes("shared/") && STAGED.test(wanted)) return this.resolve("/src/net/home/stage.ts", undefined, { skipSelf: true });
    const found = await this.resolve(wanted, from, { skipSelf: true });
    return found && /\/convex\/(?!_generated)[^?]*\.ts$/.test(found.id) && !found.id.includes("node_modules") ? found.id + TAIL : found;
  },
});
