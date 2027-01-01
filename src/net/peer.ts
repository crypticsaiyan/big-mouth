import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { QUIET_MS } from "../../shared/duel";
import { convex, me } from "./backend";

/** Public address finders. They only tell a browser what it looks like from outside, no game data goes through them. */
const FINDERS = [{ urls: "stun:stun.cloudflare.com:3478" }, { urls: "stun:stun.l.google.com:19302" }];
const RELAY_MS = 220;
/** Nobody has answered for a while, so nobody may be there to read what goes through the server. */
const LONELY_MS = 1000;
/** Samples in one message that are read. */
const MOST = 40;
/** Whoever draws nothing, because the page is hidden, still shows that the line is alive. */
const IDLE_MS = 700;
/** A line that is silent for this long is dead, even if the browser calls it open. */
const DEAD_MS = 2500;
/** How long each call may ring before the next one. A line that never opens goes through the server for good. */
const RING_MS = [5000, 8000, 20_000, 45_000];
/** After a line broke. The other browser may be loading its page again. */
const BREATH_MS = 1000;

export const directAllowed = () => globalThis.localStorage?.getItem("direct") !== "0";
export const allowDirect = (on: boolean) => localStorage.setItem("direct", on ? "1" : "0");

/** `call` tells the letters of one attempt from those of another. */
type Letter = { kind: "offer" | "answer"; sdp: string; call?: number; /** The first call failed, so this one may take a detour. */ detour?: boolean };

/** Shorter than the password of a detour is good for, and how long to live without one before asking again. */
const DETOUR_MS = 3 * 60 * 60_000, NO_DETOUR_MS = 10 * 60_000;
let detours: { list: Promise<RTCIceServer[]>; until: number } | null = null;
/** A server in the middle for networks that forbid the direct line, if this deployment has one. See convex/turn.ts. */
function detour(): Promise<RTCIceServer[]> {
  if (detours && performance.now() < detours.until) return detours.list;
  const mine = (detours = { list: convex.action(api.turn.servers, { me }).catch(() => []), until: performance.now() + DETOUR_MS });
  void mine.list.then((list) => list.length || (mine.until = performance.now() + NO_DETOUR_MS));
  return mine.list;
}

/**
 * Movement between two browsers, about twenty small messages a second. They talk directly when their networks allow it
 * and through Convex when not. Lost or late messages are fine: a newer position is already on its way.
 */
export class Peer {
  direct = false;
  /** When anything arrived from the other browser, by either way. */
  heardAt = performance.now();
  /** When anything arrived by the direct way. They may be back on the long one while the old line still looks open. */
  private wiredAt = 0;
  private pc: RTCPeerConnection | null = null;
  private wire: RTCDataChannel | null = null;
  private off: (() => void)[] = [];
  private bundle: number[][] = [];
  private posted = 0;
  private spoke = 0;
  private read = new Set<string>();
  private closed = false;
  private unlisten: (() => void) | null = null;
  /** The attempt that is on, whether it was answered, and how many came before it. */
  private call = 0;
  private answered = false;
  private rings = 0;
  private bell: ReturnType<typeof setTimeout> | undefined;

  /** `other` is the seat at the far end. In a rumble (`many`) a message is a list of samples, because one browser may move several fighters. */
  constructor(private duelId: Id<"duels">, private seat: number, private onSample: (sample: number[]) => void, readonly other = 1 - seat, private many = false) {
    this.listen();
    if (typeof RTCPeerConnection === "undefined" || !directAllowed()) return;
    const alive = setInterval(() => {
      if (!this.many && this.direct && performance.now() - this.spoke > IDLE_MS) this.pass("");
    }, IDLE_MS);
    const inbox = convex.watchQuery(api.signals.inbox, { duelId, me, ...(many && { from: other }) });
    this.off.push(() => clearInterval(alive), inbox.onUpdate(() => void this.open(inbox.localQueryResult() ?? []).catch(() => {})));
    if (this.first) this.dial();
  }

  private listen(): void {
    if (this.unlisten || this.closed) return;
    const relay = convex.watchQuery(api.moves.latest, { duelId: this.duelId, of: this.other });
    this.unlisten = relay.onUpdate(() => this.take(relay.localQueryResult() ?? null));
  }
  /** One of the two makes the offer. */
  private get first(): boolean {
    return this.seat < this.other;
  }

  private take(text: string | null): void {
    if (!text) return;
    this.heardAt = performance.now();
    try {
      const samples: unknown = JSON.parse(text);
      if (Array.isArray(samples)) for (const s of samples.slice(0, MOST)) if (Array.isArray(s)) this.onSample(s.map(Number));
    } catch {
      // A broken message is a lost message.
    }
  }

  /** A fresh connection in place of the last one. */
  private fresh(call: number, more: RTCIceServer[]): RTCPeerConnection {
    this.wire?.close();
    this.pc?.close();
    this.direct = this.answered = false;
    this.call = call;
    // Until the new line opens, their news may take the long way.
    this.listen();
    const pc = (this.pc = new RTCPeerConnection({ iceServers: [...FINDERS, ...more] }));
    // Both sides open the same channel by number, so nobody has to announce it.
    const wire = (this.wire = pc.createDataChannel("moves", { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }));
    wire.onopen = () => {
      if (wire !== this.wire) return;
      clearTimeout(this.bell);
      this.heardAt = this.wiredAt = performance.now();
      this.direct = true;
      this.rings = this.bundle.length = 0;
      // Six browsers that all listen to each other through the server would cost a lot for nothing.
      if (!this.many) return;
      this.unlisten?.();
      this.unlisten = null;
    };
    wire.onclose = () => wire === this.wire && this.direct && this.lost();
    wire.onmessage = (e) => {
      if (wire !== this.wire || typeof e.data !== "string" || e.data.length >= (this.many ? 8000 : 2000)) return;
      this.heardAt = this.wiredAt = performance.now();
      this.take(this.many ? e.data : `[${e.data}]`);
    };
    return pc;
  }

  /** Calls the other browser, and again if nobody picks up. */
  private dial(): void {
    clearTimeout(this.bell);
    if (this.closed || this.direct) return;
    const wait = RING_MS[this.rings];
    if (wait !== undefined) this.bell = setTimeout(() => this.dial(), wait);
    void this.ring(this.rings++ > 0).catch(() => {});
  }
  private async ring(far: boolean): Promise<void> {
    const rings = this.rings, more = far ? await detour() : [];
    if (this.closed || this.direct || rings !== this.rings) return;
    const pc = this.fresh(Date.now(), more);
    await this.post(pc, await pc.createOffer(), far);
  }

  private async open(letters: { id: string; data: string }[]): Promise<void> {
    for (const letter of letters) {
      if (this.read.has(letter.id)) continue;
      this.read.add(letter.id);
      const { kind, sdp, call = this.call, detour: far = false } = JSON.parse(letter.data) as Letter;
      if (kind === (this.first ? "offer" : "answer") || this.closed) continue;
      if (kind === "offer") {
        const pc = this.fresh(call, far ? await detour() : []);
        await pc.setRemoteDescription({ type: kind, sdp });
        await this.post(pc, await pc.createAnswer());
      } else if (call === this.call && !this.answered) {
        this.answered = true;
        await this.pc!.setRemoteDescription({ type: kind, sdp });
      } else if (call === this.call) {
        // A second answer to the same call: they have loaded their page again and found the old letter.
        this.lost();
        this.rings = 0;
        this.dial();
      }
    }
  }

  /** Waits for the browser to find its addresses, then sends one complete letter instead of many small ones. */
  private async post(pc: RTCPeerConnection, description: RTCSessionDescriptionInit, far = false): Promise<void> {
    const { call } = this;
    await pc.setLocalDescription(description);
    await new Promise<void>((done) => {
      if (pc.iceGatheringState === "complete") return done();
      const t = setTimeout(done, 1200);
      pc.addEventListener("icegatheringstatechange", () => {
        if (pc.iceGatheringState !== "complete") return;
        clearTimeout(t);
        done();
      });
    });
    if (this.closed || pc !== this.pc || !directAllowed()) return;
    const { type, sdp } = pc.localDescription!;
    await convex.mutation(api.signals.send, { duelId: this.duelId, me, data: JSON.stringify({ kind: type, sdp, call, ...(far && { detour: true }) } as Letter), ...(this.many && { to: this.other }) });
  }

  private lost(): void {
    this.direct = false;
    this.listen();
    if (!this.first || this.closed) return;
    clearTimeout(this.bell);
    this.bell = setTimeout(() => this.dial(), BREATH_MS);
  }

  /** The short way. False when there is none, or no longer. */
  pass(message: string): boolean {
    if (!this.direct || !this.wire) return false;
    // A reload can leave the old channel looking open long after the other browser has switched to relay.
    if (this.wire.readyState === "open" && performance.now() - this.wiredAt < DEAD_MS) {
      try {
        this.wire.send(message);
        this.spoke = performance.now();
        return true;
      } catch {
        // The channel closed between checking and sending. Relay this very message.
      }
    }
    this.lost();
    this.wire.close();
    return false;
  }

  /** Milliseconds between two messages through the server. */
  get pace(): number {
    return performance.now() - this.heardAt > QUIET_MS ? LONELY_MS : RELAY_MS;
  }

  /** `relay` is false while nothing is worth the long way. */
  send(sample: number[], relay = true): void {
    if (this.pass(JSON.stringify(sample)) || !relay) return;
    const now = performance.now();
    this.bundle.push(sample);
    if (now - this.posted < this.pace) return;
    this.posted = now;
    void convex.mutation(api.moves.put, { duelId: this.duelId, me, data: JSON.stringify(this.bundle.splice(0).slice(-8)) }).catch(() => {});
  }

  close(): void {
    this.closed = true;
    this.direct = false;
    clearTimeout(this.bell);
    this.unlisten?.();
    this.unlisten = null;
    for (const off of this.off) off();
    this.wire?.close();
    this.pc?.close();
  }
}
