import { useCallback, useEffect, useRef, useState } from "react";
import { LISTEN } from "../engine/duel/bot";
import type { Game } from "../engine/game";
import { mayListen, savedVoice, saveVoice, type Voice } from "./choice";
import { besideSpeaker } from "./devices";
import { LOUD, Mic, type MicState } from "./mic";

/** Stay quiet this long after the last loud moment, so the gap between two words does not count as the end. */
const BREATH = 600;

/** The microphone as React state. Listens only while a match is `on`, and comes back by itself in the next one. */
export function useMic(game: Game | null, on: boolean, onShout: (text: string, heardMs: number) => void) {
  const [state, setState] = useState<MicState>("off");
  const [why, setWhy] = useState("");
  const [partial, setPartial] = useState("");
  /** What the player chose. Null means nobody has asked yet. */
  const [voice, setVoice] = useState(savedVoice);

  const latest = useRef({ game, onShout });
  latest.current = { game, onShout };
  const mic = useRef<Mic | null>(null);
  const spoke = useRef(0);

  mic.current ??= new Mic({
    onState(s, reason = "") {
      setState(s);
      // Stopping after a failure must not erase the explanation.
      if (s === "unavailable") setWhy(reason);
    },
    onPartial(text) {
      setPartial(text);
      if (latest.current.game) latest.current.game.thinking = text.length > 0;
    },
    onShout: (text, ms) => latest.current.onShout(text, ms),
    onLevel(level) {
      const { game } = latest.current, now = performance.now();
      if (!game) return;
      game.loudness = level;
      if (level > LOUD * 3) spoke.current = now;
      game.sound.hush(now - spoke.current < BREATH);
    },
  });

  const choose = useCallback((v: Voice | null) => {
    saveVoice(v);
    setVoice(v);
    setWhy("");
  }, []);
  // The page was loaded again and the browser forgot its permission: ask once more, with a button.
  useEffect(() => {
    if (savedVoice() === "mic") void mayListen().then((ok) => ok || choose(null));
  }, [choose]);
  useEffect(() => {
    if (!on) setWhy("");
  }, [on]);

  const listening = voice === "mic" && !why && on;
  useEffect(() => {
    if (!listening || !game) return;
    const m = mic.current!;
    void m.start([...LISTEN]);
    game.sound.duck(true, besideSpeaker());
    return () => {
      m.stop();
      game.sound.duck(false);
    };
  }, [listening, game]);

  const toggle = useCallback(() => choose(voice === "mic" && !why ? "type" : "mic"), [choose, voice, why]);
  return { state: why ? "unavailable" as const : state, why, partial, toggle, voice, choose };
}
