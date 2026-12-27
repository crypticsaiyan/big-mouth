import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { ailValidator, boostValidator, chargeValidator, haltValidator, hotWordValidator, hypeValidator, tankValidator, tapesValidator, bossValidator, outfitValidator, realmValidator, recipeValidator, sourceValidator, struggleValidator, worthValidator } from "./lib/validators";

export default defineSchema({
  /** The world armory. One row per idea, forever, with the name of whoever said it first. */
  weapons: defineTable({
    key: v.string(),
    recipe: recipeValidator,
    inventor: v.string(),
    uses: v.number(),
    /** How long the AI took to design it. */
    forgeMs: v.number(),
    model: v.string(),
    /** Which version of the build kit it was made with. Older ones are redesigned the next time someone says them. */
    kit: v.optional(v.number()),
  })
    .index("by_key", ["key"])
    .index("by_uses", ["uses"]),

  /** One show. `playerKey` is an anonymous device secret and is never returned by a query. */
  runs: defineTable({
    playerKey: v.string(),
    nickname: v.string(),
    mode: v.union(v.literal("trial"), v.literal("full")),
    state: v.union(v.literal("live"), v.literal("won"), v.literal("lost")),
    bossId: bossValidator,
    /** Every idea said this run. The no-repeat rule is enforced against this list, on the server. */
    usedKeys: v.array(v.string()),
    damage: v.number(),
    /** What the player wore. The boss has an opinion about it. */
    outfit: v.optional(outfitValidator),
    /** What the boss knows from earlier visits. See tapes.ts. */
    tapes: v.optional(tapesValidator),
    roomId: v.optional(v.id("rooms")),
  }).index("by_player", ["playerKey"]),

  /** The fight log: what was said, to whom, and how much it hurt. */
  shots: defineTable({
    runId: v.id("runs"),
    bossId: bossValidator,
    key: v.string(),
    recipe: recipeValidator,
    damage: v.number(),
    verdict: v.string(),
    final: v.boolean(),
    source: sourceValidator,
    /** Set when someone in the crowd shouted it. */
    calledBy: v.optional(v.string()),
  }).index("by_run", ["runId"]),

  /** A match between players. The spent words belong to both: whoever says something first takes it from the other. */
  duels: defineTable({
    code: v.string(),
    /** Waiting in public, so the next player who asks for a fight gets this one. */
    open: v.boolean(),
    state: v.union(v.literal("waiting"), v.literal("live"), v.literal("final"), v.literal("over")),
    /** Seat 1 is a practice bot, played by the browser of seat 0. */
    bot: v.boolean(),
    players: v.array(v.object({ key: v.string(), nickname: v.string(), outfit: outfitValidator, hp: v.number(), kos: v.number(), seenAt: v.number(), boosts: v.optional(v.array(boostValidator)), edge: v.optional(v.boolean()), mana: v.optional(tankValidator), charge: v.optional(chargeValidator), hype: v.optional(hypeValidator), ails: v.optional(v.array(ailValidator)), realm: v.optional(realmValidator), /** The next bare hand counts from here on. */ fist: v.optional(v.number()) })),
    usedKeys: v.array(v.string()),
    struggle: v.optional(struggleValidator),
    halt: v.optional(haltValidator),
    /** Milliseconds of this round in which time stood still. */
    idle: v.optional(v.number()),
    /** Something burns, heals or poisons once a second. See duelAils.ts. */
    ticking: v.optional(v.boolean()),
    round: v.number(),
    /** When this round starts, or when the time for the last word began. */
    since: v.number(),
    winner: v.optional(v.number()),
    lastWord: v.optional(v.string()),
    /** The other player closed the page. */
    walkover: v.optional(v.boolean()),
    /** The rematch, once one of the two has asked for it. */
    next: v.optional(v.id("duels")),
  })
    .index("by_open", ["open"])
    .index("by_code", ["code"]),

  /** Every word said in a match, with what it is worth. Both browsers watch this list and play the same fight. */
  casts: defineTable({
    duelId: v.id("duels"),
    seat: v.number(),
    round: v.number(),
    key: v.string(),
    shout: v.string(),
    state: v.union(v.literal("forging"), v.literal("ready"), v.literal("refused")),
    final: v.boolean(),
    recipe: v.optional(recipeValidator),
    source: v.optional(sourceValidator),
    inventor: v.optional(v.string()),
    worldFirst: v.optional(v.boolean()),
    worth: v.optional(worthValidator),
    /** A boost was taken, or somebody was too good for this attack. */
    outcome: v.optional(v.union(v.literal("taken"), v.literal("dodge"), v.literal("parry"), v.literal("broken"))),
    /** A big attack goes off at this time, unless it is broken first. With `clash` it meets another one halfway. */
    goesAt: v.optional(v.number()),
    clash: v.optional(v.id("casts")),
    /** Health it has really changed so far. */
    landed: v.number(),
    /** Fraction already settled, even if armor changes before the next report. */
    reported: v.optional(v.number()),
    /** Damage dealt with a held item, by seat, even after it changes hands. */
    damageBySeat: v.optional(v.array(v.number())),
    /** A thing to hold: where it fell, the seat that has it, and how many swings or shots are gone. See shared/items.ts. */
    spot: v.optional(v.array(v.number())),
    holder: v.optional(v.number()),
    used: v.optional(v.number()),
  }).index("by_duel", ["duelId"]),

  /** Letters between two browsers that want to talk to each other directly. */
  signals: defineTable({ duelId: v.id("duels"), from: v.number(), data: v.string() }).index("by_duel", ["duelId"]),

  /** A fighter's crowd. Friends join with the code. */
  rooms: defineTable({
    code: v.string(),
    playerKey: v.string(),
    nickname: v.string(),
    phase: v.string(),
    bossId: bossValidator,
    /** 0 to 1. Updated once per hit, not per frame. */
    bossHealth: v.number(),
    health: v.number(),
    runId: v.optional(v.id("runs")),
    /** Set while the fighter plays against another player. */
    duelId: v.optional(v.id("duels")),
    touchedAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_player", ["playerKey"])
    .index("by_touched", ["touchedAt"]),

  /** The live feed the crowd watches. */
  events: defineTable({
    roomId: v.id("rooms"),
    kind: v.union(v.literal("said"), v.literal("caught"), v.literal("repeat"), v.literal("boss"), v.literal("ko"), v.literal("lost"), v.literal("won")),
    text: v.string(),
    by: v.string(),
    damage: v.optional(v.number()),
  }).index("by_room", ["roomId"]),

  /** Weapons shouted by the crowd, waiting for the fighter to catch them. */
  shouts: defineTable({
    roomId: v.id("rooms"),
    nickname: v.string(),
    text: v.string(),
    key: v.string(),
    caught: v.boolean(),
  }).index("by_room", ["roomId", "caught"]),

  /** Where a player is, for pairs whose networks forbid a direct line between the browsers. One row per seat, overwritten. */
  moves: defineTable({ duelId: v.id("duels"), seat: v.number(), data: v.string() }).index("by_duel", ["duelId", "seat"]),

  /** Words from the news that hit harder. The newest row counts. See hotWords.ts. */
  hotWords: defineTable({ words: v.array(hotWordValidator) }),

  /** Moves that players would like to have. The salt never leaves the server, see requests.ts. */
  requests: defineTable({ key: v.string(), name: v.string(), votes: v.number(), salt: v.string() })
    .index("by_key", ["key"])
    .index("by_votes", ["votes"]),

  /** One vote each. `network` is a hash that says only which votes for this move share a connection. */
  ballots: defineTable({ requestId: v.id("requests"), playerKey: v.string(), network: v.string() })
    .index("by_voter", ["requestId", "playerKey"])
    .index("by_network", ["requestId", "network"]),

  /** Players who have finished a real match. Only they may vote. */
  regulars: defineTable({ playerKey: v.string() }).index("by_player", ["playerKey"]),

  /** Running totals for the title screen. */
  totals: defineTable({ name: v.string(), value: v.number() }).index("by_name", ["name"]),
});
