import { useMutation, useQuery } from "convex/react";
import { useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BOSSES } from "../../shared/bosses";
import { cueTimes } from "../../shared/interview";
import { me } from "../net/backend";

type Card = FunctionReturnType<typeof api.wall.list>[number];

/** Every rant a sore loser has ever given, boss or player, angriest first. */
export default function Wall() {
  const [sort, setSort] = useState<"angriest" | "newest">("angriest");
  const cards = useQuery(api.wall.list, { sort });
  const voted = useQuery(api.wall.myVotes, cards ? { me, ids: cards.map((c) => c.id) } : "skip") ?? [];
  const vote = useMutation(api.wall.vote);
  return (
    <main className="page wall">
      <header>
        <a className="logo" href="/">Big <span>Mouth</span></a>
        <h1>The interview wall</h1>
        <p>Real rants by beaten players and bosses, about the exact words that beat them.</p>
        <div className="tabs" role="tablist">
          {(["angriest", "newest"] as const).map((s) => (
            <button key={s} role="tab" aria-selected={sort === s} onClick={() => setSort(s)}>{s}</button>
          ))}
        </div>
      </header>
      {cards?.length === 0 && (
        <div className="empty">
          <p>Nobody has cracked yet.</p>
          <a className="btn btn-main" href="/">Go beat somebody</a>
        </div>
      )}
      <div className="cards">
        {cards?.map((c) => (
          <Rant
            key={c.id} card={c} voted={voted.includes(c.id)}
            onVote={() => void vote({ interviewId: c.id, me, kind: "angry" }).catch(() => null)}
            onFlag={() => void vote({ interviewId: c.id, me, kind: "flag" }).catch(() => null)}
          />
        ))}
      </div>
    </main>
  );
}

function Rant({ card, voted, onVote, onFlag }: { card: Card; voted: boolean; onVote(): void; onFlag(): void }) {
  const media = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState("");
  const [playing, setPlaying] = useState(false);
  const [flagged, setFlagged] = useState(false);
  const name = card.bossId ? BOSSES[card.bossId].name : (card.loser?.nickname ?? "Somebody");
  const picture = card.bossId ? `/bosses/${card.bossId}.jpg` : (card.portraitUrl ?? "/bosses/player.jpg");
  const src = card.audioUrl;
  const cues = cueTimes(card.lines, card.seconds || 10);
  const toggle = () => {
    const el = media.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };
  return (
    <article className={`rant rant-${card.bossId ?? "player"}`}>
      <button className="rant-stage" onClick={toggle} aria-label={playing ? "Pause" : `Play ${name}'s interview`}>
        {/* A video element plays the voice, with the portrait as its picture. */}
        <video
          ref={media} src={src ?? undefined} poster={picture} playsInline preload="none"
          onTimeUpdate={(e) => setNow(cues.find((c) => e.currentTarget.currentTime < c.until)?.line ?? "")}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setNow("")}
        />
        {playing ? <span className="subtitle">{now}</span> : <span className="play" aria-hidden="true" />}
      </button>
      <h2>{name}</h2>
      <p>Beaten by <b>{card.nickname}</b> with {card.mentioned.join(" and ")}</p>
      <footer>
        <button className="chip" aria-pressed={voted} onClick={onVote}>Furious {card.votes}</button>
        <button className="quiet" disabled={flagged} onClick={() => { setFlagged(true); onFlag(); }}>{flagged ? "Reported" : "Report"}</button>
      </footer>
    </article>
  );
}
