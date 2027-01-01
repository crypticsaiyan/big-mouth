import { ConvexError } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { FULL, GOAL, LAST_WORD_MS, PAGE, READY_MS } from "../../shared/duel";
import { halted, STOP_MS } from "../../shared/halt";
import { CALM, cheer, HYPE } from "../../shared/hype";
import { BREAK, MANA, pour } from "../../shared/mana";
import { AFTER, bite, has } from "../../shared/reasons";
import { REALM, stands } from "../../shared/realm";
import { STRUGGLE } from "../../shared/struggle";
import type { Recipe } from "../../shared/recipe";
import { RUMBLE } from "../../shared/rumble";
import { byBot } from "./contenders";
import { knockout } from "./knockout";
import { limits } from "../limits";

/** The practice bot has no connection of its own. */
export const seatOf = (duel: Doc<"duels"> | null, me: string) => duel ? duel.players.findIndex((p, i) => p.key === me && !byBot(duel, i)) : -1;

/** The same from a row that never changes, for subscriptions. See `seats` in schema.ts. */
export const seatFor = (ctx: Pick<QueryCtx, "db">, duelId: Id<"duels">, me: string) =>
  ctx.db.query("seats").withIndex("by_player", (q) => q.eq("duelId", duelId).eq("key", me)).unique();

/** A round has no time limit. It runs until somebody is knocked out or leaves. */
export const fighting = (duel: Doc<"duels">, now: number) => duel.state === "live" && now >= duel.since;
export const lastCall = (duel: Doc<"duels">, now: number) => duel.state === "final" && now < duel.since + LAST_WORD_MS;

/** Only a pair of coordinates can mark a drop on the floor. */
export const floorSpot = (spot?: number[]) => (spot?.length === 2 && spot.every(Number.isFinite) ? spot : undefined);

/** Loads a match and finds out which seat the caller has. */
export async function seated(ctx: Pick<MutationCtx, "db">, duelId: Id<"duels">, me: string): Promise<{ duel: Doc<"duels">; seat: number }> {
  const duel = await ctx.db.get("duels", duelId);
  const seat = seatOf(duel, me);
  if (!duel || seat < 0) throw new ConvexError("This is not your match.");
  return { duel, seat };
}

/** What makes a player stronger right now. */
export const boostsOf = (duel: Doc<"duels">, seat: number) => (duel.players[seat]!.boosts ?? []).filter((b) => b.until > Date.now());

/** What still sticks to a player. */
export const ailsOf = (duel: Doc<"duels">, seat: number) => (duel.players[seat]!.ails ?? []).filter((a) => a.until > Date.now());

/** Shocked, frozen or knocked silly at this moment. */
const stunned = (ail: ReturnType<typeof ailsOf>[number]): boolean => {
  const { stun, seconds } = AFTER[ail.kind];
  return stun !== undefined && Date.now() < ail.until - (seconds - stun) * 1000;
};
/** Nobody who is stunned rolls away. */
export const nimble = (duel: Doc<"duels">, seat: number): boolean => !ailsOf(duel, seat).some(stunned);

/** A mirror works once even if the arms cannot move. Null means there was no parry. */
export function parry(duel: Doc<"duels">, seat: number) {
  const boosts = boostsOf(duel, seat);
  if (boosts.some((b) => b.kind === "mirror")) return { boosts: boosts.filter((b) => b.kind !== "mirror") };
  return ailsOf(duel, seat).some((ail) => AFTER[ail.kind].clumsy || stunned(ail)) ? null : {};
}

/** Nobody dodges in the last moment or parries more often than a hand can, whatever a page claims. */
export const quick = async (ctx: MutationCtx, duel: Doc<"duels">, seat: number): Promise<boolean> =>
  (await limits.limit(ctx, "skillSeat", { key: `${duel._id} ${seat}` })).ok;

/** The part of an attack that gets through to somebody: armor, wet skin, and the domain they own. */
export const damageShare = (duel: Doc<"duels">, seat: number, recipe: Recipe): number =>
  bite(
    recipe,
    boostsOf(duel, seat).map((b) => b.kind),
    ailsOf(duel, seat).map((a) => a.kind),
  ) * (stands(duel.players[seat]!.realm, Date.now()) ? REALM.takes : 1) * (duel.rumble ? RUMBLE.takes : 1);

export async function editPlayer(
  ctx: MutationCtx,
  duel: Doc<"duels">,
  seat: number,
  patch: Partial<Doc<"duels">["players"][number]>,
): Promise<Doc<"duels">> {
  const players = duel.players.map((p, i) => (i === seat ? { ...p, ...patch } : p));
  await ctx.db.patch("duels", duel._id, { players });
  return { ...duel, players };
}

/** Training never runs dry. */
export const ENDLESS = { mana: { left: MANA.full, at: 0 }, hype: { points: HYPE.full, used: 0 } };
/** Mana for skill, or for a broken attack, and how much the crowd liked it. */
export const gain = (duel: Doc<"duels">, seat: number, mana: number, points = 0) => duel.training ? ENDLESS : ({
  mana: pour(duel.players[seat]!.mana, duel.since, Date.now(), mana),
  hype: cheer(duel.players[seat]!.hype ?? CALM, points),
});

/** Are two big attacks pushing against each other right now, or about to? */
export const struggling = ({ struggle }: Doc<"duels">, now: number): boolean =>
  struggle !== undefined && struggle.won === undefined && now < struggle.at + STRUGGLE.ms + 3000;

/** Both hands are busy in a struggle. Allow reports already in flight when movement stopped. */
export function frozen(duel: Doc<"duels">, seat: number): boolean {
  const now = Date.now(),
    before = now - 700;
  return (halted(duel.halt, seat, now) && halted(duel.halt, seat, before)) || (struggling(duel, now) && duel.struggle!.at <= before);
}

/** Takes back a stop that has not begun. */
export const unstop = (duel: Doc<"duels">, cast: Id<"casts">) =>
  duel.halt?.cast === cast ? { halt: undefined, idle: (duel.idle ?? 0) - STOP_MS } : {};

/** Somebody was hurt while a big attack counted down. Enough of that breaks it, and the mana goes to whoever did it. */
async function strain(ctx: MutationCtx, duel: Doc<"duels">, seat: number, lost: number, attacker: number): Promise<Doc<"duels">> {
  const { charge } = duel.players[seat]!;
  if (!charge || lost <= 0 || Date.now() >= charge.at) return duel;
  const hurt = charge.hurt + lost;
  if (hurt < BREAK) return { ...duel, players: duel.players.map((p, i) => (i === seat ? { ...p, charge: { ...charge, hurt } } : p)) };
  await ctx.db.patch("casts", charge.cast, { outcome: "broken" });
  const meets = duel.struggle?.won === undefined && duel.struggle?.sides[seat]!.cast === charge.cast;
  const players = duel.players.map((p, i) =>
    i === seat
      ? { ...p, charge: undefined, ...(p.realm?.cast === charge.cast && { realm: undefined }) }
      : i === attacker ? { ...p, ...gain(duel, i, MANA.broke, HYPE.broke) } : p,
  );
  return { ...duel, ...unstop(duel, charge.cast), ...(meets && { struggle: undefined }), players };
}

/** The owner of a domain was hurt inside it. Enough of that and the place falls apart. */
function crack(duel: Doc<"duels">, seat: number, lost: number, attacker: number): Doc<"duels"> {
  const { realm } = duel.players[seat]!;
  if (!stands(realm, Date.now()) || lost <= 0) return duel;
  const hurt = realm.hurt + lost,
    broken = hurt >= REALM.breaks;
  return {
    ...duel,
    players: duel.players.map((p, i) =>
      i === seat
        ? { ...p, realm: broken ? undefined : { ...realm, hurt } }
        : broken && i === attacker
          ? { ...p, ...gain(duel, i, REALM.mana, HYPE.broke) }
          : p,
    ),
  };
}

/** The round a knockout ends needs a moment on the floor before the next one starts. */
const LYING_MS = 2600;

/** Gives a round to `winner`, or to nobody, and starts the next round or the time for the last word. */
export async function endRound(ctx: MutationCtx, duel: Doc<"duels">, winner: number | null): Promise<void> {
  // A dummy gets up at once, and so does whoever trains with it.
  if (duel.training) {
    const up = duel.players.map((p) => (p.hp > 0 ? p : { ...p, hp: FULL, ails: [] }));
    return ctx.db.patch("duels", duel._id, { players: up, struggle: duel.struggle, halt: duel.halt, idle: duel.idle });
  }
  const players = duel.players.map((p, i) => ({
    ...p,
    kos: p.kos + (i === winner ? 1 : 0),
    boosts: [],
    edge: false,
    mana: undefined,
    charge: undefined,
    ails: [],
    realm: undefined,
  }));
  // The end of a struggle may be the end of the round, and both browsers still have to see it.
  await ctx.db.patch("duels", duel._id, {
    struggle: duel.struggle?.won === undefined ? undefined : duel.struggle,
    halt: undefined,
    idle: 0,
    ticking: false,
  });
  if (winner !== null && players[winner]!.kos >= GOAL) {
    await ctx.db.patch("duels", duel._id, { players, state: "final", winner, since: Date.now() });
    await ctx.scheduler.runAfter(LAST_WORD_MS, internal.duels.deserted, { duelId: duel._id });
    return;
  }
  await ctx.db.patch("duels", duel._id, {
    players: players.map((p) => ({ ...p, hp: FULL })),
    round: duel.round + 1,
    opens: Math.floor((duel.said ?? 0) / PAGE),
    since: Date.now() + LYING_MS + READY_MS,
  });
}

/** Changes somebody's health. Zero ends the round. `weight` is how much it counts against a countdown. `back` is what the other one gets or loses by it, which knocks nobody out. */
export async function changeHealth(
  ctx: MutationCtx,
  duel: Doc<"duels">,
  seat: number,
  by: number,
  { attacker = duel.rumble ? -1 : 1 - seat, back = 0, weight = 1, spot }: {
    attacker?: number; back?: number; weight?: number; spot?: number[];
  } = {},
): Promise<void> {
  if (duel.players[seat]!.place) return;
  // Poison lets nothing heal.
  if (
    by > 0 &&
    has(
      ailsOf(duel, seat).map((a) => a.kind),
      "sick",
    )
  )
    by = 0;
  // A knockout cancels a countdown without paying a second prize for breaking it.
  if (!duel.rumble || duel.players[seat]!.hp + by > 0)
    duel = crack(await strain(ctx, duel, seat, -by * weight, attacker), seat, -by, attacker);
  // Vampire teeth do not work through poison either.
  if (
    back > 0 &&
    has(
      ailsOf(duel, attacker).map((a) => a.kind),
      "sick",
    )
  )
    back = 0;
  const { hp: had } = duel.players[seat]!,
    hp = Math.max(0, Math.min(FULL, had + by));
  const drop = floorSpot(spot);
  const players = duel.players.map((p, i) => {
    if (i === seat) return {
      ...p, hp,
      ...(duel.rumble && drop && { spot: drop }),
      ...(duel.rumble && attacker >= 0 && hp < had && { credit: { seat: attacker, at: Date.now() } }),
    };
    if (i !== attacker || p.place) return p;
    return { ...p, hp: Math.max(1, Math.min(FULL, p.hp + back)), hype: cheer(p.hype ?? CALM, (had - hp) * HYPE.hurt) };
  });
  if (!hp && duel.rumble) return void (await knockout(ctx, { ...duel, players }, [seat]));
  if (hp > 0) await ctx.db.patch("duels", duel._id, { players, struggle: duel.struggle, halt: duel.halt, idle: duel.idle });
  else await endRound(ctx, { ...duel, players }, 1 - seat);
}

/** Nobody won the struggle. Both pay in the same moment, so if it is too much for both, nobody gets the round. */
export async function hurtBoth(ctx: MutationCtx, duel: Doc<"duels">, lost: number): Promise<void> {
  const players = duel.players.map((p) => ({ ...p, hp: Math.max(0, p.hp - lost) })),
    standing = players.findIndex((p) => p.hp > 0);
  if (players.every((p) => p.hp > 0)) await ctx.db.patch("duels", duel._id, { players, struggle: duel.struggle });
  else await endRound(ctx, { ...duel, players }, standing < 0 ? null : standing);
}
