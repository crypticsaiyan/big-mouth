import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { BOSS_ORDER, type BossId } from "../../shared/bosses";
import type { HotWord } from "../../shared/hotWords";
import { jab } from "../../shared/outfit";
import type { GameHooks } from "../engine/game";
import { savedNickname } from "../net/backend";
import { shownOutfit } from "../net/closet";
import { useRun } from "../net/useRun";
import { markScene, noteFailure } from "../net/watchdog";
import { useMic } from "../voice/useMic";
import type { Way } from "../net/duelLine";
import { Actions } from "./Actions";
import { Book } from "./Book";
import { Bosses } from "./Bosses";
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
import { RumbleCard, Watch } from "./Rumble";
import { ThumbPad } from "./ThumbPad";
import { Title } from "./Title";
import { HowTo } from "./HowTo";
import { useControls, useKeyNames } from "./useControls";
import { useDuel } from "./useDuel";
import { useHud } from "./useHud";
import { useGame } from "./useGame";
import { useAwake, useFullScreen, useKeyboardRoom } from "./usePhone";
import { DuelCard } from "./Versus";

const SHOW = ["phase", "bossId", "hp", "bossHp", "bossHpMax", "duel", "busy", "used", "slow", "cut", "face", "held", "near", "boosts", "locked"] as const;
const NO_WORDS: HotWord[] = [];
/** The title comes back first, then its button can have the focus. */
const focusOn = (go: string) => setTimeout(() => document.querySelector<HTMLElement>(`[data-go="${go}"]`)?.focus());

/** The whole show: title, fight, recap. The engine owns the fight, this owns the order of events. */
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
  /** The player chooses a boss, and which one is on its way. */
  const [picking, setPicking] = useState(false);
  const [coming, setComing] = useState<BossId | null>(null);
  const [missing, setMissing] = useState(false);
  /** Counts what the player started, so a boss that arrives late does not break into something else. */
  const turn = useRef(0);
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
  const watching = hud.phase === "watch";
  const playing = watching || ["intro", "fight", "final", "ko"].includes(hud.phase);
  // A spectator needs the mouse to leave or start another rumble.
  useControls(game, fighting, playing && !watching, input);
  useAwake(touch && playing);
  const key = useKeyNames();
  const closeBook = useCallback(() => (setReading(false), void focusOn("book")), []);
  const closePractice = useCallback(() => (setPractising(false), void focusOn("practice")), []);
  const closeBosses = useCallback(() => {
    turn.current++;
    setComing(null);
    setPicking(false);
    focusOn("boss");
  }, []);
  /** They walk in while the player still chooses. */
  const pickBoss = useCallback(() => {
    setMissing(false);
    setPicking(true);
    for (const id of BOSS_ORDER) game?.bring(id).catch(() => null);
  }, [game]);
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
      turn.current++;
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
    async (boss: BossId) => {
      if (!game) return;
      const mine = ++turn.current;
      // Both need the click itself, so they come before the wait.
      fill();
      game.sound.unlock();
      setMissing(false);
      setComing(boss);
      try {
        await game.bring(boss);
      } catch (error) {
        noteFailure("graphics", error, { boss });
        if (mine === turn.current) {
          setComing(null);
          setMissing(true);
        }
        return;
      }
      if (mine !== turn.current) return;
      setComing(null);
      setPicking(false);
      setCurtain(false);
      run.begin(boss, nickname);
      game.remark = jab(shownOutfit());
      game.study(null);
      game.begin(boss);
      void run.study().then((tapes) => mine === turn.current && game.study(tapes));
    },
    [game, run, nickname, fill],
  );

  const toTitle = () => {
    turn.current++;
    match.leave();
    setWish(null);
    setReading(false);
    setCurtain(false);
    game?.title();
  };
  const toBosses = () => {
    toTitle();
    pickBoss();
  };

  /** Against a person leaving means losing, until the last word is all that is left. */
  const resigns = !!duel && (!!duel.rumble || !duel.bot) && !watching && hud.phase !== "final";

  return (
    <div
      className={`show phase-${hud.phase} ${hud.slow ? "is-slow" : ""} ${duel?.rumble ? "is-rumble" : ""}`}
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
      {hud.phase === "title" && match.lobby && <Lobby lobby={match.lobby} onNext={() => duelNow(match.lobby?.kind === "rumble" ? "rumble" : "find")} onCancel={match.leave} />}
      {asking && (hud.phase === "title" || hud.phase === "recap") && !match.lobby && <Requests onBack={() => (setAsking(false), focusOn("ask"))} />}
      {hud.phase === "title" && learning && !match.lobby && <HowTo touch={touch} keyName={key} onBack={closeHowTo} />}
      {hud.phase === "title" && !dressing && !gate && !asking && !learning && !practising && !picking && !reading && !tuning && !match.lobby && <Title hot={hot} nickname={nickname} ready={!!game} failed={failed} onNickname={setNickname} onBoss={pickBoss} onDuel={(kind) => first(kind === "host" ? "friend" : kind === "rumble" ? "rumble" : "player", () => duelNow(kind))} onCloset={() => setDressing(true)} onAsk={() => setAsking(true)} onHowTo={() => setLearning(true)} onPractice={() => setPractising(true)} onBook={() => setReading(true)} />}
      {hud.phase === "title" && picking && !gate && !match.lobby && <Bosses coming={coming} failed={missing} onPick={(id) => first("boss", () => void start(id))} onBack={closeBosses} />}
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
      {watching && duel?.rumble && <Watch rumble={duel.rumble} onNext={() => duelNow("rumble")} onTitle={toTitle} />}
      {hud.phase === "recap" && game && duel && !asking && (duel.rumble ? (
        <RumbleCard rumble={duel.rumble} spent={duel.spent} onNext={() => duelNow("rumble")} onTitle={toTitle} onAsk={() => setAsking(true)} />
      ) : (
        <DuelCard duel={duel} again={!match.stand} onNext={() => duelNow("find")} onRematch={() => duelNow("again")} onTitle={toTitle} onAsk={() => setAsking(true)} />
      ))}
      {hud.phase === "recap" && game && !duel && !curtain && <Recap hud={hud} onNext={() => (run.advance("won"), setCurtain(true))} />}
      {curtain && <Finale hud={hud} onAgain={() => void start(hud.bossId)} onOther={toBosses} onTitle={toTitle} />}
      {hud.phase === "lost" && game && (
        <Lost hud={hud} onAgain={() => void start(hud.bossId)} onOther={toBosses} onQuit={toTitle} />
      )}
      {playing && hud.phase !== "ko" && (
        <FightMenu
          touch={touch} {...choices} keyName={key}
          onBook={training ? () => setReading(true) : null}
          person={resigns}
          free={watching || (!!duel?.bot && !duel.rumble)}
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
