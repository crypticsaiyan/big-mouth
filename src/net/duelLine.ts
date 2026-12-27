import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Line, Reply, Score, Word } from "../engine/duel/types";
import { shownOutfit } from "./closet";
import { convex, me, patient } from "./backend";
import { Peer } from "./peer";
import { timeShout } from "./watchdog";

const BEAT_MS = 2500;

/** Somebody came while the page was in the background. */
function call(): void {
  if (!document.hidden) return;
  const old = document.title;
  document.title = "Your rival is here!";
  document.addEventListener("visibilitychange", () => (document.title = old), { once: true });
}

/** One match as this browser sees it: live score and words from Convex, movement from the other browser. */
export class DuelLine implements Line {
  score: Score | null = null;
  words: Word[] = [];
  onScore: (score: Score) => void = () => {};
  onWords: (words: Word[]) => void = () => {};
  onSample: (sample: number[]) => void = () => {};
  private peer: Peer | null = null;
  private off: (() => void)[] = [];
  /** Server time at performance.now() zero. Changing the wall clock cannot move the bell. */
  private skew = Date.now() - performance.now();
  private bestTrip = Infinity;

  private constructor(readonly duelId: Id<"duels">, readonly code: string) {
    const score = convex.watchQuery(api.duels.watch, { duelId, me });
    const words = convex.watchQuery(api.duelWords.recent, { duelId });
    let waitingForClock = false;
    const readScore = () => {
      const s = score.localQueryResult();
      if (!s) return;
      // No countdown or movement until the first clock sample, even on a fast subscription.
      waitingForClock = (s.state === "live" || s.state === "final") && this.bestTrip === Infinity;
      if (waitingForClock) return;
      const began = s.state === "live" && this.score?.state !== "live";
      this.score = s;
      // A page in the background sleeps. This wakes the server's memory of it, and the name of the tab calls its owner.
      if (began) {
        void this.beat();
        call();
      }
      if (s.state !== "waiting" && !s.bot) this.peer ??= new Peer(duelId, s.seat, (sample) => this.onSample(sample));
      this.onScore(s);
    };
    const readWords = () => {
      const w = words.localQueryResult();
      if (w) this.onWords((this.words = w as Word[]));
    };
    this.off.push(score.onUpdate(readScore), words.onUpdate(readWords));
    const tick = async () => {
      await this.beat();
      if (waitingForClock && this.bestTrip !== Infinity) readScore();
    };
    const timer = setInterval(() => void tick(), BEAT_MS);
    this.off.push(() => {
      waitingForClock = false;
      clearInterval(timer);
    });
    void tick();
  }

  static async open(kind: "find" | "host" | "join" | "again", nickname: string, code: string, last: Id<"duels"> | null): Promise<DuelLine | null> {
    const who = { me, nickname, outfit: shownOutfit() };
    const made = await (kind === "again" && last ? convex.mutation(api.duels.again, { ...who, duelId: last }) : kind === "join" ? convex.mutation(api.duels.join, { ...who, code }) : convex.mutation(kind === "find" ? api.duels.find : api.duels.host, who));
    return made && new DuelLine(made.duelId, made.code);
  }

  private async beat(): Promise<void> {
    const sent = performance.now();
    const clock = await convex.mutation(api.duels.beat, { duelId: this.duelId, me }).catch(() => null);
    const trip = performance.now() - sent;
    // The quickest answer gives the best guess of the other clock.
    if (clock === null) return;
    // Some computers pause the monotonic clock during sleep. Learn a fresh offset on wake.
    if (trip > this.bestTrip && (trip > 1000 || Math.abs(clock - this.now()) < 1500)) return;
    this.bestTrip = trip;
    this.skew = clock - (sent + trip / 2);
  }

  now = (): number => performance.now() + this.skew;

  invite(): void {
    void convex.mutation(api.duels.invite, { duelId: this.duelId, me }).catch(() => {});
  }

  /** The next word came from the crowd. */
  private caught: { text: string; id: Id<"shouts"> } | null = null;
  credit(text: string, id: Id<"shouts">): void {
    this.caught = { text, id };
    void convex.mutation(api.crowd.grab, { me, shoutId: id }).catch(() => {});
  }

  async say(shout: string, bot: boolean, spot: number[]): Promise<Reply> {
    const shoutId = !bot && this.caught?.text === shout ? this.caught.id : undefined;
    if (shoutId) this.caught = null;
    const began = performance.now();
    const reply = await patient<Reply, Reply>(convex.action(api.duelWords.say, { duelId: this.duelId, me, shout, bot, spot, ...(shoutId ? { shoutId } : {}) }), 7000, { status: "offline" });
    if (!bot) timeShout("duel", began, reply.status);
    return reply;
  }

  async land(word: string, share: number, spot: number[]): Promise<void> {
    await patient(convex.mutation(api.duelBlows.land, { duelId: this.duelId, me, castId: word as Id<"casts">, share, spot }), 8000, null).catch(() => null);
  }

  async outplay(word: string, how: "dodge" | "parry"): Promise<void> {
    await patient(convex.mutation(api.duelBlows.outplay, { duelId: this.duelId, me, castId: word as Id<"casts">, how }), 8000, null).catch(() => null);
  }

  take(word: string, bot: boolean): Promise<boolean> {
    return patient(convex.mutation(api.duelItems.take, { duelId: this.duelId, me, castId: word as Id<"casts">, bot }), 6000, false).catch(() => false);
  }

  async punch(step: number, bot: boolean): Promise<void> {
    await patient(convex.mutation(api.duelItems.punch, { duelId: this.duelId, me, step, bot }), 8000, null).catch(() => null);
  }
  putOut(bot: boolean): void {
    void convex.mutation(api.duelAils.putOut, { duelId: this.duelId, me, bot }).catch(() => {});
  }
  push(force: number, bot: boolean): void {
    void convex.mutation(api.duelClash.push, { duelId: this.duelId, me, force, bot }).catch(() => {});
  }

  async hit(word: string, hits: number, upto: number, spot: number[]): Promise<void> {
    await patient(convex.mutation(api.duelItems.hit, { duelId: this.duelId, me, castId: word as Id<"casts">, hits, upto, spot }), 8000, null).catch(() => null);
  }

  async slip(word: string, how: "dodge" | "parry", upto: number, spot: number[]): Promise<void> {
    await patient(convex.mutation(api.duelItems.outplay, { duelId: this.duelId, me, castId: word as Id<"casts">, how, upto, spot }), 8000, null).catch(() => null);
  }

  move(sample: number[]): void {
    this.peer?.send(sample);
  }

  /** Are the two browsers talking directly? */
  get direct(): boolean {
    return this.peer?.direct ?? false;
  }

  /** Puts the photo of the losing character on the interview. The first one to arrive stays. */
  async hang(photo: Blob): Promise<void> {
    const url = await convex.mutation(api.headshots.booth, { duelId: this.duelId, me });
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: photo });
    const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
    await convex.mutation(api.headshots.hang, { duelId: this.duelId, me, fileId: storageId });
  }

  close(): void {
    for (const off of this.off) off();
    this.peer?.close();
    if (this.score?.state !== "over") void convex.mutation(api.duels.leave, { duelId: this.duelId, me }).catch(() => {});
  }
}
