import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Score } from "../engine/duel/types";
import { convex, me } from "./backend";
import { Peer } from "./peer";

/** Six people send to five others each, so the long way round goes a little slower than in a match between two. */
const RELAY_MS = 300;
/** Characters that the server takes in one message. */
const ROOM = 8000;
/** Whoever has nobody to move any more still shows that the line is alive. */
const IDLE_MS = 700;

/** One line to every other person in a rumble. What goes over it is [seat, seat it goes for, ...sample] for each fighter that this browser moves. */
export class Mesh {
  private peers = new Map<number, Peer>();
  private batch: number[][] = [];
  private bundle: number[][] = [];
  private posted = 0;
  private spoke = 0;
  private readonly alive: ReturnType<typeof setInterval>;
  private score: Score | null = null;
  private relay = true;

  /** `delay` says how far behind the picture has to stay, because the news took the short way or the long one. */
  constructor(private duelId: Id<"duels">, private onSample: (seat: number, foe: number, sample: number[], delay: number) => void) {
    this.alive = setInterval(() => {
      if (performance.now() - this.spoke > IDLE_MS) this.flush();
    }, IDLE_MS);
  }

  /** Opens a line to everybody who has a browser, and closes those of people who left. */
  update(score: Score): void {
    this.score = score;
    score.players.forEach((p, seat) => {
      const there = seat !== score.seat && p.level === null && !p.gone, peer = this.peers.get(seat);
      if (there && !peer) this.peers.set(seat, new Peer(this.duelId, score.seat, (s) => this.heard(seat, s), seat, true));
      else if (!there && peer) {
        peer.close();
        this.peers.delete(seat);
      }
    });
  }

  /** People speak for themselves, and the keeper for the bots. */
  private heard(from: number, [seat, foe, ...sample]: number[]): void {
    const p = this.score?.players[seat!];
    if (!p || (seat !== from && (p.level === null || this.score!.keeper !== from))) return;
    this.onSample(seat!, foe!, sample, this.peers.get(from)?.direct ? 110 : 520);
  }

  /** Milliseconds since anything came from the browser of this seat. Null for bots and for people who are gone. */
  silence(seat: number): number | null {
    const peer = this.peers.get(seat);
    return peer ? performance.now() - peer.heardAt : null;
  }

  /** All fighters of one moment travel together. `relay` is false while nothing is worth the long way. */
  move(as: number, foe: number, sample: number[], relay = true): void {
    this.relay = relay;
    if (!this.batch.length) queueMicrotask(() => this.flush());
    this.batch.push([as, foe, ...sample]);
  }

  private flush(): void {
    const batch = this.batch.splice(0), text = JSON.stringify(batch), now = performance.now();
    this.spoke = now;
    let everybody = true;
    for (const peer of this.peers.values()) everybody = peer.pass(text) && everybody;
    if (everybody || !this.relay) return void (this.bundle.length = 0);
    this.bundle.push(...batch);
    // Slower when nobody who needs it has been heard for a while.
    const pace = Math.min(...[...this.peers.values()].map((p) => (p.direct ? Infinity : p.pace)));
    if (now - this.posted < Math.max(RELAY_MS, pace) || !this.bundle.length) return;
    this.posted = now;
    // The newest ones matter most.
    let data = "";
    for (let list = this.bundle.splice(0).slice(-40); list.length; list = list.slice(4)) if ((data = JSON.stringify(list)).length <= ROOM) break;
    void convex.mutation(api.moves.put, { duelId: this.duelId, me, data }).catch(() => {});
  }

  get direct(): boolean {
    return [...this.peers.values()].every((p) => p.direct);
  }

  close(): void {
    clearInterval(this.alive);
    for (const peer of this.peers.values()) peer.close();
    this.peers.clear();
  }
}
