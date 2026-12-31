import type { Doc } from "../_generated/dataModel";
import { stands } from "../../shared/realm";
import { RUMBLE } from "../../shared/rumble";

type Match = Doc<"duels">;
type Cast = Doc<"casts">;
type Fate = NonNullable<Cast["fates"]>[number];

export const byBot = (duel: Match, seat: number) => duel.rumble ? !!duel.players[seat]?.level : duel.bot && seat === 1;

export const standing = (duel: Match, seat: number) => {
  const player = duel.players[seat];
  return !!player && !player.gone && !player.place;
};

/** Even a spectator can still be the keeper. Old practice matches infer the victim from the blow. */
export function speaker(duel: Match, mine: number, args: { as?: number; bot?: boolean }, inferred = mine): number {
  const seat = args.as ?? (duel.bot ? (args.bot ? 1 : inferred) : mine);
  if (duel.players[mine]?.gone || (seat !== mine && !(mine === (duel.keeper ?? 0) && byBot(duel, seat)))) return -1;
  return standing(duel, seat) || (duel.state === "final" && duel.winner === seat) ? seat : -1;
}

export function targetOf(duel: Match, seat: number, wanted?: number) {
  if (!duel.rumble) return undefined;
  if (duel.state === "final") return duel.last;
  if (wanted !== undefined && wanted !== seat && standing(duel, wanted)) return wanted;
  return duel.players.findIndex((_, i) => i !== seat && standing(duel, i));
}

export const realmAgainst = (duel: Match, seat: number) =>
  duel.players.find((p, i) => i !== seat && stands(p.realm, Date.now()))?.realm;

export const splash = (cast: Cast, seat: number) => cast.target !== undefined && cast.target !== seat ? RUMBLE.splash : 1;

export const fateOf = (cast: Cast, seat: number) => cast.fates?.[seat] ?? cast;

/** In a duel the cast itself is the one fate. Keep totals for the recap and the most uses for the hand. */
export function editFate(cast: Cast, seat: number, change: Partial<Fate>): Partial<Cast> {
  if (!cast.fates) return change;
  const fates = cast.fates.map((f, i) => i === seat ? { ...f, ...change } : f);
  return {
    fates,
    ...(change.landed !== undefined && { landed: fates.reduce((sum, f) => sum + f.landed, 0) }),
    ...(change.used !== undefined && { used: Math.max(cast.used ?? 0, change.used) }),
  };
}
