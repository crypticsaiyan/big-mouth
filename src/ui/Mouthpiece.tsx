import { useEffect, useState, type RefObject } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { cleanShout } from "../../shared/idea";
import { hotLeft, type HotWord } from "../../shared/hotWords";
import { costOf, MANA } from "../../shared/mana";
import { senseOf } from "../../shared/sense";
import { useHud } from "./useHud";
import type { HudStore } from "../engine/state";
import type { MicState } from "../voice/mic";

const SPEECH = ["phase", "duel", "used", "busy", "mana", "price", "hype"] as const;

interface Props {
  store: HudStore;
  input: RefObject<HTMLInputElement | null>;
  hints: string[];
  hot: readonly HotWord[];
  mic: { state: MicState; why: string; partial: string; toggle(): void };
  /** Live from the crowd's phones. */
  shouts: { id: Id<"shouts">; text: string; by: string }[];
  onCatch(shout: { id: Id<"shouts">; text: string }): void;
  touch: boolean;
  onThinking(on: boolean): void;
  onShout(text: string): void;
}

/** What a word costs, before anybody says it. */
function Cost({ word, mana, price, ready }: { word: string; mana: number; price: number; ready: boolean }) {
  // Better to know it before it is said.
  if (senseOf(word) === "nonsense") return <em className="cost cost-dry">?</em>;
  const plain = costOf(word);
  if (plain === null) return null;
  if (plain >= MANA.big && !ready) return <em className="cost cost-dry"><span>mega, locked</span></em>;
  const cost = Math.round(plain * price);
  return <em className={`cost ${cost > mana ? "cost-dry" : ""}`}>{cost}{plain >= MANA.big && <span> mega</span>}</em>;
}

/** Written in another alphabet or in emoji, so nothing of it is left to read. */
const foreign = (text: string) => /[^ -~\s]/.test(text) && cleanShout(text).length < 2;

/** The speech bubble at the bottom of the screen. Type or talk, it all ends up here. */
export function Mouthpiece({ store, input, hints, hot, mic, touch, shouts, onCatch, onThinking, onShout }: Props) {
  const hud = useHud(store, SPEECH);
  const [text, setText] = useState("");
  /** Said in letters the game cannot read. Without this the word would just vanish. */
  const [unread, setUnread] = useState("");
  useEffect(() => {
    if (!unread) return;
    const t = setTimeout(() => setUnread(""), 3200);
    return () => clearTimeout(t);
  }, [unread]);
  // A line that disappears loses no focus, so nothing else would end the slow motion.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => onThinking(false), []);
  const submit = (value: string) => {
    setUnread(foreign(value) ? value.trim() : "");
    if (!foreign(value) && value.trim().length > 1) onShout(value);
    setText("");
    onThinking(false);
    // Back to running. Enter opens the line again.
    input.current?.blur();
  };
  const final = hud.phase === "final";
  const shown = mic.partial || text;
  const left = hotLeft(hot, (hud.duel ? hud.duel.spent : hud.used).map((u) => u.key));
  return (
    <footer className={`mouthpiece ${final ? "mouthpiece-final" : ""}`}>
      {mic.why && <p className="mic-why" role="status">{mic.why}</p>}
      {unread && !mic.why && <p className="mic-why" role="status">Attacks are read in English letters, like "fireball".</p>}
      {shouts.length > 0 && !hud.busy && (
        <div className="hints crowd-shouts">
          {shouts.map((s) => (
            <button key={s.id} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => onCatch(s)}>
              {s.text}! <small>{s.by}</small>
            </button>
          ))}
        </div>
      )}
      {hints.length > 0 && shouts.length === 0 && !hud.busy && (
        <div className="hints">
          <span>The crowd yells</span>
          {hints.map((h) => (
            <button key={h} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => submit(h)}>
              {h}!{!final && <Cost word={h} mana={hud.mana} price={hud.price} ready={hud.hype.ready} />}
            </button>
          ))}
        </div>
      )}
      {left.length > 0 && !final && (
        <p className="hot" aria-label="Hot words from the news">
          <span>Hot today</span>
          {left.map((h) => (
            <button key={h.word} type="button" title={`Say "${h.attack}", or any attack with "${h.word}" in it`} onPointerDown={(e) => e.preventDefault()} onClick={() => submit(h.attack)}>{h.word}</button>
          ))}
        </p>
      )}
      <form
        className={`bubble ${hud.busy ? "bubble-busy" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
      >
        <button type="button" className={`mic mic-${mic.state}`} onPointerDown={(e) => e.preventDefault()} onClick={mic.toggle} aria-label={mic.state === "on" ? "Turn microphone off" : "Turn microphone on"} title={mic.state === "unavailable" ? "Voice is not available here. Typing works." : "Talk instead of typing"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.500" y="2.500" width="7" height="12" rx="3.500" /><path d="M5 11.500a7 7 0 0 0 14 0M12 18.500V22" fill="none" /></svg>
        </button>
        <input
          ref={input}
          value={hud.busy && !text ? "" : shown}
          onBlur={() => onThinking(false)}
          onChange={(e) => {
            setText(e.target.value);
            onThinking(e.target.value.length > 0);
          }}
          placeholder={hud.busy ? `${hud.busy}...` : final ? "Your final word..." : mic.state === "on" ? "Say an attack..." : touch ? "Type an attack..." : "Press Enter, then type an attack"}
          maxLength={44}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          aria-label="Say an attack"
        />
        {!final && shown.trim().length > 2 && !foreign(shown) && <Cost word={shown} mana={hud.mana} price={hud.price} ready={hud.hype.ready} />}
        <button type="submit" className="say" disabled={text.trim().length < 2 && !foreign(text)} onPointerDown={(e) => e.preventDefault()}>
          Say it
        </button>
      </form>
    </footer>
  );
}
