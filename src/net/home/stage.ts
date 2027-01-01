import type { HotWord } from "../../../shared/hotWords";
import type { Store } from "./store";

/**
 * Stands in for the parts of the server that a match at home does not need: who may call what, limits per connection, the
 * AI, and the memory of the bosses. See plugin.ts.
 */
interface Rules { handler(ctx: unknown, args: never): unknown }
const keep = (rules: Rules) => rules;
export const query = keep, internalQuery = keep, mutation = keep, internalMutation = keep, action = keep, internalAction = keep;

/** Nobody is asked who they are, and nothing here costs money. */
export const guest = async () => undefined;
export const mayUse = async () => true;
export const network = async () => "";
export const tapeDuel = async () => {};
export const tapeRun = async () => {};
/** Words that need the AI go to the real server, see index.ts. */
export const design = async () => "refused" as const;
export const latest = async (ctx: { db: Store }): Promise<HotWord[]> => ((await ctx.db.query("hotWords").first())?.words as HotWord[] | undefined) ?? [];

/** The one limit that is a rule of the game: nobody dodges or parries more often than a hand can. The numbers are those of `skillSeat` in convex/limits.ts. */
const MOST = 5, EVERY_MS = 60_000 / 12;
const hands = new Map<string, { left: number; at: number }>();
export const limits = {
  check: async () => ({ ok: true }),
  limit: async (_: unknown, name: string, { key = "" } = {}) => {
    if (name !== "skillSeat") return { ok: true };
    const now = Date.now(), had = hands.get(key) ?? { left: MOST, at: now };
    const left = Math.min(MOST, had.left + (now - had.at) / EVERY_MS) - 1;
    if (left < 0) return { ok: false };
    if (hands.size > 50) hands.clear();
    hands.set(key, { left, at: now });
    return { ok: true };
  },
};
