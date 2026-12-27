import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { Game } from "../engine/game";
import { DuelLine } from "../net/duelLine";
import { noteFailure } from "../net/watchdog";

/** How long a stranger may take to appear before the practice bot steps in. */
export const PATIENCE = 9;
export type Lobby = { kind: "find" | "host" | "join" | "again"; code: string; error: string };

/** Finds an opponent, hands the match to the engine, and keeps the two connected until somebody leaves. */
export function useDuel(game: Game | null, nickname: string) {
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [interviewId, setInterviewId] = useState<Id<"interviews"> | null>(null);
  const [duelId, setDuelId] = useState<Id<"duels"> | null>(null);
  const line = useRef<DuelLine | null>(null);
  /** Goes up whenever somebody changes their mind, so a slow answer to an old question is thrown away. */
  const turn = useRef(0);

  const leave = useCallback(() => {
    turn.current++;
    line.current?.close();
    line.current = null;
    setLobby(null);
    setInterviewId(null);
    setDuelId(null);
  }, []);
  useEffect(() => leave, [leave]);

  const begin = useCallback(
    async (kind: Lobby["kind"], code = "") => {
      if (!game) return;
      const last = line.current, bot = last?.score?.bot ?? false;
      leave();
      if (game.duel) game.title();
      game.sound.unlock();
      setLobby({ kind, code, error: "" });
      const asked = turn.current;
      const made = await DuelLine.open(kind, nickname, code, last?.duelId ?? null).catch((error: unknown) => (noteFailure("duel", error), undefined));
      if (asked !== turn.current) return made?.close();
      if (!made) return setLobby({ kind, code, error: made === null ? "That match is over or already full." : "The arena does not answer. Check your connection." });
      line.current = made;
      setLobby({ kind, code: made.code, error: "" });
      if (kind === "again" && bot) made.invite();
      let going = false;
      made.onScore = (score) => {
        setInterviewId(score.interviewId as Id<"interviews"> | null);
        if (score.state === "waiting") return;
        if (game.duel && going) return game.duel.sync(score);
        if (going) return;
        // Closed before it began: the same person is looking for a fight in another tab, or the other one is gone again.
        if (score.state === "over") {
          line.current = null;
          made.close();
          return setLobby({ kind, code: "", error: score.players.length < 2 ? "You are looking for a fight in another tab." : "Your rival left before the bell." });
        }
        going = true;
        setDuelId(made.duelId);
        void game.face(made, score).then((duel) => {
          // Left while the rival was getting dressed.
          if (line.current !== made) return line.current ? undefined : game.title();
          setLobby(null);
          // News that arrived while the rival got dressed.
          if (made.score) duel.sync(made.score);
          duel.words(made.words);
          made.onWords = (words) => duel.words(words);
          made.onSample = (sample) => {
            duel.track.delay = made.direct ? 110 : 420;
            duel.track.push(sample, made.now());
          };
        });
      };
      if (made.score) made.onScore(made.score);
    },
    [game, nickname, leave],
  );

  return useMemo(
    () => ({
      lobby, interviewId, duelId, begin, leave,
      credit: (text: string, id: Id<"shouts">) => line.current?.credit(text, id),
      invite: () => line.current?.invite(),
      photo: async () => {
        const shot = await game?.headshot();
        if (shot) await line.current?.hang(shot).catch(() => {});
      },
    }),
    [lobby, interviewId, duelId, begin, leave, game],
  );
}
