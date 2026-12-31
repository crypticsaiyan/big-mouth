import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { HotWord } from "../../shared/hotWords";
import type { Mode } from "../engine/state";
import { LOOK_ORDER } from "../engine/looks/look";
import { Icon, type IconName } from "./Icon";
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
  onAsk(): void;
  onHowTo(): void;
  onPractice(): void;
  onBook(): void;
}

/** One way to play, as a card with its people on it. The pictures come from scripts/portraits.mjs. */
function ModeCard({ go, art, name, tells, ready, onClick }: { go: string; art: string; name: string; tells: string; ready: boolean; onClick(): void }) {
  return (
    <button className={`mode mode-${art}`} data-go={go} onClick={onClick} disabled={!ready}>
      <img src={`/cards/${art}.webp`} alt="" draggable={false} />
      <span><b>{name}</b><small>{tells}</small></span>
    </button>
  );
}

export function Title({ hot, nickname, ready, failed, onNickname, onStart, onDuel, onCloset, onAsk, onHowTo, onPractice, onBook }: Props) {
  const armory = useQuery(api.armory.showcase);
  const latest = armory?.latest;
  const tab = (go: string, icon: IconName, name: string, onClick: () => void, off = false) => (
    <button className={`tab ${go === "closet" ? "open-closet" : ""}`} data-go={go} onClick={onClick} disabled={off}><Icon name={icon} /><span>{name}</span></button>
  );
  return (
    <main className="title">
      <label className="nick" title="Your name in the arena">
        <Icon name="edit" />
        <input value={nickname} onChange={(e) => onNickname(e.target.value.slice(0, 18))} spellCheck={false} maxLength={18} aria-label="Nickname" />
      </label>
      <nav className="tabs">
        {!failed && tab("closet", "shirt", "Change clothes", onCloset, !ready)}
        {tab("book", "book", "Attack book", onBook)}
        {tab("howto", "help", "How to play", onHowTo)}
        {tab("ask", "vote", "Request a move", onAsk)}
      </nav>
      <div className="brand">
        <h1 aria-label="Big Mouth">
          <span>Big</span>
          <span>Mouth</span>
        </h1>
        <p className="tag">Say any attack and it happens. <b>But only once.</b></p>
        {/* The line is there before its number, so the lettering does not jump. */}
        <p className="played">{armory?.games ? <><strong>{armory.games.toLocaleString("en")}</strong> {armory.games === 1 ? "game" : "games"} played so far</> : "\u00a0"}</p>
        {LOOK_ORDER.length > 1 && <Looks />}
      </div>
      {failed ? (
        <p className="fail">This browser could not start 3D graphics. Try Chrome, Edge or Safari with hardware acceleration on.</p>
      ) : (
        <div className="modes">
          <ModeCard go="player" art="player" name={ready ? "Fight a player" : "Warming up"} tells="Online, no login" ready={ready} onClick={() => onDuel("find")} />
          <ModeCard go="friend" art="friend" name="Fight a friend" tells="Send them a link" ready={ready} onClick={() => onDuel("host")} />
          <ModeCard go="trial" art="boss" name="Fight a boss" tells="Alone, one minute" ready={ready} onClick={() => onStart("trial")} />
          <ModeCard go="show" art="show" name="Boss show" tells="All three in a row" ready={ready} onClick={() => onStart("full")} />
          <ModeCard go="practice" art="practice" name="Practice" tells="Dummy, or a bot" ready={ready} onClick={onPractice} />
        </div>
      )}
      <footer>
        {!failed && hot.length > 0 && (
          <p className="hot hot-title">
            <span><Icon name="flame" />Hot words from today's news hit harder</span>
            {hot.map((h) => <a key={h.word} href={h.url} target="_blank" rel="noreferrer" title={h.headline}>{h.word}</a>)}
          </p>
        )}
        {latest && (
          <p className="ticker" key={latest.name}>
            Latest of {armory.count.toLocaleString("en")} weapons: <b>{latest.name}</b> by {latest.inventor}
          </p>
        )}
      </footer>
    </main>
  );
}
