import { useCallback, useEffect, useRef, useState } from "react";
import { LISTEN } from "../engine/duel/bot";
import type { Game } from "../engine/game";
import { mayListen, savedVoice, saveVoice, type Voice } from "./choice";
import { Mic, type MicState } from "./mic";

/** The microphone as React state. Listens only while a match is `on`, and comes back by itself in the next one. */
export function useMic(game: Game | null, on: boolean, onShout: (text: string, heardMs: number) => void) {
  const [state, setState] = useState<MicState>("off");
  const [why, setWhy] = useState("");
  const [partial, setPartial] = useState("");
  /** What the player chose. Null means nobody has asked yet. */
  const [voice, setVoice] = useState(savedVoice);
  /** It failed in this match. The next match tries again. */
  const [broken, setBroken] = useState(false);
  const latest = useRef({ game, onShout });
  latest.current = { game, onShout };
  const mic = useRef<Mic | null>(null);

  mic.current ??= new Mic({
    onState(s, reason = "") {
      setState(s);
      setWhy(reason);
      if (s === "unavailable") setBroken(true);
    },
    onPartial(text) {
      setPartial(text);
      if (latest.current.game) latest.current.game.thinking = text.length > 0;
    },
    onShout: (text, ms) => latest.current.onShout(text, ms),
    onLevel(level) {
      if (latest.current.game) latest.current.game.loudness = level;
    },
  });

  const choose = useCallback((v: Voice | null) => {
    saveVoice(v);
    setVoice(v);
    setBroken(false);
  }, []);
  // The page was loaded again and the browser forgot its permission: ask once more, with a button.
  useEffect(() => {
    if (savedVoice() === "mic") void mayListen().then((ok) => ok || choose(null));
  }, [choose]);
  useEffect(() => {
    if (!on) setBroken(false);
  }, [on]);

  const listening = voice === "mic" && !broken && on;
  useEffect(() => {
    if (!listening || !game) return;
    const m = mic.current!;
    void m.start([...LISTEN]);
    game.sound.duck(true);
    return () => {
      m.stop();
      game.sound.duck(false);
    };
  }, [listening, game]);

  const toggle = useCallback(() => choose(voice === "mic" && !broken ? "type" : "mic"), [choose, voice, broken]);
  return { state, why, partial, toggle, voice, choose };
}
