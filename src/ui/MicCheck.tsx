import { useEffect, useRef, useState } from "react";
import { LISTEN } from "../engine/duel/bot";
import type { Game } from "../engine/game";
import type { Voice } from "../voice/choice";
import { besideSpeaker, ears, savedEar, saveEar, type Ear } from "../voice/devices";
import { Mic, type MicState } from "../voice/mic";

interface Props {
  game: Game;
  onChoice(voice: Voice): void;
  onBack(): void;
}

const BRICKS = 14;
/** Seconds the service listens without understanding a word, how often it may try, and how long the result stays. */
const PATIENCE = 8, TRIES = 2, SHOWN = 1.7;

/** One question before the first match: speak or type? Whoever speaks can hear and see here that it works. */
export function MicCheck({ game, onChoice, onBack }: Props) {
  const [state, setState] = useState<MicState>("off");
  const [why, setWhy] = useState("");
  const [partial, setPartial] = useState("");
  const [word, setWord] = useState("");
  const [tries, setTries] = useState(0);
  const [found, setFound] = useState<Ear[]>([]);
  const [ear, setEar] = useState(savedEar);
  const main = useRef<HTMLButtonElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const level = useRef(0);
  const latest = useRef({ partial, onChoice, onBack });
  latest.current = { partial, onChoice, onBack };
  const made = useRef<Mic | null>(null);

  const understood = (text: string) => {
    made.current!.stop();
    setWord(text.replace(/[.,!?]+$/, "").slice(0, 28));
    game.arena.crowd.cheer(1);
    game.sound.cheer(0.8);
  };
  made.current ??= new Mic({
    onState(s, reason = "") {
      setState(s);
      setWhy(reason);
    },
    onPartial: setPartial,
    onShout: understood,
    onLevel(now) {
      // The fighter beside the card opens its mouth with the player's.
      game.loudness = now;
      level.current = now && Math.max(now, level.current * 0.8);
      meter.current?.style.setProperty("--lit", String(Math.ceil(level.current * BRICKS)));
    },
  });
  const mic = made.current;

  const stage = word ? "heard" : state === "unavailable" ? "failed" : state === "off" ? "ask" : state === "starting" ? "wait" : "test";
  const listen = () => {
    game.sound.unlock();
    setTries(0);
    setWord("");
    void mic.start([...LISTEN], true);
  };

  useEffect(() => () => mic.stop(), [mic]);
  useEffect(() => {
    game.sound.duck(true, besideSpeaker());
    return () => game.sound.duck(false);
  }, [game]);
  useEffect(() => {
    if (!(document.activeElement instanceof HTMLSelectElement)) main.current?.focus();
  }, [stage]);
  // The names are known once a microphone is open, and change when somebody plugs one in.
  const open = state === "ready" || state === "on";
  useEffect(() => {
    if (!open) return;
    const look = () => void ears().then(setFound);
    look();
    navigator.mediaDevices.addEventListener("devicechange", look);
    return () => navigator.mediaDevices.removeEventListener("devicechange", look);
  }, [open]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      latest.current.onBack();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  // The service counts seconds, so a line without words is closed again.
  useEffect(() => {
    if (state !== "on") return;
    const t = setTimeout(() => {
      if (latest.current.partial) return understood(latest.current.partial);
      mic.hangUp(tries + 1 >= TRIES);
      setTries(tries + 1);
    }, PATIENCE * 1000);
    return () => clearTimeout(t);
    // Counts from the moment the line opens.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  useEffect(() => {
    if (!word) return;
    const t = setTimeout(() => latest.current.onChoice("mic"), SHOWN * 1000);
    return () => clearTimeout(t);
  }, [word]);

  const type = (label: string, first = false) => (
    <button key="type" ref={first ? main : undefined} type="button" className={`btn ${first ? "btn-main" : "btn-small"}`} data-go="type" onClick={() => onChoice("type")}>{label}</button>
  );
  return (
    <section className="card lobby mic-check" role="dialog" aria-modal="true" aria-labelledby="mic-title" aria-describedby="mic-text">
      <h2 id="mic-title">{stage === "failed" ? "The microphone is off" : stage === "ask" || stage === "wait" ? "Your mouth is your weapon" : stage === "heard" ? "Loud and clear" : "Say it out loud"}</h2>
      {(stage === "test" || stage === "heard") && (
        <>
          <p className={`mic-word ${word ? "is-heard" : ""}`} aria-hidden="true">{word || partial || "Fireball"}</p>
          <div className="mic-meter" ref={meter} aria-hidden="true">
            {Array.from({ length: BRICKS }, (_, i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}
          </div>
        </>
      )}
      <p className="card-sub" id="mic-text" role="status">
        {stage === "ask" ? "Say an attack and it happens. Shout it, whisper it, or type it."
          : stage === "wait" ? "Your browser asks for the microphone. Choose Allow."
          : stage === "failed" ? why
          : stage === "heard" ? <>We heard <b>{word}</b>. Get ready!</>
          : tries >= TRIES ? "The bricks move, but we got no word. Try again in the match, or type."
          : tries ? "We did not get that. Say FIREBALL again, a bit louder."
          : "Say FIREBALL. The bricks light up when we hear you."}
      </p>
      {stage !== "ask" && found.length > 1 && (
        <div className="mic-pick">
          <label>
            Microphone
            <select
              value={found.some((e) => e.id === ear) ? ear : ""}
              onChange={(e) => {
                saveEar(e.target.value);
                setEar(e.target.value);
                listen();
              }}
            >
              <option value="">Chosen by your computer</option>
              {found.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
          <p>Game sounds muffled? Bluetooth headsets do that while their microphone is on. Pick another one here.</p>
        </div>
      )}
      <div className="row">
        {stage === "failed" ? (
          <>
            {type("I will type", true)}
            <button type="button" className="btn btn-small" onClick={listen}>Try again</button>
          </>
        ) : (
          <>
            {stage === "ask" || stage === "wait" ? (
              <button key="on" ref={main} type="button" className="btn btn-main" data-go="mic" onClick={() => stage === "ask" && listen()} aria-disabled={stage === "wait"}>Turn on the microphone</button>
            ) : (
              <button key="ready" ref={main} type="button" className="btn btn-main" data-go="ready" onClick={() => onChoice("mic")}>Ready</button>
            )}
            {stage !== "heard" && type("I will type")}
          </>
        )}
      </div>
      <p className="card-links"><button type="button" onClick={onBack}>Back</button></p>
    </section>
  );
}
