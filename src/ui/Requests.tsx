import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { VOTES_A_DAY } from "../../shared/requests";
import { me } from "../net/backend";

const OFFLINE = "No answer from the server. Try again in a moment.";

/** Any word works already. The most wanted ones get a move built by hand, and here the players say which. */
export function Requests({ onBack }: { onBack(): void }) {
  const board = useQuery(api.requests.board, { me });
  const ask = useMutation(api.requests.ask), vote = useMutation(api.requests.vote);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onBack();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onBack]);

  const send = async (work: ReturnType<typeof ask>) => {
    setBusy(true);
    try {
      const answer = await work;
      if (answer.status === "counted" || answer.status === "already" || answer.status === "known") setText("");
      setNote(
        answer.status === "counted" ? `Your vote for ${answer.name} counts.`
          : answer.status === "already" ? `You have voted for ${answer.name} before.`
          : answer.status === "known" ? `${answer.name} is in the game. Say it in your next match.`
          : answer.status === "crowded" ? `${answer.name} has enough votes from your connection.`
          : answer.status === "enough" ? `That was ${VOTES_A_DAY} votes today. Come back tomorrow.`
          : answer.status === "play first" ? "Finish a match first, then you can vote."
          : answer.status === "nonsense" ? "That is no attack. Try something that hurts."
          : "Not that one. Try something else.",
      );
    } catch {
      setNote(OFFLINE);
    }
    setBusy(false);
  };

  const closed = busy || !board?.played;
  return (
    <section className="card lobby requests" aria-labelledby="requests-title">
      <h2 id="requests-title">Request a move</h2>
      <p className="card-sub">Any attack works already. The most wanted ones get their own animation.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!closed && text.trim()) void send(ask({ me, text }));
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={44} spellCheck={false} placeholder="Chair smash" aria-label="The move you want" disabled={!board?.played} />
        <button className="btn btn-main" disabled={closed || !text.trim()}>Request</button>
      </form>
      <p className="requests-note" role="status">{note || (!board ? "Loading the votes" : board.played ? `One vote for each move, ${VOTES_A_DAY} a day.` : "Finish a match first, then you can vote.")}</p>
      {board && board.wanted.length > 0 && (
        <ol>
          {board.wanted.map((r: { id: Id<"requests">; name: string; votes: number; mine: boolean }) => (
            <li key={r.id}>
              <span>{r.name}</span>
              <b>{r.votes}</b>
              <button className="chip" onClick={() => void send(vote({ me, requestId: r.id }))} disabled={closed || r.mine} aria-label={r.mine ? `You voted for ${r.name}` : `Vote for ${r.name}`}>{r.mine ? "Voted" : "Vote"}</button>
            </li>
          ))}
        </ol>
      )}
      {board && board.built.length > 0 && <p className="requests-built">Built from your votes: <b>{board.built.join(", ")}</b></p>}
      <p className="card-links"><button type="button" onClick={onBack}>Back</button></p>
    </section>
  );
}
