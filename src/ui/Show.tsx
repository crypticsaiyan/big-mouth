import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { BOSS_ORDER, BOSSES } from "../../shared/bosses";
import type { HotWord } from "../../shared/hotWords";
import { jab } from "../../shared/outfit";
import { soreLoser } from "../../shared/speaker";
import type { GameHooks } from "../engine/game";
import type { Mode } from "../engine/state";
import { savedNickname } from "../net/backend";
import { shownOutfit } from "../net/closet";
import { useRun } from "../net/useRun";
import { markScene } from "../net/watchdog";
import { useMic } from "../voice/useMic";
import { Closet } from "./Closet";
import { CrowdBadge } from "./CrowdBadge";
import { Cut } from "./Cut";
import { Finale } from "./Finale";
import { Hud } from "./Hud";
import { Interview } from "./Interview";
import { Lobby } from "./Lobby";
import { MicCheck } from "./MicCheck";
import { Mouthpiece } from "./Mouthpiece";
import { Lost, Recap } from "./Recap";
import { ThumbPad } from "./ThumbPad";
import { Title } from "./Title";
import { useControls, useKeyNames } from "./useControls";
import { useCrowd } from "./useCrowd";
import { useDuel } from "./useDuel";
import { useGame } from "./useGame";
import { DuelCard } from "./Versus";

const NO_WORDS: HotWord[] = [];
/** The title comes back first, then its button can have the focus. */
const focusOn = (go: string) => setTimeout(() => document.querySelector<HTMLElement>(`[data-go="${go}"]`)?.focus());

/** The whole show: title, fight, recap, interview, next opponent. The engine owns the fight, this owns the order of events. */
export default function Show({ invited }: { /** The code in a link from a friend. */ invited?: string }) {
  const [nickname, setNickname] = useState(savedNickname);
  const [muted, setMuted] = useState(() => localStorage.getItem("muted") === "1");
  const [hints, setHints] = useState<string[]>([]);
  const [interviewId, setInterviewId] = useState<Id<"interviews"> | null | undefined>(undefined);
  const [curtain, setCurtain] = useState(false);
  const [dressing, setDressing] = useState(false);
  const [heard, setHeard] = useState(false);
  /** What starts once the player has chosen between the microphone and typing, and the button that led here. */
  const [gate, setGate] = useState<{ go(): void; from: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const touch = useMemo(() => window.matchMedia("(pointer: coarse)").matches, []);
  const run = useRun();
  // The still title that vite.config.ts puts on the page has done its work.
  useLayoutEffect(() => document.getElementById("shell")?.remove(), []);

  const hooks: GameHooks = {
    forge: (shout, key, final, raw) => run.forge(shout, key, final, raw),
    onUsed() {},
    onRepeat() {},
    onBossDown() {},
    onLost: () => run.advance("lost"),
  };
  const { canvas, game, hud, failed } = useGame(hooks);
  const { duel } = hud;
  const match = useDuel(game, nickname);
  // In a match only the winner has something left to say at the end.
  const fighting = hud.phase === "fight" || (hud.phase === "final" && duel?.won !== false);
  // It opens a moment before the bell, so the first word counts.
  const mic = useMic(game, fighting || hud.phase === "intro", (text) => game?.shout(text));
  const crowd = useCrowd(hud, nickname, match.duelId);
  useControls(game, fighting, ["intro", "fight", "final", "ko"].includes(hud.phase), input);
  const key = useKeyNames();

  const hot = useQuery(api.hotWords.today) ?? NO_WORDS;
  useEffect(() => {
    if (game) game.hot = hot.map((h) => h.word);
  }, [game, hot]);

  useEffect(() => localStorage.setItem("nick", nickname), [nickname]);
  useEffect(() => markScene(hud.phase, hud.bossId), [hud.phase, hud.bossId]);
  useEffect(() => {
    localStorage.setItem("muted", muted ? "1" : "0");
    game?.sound.setMuted(muted);
  }, [game, muted]);
  const mine = duel ? duel.spent.filter((w) => w.mine).length : hud.used.length;
  // The house shouts ideas when you go quiet.
  useEffect(() => {
    setHints([]);
    if (!game || !fighting || hud.busy) return;
    const t = setTimeout(() => setHints(game.hints(touch ? 2 : 3)), mine === 0 ? 2600 : duel ? 6000 : 3800);
    return () => clearTimeout(t);
  }, [game, fighting, hud.busy, mine, duel !== null, touch]);

  const duelNow = useCallback(
    (kind: "find" | "host" | "join" | "again", code?: string) => {
      setHeard(false);
      setCurtain(false);
      void match.begin(kind, code);
    },
    [match],
  );
  const { voice, choose } = mic;
  const first = useCallback(
    (from: string, go: () => void) => {
      if (voice) return go();
      setDressing(false);
      setGate({ go, from });
    },
    [voice],
  );
  // Came through a link from a friend: straight into the ring.
  const greeted = useRef(false);
  useEffect(() => {
    if (!game || !invited || greeted.current) return;
    greeted.current = true;
    first("player", () => {
      history.replaceState(null, "", "/");
      duelNow("join", invited);
    });
  }, [game, invited, duelNow, first]);

  const start = useCallback(
    (mode: Mode) => {
      if (!game) return;
      setCurtain(false);
      game.sound.unlock();
      run.begin(mode, nickname);
      game.remark = jab(shownOutfit());
      game.study(null);
      game.begin(mode);
      void run.study().then((tapes) => game.hud.get().mode === mode && game.study(tapes));
    },
    [game, run, nickname],
  );

  /** Written and spoken only for those who want to hear it. */
  const hearBoss = () => {
    setInterviewId(undefined);
    void run.interview(hud.bossId).then(setInterviewId);
    game?.startInterview();
  };
  const last = hud.mode === "trial" || hud.bossIndex >= BOSS_ORDER.length - 1;
  const afterInterview = () => {
    if (last) {
      if (hud.mode === "full") run.advance("won");
      setCurtain(true);
      return;
    }
    const next = hud.bossIndex + 1;
    run.advance(BOSS_ORDER[next]!);
    if (game) game.remark = null;
    game?.begin("full", next);
  };
  const toTitle = () => {
    match.leave();
    setCurtain(false);
    game?.title();
  };

  return (
    <div className={`show phase-${hud.phase} ${hud.slow ? "is-slow" : ""}`}>
      <canvas ref={canvas} />
      {hud.phase === "title" && dressing && game && <Closet game={game} onDone={() => setDressing(false)} />}
      {hud.phase === "title" && gate && game && (
        <MicCheck
          game={game}
          onBack={() => {
            setGate(null);
            focusOn(gate.from);
          }}
          onChoice={(v) => {
            choose(v);
            setGate(null);
            gate.go();
          }}
        />
      )}
      {hud.phase === "title" && match.lobby && <Lobby lobby={match.lobby} onBot={match.invite} onCancel={match.leave} />}
      {hud.phase === "title" && !dressing && !gate && !match.lobby && <Title hot={hot} nickname={nickname} ready={!!game} failed={failed} onNickname={setNickname} onStart={(mode) => first(mode === "full" ? "show" : "trial", () => start(mode))} onDuel={(kind) => first(kind === "host" ? "friend" : "player", () => duelNow(kind))} onCloset={() => setDressing(true)} onMic={() => setGate({ go: () => focusOn("ears"), from: "ears" })} />}
      <Hud hud={hud} nickname={nickname} voice={mic.state === "on"} />
      <Cut cut={hud.cut} face={hud.face} />
      {fighting && !touch && (
        <div className="keys-corner">
          {hud.locked && <span className="keys-new">Aim: click the arena</span>}
          <span>Speak <kbd>Enter</kbd></span>
          <span>{hud.held?.grip === "wings" ? "Dive" : hud.held ? hud.held.grip === "melee" ? "Swing" : "Shoot" : "Punch"} {hud.locked ? <kbd>{key("KeyR")}</kbd> : <kbd>Click</kbd>}</span>
          <span>Run {["KeyW", "KeyA", "KeyS", "KeyD"].map((k) => <kbd key={k}>{key(k)}</kbd>)}</span>
          <span>Roll <kbd>Shift</kbd></span>
          <span>Parry <kbd>{key("KeyF")}</kbd></span>
          <span>{hud.boosts.some((b) => b.kind === "fly") ? "Climb" : "Jump"} <kbd>Space</kbd></span>
          <span>{hud.locked ? "Free camera" : "Face rival"} <kbd>{key("KeyQ")}</kbd></span>
        </div>
      )}
      {duel && fighting && !touch && hud.locked && !hud.held && <div className="held held-hint">Click the arena to aim and strike</div>}
      {fighting && touch && game && <ThumbPad game={game} />}
      {fighting && game && (
        <Mouthpiece
          hud={hud} input={input} hints={hints} hot={hot} touch={touch} mic={mic} shouts={crowd.shouts}
          onCatch={(s) => {
            (duel ? match : run).credit(s.text, s.id);
            game.shout(s.text);
          }}
          onThinking={(on) => (game.thinking = on)}
          onShout={(t) => game.shout(t)}
        />
      )}
      {hud.phase === "recap" && game && duel && (
        <DuelCard duel={duel} done={heard} onInterview={() => game.startInterview()} onNext={() => duelNow("find")} onRematch={() => duelNow("again")} onTitle={toTitle} />
      )}
      {hud.phase === "recap" && game && !duel && !curtain && <Recap hud={hud} nextLabel={last ? "Finish" : "Next boss"} onNext={afterInterview} onInterview={hearBoss} />}
      {hud.phase === "interview" && game && duel && (
        <Interview
          game={game} speaker={soreLoser(duel.won ? duel.rival.name : nickname, shownOutfit())} id={match.interviewId} nextLabel="Done"
          exhibits={duel.spent.filter((w) => w.mine === duel.won).map((w) => ({ name: w.name, damage: w.hurt, verdict: "", final: w.final }))}
          onReady={() => void match.photo()}
          onNext={() => {
            setHeard(true);
            game.podium();
          }}
        />
      )}
      {hud.phase === "interview" && game && !duel && !curtain && (
        <Interview
          key={hud.bossId} game={game} speaker={BOSSES[hud.bossId]} id={interviewId}
          exhibits={hud.used.filter((u) => u.bossId === hud.bossId && u.damage > 0).map((u) => ({ name: u.name, damage: u.damage, verdict: "", final: u.final }))}
          nextLabel={last ? "Finish" : "Next boss"} onNext={afterInterview} />
      )}
      {curtain && <Finale hud={hud} onAgain={() => start(hud.mode)} onFull={() => start("full")} onTitle={toTitle} />}
      {hud.phase === "lost" && game && (
        <Lost
          onUp={() => {
            run.advance("up");
            game.secondWind();
          }}
          onQuit={toTitle}
        />
      )}
      <div className="corner">
        <CrowdBadge code={crowd.code} people={crowd.people} invite={crowd.invite} />
        {/* A click leaves no focus behind, or Enter and Space would press it again instead of speaking and jumping. */}
        <button className="chip" onPointerDown={(e) => e.preventDefault()} onClick={() => setMuted((m) => !m)} aria-pressed={muted}>{muted ? "Sound off" : "Sound on"}</button>
      </div>
    </div>
  );
}
