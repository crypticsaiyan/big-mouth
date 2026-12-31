import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { convex, me } from "./backend";

/** Public address finders. They only tell a browser what it looks like from outside, no game data goes through them. */
const FINDERS = [{ urls: "stun:stun.cloudflare.com:3478" }, { urls: "stun:stun.l.google.com:19302" }];
const RELAY_MS = 220;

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

  constructor(private duelId: Id<"duels">, private seat: number, private onSample: (sample: number[]) => void) {
    this.listen();
    void this.connect().catch(() => {});
  }

  private listen(): void {
    const relay = convex.watchQuery(api.moves.latest, { duelId: this.duelId, me });
    this.off.push(relay.onUpdate(() => this.take(relay.localQueryResult() ?? null)));
  }

  private take(text: string | null): void {
    if (!text) return;
    try {
      const samples: unknown = JSON.parse(text);
      if (Array.isArray(samples)) for (const s of samples.slice(0, 16)) if (Array.isArray(s)) this.onSample(s.map(Number));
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
    };
    wire.onclose = () => (this.direct = false);
    wire.onmessage = (e) => {
      if (typeof e.data !== "string" || e.data.length >= 2000) return;
      this.heard = performance.now();
      this.take(`[${e.data}]`);
    };

    const inbox = convex.watchQuery(api.signals.inbox, { duelId: this.duelId, me });
    const read = async () => {
      for (const letter of inbox.localQueryResult() ?? []) {
        if (this.read.has(letter.id)) continue;
        this.read.add(letter.id);
        const { kind, sdp } = JSON.parse(letter.data) as Letter;
        if (kind === (this.seat === 0 ? "offer" : "answer") || this.closed) continue;
        await pc.setRemoteDescription({ type: kind, sdp });
        if (kind === "offer") await this.post(await pc.createAnswer());
      }
    };
    this.off.push(inbox.onUpdate(() => void read().catch(() => {})));
    if (this.seat === 0) await this.post(await pc.createOffer());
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
    if (!this.closed && directAllowed()) await convex.mutation(api.signals.send, { duelId: this.duelId, me, data: JSON.stringify({ kind: type, sdp }) });
  }

  send(sample: number[]): void {
    const now = performance.now();
    if (this.direct && this.wire) {
      // A reload can leave the old channel looking open long after the other browser has switched to relay.
      if (this.wire.readyState === "open" && now - this.heard < 2500) {
        try {
          this.wire.send(JSON.stringify(sample));
          return;
        } catch {
          // The channel closed between checking and sending. Relay this very sample.
        }
      }
      this.direct = false;
      this.wire.close();
    }
    this.bundle.push(sample);
    if (now - this.posted < RELAY_MS) return;
    this.posted = now;
    void convex.mutation(api.moves.put, { duelId: this.duelId, me, data: JSON.stringify(this.bundle.splice(0).slice(-8)) }).catch(() => {});
  }

  close(): void {
    this.closed = true;
    for (const off of this.off) off();
    this.wire?.close();
    this.pc?.close();
  }
}
