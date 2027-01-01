import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Line, Reply, Score, Word } from "../engine/duel/types";
import { BEAT_MS, QUIET_MS, REMATCH } from "../../shared/duel";
import type { Level } from "../../shared/level";
import { shownOutfit } from "./closet";
import { convex, me, patient } from "./backend";
import type { Home } from "./home";
import { HOME } from "./home/store";
import { Mesh } from "./mesh";
import { Pages } from "./pages";
import { Peer } from "./peer";
import { pulse } from "./pulse";
import { timeShout } from "./watchdog";

/** How often this browser looks whether it is time for a heartbeat, or whether a rival has gone quiet. */
const LOOK_MS = 2500;
/** The first heartbeats come quickly, because the best of a few answers sets the clock. */
const FIRST = 4;
/** Before the first bell nobody can move, so nothing has to take the long way until this many milliseconds before it. */
const EARLY_MS = 600;
/** A question about a rival is not repeated sooner. */
const ASK_MS = 8000;
/** How a match begins: with a stranger, in a ring of six, with a friend, the same person again, the practice bot, or a dummy that stands still. */
export type Way = "find" | "rumble" | "host" | "join" | "again" | "bot" | "train";
/** The server, or this browser itself for a match that has nobody but bots in it. */
export type Server = Pick<Home, "mutation" | "query" | "watchQuery">;
const athome = (duelId: Id<"duels">): boolean => duelId.startsWith(HOME);
let opened: Home | undefined;
/** Only downloaded by whoever fights a bot. Null when that fails, for example because the game was just updated. Then the server plays such a match, as it always did. */
const arena = async (): Promise<Home | null> => (opened ??= (await import("./home").catch(() => null))?.home) ?? null;
/** After the last moment in which somebody could still join a rumble, it moves into the browser of whoever is alone. Not more often than `least`. */
const MOVE_MS = { after: 100, least: 250 };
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
  /** Is somebody looking for this place right now? */
  private findable = true;
  private peer: Peer | null = null;
  private mesh: Mesh | null = null;
  private off: (() => void)[] = [];
  private closed = false;
  /** Server time at performance.now() zero. Changing the wall clock cannot move the bell. */
  private skew = Date.now() - performance.now();
  private bestTrip = Infinity;
  /** Heartbeats so far, when the last one went out, and whether the server is waiting for one right now. */
  private beats = 0;
  private beatAt = -Infinity;
  private wanted = false;
  /** Wall clock minus the clock of the page. It jumps when the computer has slept. */
  private drift = Date.now() - performance.now();
  /** When the server was last asked about each silent seat. */
  private asked = new Map<number, number>();
  /** Words of this browser that the AI is looking at. */
  private pending = new Map<string, (reply: Reply) => void>();

  /** Runs again when a match that waited on the server goes on in this browser: it has a new id then. */
  onMoved: () => void = () => {};
  private moving: ReturnType<typeof setTimeout> | undefined;

  private constructor(private server: Server, public duelId: Id<"duels">, readonly code: string, private nickname: string) {
    this.attach();
  }

  private attach(): void {
    const { duelId, server } = this;
    // Everybody in the ring asks the same two questions, so the server answers them once. Only the seat is personal.
    const score = server.watchQuery(api.duels.watch, { duelId });
    const place = server.watchQuery(api.duels.seat, { duelId, me });
    const words = new Pages(server, duelId, () => readWords());
    let waitingForClock = false, on = true;
    const readScore = () => {
      const seen = score.localQueryResult(), seat = place.localQueryResult();
      if ((seen === null || seat === null) && (!this.score || this.score.state === "waiting")) return this.onLost();
      if (!seen || seat === undefined || seat === null) return;
      const { asks, open, said, opens, ...rest } = seen, s: Score = { ...rest, seat, rematch: asks === 1 - seat };
      this.findable = open || seen.rumble || seen.code.startsWith(REMATCH);
      // No countdown or movement until the first clock sample, even on a fast subscription.
      waitingForClock = (s.state === "live" || s.state === "final") && this.bestTrip === Infinity;
      if (waitingForClock) return;
      if (s.state !== "waiting") words.follow(said, opens, s.state === "over" ? 0 : s.rumble ? 2 : 1);
      const began = s.state === "live" && this.score?.state !== "live";
      this.score = s;
      // The other browser hears nothing from here and has asked the server.
      const wanted = seen.players[seat]?.missed ?? false;
      if (began || (wanted && !this.wanted)) void this.beat();
      this.wanted = wanted;
      if (s.state === "over") {
        stopBeat();
        this.hangUp();
      } else if (s.state !== "waiting" && s.rumble) {
        this.mesh ??= new Mesh(duelId, (...news) => this.onSample(...news));
        this.mesh.update(s);
      } else if (s.state !== "waiting" && !s.bot) this.peer ??= new Peer(duelId, s.seat, (sample) => this.onSample(1 - s.seat, s.seat, sample, this.peer?.direct ? 110 : 420));
      this.expect();
      this.onScore(s);
    };
    const readWords = () => {
      const w = words.words();
      if (!w) return;
      this.onWords((this.words = w));
      for (const word of this.words) this.settle(word);
    };
    const tick = async () => {
      if (this.score?.state === "over") return;
      this.listen();
      if (this.due()) await this.beat();
      if (!on) return;
      if (waitingForClock && this.bestTrip !== Infinity) readScore();
      // The clock is better known now.
      else this.expect();
    };
    const stopBeat = pulse(LOOK_MS, () => void tick());
    const unwatch = [score.onUpdate(readScore), place.onUpdate(readScore), () => words.close()];
    this.off.push(() => {
      waitingForClock = on = false;
      for (const stop of unwatch) stop();
      stopBeat();
    });
    // Resuming can have a cached score and no further changes, especially on the result card.
    readScore();
    readWords();
    void tick();
  }

  private detach(): void {
    for (const off of this.off.splice(0)) off();
    clearTimeout(this.moving);
    this.moving = undefined;
  }

  static async open(kind: Way, nickname: string, code: string, last: Id<"duels"> | null): Promise<DuelLine | null> {
    const who = { me, nickname, outfit: shownOutfit() };
    const home = kind === "bot" || kind === "train" || (kind === "again" && last && athome(last)) ? await arena() : null;
    if (home) {
      if (kind !== "again") await home.fresh();
      const made = await (kind === "again" ? home.mutation(api.duels.again, { ...who, duelId: last! }) : home.mutation(api.duels.host, who));
      if (kind === "again") await home.only(made.duelId);
      return new DuelLine(home, made.duelId, made.code, nickname);
    }
    const made = await (kind === "again" && last ? convex.mutation(api.duels.again, { ...who, duelId: last }) : kind === "join" ? convex.mutation(api.duels.join, { ...who, code }) : convex.mutation(kind === "find" ? api.duels.find : kind === "rumble" ? api.rumble.find : api.duels.host, who));
    return made && new DuelLine(convex, made.duelId, made.code, nickname);
  }

  static async resume(duelId: Id<"duels">, nickname: string): Promise<DuelLine | null> {
    const server: Server | null = athome(duelId) ? await arena() : convex;
    if (!server) return null;
    const [score, seat] = await Promise.all([server.query(api.duels.watch, { duelId }), server.query(api.duels.seat, { duelId, me })]);
    return score && seat !== null ? new DuelLine(server, duelId, score.code, nickname) : null;
  }

  /** Alone in a rumble that still waits: when the bots are due, it moves into this browser. */
  private expect(): void {
    clearTimeout(this.moving);
    const { score } = this, fillAt = score?.state === "waiting" && score.players.length === 1 ? score.fillAt : null;
    if (fillAt === null || this.home || this.bestTrip === Infinity) return;
    this.moving = setTimeout(() => void this.settleIn(fillAt).catch(() => {}), Math.max(MOVE_MS.least, fillAt - this.now() + MOVE_MS.after));
    void arena();
  }

  private get home(): boolean {
    return athome(this.duelId);
  }

  /** Nobody has come, so bots will. The match goes on in this browser: false if somebody sits down in this very moment, null if it has to stay on the server. */
  private async settleIn(fillAt?: number): Promise<boolean | null> {
    const home = await arena();
    if (this.closed) return false;
    if (!home) return null;
    this.detach();
    const free = await convex.mutation(api.duels.withdraw, { duelId: this.duelId, me }).catch(() => false);
    if (this.closed) return false;
    if (free) {
      await home.fresh();
      if (this.closed) return false;
      const who = { me, nickname: this.nickname, outfit: shownOutfit() }, at = fillAt === undefined ? 0 : Date.now() + fillAt - this.now();
      const made = await home.mutation(fillAt === undefined ? api.duels.host : api.rumble.find, who);
      if (fillAt !== undefined) await home.fillAt(made.duelId, at);
      // They changed their mind in the meantime, and nobody else would clean up.
      if (this.closed) return void home.mutation(api.duels.leave, { duelId: made.duelId, me }).catch(() => {}), false;
      this.server = home;
      this.duelId = made.duelId;
      this.score = null;
      this.bestTrip = Infinity;
      this.beats = 0;
      this.skew = Date.now() - performance.now();
      this.onMoved();
    }
    this.attach();
    return free;
  }

  /** Strangers only find somebody who is there, so a waiting player shows it all the time. In a match it is enough now and then. */
  private due(): boolean {
    const drift = Date.now() - performance.now(), slept = Math.abs(drift - this.drift) > 1000;
    this.drift = drift;
    const often = this.beats < FIRST || slept || !this.score || (this.score.state === "waiting" && this.findable);
    return often || performance.now() - this.beatAt >= BEAT_MS;
  }

  /** Asks the server about a rival who has gone quiet. They lose if their browser does not answer. */
  private listen(): void {
    const s = this.score, now = performance.now();
    if (!s || (s.state !== "live" && s.state !== "final") || s.bot) return;
    const people = s.players.flatMap((p, seat) => (seat !== s.seat && p.level === null && !p.gone ? [seat] : []));
    people.forEach((seat) => {
      // In a rumble one question is enough, so not everybody asks at the same moment.
      const rank = s.rumble ? people.filter((other) => other !== seat).concat(s.seat).sort((a, b) => a - b).indexOf(s.seat) : 0;
      const quiet = this.mesh ? this.mesh.silence(seat) : this.peer && now - this.peer.heardAt;
      if (!quiet || quiet < QUIET_MS + rank * 1500 || now - (this.asked.get(seat) ?? -Infinity) < ASK_MS) return;
      if (s.rumble && s.players[seat]!.place !== null && seat !== s.keeper) return;
      this.asked.set(seat, now);
      void convex.mutation(api.duels.missing, { duelId: this.duelId, me, seat }).catch(() => {});
    });
  }

  private async beat(): Promise<void> {
    const sent = (this.beatAt = performance.now());
    this.beats++;
    const clock = await this.server.mutation(api.duels.beat, { duelId: this.duelId, me }).catch(() => null);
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
  async invite(level: Level, training = false): Promise<void> {
    if (!this.home && (await this.settleIn()) === false) return;
    void this.server.mutation(api.duels.invite, { duelId: this.duelId, me, level, ...(training && { training }) }).catch(() => {});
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
    const said = this.server.mutation(api.duelWords.call, { duelId: this.duelId, me, shout, spot, ...this.voice(as), ...(this.score?.rumble && { target }) });
    // A word that nobody has said before goes to the AI. Its answer comes with the words.
    const answer = said.then((r) => (r.status === "forging" ? new Promise<Reply>((resolve) => {
      this.pending.set(r.castId, resolve);
      for (const word of this.words) this.settle(word);
    }) : r));
    const reply = await patient<Reply, Reply>(answer, 7000, { status: "offline" });
    if (as === this.score?.seat) timeShout("duel", began, reply.status);
    return reply;
  }

  private settle(word: Word): void {
    const resolve = this.pending.get(word.id);
    if (!resolve || word.state === "forging") return;
    this.pending.delete(word.id);
    resolve(word.state === "ready" ? { status: "said" } : (word.answer ?? { status: "refused" }));
  }

  async land(word: string, as: number, share: number, spot: number[]): Promise<void> {
    await patient(this.server.mutation(api.duelBlows.land, { duelId: this.duelId, me, castId: word as Id<"casts">, share, spot, ...this.body(as) }), 8000, null).catch(() => null);
  }

  saw(on: number, casts: [string, number][], fists: number): void {
    if (this.home) return;
    void convex.mutation(api.witness.saw, { duelId: this.duelId, me, casts: casts.map(([cast, seen]) => ({ cast: cast as Id<"casts">, seen })), fists, ...(this.score?.rumble && { target: on }) }).catch(() => {});
  }

  async outplay(word: string, as: number, how: "dodge" | "parry"): Promise<void> {
    await patient(this.server.mutation(api.duelBlows.outplay, { duelId: this.duelId, me, castId: word as Id<"casts">, how, ...this.body(as) }), 8000, null).catch(() => null);
  }

  take(word: string, as: number): Promise<boolean> {
    return patient(this.server.mutation(api.duelItems.take, { duelId: this.duelId, me, castId: word as Id<"casts">, ...this.voice(as) }), 6000, false).catch(() => false);
  }

  async punch(step: number, as: number, by: number): Promise<void> {
    await patient(this.server.mutation(api.duelItems.punch, { duelId: this.duelId, me, step, round: this.score?.round, ...this.voice(as), ...(this.score?.rumble && { by }) }), 8000, null).catch(() => null);
  }
  putOut(as: number): void {
    void this.server.mutation(api.duelAils.putOut, { duelId: this.duelId, me, round: this.score?.round, ...this.voice(as) }).catch(() => {});
  }
  push(force: number, as: number): void {
    void this.server.mutation(api.duelClash.push, { duelId: this.duelId, me, force, bot: as !== this.score?.seat, at: this.score?.struggle?.at }).catch(() => {});
  }

  async hit(word: string, as: number, hits: number, upto: number, spot: number[]): Promise<void> {
    await patient(this.server.mutation(api.duelItems.hit, { duelId: this.duelId, me, castId: word as Id<"casts">, hits, upto, spot, ...this.body(as) }), 8000, null).catch(() => null);
  }

  async slip(word: string, as: number, how: "dodge" | "parry", upto: number, spot: number[]): Promise<void> {
    await patient(this.server.mutation(api.duelItems.outplay, { duelId: this.duelId, me, castId: word as Id<"casts">, how, upto, spot, ...this.body(as) }), 8000, null).catch(() => null);
  }

  move(as: number, foe: number, sample: number[]): void {
    const s = this.score, relay = !s || s.round > 1 || this.now() > s.since - EARLY_MS;
    if (this.mesh) this.mesh.move(as, foe, sample, relay);
    else if (as === s?.seat) this.peer?.send(sample, relay);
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
    return patient(this.server.mutation(api.duels.leave, { duelId: this.duelId, me }).then(() => true), 4000, false);
  }

  /** The page is closing, or reloading: nobody can tell yet. The server only wants to know in the middle of a fight. */
  static away(duelId: Id<"duels">, fighting = true): void {
    if (athome(duelId)) return opened?.save();
    if (!fighting) return;
    // The open connection dies with the page, often before the message is out. The browser finishes this request alone.
    const body = JSON.stringify({ path: "duels:away", args: { duelId, me }, format: "json" });
    void fetch(`${convex.url}/api/mutation`, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body }).catch(() => {});
  }

  /** The first sign of life after a reload, long before the arena is built again. */
  static back(duelId: Id<"duels">): void {
    if (athome(duelId)) return;
    void convex.mutation(api.duels.beat, { duelId, me }).catch(() => {});
  }

  private hangUp(): void {
    this.peer?.close();
    this.mesh?.close();
    this.peer = this.mesh = null;
  }

  close(forfeit = true): void {
    this.closed = true;
    this.detach();
    this.hangUp();
    if (forfeit && this.score?.state !== "over") void this.server.mutation(api.duels.leave, { duelId: this.duelId, me }).catch(() => {});
  }
}
