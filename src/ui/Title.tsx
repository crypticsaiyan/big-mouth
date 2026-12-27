import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Mode } from "../engine/state";
import { LOOK_ORDER } from "../engine/looks/look";
import { Looks } from "./Looks";

interface Props {
  nickname: string;
  ready: boolean;
  failed: boolean;
  onNickname(name: string): void;
  onStart(mode: Mode): void;
  /** A match against somebody online, or a private one for a friend. */
  onDuel(kind: "find" | "host"): void;
  onCloset(): void;
}

export function Title({ nickname, ready, failed, onNickname, onStart, onDuel, onCloset }: Props) {
  const armory = useQuery(api.armory.showcase);
  const latest = armory?.newest[0];
  return (
    <main className="title">
      <h1 aria-label="Big Mouth">
        <span>Big</span>
        <span>Mouth</span>
      </h1>
      <p className="tag">Say any attack and it happens. <b>But only once.</b></p>
      {failed ? (
        <p className="fail">This browser could not start 3D graphics. Try Chrome, Edge or Safari with hardware acceleration on.</p>
      ) : (
        <div className="cta">
          <button className="btn btn-main" data-go="player" onClick={() => onDuel("find")} disabled={!ready}>
            {ready ? "Fight a player" : "Warming up"}
            <small>Online, no login</small>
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
          <button data-go="show" onClick={() => onStart("full")} disabled={!ready}>Three boss show</button>
          <a href="/wall">Interview wall</a>
          <a href="/crowd">Join a crowd</a>
        </nav>
      </div>
      {!failed && <button className="btn open-closet" onClick={onCloset} disabled={!ready}>Change clothes</button>}
      {latest && (
        <p className="ticker" key={latest.name}>
          <b>{armory.count.toLocaleString("en")}</b> {armory.count === 1 ? "weapon" : "weapons"} invented by players. Latest: <b>{latest.name}</b> by {latest.inventor}
        </p>
      )}
    </main>
  );
}
