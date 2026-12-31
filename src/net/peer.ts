import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { convex, me } from "./backend";

/** Public address finders. They only tell a browser what it looks like from outside, no game data goes through them. */
const FINDERS = [{ urls: "stun:stun.cloudflare.com:3478" }, { urls: "stun:stun.l.google.com:19302" }];
const RELAY_MS = 220;
/** Samples in one message that are read. */
const MOST = 40;

export const directAllowed = () => globalThis.localStorage?.getItem("direct") !== "0";
export const allowDirect = (on: boolean) => localStorage.setItem("direct", on ? "1" : "0");

type Letter = { kind: "offer" | "answer"; sdp: string };

/**
 * Movement between two browsers, about twenty small messages a second. They talk directly when their networks allow it
 * and through Convex when not. Lost or late messages are fine: a newer position is already on its way.
 */
export class Peer {
  direct = false;
  private pc: RTCPeerConnection | null = null;
  private wire: RTCDataChannel | null = null;
  private off: (() => void)[] = [];
  private bundle: number[][] = [];
  private posted = 0;
  private heard = 0;
  private read = new Set<string>();
  private closed = false;
  private unlisten: (() => void) | null = null;

  /** `other` is the seat at the far end in a rumble. There a message is a list of samples, because one browser may move several fighters. */
  constructor(private duelId: Id<"duels">, private seat: number, private onSample: (sample: number[]) => void, readonly other?: number) {
    this.listen();
    void this.connect().catch(() => {});
  }

  private listen(): void {
    if (this.unlisten || this.closed) return;
    const relay = convex.watchQuery(api.moves.latest, { duelId: this.duelId, me, ...(this.other !== undefined && { of: this.other }) });
    this.unlisten = relay.onUpdate(() => this.take(relay.localQueryResult() ?? null));
  }
  /** One of the two makes the offer. */
  private get first(): boolean {
    return this.other === undefined ? this.seat === 0 : this.seat < this.other;
  }

  private take(text: string | null): void {
    if (!text) return;
    try {
      const samples: unknown = JSON.parse(text);
      if (Array.isArray(samples)) for (const s of samples.slice(0, MOST)) if (Array.isArray(s)) this.onSample(s.map(Number));
    } catch {
      // A broken message is a lost message.
    }
  }

  private async connect(): Promise<void> {
    if (typeof RTCPeerConnection === "undefined" || !directAllowed()) return;
    const pc = (this.pc = new RTCPeerConnection({ iceServers: FINDERS }));
    // Both sides open the same channel by number, so nobody has to announce it.
    const wire = (this.wire = pc.createDataChannel("moves", { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 }));
    wire.onopen = () => {
      this.heard = performance.now();
      this.direct = true;
      this.bundle.length = 0;
      // Six browsers that all listen to each other through the server would cost a lot for nothing.
      if (this.other === undefined) return;
      this.unlisten?.();
      this.unlisten = null;
    };
    wire.onclose = () => this.lost();
    wire.onmessage = (e) => {
      if (typeof e.data !== "string" || e.data.length >= (this.other === undefined ? 2000 : 8000)) return;
      this.heard = performance.now();
      this.take(this.other === undefined ? `[${e.data}]` : e.data);
    };

    const inbox = convex.watchQuery(api.signals.inbox, { duelId: this.duelId, me, ...(this.other !== undefined && { from: this.other }) });
    const read = async () => {
      for (const letter of inbox.localQueryResult() ?? []) {
        if (this.read.has(letter.id)) continue;
        this.read.add(letter.id);
        const { kind, sdp } = JSON.parse(letter.data) as Letter;
        if (kind === (this.first ? "offer" : "answer") || this.closed) continue;
        await pc.setRemoteDescription({ type: kind, sdp });
        if (kind === "offer") await this.post(await pc.createAnswer());
      }
    };
    this.off.push(inbox.onUpdate(() => void read().catch(() => {})));
    if (this.first) await this.post(await pc.createOffer());
  }

  /** Waits for the browser to find its addresses, then sends one complete letter instead of many small ones. */
  private async post(description: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.pc!;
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
    const { type, sdp } = pc.localDescription!;
    if (!this.closed && directAllowed()) await convex.mutation(api.signals.send, { duelId: this.duelId, me, data: JSON.stringify({ kind: type, sdp }), ...(this.other !== undefined && { to: this.other }) });
  }

  private lost(): void {
    this.direct = false;
    this.listen();
  }

  /** The short way. False when there is none, or no longer. */
  pass(message: string): boolean {
    if (!this.direct || !this.wire) return false;
    // A reload can leave the old channel looking open long after the other browser has switched to relay.
    if (this.wire.readyState === "open" && performance.now() - this.heard < 2500) {
      try {
        this.wire.send(message);
        return true;
      } catch {
        // The channel closed between checking and sending. Relay this very message.
      }
    }
    this.lost();
    this.wire.close();
    return false;
  }

  send(sample: number[]): void {
    const now = performance.now();
    if (this.pass(JSON.stringify(sample))) return;
    this.bundle.push(sample);
    if (now - this.posted < RELAY_MS) return;
    this.posted = now;
    void convex.mutation(api.moves.put, { duelId: this.duelId, me, data: JSON.stringify(this.bundle.splice(0).slice(-8)) }).catch(() => {});
  }

  close(): void {
    this.closed = true;
    this.unlisten?.();
    this.unlisten = null;
    for (const off of this.off) off();
    this.wire?.close();
    this.pc?.close();
  }
}
