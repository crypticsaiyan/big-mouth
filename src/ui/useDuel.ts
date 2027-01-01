import { ConvexError } from "convex/values";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { Game } from "../engine/game";
import { levelsFor } from "../../shared/level";
import { savedLevel } from "../engine/duel/level";
import { DuelLine, type Way } from "../net/duelLine";
import { remember } from "../net/useRun";
import { noteFailure } from "../net/watchdog";

/** Seconds that a stranger may take to appear before a bot steps in. Nobody knows how good it is. */
export const PATIENCE = 9;
export type Lobby = { kind: Way; code: string; error: string; previous?: Id<"duels">; /** Rumble: who is in, and when bots take the empty places, as Date.now() counts. */ crew?: string[]; startsAt?: number | null };

/** A second tab must not take over the controls or cancel the first tab's match. */
function claim(): Promise<(() => void) | null> {
  if (!navigator.locks) return Promise.resolve(() => {});
  return new Promise((resolve, reject) => {
    void navigator.locks.request("big-mouth-duel", { ifAvailable: true }, (lock) => {
      if (!lock) return resolve(null);
      return new Promise<void>((release) => resolve(release));
    }).catch(reject);
  });
}

/** Finds an opponent, hands the match to the engine, and keeps the two connected until somebody leaves. */
export function useDuel(game: Game | null, nickname: string) {
  const [lobby, setLobby] = useState<Lobby | null>(null);
  /** The bot of this match only stepped in for a player. It does not ask for a rematch. */
  const [stand, setStand] = useState(false);
  const [duelId, setDuelId] = useState<Id<"duels"> | null>(null);
  const line = useRef<DuelLine | null>(null);
  const release = useRef<(() => void) | null>(null);
  /** Goes up whenever somebody changes their mind, so a slow answer to an old question is thrown away. */
  const turn = useRef(0);

  const disconnect = useCallback((forfeit: boolean) => {
    turn.current++;
    line.current?.close(forfeit);
    line.current = null;
    release.current?.();
    release.current = null;
    setDuelId(null);
  }, []);
  const leave = useCallback(() => {
    line.current?.decline(history.state?.duel?.previous);
    disconnect(true);
    if (history.state?.duel || location.pathname.startsWith("/duel/")) history.replaceState(null, "", "/");
    setLobby(null);
  }, [disconnect]);
  useEffect(() => leave, [leave]);

  /** The match is lost, but the result card still comes. A rumble goes on without whoever leaves it. */
  const resign = useCallback(async () => {
    const giving = line.current;
    if (giving?.score?.rumble) {
      leave();
      return game?.title();
    }
    if (!giving || (await giving.resign()) || line.current !== giving) return;
    // No answer. Then at least let them out.
    leave();
    game?.title();
  }, [game, leave]);

  // A closed tab ends the match soon. A page in the back/forward cache can keep its lock: take the seat afresh on Back.
  useEffect(() => {
    const hide = (event: PageTransitionEvent) => {
      const { score, duelId } = line.current ?? {};
      if (duelId) DuelLine.away(duelId, score?.state === "live" || score?.state === "final");
      if (!event.persisted || !release.current) return;
      disconnect(false);
      window.addEventListener("pageshow", () => location.reload(), { once: true });
    };
    // A slip of the finger should not lose a match against a person. The browser words the question.
    const ask = (event: BeforeUnloadEvent) => {
      const score = line.current?.score;
      if (score?.state === "live" && !score.bot && (!score.rumble || score.players.some((p, i) => i !== score.seat && p.level === null && !p.gone))) event.preventDefault();
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("beforeunload", ask);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("beforeunload", ask);
    };
  }, [disconnect]);

  const begin = useCallback(
    async (kind: Lobby["kind"], code = "", resume?: Id<"duels">) => {
      if (!game) return;
      const last = line.current, bot = last?.score?.bot ?? false, dummy = last?.score?.training ?? false;
      const previous = kind === "again" && !bot ? last?.duelId ?? history.state?.duel?.previous : undefined;
      if (kind === "find") last?.decline();
      // Moving straight from one lobby to another keeps the same lock.
      const held = release.current;
      release.current = null;
      if (!resume) disconnect(true);
      if (game.duel) game.title();
      game.sound.unlock();
      setLobby({ kind, code, error: "" });
      const asked = turn.current;
      const free = held ?? (await claim().catch(() => null));
      if (asked !== turn.current) return free?.();
      if (!free) return setLobby({ kind, code, error: "You already have a match in another tab." });
      release.current = free;
      // Have the fight ready before taking a seat. The server clock starts as soon as both players join.
      const match = await import("../engine/duel/duel").catch((error: unknown) => {
        noteFailure("duel", error);
        return null;
      });
      if (asked !== turn.current) return;
      if (!match) {
        leave();
        return setLobby({ kind, code, error: "The fight did not load. Check your connection." });
      }
      let refusal = "";
      const made = await (resume ? DuelLine.resume(resume, nickname) : DuelLine.open(kind, nickname, code, last?.duelId ?? null)).catch((error: unknown) => {
        // The server says why in words made for players. Everything else is a failure.
        if (error instanceof ConvexError && typeof error.data === "string") refusal = error.data;
        else noteFailure("duel", error);
        return undefined;
      });
      if (asked !== turn.current) {
        // A late reply must not forfeit a seat another tab has already reclaimed.
        if (!made || resume) return made?.close(false);
        if (kind !== "join" && kind !== "again") return made.close();
        const cleanup = await claim().catch(() => null);
        made.close(!!cleanup);
        return cleanup?.();
      }
      if (!made) {
        leave();
        return setLobby({ kind, code, error: made === null ? "That match is over or already full." : refusal || "The arena does not answer. Check your connection." });
      }
      remember();
      made.onMoved = () => history.replaceState({ duel: { kind, id: made.duelId, previous } }, "", "/");
      made.onMoved();
      line.current = made;
      setLobby({ kind, code: made.code, error: "", previous });
      // The server only listens while the other seat is empty, so asking again after a reload changes nothing.
      if (kind === "bot" || kind === "train" || (kind === "again" && bot)) void made.invite(savedLevel(), kind === "train" || dummy);
      let going = false, patience: ReturnType<typeof setTimeout> | undefined;
      if (kind === "find") patience = setTimeout(() => line.current === made && !going && void made.invite(levelsFor(1)[0]!), PATIENCE * 1000);
      made.onLost = () => {
        if (going || line.current !== made) return;
        leave();
        setLobby({ kind, code: "", error: "The connection was away for too long, so your place is gone." });
      };
      made.onScore = (score) => {
        if (score.state === "waiting") {
          if (kind === "join") setLobby({ kind: "host", code: made.code, error: "" });
          if (score.rumble) setLobby({ kind, code: made.code, error: "", crew: score.players.map((p) => p.nickname), startsAt: score.fillAt === null ? null : Date.now() + score.fillAt - made.now() });
          return;
        }
        clearTimeout(patience);
        if (score.state === "over") {
          free();
          release.current = null;
        }
        if (game.duel && going) return game.duel.sync(score);
        if (going) return;
        // Closed before it began: the same person is looking for a fight in another tab, or the other one is gone again.
        if (score.state === "over" && (!resume || score.winner === null)) {
          leave();
          return setLobby({ kind, code: "", error: score.players.length < 2 ? "You are looking for a fight in another tab." : score.rumble ? "That rumble is over." : "Your rival left before the bell." });
        }
        going = true;
        setStand(kind === "find" && score.bot);
        if (document.hidden && score.state === "live" && !score.bot) {
          const old = document.title;
          document.title = score.rumble ? "The rumble begins!" : "Your rival is here!";
          document.addEventListener("visibilitychange", () => (document.title = old), { once: true });
          game.sound.bell();
        }
        setDuelId(made.duelId);
        void game.face(match.Duel, made, score, () => line.current === made).then((duel) => {
          if (!duel) return;
          // Left while the rival was getting dressed.
          if (line.current !== made) return line.current ? undefined : game.title();
          setLobby(null);
          // News that arrived while the rival got dressed.
          if (made.score) duel.sync(made.score);
          // The score names the final word. Replaying it would knock the result card away.
          made.onWords = (words) => duel.words(score.state === "over" ? words.filter((w) => !w.final) : words);
          made.onWords(made.words);
          if (score.state === "over") duel.podium();
          made.onSample = (...news) => duel.heard(...news);
        });
      };
      if (made.score) made.onScore(made.score);
    },
    [game, nickname, disconnect, leave],
  );

  useEffect(() => {
    const saved = history.state?.duel;
    if (saved) DuelLine.back(saved.id);
  }, []);
  // History belongs to this page, so reload and Back return to the same seat.
  useEffect(() => {
    const saved = history.state?.duel;
    if (game && saved && !turn.current && !line.current) void begin(saved.kind, "", saved.id);
  }, [begin, game]);

  return useMemo(
    () => ({
      lobby, duelId, stand, begin, leave, resign,
    }),
    [lobby, duelId, stand, begin, leave, resign],
  );
}
