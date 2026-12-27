import limiterTest from "@convex-dev/rate-limiter/test";
import workflowTest from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { LAWS } from "../shared/realm";
import { STRUGGLE } from "../shared/struggle";
import { LAST_WORD_MS, READY_MS, ROUND_SECONDS } from "../shared/duel";
import { FIRST_OUTFIT } from "../shared/outfit";
import { boostRecipe } from "../shared/boosts";
import { manaNow } from "../shared/mana";
import { moveRecipe } from "../shared/moves";
import { Track } from "../src/engine/duel/track";
import type { Runner } from "../src/engine/actors/runner";

const modules = import.meta.glob("../convex/**/*.ts");
const ANA = "player-key-ana-0123456789", BO = "player-key-bo-01234567890";
const as = (me: string) => ({ me, nickname: me === ANA ? "Ana" : "Bo", outfit: FIRST_OUTFIT });
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

/** Faults that were found by playing against the rules on purpose. */
describe("nobody is cheated by bad timing", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function ring() {
    const t = convexTest(schema, modules);
    limiterTest.register(t);
    workflowTest.register(t);
    const { duelId } = await t.mutation(api.duels.find, as(ANA));
    await t.mutation(api.duels.find, as(BO));
    later(READY_MS + 10);
    const patch = (change: (d: Doc<"duels">) => Partial<Doc<"duels">>) => t.run(async (ctx) => ctx.db.patch("duels", duelId, change((await ctx.db.get("duels", duelId))!)));
    const thrill = () => patch((d) => ({ players: d.players.map((p) => ({ ...p, hype: { used: 0, points: 100 }, mana: { left: 100, at: Date.now() } })) }));
    const score = async () => (await t.query(api.duels.watch, { duelId, me: ANA }))!;
    const words = () => t.query(api.duelWords.recent, { duelId });
    const say = (me: string, shout: string) => t.action(api.duelWords.say, { duelId, me, shout, bot: false });
    const land = async (me: string) => t.mutation(api.duelBlows.land, { duelId, me, castId: (await words()).at(-1)!.id, share: 1 });
    const take = (me: string, castId: Id<"casts">) => t.mutation(api.duelItems.take, { duelId, me, castId, bot: false });
    const final = async () => {
      await patch((d) => ({ players: [{ ...d.players[0]!, kos: 1 }, { ...d.players[1]!, hp: 1 }] }));
      await say(ANA, "uppercut");
      await land(BO);
      expect(await score()).toMatchObject({ state: "final", winner: 0 });
    };
    return { t, duelId, patch, thrill, score, words, say, land, take, final };
  }

  it("ignores an invalid share without changing either fighter", async () => {
    const r = await ring();
    await r.say(ANA, "uppercut");
    const castId = (await r.words())[0]!.id, before = await r.score();
    await r.t.mutation(api.duelBlows.land, { duelId: r.duelId, me: BO, castId, share: NaN });
    expect(await r.score()).toEqual(before);
    expect((await r.words())[0]!.landed).toBe(0);
  });

  it.each(["parry", "dodge"] as const)("a %s closes the attack even if a hit arrives later", async (how) => {
    const r = await ring();
    await r.say(ANA, "uppercut");
    await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: BO, castId: (await r.words())[0]!.id, how });
    await r.land(BO);
    expect((await r.score()).players[1]!.hp).toBe(100);
  });

  it("does not dodge a word already taken in full", async () => {
    const r = await ring();
    await r.say(ANA, "uppercut");
    await r.land(BO);
    const before = await r.score();
    await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: BO, castId: (await r.words())[0]!.id, how: "dodge" });
    expect(await r.score()).toEqual(before);
  });

  it("waits for a big word to go off before applying its damage", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "meteor strike");
    await r.land(BO);
    expect((await r.score()).players[1]!.hp).toBe(100);
    vi.setSystemTime((await r.words())[0]!.goesAt!);
    await r.land(BO);
    expect((await r.score()).players[1]!.hp).toBeLessThan(100);
  });

  it("counts a swing only once even if the sword changes hands and comes back", async () => {
    const r = await ring();
    await r.say(ANA, "katana");
    const castId = (await r.words())[0]!.id;
    await r.take(ANA, castId);
    const slip = (upto: number) => r.t.mutation(api.duelItems.outplay, { duelId: r.duelId, me: BO, castId, how: "parry", upto, spot: [2, 3] });
    await slip(1);
    await r.take(ANA, castId);
    const before = await r.score();
    await slip(1);
    await slip(NaN);
    expect((await r.words())[0]).toMatchObject({ holder: 0, used: 1 });
    expect(await r.score()).toEqual(before);
  });

  it("keeps the floor and the count usable after incomplete item reports", async () => {
    const r = await ring();
    await r.t.action(api.duelWords.say, { duelId: r.duelId, me: ANA, shout: "katana", bot: false, spot: [NaN] });
    const castId = (await r.words())[0]!.id;
    await r.take(ANA, castId);
    await r.t.mutation(api.duelItems.outplay, { duelId: r.duelId, me: BO, castId, how: "dodge", upto: NaN, spot: [] });
    expect((await r.words())[0]).toMatchObject({ used: 0, spot: null, outcome: null });
  });

  it("keeps a late clash packet from deciding the result while close is queued", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "meteor strike");
    await r.say(BO, "black hole");
    const { at } = (await r.score()).struggle!;
    const push = (force: number) => r.t.mutation(api.duelClash.push, { duelId: r.duelId, me: ANA, bot: false, force });
    vi.setSystemTime(at + 1000);
    await push(7);
    await push(NaN);
    vi.setSystemTime(at + STRUGGLE.ms + STRUGGLE.late + 1);
    await push(55);
    await r.t.mutation(internal.duelClash.close, { duelId: r.duelId, at });
    expect((await r.score()).struggle!.force).toEqual([7, 0]);
  });

  it("closes combat at the bell, before either heartbeat", async () => {
    const r = await ring();
    await r.say(ANA, "uppercut");
    vi.setSystemTime((await r.score()).since + ROUND_SECONDS * 1000);
    const before = await r.score();
    await r.land(BO);
    await r.t.mutation(api.duelItems.punch, { duelId: r.duelId, me: BO, step: 0, bot: false });
    expect(await r.score()).toEqual(before);
    expect(await r.say(BO, "fireball")).toEqual({ status: "closed" });
  });

  it("closes the last word at its deadline even between heartbeats", async () => {
    const r = await ring();
    await r.final();
    vi.setSystemTime((await r.score()).since + LAST_WORD_MS);
    expect(await r.say(ANA, "fireball")).toEqual({ status: "closed" });
  });

  it("releases an idea returned by the forge after the last bell", async () => {
    const r = await ring();
    await r.final();
    const claim = await r.t.mutation(internal.duelWords.claim, { duelId: r.duelId, me: ANA, shout: "flying cactus punch", bot: false });
    if (!("castId" in claim)) throw Error("Expected a new idea");
    vi.setSystemTime((await r.score()).since + LAST_WORD_MS);
    await r.t.mutation(internal.duelWords.armed, { castId: claim.castId, made: { recipe: moveRecipe("fireball")! as never, source: "word", worldFirst: false, inventor: "" } });
    expect((await r.words()).at(-1)!.state).toBe("refused");
    expect((await r.score()).usedKeys).not.toContain(claim.key);
  });

  it("treats two lethal burns on the same tick as a draw", async () => {
    const r = await ring();
    await r.patch((d) => ({ players: d.players.map((p) => ({ ...p, hp: 2, ails: [{ kind: "burn", until: Date.now() + 500 }] })) }));
    await r.t.mutation(internal.duelAils.tick, { duelId: r.duelId });
    expect(await r.score()).toMatchObject({ round: 2, players: [{ kos: 0 }, { kos: 0 }] });
  });

  it("does not let poison cancel out against the healing law", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "domain expansion");
    later(6000);
    await r.patch((d) => ({ players: [{ ...d.players[0]!, hp: 50, realm: { ...d.players[0]!.realm!, world: LAWS.findIndex((l) => l.heals) }, ails: [{ kind: "venom", until: Date.now() + 500 }] }, d.players[1]!] }));
    await r.t.mutation(internal.duelAils.tick, { duelId: r.duelId });
    expect((await r.score()).players[0]!.hp).toBe(49);
  });

  it("leaves frozen hands still until time returns", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(BO, "katana");
    const castId = (await r.words())[0]!.id;
    await r.say(ANA, "time stop");
    const { from, until } = (await r.score()).halt!;
    vi.setSystemTime(from + 1500);
    const punch = () => r.t.mutation(api.duelItems.punch, { duelId: r.duelId, me: ANA, bot: false, step: 0 });
    await punch();
    expect((await r.score()).players[0]!.hp).toBe(100);
    expect(await r.take(BO, castId)).toBe(false);
    vi.setSystemTime(until);
    expect(await r.take(BO, castId)).toBe(true);
  });

  it("pauses from the announced time even when the scheduler is late", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "time stop");
    const { from, until } = (await r.score()).halt!;
    await r.patch((d) => ({ players: [d.players[0]!, { ...d.players[1]!, mana: { left: 10, at: from }, boosts: [{ kind: "armor", until: from + 250 }] }] }));
    vi.setSystemTime(from + 500);
    await r.t.mutation(internal.duelAils.pause, { duelId: r.duelId, castId: (await r.words())[0]!.id });
    expect((await r.score()).players[1]).toMatchObject({ mana: { left: 10, at: until }, boosts: [{ kind: "armor", until: until + 250 }] });
  });

  it("reuses the same rematch for retries before and after the rival joins", async () => {
    const r = await ring();
    await r.t.mutation(api.duels.leave, { duelId: r.duelId, me: ANA });
    const again = (me: string) => r.t.mutation(api.duels.again, { ...as(me), duelId: r.duelId });
    const first = await again(ANA);
    expect(await again(ANA)).toEqual(first);
    expect(await again(BO)).toEqual(first);
    expect(await again(BO)).toEqual(first);
    expect(await r.t.query(api.duels.watch, { duelId: first.duelId, me: ANA })).toMatchObject({ state: "live" });
  });

  it("accepts pasted friend codes without whitespace", async () => {
    const r = await ring();
    const made = await r.t.mutation(api.duels.host, as(ANA));
    expect(await r.t.mutation(api.duels.join, { ...as(BO), code: " " + made.code.toLowerCase() + "\n" })).toEqual(made);
  });

  it("lets only the human connect to a practice match", async () => {
    const r = await ring();
    const { duelId } = await r.t.mutation(api.duels.host, as(ANA));
    await r.t.mutation(api.duels.invite, { duelId, me: ANA });
    expect(await r.t.query(api.duels.watch, { duelId, me: "bot" })).toBeNull();
    await expect(r.t.mutation(api.duels.beat, { duelId, me: "bot" })).rejects.toThrow();
  });

  it("counts only the new part of a long attack when armor expires", async () => {
    const r = await ring();
    await r.say(BO, "iron armor");
    await r.land(BO);
    await r.say(ANA, "uppercut");
    const cast = (await r.words()).at(-1)!, amount = cast.worth!.amount;
    const land = () => r.t.mutation(api.duelBlows.land, { duelId: r.duelId, me: BO, castId: cast.id, share: 0.5 });
    await land();
    const hp = (await r.score()).players[1]!.hp;
    later(11_000);
    await land();
    expect((await r.score()).players[1]!.hp).toBe(hp);
    await r.land(BO);
    expect((await r.score()).players[1]!.hp).toBe(hp - amount / 2);
  });

  it("cannot parry a completely landed blow or one's own guard", async () => {
    const r = await ring();
    await r.say(ANA, "uppercut");
    await r.land(BO);
    const parry = async (me: string) => r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me, castId: (await r.words()).at(-1)!.id, how: "parry" });
    await parry(BO);
    await r.say(BO, "force field");
    await parry(BO);
    expect((await r.words()).map((w) => w.outcome)).toEqual([null, null]);
  });

  it("pays for a mirror parry with the mirror", async () => {
    const r = await ring();
    await r.say(BO, "mirror");
    await r.land(BO);
    await r.say(ANA, "uppercut");
    await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: BO, castId: (await r.words()).at(-1)!.id, how: "parry" });
    expect((await r.score()).players[1]!.boosts).toEqual([]);
  });

  it("closes a delayed forge reply without charging mana or reporting a cast", async () => {
    const r = await ring();
    await r.thrill();
    const claim = await r.t.mutation(internal.duelWords.claim, { duelId: r.duelId, me: ANA, shout: "flying cactus punch", bot: false });
    if (!("castId" in claim)) throw Error("Expected a new idea");
    later(ROUND_SECONDS * 1000);
    const reply = await r.t.mutation(internal.duelWords.armed, { castId: claim.castId, made: { recipe: moveRecipe("fireball")! as never, source: "word", worldFirst: false, inventor: "" } });
    expect(reply).toEqual({ status: "closed" });
    expect((await r.score()).usedKeys).toEqual([]);
  });

  it("lets no third word take over a pending struggle", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "meteor strike");
    await r.say(BO, "black hole");
    const { at } = (await r.score()).struggle!;
    vi.setSystemTime(at + 100);
    expect(await r.say(ANA, "uppercut")).toEqual({ status: "closed" });
  });

  it("credits only a matching word from this fighter's own crowd", async () => {
    const r = await ring();
    await r.thrill();
    const claim = (shout: string, shoutId: Id<"shouts">) => r.t.mutation(internal.duelWords.claim, { duelId: r.duelId, me: ANA, shout, bot: false, shoutId });
    const suggestion = async (me: string, text: string) => {
      const code = await r.t.mutation(api.crowd.open, { me, nickname: "Host" });
      expect(await r.t.mutation(api.crowd.shout, { code, me: "guest", nickname: "Crowd", text })).toBe("thrown");
      return (await r.t.query(api.crowd.view, { code }))!.waiting[0]!.id;
    };
    const theirs = await suggestion(BO, "flying cactus punch"), ours = await suggestion(ANA, "toaster bomb");
    expect(await claim("flying cactus punch", theirs)).toMatchObject({ inventor: "Ana" });
    expect(await claim("rubber duck laser", ours)).toMatchObject({ inventor: "Ana" });
    expect(await claim("toaster bomb", ours)).toMatchObject({ inventor: "Crowd" });
  });

  it("does not leave a spent crowd suggestion on the phone", async () => {
    const r = await ring();
    const code = await r.t.mutation(api.crowd.open, { me: ANA, nickname: "Ana" });
    await r.t.mutation(api.crowd.report, { me: ANA, duelId: r.duelId, phase: "fight", bossId: "rustalot", health: 1, bossHealth: 1 });
    await r.t.mutation(api.crowd.shout, { code, me: "guest", nickname: "Crowd", text: "uppercut" });
    await r.say(BO, "uppercut");
    expect((await r.t.query(api.crowd.view, { code }))!.waiting).toEqual([]);
  });

  it("does not lose the winner's weapon from a bot interview after a disarm", async () => {
    const r = await ring();
    const { duelId } = await r.t.mutation(api.duels.host, as(ANA));
    await r.t.mutation(api.duels.invite, { duelId, me: ANA });
    later(READY_MS + 20);
    const say = (shout: string, bot = false) => r.t.action(api.duelWords.say, { duelId, me: ANA, shout, bot });
    await say("katana", true);
    const castId = (await r.t.query(api.duelWords.recent, { duelId }))[0]!.id;
    await r.t.mutation(api.duelItems.take, { duelId, me: ANA, castId, bot: false });
    await r.t.mutation(api.duelItems.hit, { duelId, me: ANA, castId, hits: 1, upto: 1 });
    await r.t.mutation(api.duelItems.outplay, { duelId, me: ANA, castId, how: "parry", upto: 2, spot: [1, 1] });
    await r.t.run((ctx) => ctx.db.patch("duels", duelId, { state: "final", winner: 0, since: Date.now() }));
    await say("fireball");
    const score = (await r.t.query(api.duels.watch, { duelId, me: ANA }))!;
    const evidence = await r.t.query(internal.script.evidence, { interviewId: score.interviewId! });
    expect(evidence.speaker.name).toBe(score.players[1]!.nickname);
    expect(evidence.exhibits.map((e) => e.name)).toEqual(["Fireball", "Katana"]);
  });

  it("sweeps the second batch of forgotten lobbies without waiting another hour", async () => {
    const r = await ring();
    const last = await r.t.run(async (ctx) => {
      const duel = (await ctx.db.get("duels", r.duelId))!;
      let id = r.duelId;
      for (let i = 0; i < 201; i++) id = await ctx.db.insert("duels", { code: String(i), open: true, state: "waiting", bot: false, players: [duel.players[0]!], usedKeys: [], round: 1, since: Date.now() });
      return id;
    });
    later(3600_500);
    await r.t.mutation(internal.sweep.matches, {});
    await r.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await r.t.run((ctx) => ctx.db.get("duels", last)))!.state).toBe("over");
  });

  it("gives simultaneous words, pickups, knockouts and last words a single result", async () => {
    const r = await ring();
    const replies = await Promise.all([r.say(ANA, "katana"), r.say(BO, "katana")]);
    expect(replies.map((a) => a.status).sort()).toEqual(["repeat", "said"]);
    const castId = (await r.words())[0]!.id;
    const takes = await Promise.all([r.take(ANA, castId), r.take(BO, castId)]);
    expect(takes.filter(Boolean)).toHaveLength(1);
    await r.patch((d) => ({ players: d.players.map((p) => ({ ...p, kos: 1, hp: 1 })) }));
    await Promise.all([ANA, BO].map((me) => r.t.mutation(api.duelItems.punch, { duelId: r.duelId, me, bot: false, step: 0 })));
    const result = await r.score();
    expect(result.state).toBe("final");
    expect(result.players.map((p) => p.kos).sort()).toEqual([1, 2]);
    const me = result.winner === 0 ? ANA : BO;
    const last = await Promise.all([r.say(me, "uppercut"), r.say(me, "fireball")]);
    expect(last.map((a) => a.status).sort()).toEqual(["closed", "said"]);
    expect((await r.score()).winner).toBe(result.winner);
    expect((await r.words()).filter((w) => w.final)).toHaveLength(1);
  });

  it("keeps a fast series of rematches paired across seat swaps", async () => {
    const r = await ring();
    let duelId = r.duelId;
    for (let i = 0; i < 12; i++) {
      later(6000);
      await r.t.mutation(api.duels.leave, { duelId, me: BO });
      const again = (me: string) => r.t.mutation(api.duels.again, { ...as(me), duelId });
      const [first, second] = await Promise.all(i % 2 ? [again(ANA), again(BO)] : [again(BO), again(ANA)]);
      expect(first).toEqual(second);
      expect(first.duelId).not.toBe(duelId);
      duelId = first.duelId;
      expect(await r.t.query(api.duels.watch, { duelId, me: ANA })).toMatchObject({ state: "live", round: 1, usedKeys: [] });
    }
  });

  it("keeps the scoreboard finite when a crowd report is incomplete", async () => {
    const r = await ring();
    const code = await r.t.mutation(api.crowd.open, { me: ANA, nickname: "Ana" });
    await r.t.mutation(api.crowd.report, { me: ANA, duelId: r.duelId, phase: "fight", bossId: "rustalot", health: NaN, bossHealth: 1.9 });
    expect(await r.t.query(api.crowd.view, { code })).toMatchObject({ health: 1, bossHealth: 1 });
  });

  it("does not disarm with a mirror twice", async () => {
    const r = await ring();
    await r.say(BO, "mirror");
    await r.land(BO);
    await r.say(ANA, "katana");
    const castId = (await r.words()).at(-1)!.id;
    await r.take(ANA, castId);
    await r.t.mutation(api.duelItems.outplay, { duelId: r.duelId, me: BO, castId, how: "parry", upto: 1, spot: [2, 3] });
    expect((await r.score()).players[1]!.boosts).toEqual([]);
  });

  it("never takes an item or puts out fire during the frozen part of a stop", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(BO, "katana");
    const castId = (await r.words())[0]!.id;
    await r.say(ANA, "time stop");
    vi.setSystemTime((await r.score()).halt!.from + 1500);
    await r.patch((d) => ({ players: [d.players[0]!, { ...d.players[1]!, ails: [{ kind: "burn", until: Date.now() + 2000 }] }] }));
    await r.t.mutation(api.duelAils.putOut, { duelId: r.duelId, me: BO, bot: false });
    expect((await r.score()).players[1]!.ails).toHaveLength(1);
    expect(await r.take(BO, castId)).toBe(false);
  });

  it("allows damage from a later wave even after dodging the first one", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "tsunami");
    const cast = (await r.words())[0]!;
    vi.setSystemTime(cast.goesAt! + 250);
    await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: BO, castId: cast.id, how: "dodge" });
    await r.t.mutation(api.duelBlows.land, { duelId: r.duelId, me: BO, castId: cast.id, share: 0.5 });
    expect((await r.score()).players[1]!.hp).toBeLessThan(100);
  });

  it.each(["alien abduction", "sonic boom", "lightning strike"])("blocks a manual parry during %s", async (shout) => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, shout);
    await r.land(BO);
    await r.say(ANA, "uppercut");
    const castId = (await r.words()).at(-1)!.id;
    await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: BO, castId, how: "parry" });
    expect((await r.words()).at(-1)!.outcome).toBeNull();
  });

  it("a mirror still reflects when the arms are tied", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(BO, "mirror");
    await r.land(BO);
    await r.say(ANA, "alien abduction");
    await r.land(BO);
    await r.say(ANA, "uppercut");
    const castId = (await r.words()).at(-1)!.id;
    await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: BO, castId, how: "parry" });
    expect((await r.words()).at(-1)!.outcome).toBe("parry");
  });

  it("cannot parry a sword during an abduction", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "katana");
    const castId = (await r.words())[0]!.id;
    await r.take(ANA, castId);
    await r.say(ANA, "alien abduction");
    await r.land(BO);
    await r.t.mutation(api.duelItems.outplay, { duelId: r.duelId, me: BO, castId, how: "parry", upto: 1, spot: [2, 3] });
    expect((await r.words())[0]!.holder).toBe(0);
  });

  it("keeps the winner who loses the connection before the last word", async () => {
    const r = await ring();
    await r.final();
    later(13_000);
    await r.t.mutation(api.duels.beat, { duelId: r.duelId, me: BO });
    expect(await r.score()).toMatchObject({ state: "over", winner: 0, walkover: false });
  });
  it("keeps the winner who leaves before the last word", async () => {
    const r = await ring();
    await r.final();
    await r.t.mutation(api.duels.leave, { duelId: r.duelId, me: ANA });
    expect(await r.score()).toMatchObject({ winner: 0 });
  });
  it.each([[6, 90, 1], [90, 6, 0], [6, 6, null]])("a draw at %i and %i health", async (a, b, wins) => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "domain expansion");
    await r.say(BO, "time stop");
    const { start, at } = (await r.score()).struggle!;
    await r.patch((d) => ({ players: d.players.map((p, i) => ({ ...p, hp: i ? b : a })), struggle: { ...d.struggle!, force: [Math.max(-start, 0), Math.max(start, 0)] } }));
    vi.setSystemTime(at + 5450);
    await r.t.mutation(internal.duelClash.close, { duelId: r.duelId, at });
    const { round, players } = await r.score();
    expect(round).toBe(2);
    expect(players.map((p) => p.kos)).toEqual([wins === 0 ? 1 : 0, wins === 1 ? 1 : 0]);
  });
  it("still tells both who holds the katana after many more words", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "katana");
    const { id } = (await r.words())[0]!;
    await r.take(ANA, id);
    let n = 0;
    for (const w of ["punch", "kick", "headbutt", "ice", "uppercut", "fireball", "laser beam", "claw", "jab", "stomp", "lightning", "fire tornado", "whip"]) {
      later(2500);
      expect((await r.say(n++ % 2 ? ANA : BO, w)).status, w).toBe("said");
    }
    expect((await r.words()).find((w) => w.id === id)?.holder).toBe(0);
    await r.land(ANA);
    expect((await r.words()).find((w) => w.id === id)?.holder).toBeNull();
  });
  it("does not play a last word that was invented too late", async () => {
    const r = await ring();
    await r.final();
    const claim = await r.t.mutation(internal.duelWords.claim, { duelId: r.duelId, me: ANA, shout: "flying cactus punch", bot: false });
    later(12_100);
    await r.t.mutation(api.duels.beat, { duelId: r.duelId, me: BO });
    await r.t.mutation(internal.duelWords.armed, { castId: (claim as { castId: Id<"casts"> }).castId, made: { recipe: moveRecipe("fireball")! as never, source: "word", worldFirst: false, inventor: "" } });
    expect((await r.words()).at(-1)!.state).toBe("refused");
  });
  it("does not punish a photo finish because of a word that was refused before", async () => {
    const r = await ring();
    const claim = await r.t.mutation(internal.duelWords.claim, { duelId: r.duelId, me: ANA, shout: "angry goose", bot: false });
    await r.t.mutation(internal.duelWords.armed, { castId: (claim as { castId: Id<"casts"> }).castId, made: null });
    later(4000);
    expect((await r.say(BO, "angry goose")).status).toBe("said");
    expect(await r.say(ANA, "angry goose")).toMatchObject({ status: "repeat", mine: false });
    expect((await r.score()).players[0]!.hp).toBe(100);
  });
  it("gives no mana to somebody who is hit in stopped time", async () => {
    const r = await ring();
    await r.thrill();
    await r.say(ANA, "time stop");
    const { halt } = await r.score();
    vi.setSystemTime(halt!.from);
    await r.t.mutation(internal.duelAils.pause, { duelId: r.duelId, castId: (await r.words()).at(-1)!.id });
    later(1700);
    await r.say(ANA, "lightning");
    await r.land(BO);
    const { players, since } = await r.score();
    expect(manaNow(players[1]!.mana, since, halt!.until)).toBe(85);
  });
  it("lets no vampire drink through poison", async () => {
    const r = await ring();
    await r.thrill();
    for (const [who, word, victim] of [[ANA, "vampire", ANA], [BO, "poison gas", ANA]] as const) {
      await r.say(who, word);
      await r.land(victim);
    }
    const before = (await r.score()).players[0]!.hp;
    await r.say(ANA, "uppercut");
    await r.land(BO);
    expect((await r.score()).players[0]!.hp).toBe(before);
  });
  it("waits for a host whose page sleeps in the background", async () => {
    const r = await ring();
    const { code, duelId } = await r.t.mutation(api.duels.host, as(ANA));
    later(60_000);
    await r.t.mutation(api.duels.join, { code, ...as(BO) });
    later(10_000);
    await r.t.mutation(api.duels.beat, { duelId, me: BO });
    expect(await r.t.query(api.duels.watch, { duelId, me: BO })).toMatchObject({ state: "live" });
  });
});

it("hears the hands of a rival who reloaded the page", () => {
  const track = new Track(), heard: number[] = [];
  track.onDeed = (d) => heard.push(d.seq);
  const now = Date.now();
  [[100, Math.floor(now / 50) + 8], [2000, Math.floor((now + 3000) / 50) + 1]].forEach(([at, seq]) => {
    track.push([at!, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, seq!, 0, 0, 0, 0, 0, 0, 0], at!);
    track.play({ ghost() {} } as unknown as Runner, at! + 120, 0.01);
  });
  expect(heard).toHaveLength(2);
});
it("leaves flying and teleporting to the boosts", () => {
  for (const w of ["zero gravity", "anti gravity", "beam me up"]) expect([moveRecipe(w), boostRecipe(w)?.boost], w).toEqual([null, expect.any(String)]);
  expect(moveRecipe("thousand swords")?.move).toBe("swordrain");
  expect(moveRecipe("sword")?.move).toBe("cut");
});
