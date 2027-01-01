import { useMemo, useRef } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { STARTER_BY_KEY } from "../../shared/armoryStarter";
import { boostRecipe } from "../../shared/boosts";
import type { BossId } from "../../shared/bosses";
import { moveRecipe } from "../../shared/moves";
import { hinted, senseOf } from "../../shared/sense";
import { asAttack } from "../../shared/temper";
import { wordWeapon } from "../../shared/wordWeapon";
import type { ForgeAnswer, NoAnswer } from "../engine/game";
import { shownOutfit } from "./closet";
import { convex, me, patient } from "./backend";
import { invent } from "./invent";
import { noteFailure, timeShout } from "./watchdog";

/** After this long the word itself becomes the weapon, if it sounds like one. A late recipe still reaches the armory for next time. */
const FORGE_PATIENCE = 5000;

/** Only somebody who has fought here can be remembered, against a boss or a player. */
export const remember = (): void => localStorage.setItem("fought", "1");
export const remembered = (): boolean => localStorage.getItem("fought") === "1";

/** One boss fight as the server sees it. Every call is fire-and-continue: the fight never waits except for a new weapon. */
export function useRun() {
  const run = useRef<Promise<Id<"runs"> | null>>(Promise.resolve(null));
  const said = useRef<{ said: string; final: boolean }[]>([]), who = useRef("");
  /** What was really said for each key of this fight. */
  const raws = useRef(new Map<string, string>());

  return useMemo(() => {
    const begin = (boss: BossId, nickname: string) => {
      remember();
      said.current = [];
      raws.current.clear();
      who.current = nickname;
      run.current = convex.mutation(api.runs.start, { me, nickname, boss, outfit: shownOutfit() }).catch(() => null);
    };

    /** Favorites from earlier visits, if this player has been here before. */
    const study = async () => {
      const runId = await run.current;
      return runId ? convex.action(api.tapes.study, { runId, me }).catch(() => null) : null;
    };

    const forge = (shout: string, key: string, raw: string): Promise<ForgeAnswer | NoAnswer> => {
      raws.current.set(key, raw);
      return make(shout, key, raw);
    };

    /** The game has accepted a word, and knows whether it was the last one. */
    const used = ({ key, final }: { key: string; final: boolean }) => {
      said.current.push({ said: raws.current.get(key) ?? key, final });
      // It knocks the boss out, and nobody has to stay for the applause.
      if (final) tell();
    };

    /** What the game knows never waits for the network. Everything else somebody has invented, or the AI does now. */
    const make = async (shout: string, key: string, raw: string): Promise<ForgeAnswer | NoAnswer> => {
      const known = moveRecipe(shout) ?? boostRecipe(shout) ?? STARTER_BY_KEY.get(key);
      if (known) return { recipe: asAttack(known), inventor: "", worldFirst: false, source: "starter" };
      const began = performance.now(), reply = await patient(invent(raw, who.current), FORGE_PATIENCE, null);
      timeShout("boss", began, !reply ? "too late" : typeof reply === "string" ? reply : reply.source);
      if (typeof reply === "string") return reply;
      if (reply) return reply;
      noteFailure("forge", "No weapon in time", { patienceMs: FORGE_PATIENCE });
      if (senseOf(raw) !== "valid" && !hinted(raw)) return "nonsense";
      return { recipe: asAttack(wordWeapon(shout)), inventor: "", worldFirst: false, source: "word" };
    };

    /** The server keeps the log of the fight. It gets the words in one message instead of one by one. */
    const tell = (to?: "lost" | "won") => {
      const words = said.current.splice(0);
      void run.current.then((runId) => (runId ? convex.mutation(api.runs.report, { runId, me, words, to }) : null)).catch(() => null);
    };

    return { begin, study, forge, used, advance: tell };
  }, []);
}
