import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { HotWord } from "../../shared/hotWords";
import { card } from "../assets";
import { LOOK_ORDER } from "../engine/looks/look";
import { convex } from "../net/backend";
import { Icon, type IconName } from "./Icon";
import { MODES, WARMING } from "./modes";
import { Looks } from "./Looks";

interface Props {
  hot: readonly HotWord[];
  nickname: string;
  ready: boolean;
  failed: boolean;
  onNickname(name: string): void;
  onBoss(): void;
  /** A match against somebody online, or a private one for a friend. */
  onDuel(kind: "find" | "rumble" | "host"): void;
  onCloset(): void;
  onAsk(): void;
  onHowTo(): void;
  onPractice(): void;
  onBook(): void;
}

/** One way to play, as a card with its people on it. The pictures come from scripts/portraits.mjs. */
function ModeCard({ go, art, name, tells, ready, onClick }: { go: string; art: string; name: string; tells: string; ready: boolean; onClick(): void }) {
  return (
    <button className={`mode mode-${go}`} data-go={go} onClick={onClick} disabled={!ready}>
      <img src={card(art)} alt="" draggable={false} />
      <span><b>{name}</b><small>{tells}</small></span>
    </button>
  );
}

type Showcase = typeof api.armory.showcase._returnType;
let shown: { at: number; showcase: Showcase } | null = null;
/** The numbers as they are when the title comes up. A subscription would send them again to everybody here whenever anybody anywhere begins a game. */
function useShowcase(): Showcase | undefined {
  const [showcase, setShowcase] = useState(shown?.showcase);
  useEffect(() => {
    if (shown && performance.now() - shown.at < 60_000) return;
    let here = true;
    convex.query(api.armory.showcase, {}).then((showcase) => {
      shown = { at: performance.now(), showcase };
      if (here) setShowcase(showcase);
    }, () => {});
    return () => void (here = false);
  }, []);
  return showcase;
}

export function Title({ hot, nickname, ready, failed, onNickname, onBoss, onDuel, onCloset, onAsk, onHowTo, onPractice, onBook }: Props) {
  const play = { player: () => onDuel("find"), rumble: () => onDuel("rumble"), friend: () => onDuel("host"), boss: onBoss, practice: onPractice };
  const armory = useShowcase();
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
          {MODES.map((mode) => (
            <ModeCard key={mode.go} {...mode} name={mode.go === "player" && !ready ? WARMING : mode.name} ready={ready} onClick={play[mode.go]} />
          ))}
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
