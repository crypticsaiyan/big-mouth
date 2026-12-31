import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Line, Reply, Score, Word } from "../engine/duel/types";
import type { Level } from "../../shared/level";
import { shownOutfit } from "./closet";
import { convex, me, patient } from "./backend";
import { Mesh } from "./mesh";
import { Peer } from "./peer";
import { pulse } from "./pulse";
import { timeShout } from "./watchdog";

const BEAT_MS = 2500;
/** How a match begins: with a stranger, in a ring of six, with a friend, the same person again, the practice bot, or a dummy that stands still. */
export type Way = "find" | "rumble" | "host" | "join" | "again" | "bot" | "train";
export const DECLINED = JSON.stringify({ kind: "decline" });

/** One match as this browser sees it: live score and words from Convex, movement from the other browser. */
export class DuelLine implements Line {
  score: Score | null = null;
  words: Word[] = [];
  onScore: (score: Score) => void = () => {};
  onWords: (words: Word[]) => void = () => {};
  /** The place in the waiting room is gone: this browser was silent for too long. */
  onLost: () => void = () => {};
  /** News of a fighter: its seat, the seat it goes for, and by how many milliseconds the picture should stay behind. */
  onSample: (seat: number, foe: number, sample: number[], delay: number) => void = () => {};
  private peer: Peer | null = null;
  private mesh: Mesh | null = null;
  private off: (() => void)[] = [];
  /** Server time at performance.now() zero. Changing the wall clock cannot move the bell. */
  private skew = Date.now() - performance.now();
  private bestTrip = Infinity;

  private constructor(readonly duelId: Id<"duels">, readonly code: string) {
    const score = convex.watchQuery(api.duels.watch, { duelId, me });
    const words = convex.watchQuery(api.duelWords.recent, { duelId, me });
    let waitingForClock = false;
    const readScore = () => {
      const s = score.localQueryResult();
      if (s === null && (!this.score || this.score.state === "waiting")) return this.onLost();
      if (!s) return;
      // No countdown or movement until the first clock sample, even on a fast subscription.
      waitingForClock = (s.state === "live" || s.state === "final") && this.bestTrip === Infinity;
      if (waitingForClock) return;
      const began = s.state === "live" && this.score?.state !== "live";
      this.score = s;
      if (began) void this.beat();
      if (s.state === "over") {
        stopBeat();
        this.hangUp();
      } else if (s.state !== "waiting" && s.rumble) {
        this.mesh ??= new Mesh(duelId, (...news) => this.onSample(...news));
        this.mesh.update(s);
      } else if (s.state !== "waiting" && !s.bot) this.peer ??= new Peer(duelId, s.seat, (sample) => this.onSample(1 - s.seat, s.seat, sample, this.peer?.direct ? 110 : 420));
      this.onScore(s);
    };
    const readWords = () => {
      const w = words.localQueryResult();
      if (w) this.onWords((this.words = w as Word[]));
    };
    const tick = async () => {
      if (this.score?.state === "over") return;
      await this.beat();
      if (waitingForClock && this.bestTrip !== Infinity) readScore();
    };
    const stopBeat = pulse(BEAT_MS, () => void tick());
    const unwatch = score.onUpdate(readScore);
    this.off.push(() => {
      waitingForClock = false;
      unwatch();
      stopBeat();
    });
    this.off.push(words.onUpdate(readWords));
    // Resuming can have a cached score and no further changes, especially on the result card.
    readScore();
    readWords();
    void tick();
  }

  static async open(kind: Way, nickname: string, code: string, last: Id<"duels"> | null): Promise<DuelLine | null> {
    const who = { me, nickname, outfit: shownOutfit() };
    const made = await (kind === "again" && last ? convex.mutation(api.duels.again, { ...who, duelId: last }) : kind === "join" ? convex.mutation(api.duels.join, { ...who, code }) : convex.mutation(kind === "find" ? api.duels.find : kind === "rumble" ? api.rumble.find : api.duels.host, who));
    return made && new DuelLine(made.duelId, made.code);
  }

  static async resume(duelId: Id<"duels">): Promise<DuelLine | null> {
    const score = await convex.query(api.duels.watch, { duelId, me });
    return score && new DuelLine(duelId, score.code);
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

  /** A bot of this level takes the empty seat, or a dummy that stands still. */
  invite(level: Level, training = false): void {
    void convex.mutation(api.duels.invite, { duelId: this.duelId, me, level, ...(training && { training }) }).catch(() => {});
  }

  /** Who speaks. In a match between two the server only wants to know whether it is the bot, as it always did. */
  private voice(as: number): { bot: boolean; as?: number } {
    return this.score?.rumble ? { bot: false, as } : { bot: as !== this.score?.seat };
  }
  /** Whose body it is about. Between two, the server knows that from the word. */
  private body(as: number): { as?: number } {
    return this.score?.rumble ? { as } : {};
  }

  async say(shout: string, as: number, target: number, spot: number[]): Promise<Reply> {
    const began = performance.now();
    const reply = await patient<Reply, Reply>(convex.action(api.duelWords.say, { duelId: this.duelId, me, shout, spot, ...this.voice(as), ...(this.score?.rumble && { target }) }), 7000, { status: "offline" });
    if (as === this.score?.seat) timeShout("duel", began, reply.status);
    return reply;
  }

  async land(word: string, as: number, share: number, spot: number[]): Promise<void> {
    await patient(convex.mutation(api.duelBlows.land, { duelId: this.duelId, me, castId: word as Id<"casts">, share, spot, ...this.body(as) }), 8000, null).catch(() => null);
  }

  saw(on: number, casts: [string, number][], fists: number): void {
    void convex.mutation(api.witness.saw, { duelId: this.duelId, me, casts: casts.map(([cast, seen]) => ({ cast: cast as Id<"casts">, seen })), fists, ...(this.score?.rumble && { target: on }) }).catch(() => {});
  }

  async outplay(word: string, as: number, how: "dodge" | "parry"): Promise<void> {
    await patient(convex.mutation(api.duelBlows.outplay, { duelId: this.duelId, me, castId: word as Id<"casts">, how, ...this.body(as) }), 8000, null).catch(() => null);
  }

  take(word: string, as: number): Promise<boolean> {
    return patient(convex.mutation(api.duelItems.take, { duelId: this.duelId, me, castId: word as Id<"casts">, ...this.voice(as) }), 6000, false).catch(() => false);
  }

  async punch(step: number, as: number, by: number): Promise<void> {
    await patient(convex.mutation(api.duelItems.punch, { duelId: this.duelId, me, step, round: this.score?.round, ...this.voice(as), ...(this.score?.rumble && { by }) }), 8000, null).catch(() => null);
  }
  putOut(as: number): void {
    void convex.mutation(api.duelAils.putOut, { duelId: this.duelId, me, round: this.score?.round, ...this.voice(as) }).catch(() => {});
  }
  push(force: number, as: number): void {
    void convex.mutation(api.duelClash.push, { duelId: this.duelId, me, force, bot: as !== this.score?.seat, at: this.score?.struggle?.at }).catch(() => {});
  }

  async hit(word: string, as: number, hits: number, upto: number, spot: number[]): Promise<void> {
    await patient(convex.mutation(api.duelItems.hit, { duelId: this.duelId, me, castId: word as Id<"casts">, hits, upto, spot, ...this.body(as) }), 8000, null).catch(() => null);
  }

  async slip(word: string, as: number, how: "dodge" | "parry", upto: number, spot: number[]): Promise<void> {
    await patient(convex.mutation(api.duelItems.outplay, { duelId: this.duelId, me, castId: word as Id<"casts">, how, upto, spot, ...this.body(as) }), 8000, null).catch(() => null);
  }

  move(as: number, foe: number, sample: number[]): void {
    if (this.mesh) this.mesh.move(as, foe, sample);
    else if (as === this.score?.seat) this.peer?.send(sample);
  }

  /** Are the two browsers talking directly? */
  get direct(): boolean {
    return this.mesh?.direct ?? this.peer?.direct ?? false;
  }

  /** A rematch request may come after this player has already moved on. */
  decline(previous?: Id<"duels">): void {
    const duelId = this.score?.state === "over" ? this.duelId : previous;
    if (!duelId || this.score?.walkover || this.score?.bot || this.score?.rumble) return;
    void convex.mutation(api.signals.send, { duelId, me, data: DECLINED }).catch(() => {});
  }

  /** Gives the match away but stays in the seat, so the result still comes. False if the arena did not hear it. */
  resign(): Promise<boolean> {
    return patient(convex.mutation(api.duels.leave, { duelId: this.duelId, me }).then(() => true), 4000, false);
  }

  /** The page is closing, or reloading: nobody can tell yet. */
  static away(duelId: Id<"duels">): void {
    // The open connection dies with the page, often before the message is out. The browser finishes this request alone.
    const body = JSON.stringify({ path: "duels:away", args: { duelId, me }, format: "json" });
    void fetch(`${convex.url}/api/mutation`, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body }).catch(() => {});
  }

  /** The first sign of life after a reload, long before the arena is built again. */
  static back(duelId: Id<"duels">): void {
    void convex.mutation(api.duels.beat, { duelId, me }).catch(() => {});
  }

  private hangUp(): void {
    this.peer?.close();
    this.mesh?.close();
    this.peer = this.mesh = null;
  }

  close(forfeit = true): void {
    for (const off of this.off) off();
    this.hangUp();
    if (forfeit && this.score?.state !== "over") void convex.mutation(api.duels.leave, { duelId: this.duelId, me }).catch(() => {});
  }
}
