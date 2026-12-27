import { useMemo, useRef } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { STARTER_BY_KEY } from "../../shared/armoryStarter";
import type { BossId } from "../../shared/bosses";
import { hinted, senseOf } from "../../shared/sense";
import { asAttack } from "../../shared/temper";
import { wordWeapon } from "../../shared/wordWeapon";
import type { ForgeAnswer, NoAnswer } from "../engine/game";
import type { Mode } from "../engine/state";
import { shownOutfit } from "./closet";
import { convex, me, patient } from "./backend";
import { noteFailure, timeShout } from "./watchdog";

/** After this long the word itself becomes the weapon, if it sounds like one. A late recipe still reaches the armory for next time. */
const FORGE_PATIENCE = 5000;

/** Only somebody who has fought here can be remembered. */
export const remembered = (): boolean => localStorage.getItem("fought") === "1";

/** One show as the server sees it. Every call is fire-and-continue: the fight never waits except for a new weapon. */
export function useRun() {
  const run = useRef<Promise<Id<"runs"> | null>>(Promise.resolve(null));
  /** Shouts still being written to the fight log. The interview waits for these, so it can quote them. */
  const writing = useRef(new Set<Promise<unknown>>());
  /** Set when the fighter catches a shout from the crowd, so the right person is credited. */
  const caught = useRef<{ text: string; id: Id<"shouts"> } | null>(null);

  return useMemo(() => {
    const track = <T,>(work: Promise<T>): Promise<T> => {
      const quiet = work.catch(() => null);
      writing.current.add(quiet);
      void quiet.finally(() => writing.current.delete(quiet));
      return work;
    };

    const begin = (mode: Mode, nickname: string) => {
      localStorage.setItem("fought", "1");
      run.current = convex.mutation(api.runs.start, { me, nickname, mode, outfit: shownOutfit() }).catch(() => null);
    };

    /** Favorites from earlier visits, if this player has been here before. */
    const study = async () => {
      const runId = await run.current;
      return runId ? convex.action(api.tapes.study, { runId, me }).catch(() => null) : null;
    };

    const forge = async (shout: string, key: string, final: boolean, raw: string): Promise<ForgeAnswer | NoAnswer> => {
      const shoutId = caught.current?.text === shout ? caught.current.id : undefined;
      caught.current = null;
      const answer = track(
        run.current.then((runId) => {
          if (!runId) throw new Error("offline");
          return convex.action(api.forge.say, { runId, me, shout: raw, final, ...(shoutId ? { shoutId } : {}) });
        }),
      );
      // Starter weapons are built into the game, so they never wait for the network.
      const starter = STARTER_BY_KEY.get(key);
      if (starter) return { recipe: asAttack(starter), inventor: "", worldFirst: false, source: "starter" };
      const began = performance.now(), reply = await patient(answer, FORGE_PATIENCE, null);
      timeShout("boss", began, !reply ? "too late" : reply.status === "ready" ? reply.source : reply.status);
      if (!reply) noteFailure("forge", "No weapon in time", { patienceMs: FORGE_PATIENCE });
      if (!reply && senseOf(raw) !== "valid" && !hinted(raw)) return "nonsense";
      if (!reply) return { recipe: asAttack(wordWeapon(shout)), inventor: "", worldFirst: false, source: "word" };
      if (reply.status !== "ready") return reply.status === "nonsense" ? "nonsense" : "refused";
      return { recipe: reply.recipe, inventor: reply.inventor, worldFirst: reply.worldFirst, source: reply.source };
    };

    const advance = (to: BossId | "lost" | "won" | "up") =>
      void track(run.current.then((runId) => (runId ? convex.mutation(api.runs.advance, { runId, me, to }) : null))).catch(() => null);

    const interview = async (bossId: BossId): Promise<Id<"interviews"> | null> => {
      await patient(Promise.all(writing.current), 7000, null);
      const runId = await run.current;
      return runId ? convex.mutation(api.interviews.request, { runId, me, bossId }).catch((error: unknown) => (noteFailure("interview", error), null)) : null;
    };

    const credit = (text: string, id: Id<"shouts">) => {
      caught.current = { text, id };
      void convex.mutation(api.crowd.grab, { me, shoutId: id }).catch(() => null);
    };

    return { begin, study, forge, advance, interview, credit };
  }, []);
}
