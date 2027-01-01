import { getFunctionName, type FunctionReference } from "convex/server";
import { api, internal } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import * as duelAils from "../../../convex/duelAils.ts?home";
import * as duelBlows from "../../../convex/duelBlows.ts?home";
import * as duelClash from "../../../convex/duelClash.ts?home";
import * as duelItems from "../../../convex/duelItems.ts?home";
import * as duels from "../../../convex/duels.ts?home";
import * as duelWords from "../../../convex/duelWords.ts?home";
import * as rumble from "../../../convex/rumble.ts?home";
import { cleanShout, ideaKey } from "../../../shared/idea";
import { KIT } from "../../../shared/recipe";
import { hinted, senseOf } from "../../../shared/sense";
import { asAttack } from "../../../shared/temper";
import { wordWeapon } from "../../../shared/wordWeapon";
import { convex, me, patient } from "../backend";
import { invent } from "../invent";
import { Store, type Row } from "./store";

const RULES: Record<string, Record<string, unknown>> = { duelAils, duelBlows, duelClash, duelItems, duels, duelWords, rumble };
/** Longer than the AI takes. The word is given up after FORGE_MS in convex/duelWords.ts. */
const PATIENCE_MS = 9000;
const SAVED = "home";

interface Job { id: string; at: number; name: string; args: unknown }
interface Watch { name: string; args: unknown; text: string | undefined; value: unknown; calls: Set<() => void> }
interface Claim { castId: Id<"casts">; refund: Id<"_scheduled_functions">; key: string; shout: string; inventor: string }

/**
 * A match with nobody but bots needs no server to be fair. The rules in convex/ run here in the browser, on rows in memory:
 * no waiting for the network, and nothing to pay for. It offers what net/duelLine.ts uses of the Convex client, so the line
 * does not know the difference. Only words that nobody here knows still go to the real server.
 */
export class Home {
  private store = new Store();
  private jobs = new Map<string, Job>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private watches = new Set<Watch>();
  /** One transaction at a time, like on the server. */
  private turn: Promise<unknown> = Promise.resolve();
  /** The match that the server knows has begun, and the row it keeps for it. */
  private told: { duelId: string; row: Promise<Id<"practices"> | null> } | null = null;
  /** What was really said for each key, because "throw a baguette" is an attack and "baguette" is not. */
  private spoken = new Map<string, string>();

  private scheduler = {
    runAt: async (at: number, ref: FunctionReference<"mutation", "internal">, args: unknown): Promise<string> => {
      const job = { id: crypto.randomUUID(), at, name: getFunctionName(ref), args };
      this.plan(job);
      return job.id;
    },
    runAfter: (ms: number, ref: FunctionReference<"mutation", "internal">, args: unknown): Promise<string> => this.scheduler.runAt(Date.now() + ms, ref, args),
    cancel: async (id: string): Promise<void> => this.drop(id),
  };

  private plan(job: Job): void {
    this.jobs.set(job.id, job);
    this.timers.set(job.id, setTimeout(() => {
      // A question to the AI stays on the list until it is answered, so a reload asks again.
      if (job.name === "duelWords:later") return void this.ask(job.args as { claim: Claim; said: string }).catch(console.error).finally(() => this.drop(job.id));
      this.drop(job.id);
      void this.run(job.name, job.args).catch(console.error);
    }, Math.max(0, job.at - Date.now())));
  }
  private drop(id: string): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.jobs.delete(id);
  }

  private rule(name: string): (ctx: unknown, args: unknown) => Promise<unknown> {
    const [file, what] = name.split(":") as [string, string];
    return (RULES[file]![what] as { handler(ctx: unknown, args: unknown): Promise<unknown> }).handler;
  }

  private run<T>(name: string, args: unknown): Promise<T> {
    const done = this.turn.then(async () => {
      const back = this.store.mark(), planned = new Set(this.jobs.keys());
      try {
        const answer = await this.rule(name)({ db: this.store, scheduler: this.scheduler }, args);
        await this.news();
        return answer as T;
      } catch (error) {
        back();
        for (const id of this.jobs.keys()) if (!planned.has(id)) this.drop(id);
        throw error;
      }
    });
    this.turn = done.catch(() => {});
    return done;
  }

  mutation<F extends FunctionReference<"mutation">>(ref: F, args: F["_args"]): Promise<F["_returnType"]> {
    const name = getFunctionName(ref), { shout } = args as { shout?: string };
    if (name === "duelWords:call" && shout) this.spoken.set(ideaKey(cleanShout(shout)), shout);
    return this.run(name, args);
  }
  async query<F extends FunctionReference<"query">>(ref: F, args: F["_args"]): Promise<F["_returnType"]> {
    await this.turn;
    return this.rule(getFunctionName(ref))({ db: this.store }, args);
  }

  watchQuery<F extends FunctionReference<"query">>(ref: F, args: F["_args"]): { onUpdate(call: () => void): () => void; localQueryResult(): F["_returnType"] | undefined } {
    const watch: Watch = { name: getFunctionName(ref), args, text: undefined, value: undefined, calls: new Set() };
    return {
      onUpdate: (call) => {
        watch.calls.add(call);
        this.watches.add(watch);
        void this.turn.then(() => this.look(watch));
        return () => {
          watch.calls.delete(call);
          if (!watch.calls.size) this.watches.delete(watch);
        };
      },
      localQueryResult: () => watch.value,
    };
  }
  private async look(watch: Watch): Promise<void> {
    const value = await this.rule(watch.name)({ db: this.store }, watch.args), text = JSON.stringify(value);
    if (text === watch.text) return;
    watch.text = text;
    watch.value = JSON.parse(text);
    for (const call of watch.calls) call();
  }
  private async news(): Promise<void> {
    for (const watch of this.watches) await this.look(watch);
    const duel = (await this.store.query("duels").order("desc").first()) as unknown as Doc<"duels"> | null;
    if (duel) this.report(duel);
  }

  /** The server counts matches, remembers what was said, and lets whoever has really played vote for new moves. It hears of a match twice. */
  private report(duel: Doc<"duels">): void {
    if (duel.training || duel.state === "waiting") return;
    if (duel.state !== "over" && this.told?.duelId !== duel._id) this.told = { duelId: duel._id, row: convex.mutation(api.practice.begin, { me }).catch(() => null) };
    if (duel.state !== "over" || this.told?.duelId !== duel._id) return;
    const { row } = this.told, seat = duel.players.findIndex((p) => p.key === me);
    this.told = null;
    if (duel.walkover) return;
    void (async () => {
      // Read before anything else, because the next match clears the table.
      const diary = (await this.store.query("diaries").withIndex("by_duel", (q) => q.eq("duelId", duel._id).eq("seat", seat)).first()) as unknown as Doc<"diaries"> | null;
      const words = (diary?.words ?? []).slice(-16).map(({ key, hurts }) => ({ said: this.spoken.get(key) ?? key, hurts }));
      const id = await row;
      if (!id) return;
      await convex.mutation(api.practice.done, { me, id, won: duel.winner === seat, words, knockouts: duel.rumble ? duel.players[seat]!.kos : 1 });
    })().catch(() => {});
  }

  /** A word that is no known move. Somebody in the world may have invented it, otherwise the AI does now. */
  private async ask({ claim, said }: { claim: Claim; said: string }): Promise<void> {
    const { castId, refund, key, shout, inventor } = claim, sense = senseOf(said);
    // Without an answer the word itself becomes the weapon, if it sounds like one.
    const made = (await patient(invent(said, inventor), PATIENCE_MS, null)) ?? (sense === "valid" || hinted(said) ? { recipe: asAttack(wordWeapon(shout)), source: "word" as const, inventor: "", worldFirst: false } : "nonsense");
    const nothing = typeof made === "string";
    await this.run(getFunctionName(internal.duelWords.armed), { castId, refund, made: nothing ? null : { recipe: made.recipe as never, source: made.source, inventor: made.inventor, worldFirst: made.worldFirst }, nonsense: made === "nonsense" });
    // The next time nobody has to ask.
    if (!nothing && sense === "valid" && (made.source === "armory" || made.source === "forged")) await this.store.insert("weapons", { key, recipe: made.recipe, inventor: made.inventor, kit: KIT });
  }

  /** A rematch has begun. Whatever belongs to the matches before it can go. */
  async only(duelId: Id<"duels">): Promise<void> {
    await this.turn;
    this.store.keep(duelId);
  }

  /** Cleans up after earlier matches. A rematch needs the last one, see `only`. */
  async fresh(): Promise<void> {
    await this.turn;
    for (const id of this.jobs.keys()) this.drop(id);
    this.spoken.clear();
    this.store.clear("duels", "casts", "seats", "diaries", "heartbeats", "hotWords");
    const hot = await patient(convex.query(api.hotWords.today, {}), 700, null);
    if (hot) await this.store.insert("hotWords", { words: hot });
  }

  /** Bots take the empty places of this rumble at a moment that was promised before it moved here. */
  async fillAt(duelId: Id<"duels">, at: number): Promise<void> {
    await this.store.patch("duels", duelId, { fillAt: at });
    await this.scheduler.runAt(at + 5, internal.rumble.fill, { duelId, sure: true });
  }

  /** The page is closing. If it only loads again, the match goes on. */
  save(): void {
    const { told } = this;
    void told?.row.then((row) => told === this.told && row && sessionStorage.setItem(`${SAVED} row`, JSON.stringify({ duelId: told.duelId, row })));
    try {
      sessionStorage.setItem(SAVED, JSON.stringify({ tables: this.store.dump(), jobs: [...this.jobs.values()], spoken: [...this.spoken] }));
    } catch {
      // No room, or no storage at all. Then a reload ends the match.
    }
  }
  private load(): void {
    const saved = sessionStorage.getItem(SAVED);
    if (!saved) return;
    sessionStorage.removeItem(SAVED);
    const { tables, jobs, spoken } = JSON.parse(saved) as { tables: [string, Row[]][]; jobs: Job[]; spoken: [string, string][] };
    this.store.load(tables);
    this.spoken = new Map(spoken);
    for (const job of jobs) this.plan(job);
    const row = JSON.parse(sessionStorage.getItem(`${SAVED} row`) ?? "null") as { duelId: string; row: Id<"practices"> } | null;
    if (row) this.told = { duelId: row.duelId, row: Promise.resolve(row.row) };
  }

  /** Goes on with what the page before this one saved. */
  constructor() {
    try {
      this.load();
    } catch {
      sessionStorage.removeItem(SAVED);
    }
  }
}

export const home = new Home();
