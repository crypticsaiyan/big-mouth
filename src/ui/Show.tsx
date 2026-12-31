import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { BOSS_ORDER } from "../../shared/bosses";
import type { HotWord } from "../../shared/hotWords";
import { jab } from "../../shared/outfit";
import type { GameHooks } from "../engine/game";
import type { Mode } from "../engine/state";
import { savedNickname } from "../net/backend";
import { shownOutfit } from "../net/closet";
import { useRun } from "../net/useRun";
import { markScene } from "../net/watchdog";
import { useMic } from "../voice/useMic";
import type { Way } from "../net/duelLine";
import { Actions } from "./Actions";
import { Book } from "./Book";
import { Closet } from "./Closet";
import { Cut } from "./Cut";
import { FightMenu } from "./FightMenu";
import { Icon } from "./Icon";
import { savedPicture, savePicture } from "../engine/gfx/pace";
import { Finale } from "./Finale";
import { Hud } from "./Hud";
import { Lobby } from "./Lobby";
import { MicCheck } from "./MicCheck";
import { Mouthpiece } from "./Mouthpiece";
import { quiet, Settings, type Choices } from "./Options";
import { Practice } from "./Practice";
import { Lost, Recap } from "./Recap";
import { Requests } from "./Requests";
import { ThumbPad } from "./ThumbPad";
import { Title } from "./Title";
import { HowTo } from "./HowTo";
import { useControls, useKeyNames } from "./useControls";
import { useDuel } from "./useDuel";
import { useHud } from "./useHud";
import { useGame } from "./useGame";
import { useAwake, useFullScreen, useKeyboardRoom } from "./usePhone";
import { DuelCard } from "./Versus";

const SHOW = ["phase", "mode", "bossIndex", "bossId", "hp", "bossHp", "bossHpMax", "duel", "busy", "used", "slow", "cut", "face", "held", "near", "boosts", "locked"] as const;
const NO_WORDS: HotWord[] = [];
/** The title comes back first, then its button can have the focus. */
const focusOn = (go: string) => setTimeout(() => document.querySelector<HTMLElement>(`[data-go="${go}"]`)?.focus());

/** The whole show: title, fight, recap, next opponent. The engine owns the fight, this owns the order of events. */
export default function Show({ invited }: { /** The code in a link from a friend. */ invited?: string }) {
  const [nickname, setNickname] = useState(savedNickname);
  const [muted, setMuted] = useState(() => localStorage.getItem("muted") === "1");
  const [picture, setPicture] = useState(savedPicture);
  const [hints, setHints] = useState<string[]>([]);
  const [curtain, setCurtain] = useState(false);
  const [dressing, setDressing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [learning, setLearning] = useState(false);
  const [tuning, setTuning] = useState(false);
  const [practising, setPractising] = useState(false);
  const [reading, setReading] = useState(false);
  /** A word from the attack book, said as soon as the training begins. */
  const [wish, setWish] = useState<string | null>(null);
  /** What starts once the player has chosen between the microphone and typing, and the button that led here. */
  const [gate, setGate] = useState<{ go(): void; from: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const touch = useMemo(() => window.matchMedia("(pointer: coarse)").matches, []);
  const screen = useFullScreen(touch);
  const fill = screen.enter;
  useKeyboardRoom(touch);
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
  const { canvas, game, store, failed } = useGame(hooks);
  const hud = useHud(store, SHOW);
  const { duel } = hud;
  const match = useDuel(game, nickname);
  // In a match only the winner has something left to say at the end.
  const fighting = hud.phase === "fight" || (hud.phase === "final" && duel?.won !== false);
  // It opens a moment before the bell, so the first word counts, and stays open while somebody lies on the floor.
  const mic = useMic(game, fighting || hud.phase === "intro" || (hud.phase === "ko" && duel?.won === null), (text) => game?.shout(text));
  const playing = ["intro", "fight", "final", "ko"].includes(hud.phase);
  useControls(game, fighting, playing, input);
  useAwake(touch && playing);
  const key = useKeyNames();
  const closeBook = useCallback(() => (setReading(false), void focusOn("book")), []);
  const closePractice = useCallback(() => (setPractising(false), void focusOn("practice")), []);
  const closeSettings = useCallback(() => (setTuning(false), void focusOn("settings")), []);
  const closeHowTo = useCallback(() => (setLearning(false), void focusOn("howto")), []);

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
  useEffect(() => {
    savePicture(picture);
    if (game) game.stage.picture = picture;
  }, [game, picture]);
  const choices: Choices = { muted, onMute: () => setMuted((m) => !m), picture, onPicture: setPicture, full: screen };
  const mine = duel ? duel.spent.filter((w) => w.mine).length : hud.used.length;
  // The house shouts ideas when you go quiet.
  useEffect(() => {
    setHints([]);
    if (!game || !fighting || hud.busy) return;
    const t = setTimeout(() => setHints(game.hints(touch ? 2 : 3)), mine === 0 ? 2600 : duel ? 6000 : 3800);
    return () => clearTimeout(t);
  }, [game, fighting, hud.busy, mine, duel !== null, touch]);

  const duelNow = useCallback(
    (kind: Way, code?: string) => {
      setCurtain(false);
      setPractising(false);
      fill();
      void match.begin(kind, code);
    },
    [match, fill],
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
    first("player", () => duelNow("join", invited));
  }, [game, invited, duelNow, first]);

  const training = duel?.training ?? false;
  useEffect(() => {
    if (!wish || !training || hud.phase !== "fight" || hud.busy) return;
    const t = setTimeout(() => (game?.shout(wish), setWish(null)), 350);
    return () => clearTimeout(t);
  }, [game, wish, training, hud.phase, hud.busy]);
  const tryOut = (word: string) => {
    setReading(false);
    setWish(word);
    if (!training) first("book", () => duelNow("train"));
  };

  const start = useCallback(
    (mode: Mode) => {
      if (!game) return;
      setCurtain(false);
      fill();
      game.sound.unlock();
      run.begin(mode, nickname);
      game.remark = jab(shownOutfit());
      game.study(null);
      game.begin(mode);
      void run.study().then((tapes) => game.hud.get().mode === mode && game.study(tapes));
    },
    [game, run, nickname, fill],
  );

  const last = hud.mode === "trial" || hud.bossIndex >= BOSS_ORDER.length - 1;
  const onward = () => {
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
    setWish(null);
    setReading(false);
    setCurtain(false);
    game?.title();
  };

  /** Against a person leaving means losing, until the last word is all that is left. */
  const resigns = !!duel && !duel.bot && hud.phase !== "final";

  return (
    <div
      className={`show phase-${hud.phase} ${hud.slow ? "is-slow" : ""}`}
      onClickCapture={(e) => {
        if (playing || !game || !(e.target as Element).closest("button")) return;
        game.sound.unlock();
        game.sound.click();
      }}
    >
      <canvas ref={canvas} />
      {hud.phase === "title" && dressing && game && <Closet game={game} onDone={() => setDressing(false)} />}
      {hud.phase === "title" && gate && game && (
        <MicCheck
          game={game}
          onBack={() => {
            if (invited) history.replaceState(null, "", "/");
            setGate(null);
            setWish(null);
            focusOn(gate.from);
          }}
          onChoice={(v) => {
            choose(v);
            setGate(null);
            gate.go();
          }}
        />
      )}
      {hud.phase === "title" && match.lobby && <Lobby lobby={match.lobby} onBot={match.invite} onNext={() => duelNow("find")} onCancel={match.leave} />}
      {asking && (hud.phase === "title" || hud.phase === "recap") && !match.lobby && <Requests onBack={() => (setAsking(false), focusOn("ask"))} />}
      {hud.phase === "title" && learning && !match.lobby && <HowTo touch={touch} keyName={key} onBack={closeHowTo} />}
      {hud.phase === "title" && !dressing && !gate && !asking && !learning && !practising && !reading && !tuning && !match.lobby && <Title hot={hot} nickname={nickname} ready={!!game} failed={failed} onNickname={setNickname} onStart={(mode) => first(mode === "full" ? "show" : "trial", () => start(mode))} onDuel={(kind) => first(kind === "host" ? "friend" : "player", () => duelNow(kind))} onCloset={() => setDressing(true)} onAsk={() => setAsking(true)} onHowTo={() => setLearning(true)} onPractice={() => setPractising(true)} onBook={() => setReading(true)} />}
      {hud.phase === "title" && tuning && !gate && !match.lobby && <Settings {...choices} onMic={() => (setTuning(false), setGate({ go: () => focusOn("settings"), from: "settings" }))} onBack={closeSettings} />}
      {hud.phase === "title" && practising && !gate && !reading && !match.lobby && <Practice onTrain={() => first("practice", () => duelNow("train"))} onBot={() => first("practice", () => duelNow("bot"))} onBook={() => setReading(true)} onBack={closePractice} />}
      {reading && !gate && !match.lobby && (hud.phase === "title" || training) && <Book onTry={tryOut} onBack={closeBook} />}
      <Hud store={store} nickname={nickname} voice={mic.state === "on"} touch={touch} />
      <Cut cut={hud.cut} face={hud.face} />
      {fighting && !touch && <Actions hud={hud} keyName={key} />}
      {fighting && touch && game && <ThumbPad game={game} hud={hud} />}
      {touch && hud.phase === "intro" && <p className="turn-phone">Turn your phone sideways to see more</p>}
      {fighting && game && (
        <Mouthpiece
          store={store} input={input} hints={hints} hot={hot} touch={touch} mic={mic}
          onThinking={(on) => (game.thinking = on)}
          onShout={(t) => game.shout(t)}
        />
      )}
      {hud.phase === "recap" && game && duel && !asking && (
        <DuelCard duel={duel} onNext={() => duelNow("find")} onRematch={() => duelNow("again")} onTitle={toTitle} onAsk={() => setAsking(true)} />
      )}
      {hud.phase === "recap" && game && !duel && !curtain && <Recap hud={hud} nextLabel={last ? "Finish" : "Next boss"} onNext={onward} />}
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
      {playing && hud.phase !== "ko" && (
        <FightMenu
          touch={touch} {...choices} keyName={key}
          onBook={training ? () => setReading(true) : null}
          person={resigns}
          free={duel?.bot ?? false}
          onLeave={resigns ? () => void match.resign() : toTitle}
        />
      )}
      {!playing && <div className="corner">
        <button className="tool" {...quiet} onClick={choices.onMute} aria-pressed={muted} aria-label={muted ? "Turn sound on" : "Turn sound off"} title="Sound"><Icon name={muted ? "mute" : "sound"} /></button>
        {screen.can && <button className="tool" {...quiet} onClick={screen.toggle} aria-pressed={screen.on} aria-label={screen.on ? "Exit full screen" : "Full screen"} title="Full screen"><Icon name={screen.on ? "small" : "full"} /></button>}
        {hud.phase === "title" && <button className="tool" data-go="settings" {...quiet} onClick={() => setTuning(true)} aria-label="Settings" title="Settings"><Icon name="gear" /></button>}
      </div>}
    </div>
  );
}
