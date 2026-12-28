import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";
import { BOOSTS } from "../shared/boosts";
import { FULL, GOAL } from "../shared/duel";
import { goalOf, HYPE } from "../shared/hype";
import { itemOf } from "../shared/items";
import { MANA, manaNow } from "../shared/mana";
import { FIGHT_WORDS, MOVES, moveRecipe } from "../shared/moves";
import { FIRST_OUTFIT } from "../shared/outfit";
import type { Recipe } from "../shared/recipe";

const modules = import.meta.glob("../convex/**/*.ts");
const boosts = ["speed", "health potion", "iron armor", "dragon wings", "rage", "growth potion", "shrink potion", "ghost", "mirror", "vampire", "shadow clone", "cactus suit", "slow motion", "high jump", "blink"];
const words = [...FIGHT_WORDS, ...boosts, "bow and arrow", "spin kick", "explosion", "katana", "pistol", "time stop", "domain expansion", "black hole"];
const attacks = MOVES.map((move) => words.find((w) => moveRecipe(w)?.move === move)!);
// Exercise each pairing on the attacker and on the defender. The rest of each match is random.
const pairs = attacks.flatMap((attack) => boosts.flatMap((boost) => [0, 1].map((attacker) => ({ attacker, shouts: [boost, attack] }))));

/** Each isolated match starts somewhere in round one, often one hit from a knockout. */
it("keeps both fighters in bounds through 2048 short matches", async () => {
  vi.useFakeTimers();
  vi.stubEnv("ASSEMBLYAI_API_KEY", "");
  let seed = 123456789;
  const random = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed * n / 2 ** 32);
  };
  const seen = new Set<string>(), moves = new Set<string>(), played = new Set<string>();
  try {
    for (let game = 0; game < 2048; game++) {
      const t = convexTest({ schema, modules, transactionLimits: true });
      limiterTest.register(t);
      const players = ["left-player-0123456789", "right-player-0123456789"].map((key) => ({
        key, nickname: "Player", outfit: FIRST_OUTFIT, hp: random(FULL) + 1, kos: random(2), seenAt: Date.now(),
        mana: { at: Date.now(), left: MANA.full }, hype: { used: 0, points: HYPE.full },
      }));
      const duelId = await t.run(async (ctx) => {
        const id = await ctx.db.insert("duels", { code: "TESTS", open: false, state: "live", bot: false, round: 1, since: Date.now(), players, usedKeys: [] });
        for (const [seat, { key }] of players.entries()) await ctx.db.insert("seats", { duelId: id, key, seat });
        return id;
      });
      const spent: string[] = [];
      const watch = () => t.query(api.duels.watch, { duelId, me: players[0]!.key });
      for (let turn = 0; turn < 3; turn++) {
        const pair = pairs[game], planned = pair?.shouts[turn];
        const seat = planned ? (turn === 0 ? 0 : pair.attacker) : random(2);
        const me = players[seat]!.key, foe = players[1 - seat]!.key;
        const shout = planned ?? words[turn ? random(words.length) : game % words.length]!;
        const reply = await t.action(api.duelWords.say, { duelId, me, shout, bot: false });
        if (planned && reply.status !== "said") throw Error(`${pair.shouts.join(" + ")}: ${reply.status}`);
        let repeat: (() => Promise<unknown>) | undefined;
        if (reply.status === "said") {
          const cast = (await t.query(api.duelWords.recent, { duelId, me })).at(-1)!;
          const recipe = cast.recipe as Recipe, worth = cast.worth!, item = itemOf(recipe, worth.amount);
          spent.push(cast.key);
          played.add(shout);
          if (recipe.move) moves.add(recipe.move);
          if (recipe.boost) seen.add(recipe.boost);
          const by = worth.heals || worth.side === "boost" || worth.side === "self" ? me : foe;
          const args = { duelId, me: by, castId: cast.id };
          if (cast.goesAt) vi.setSystemTime(cast.goesAt + 100);
          if (item && item.grip !== "wings") {
            await t.mutation(api.duelItems.take, { duelId, me, castId: cast.id, bot: false });
            const hits = 1 + random(item.uses);
            repeat = () => t.mutation(api.duelItems.hit, { ...args, hits, upto: hits });
          } else if (by === foe && !planned && random(5) === 0) {
            const how = random(2) ? "dodge" : "parry";
            repeat = () => t.mutation(api.duelBlows.outplay, { ...args, how });
          } else {
            const share = (1 + random(6)) / 4;
            repeat = () => t.mutation(api.duelBlows.land, { ...args, share });
          }
          await repeat();
        }
        const score = (await watch())!;
        if (repeat && game % 8 === 0) {
          await repeat();
          expect(await watch()).toEqual(score);
        }
        const winners = score.players.filter((p) => p.kos >= GOAL);
        if (new Set(score.usedKeys).size !== spent.length || spent.some((k) => !score.usedKeys.includes(k))
          || (score.state === "live" && (score.players.some((p) => p.hp === 0) || winners.length || score.winner !== null))
          || (score.state === "final" && (winners.length !== 1 || score.players[score.winner!] !== winners[0]))
          || (score.round > 1 && (score.halt || score.idle || score.players.some((p) => p.hp !== FULL || p.ails.length || p.boosts.length || p.realm || p.strain)))) {
          throw Error(JSON.stringify({ game, turn, shout, seed, score, spent }));
        }
        for (const { hp, mana, hype } of score.players) {
          const current = manaNow(mana, score.since, Date.now());
          if (!(hp >= 0 && hp <= FULL && mana.left >= 0 && mana.left <= MANA.full && current >= 0 && current <= MANA.full
            && hype.used >= 0 && hype.used <= HYPE.most && hype.points >= 0 && hype.points <= goalOf(hype))) {
            throw Error(JSON.stringify({ game, turn, shout, seed, hp, mana, hype }));
          }
        }
        if (score.round > 1 || score.state !== "live") break;
        vi.setSystemTime(Date.now() + 100 + random(1900));
      }
      vi.clearAllTimers();
    }
    expect(seen).toEqual(new Set(BOOSTS));
    expect(moves).toEqual(new Set(MOVES));
    expect(played).toEqual(new Set(words));
  } finally {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  }
}, 60_000);
