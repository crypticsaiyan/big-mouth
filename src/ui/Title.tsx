import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { HotWord } from "../../shared/hotWords";
import type { Mode } from "../engine/state";
import { convex, me } from "../net/backend";
import { remembered } from "../net/useRun";
import { LOOK_ORDER } from "../engine/looks/look";
import { Looks } from "./Looks";

interface Props {
  hot: readonly HotWord[];
  nickname: string;
  ready: boolean;
  failed: boolean;
  onNickname(name: string): void;
  onStart(mode: Mode): void;
  /** A match against somebody online, or a private one for a friend. */
  onDuel(kind: "find" | "host"): void;
  onCloset(): void;
  onMic(): void;
  onAsk(): void;
  onHowTo(): void;
  onPractice(): void;
  onBook(): void;
}

/** Bosses remember earlier fights. Whoever does not like that is a stranger again after one click. */
function Forget() {
  const [state, setState] = useState<"known" | "busy" | "gone" | "failed">("known");
  const forget = () => {
    setState("busy");
    void convex.action(api.tapes.forget, { me }).then((ok) => setState(ok ? "gone" : "failed"), () => setState("failed"));
  };
  return (
    <p className="remembered" role="status">
      {state === "gone" ? "The bosses have forgotten you." : <>{state === "failed" ? "That did not work. Please try again. " : "Bosses remember your attacks, not your name. "}<button onClick={forget} disabled={state === "busy"}>Forget me</button></>}
    </p>
  );
}

export function Title({ hot, nickname, ready, failed, onNickname, onStart, onDuel, onCloset, onMic, onAsk, onHowTo, onPractice, onBook }: Props) {
  const armory = useQuery(api.armory.showcase);
  const latest = armory?.latest;
  return (
    <main className="title">
      <h1 aria-label="Big Mouth">
        <span>Big</span>
        <span>Mouth</span>
      </h1>
      <p className="tag">Say any attack and it happens. <b>But only once.</b>
        {!!armory?.games && <span className="played"><strong>{armory.games.toLocaleString("en")}</strong> {armory.games === 1 ? "game" : "games"} played so far</span>}
      </p>
      {failed ? (
        <p className="fail">This browser could not start 3D graphics. Try Chrome, Edge or Safari with hardware acceleration on.</p>
      ) : (
        <div className="cta">
          <button className="btn btn-main" data-go="player" onClick={() => onDuel("find")} disabled={!ready}>
            {ready ? "Fight a player" : "Warming up"}
            <small>Online, no login</small>
          </button>
          <button className="btn" data-go="practice" onClick={onPractice} disabled={!ready}>
            Practice
            <small>Free training, or a bot</small>
          </button>
          <button className="btn" data-go="friend" onClick={() => onDuel("host")} disabled={!ready}>
            Fight a friend
            <small>Send them a link</small>
          </button>
          <button className="btn" data-go="trial" onClick={() => onStart("trial")} disabled={!ready}>
            Fight a boss
            <small>Alone, one minute</small>
          </button>
        </div>
      )}
      {LOOK_ORDER.length > 1 && <Looks />}
      <div className="title-foot">
        <label className="nick">
          Fighting as
          <input value={nickname} onChange={(e) => onNickname(e.target.value.slice(0, 18))} spellCheck={false} maxLength={18} aria-label="Nickname" />
        </label>
        <nav>
          <button data-go="howto" onClick={onHowTo}>How to play</button>
          <button data-go="book" onClick={onBook}>Attack book</button>
          <button data-go="show" onClick={() => onStart("full")} disabled={!ready}>Three boss show</button>
          <button data-go="ask" onClick={onAsk}>Request a move</button>
          <a href="/crowd">Join a crowd</a>
          <button data-go="ears" onClick={onMic} disabled={!ready}>Microphone</button>
        </nav>
      </div>
      {!failed && <button className="btn open-closet" onClick={onCloset} disabled={!ready}>Change clothes</button>}
      {!failed && (
        <p className="hot hot-title">
          {hot.length > 0 && <span>Hot words from today's news hit harder</span>}
          {hot.map((h) => <a key={h.word} href={h.url} target="_blank" rel="noreferrer" title={h.headline}>{h.word}</a>)}
        </p>
      )}
      {remembered() && <Forget />}
      {latest && (
        <p className="ticker" key={latest.name}>
          <b>{armory.count.toLocaleString("en")}</b> {armory.count === 1 ? "weapon" : "weapons"} invented so far. Latest: <b>{latest.name}</b> by {latest.inventor}. <b>{armory.knockouts.toLocaleString("en")}</b> knockouts so far
        </p>
      )}
    </main>
  );
}
