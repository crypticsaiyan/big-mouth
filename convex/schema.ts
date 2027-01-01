import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  ailValidator,
  blowValidator,
  boostValidator,
  bossValidator,
  chargeValidator,
  haltValidator,
  hotWordValidator,
  hypeValidator,
  levelValidator,
  noteValidator,
  outfitValidator,
  realmValidator,
  recipeValidator,
  refusalValidator,
  sourceValidator,
  struggleValidator,
  tankValidator,
  tapesValidator,
  worthValidator,
} from "./lib/validators";

export default defineSchema({
  /** The world armory. One row per idea, forever, with the name of whoever said it first. */
  weapons: defineTable({
    /** Invented as part of a longer phrase. The key alone may be no attack, so nobody gets it for that before the AI has judged it. */
    needsJudgment: v.optional(v.boolean()),
    key: v.string(),
    recipe: recipeValidator,
    inventor: v.string(),
    /** Counted until December 2026. Nothing reads or writes it any more. */
    uses: v.optional(v.number()),
    /** How long the AI took to design it. */
    forgeMs: v.number(),
    model: v.string(),
    /** Which version of the build kit it was made with. Older ones are redesigned the next time someone says them. */
    kit: v.optional(v.number()),
  }).index("by_key", ["key"]),

  /** One boss fight. `playerKey` is an anonymous device secret and is never returned by a query. */
  runs: defineTable({
    playerKey: v.string(),
    nickname: v.string(),
    /** Only on fights from before January 2027, when there were two boss modes. */
    mode: v.optional(v.union(v.literal("trial"), v.literal("full"))),
    state: v.union(v.literal("live"), v.literal("won"), v.literal("lost")),
    bossId: bossValidator,
    /** Every idea said this run. The no-repeat rule is enforced against this list, on the server. */
    usedKeys: v.array(v.string()),
    damage: v.number(),
    /** What was said and how much it hurt. In a row of its own per word until January 2027, see `shots`. */
    log: v.optional(v.array(blowValidator)),
    /** The boss is down. */
    fell: v.optional(v.boolean()),
    /** The hot words of the day this fight began on. */
    hot: v.optional(v.array(v.string())),
    /** What the player wore. The boss has an opinion about it. */
    outfit: v.optional(outfitValidator),
    /** What the boss knows from earlier visits. See tapes.ts. */
    tapes: v.optional(tapesValidator),
  }).index("by_player", ["playerKey"]),

  /** The fight log until January 2027. Nothing writes it any more, and the old rows are swept within a day. */
  shots: defineTable({
    runId: v.id("runs"),
    bossId: bossValidator,
    key: v.string(),
    recipe: recipeValidator,
    damage: v.number(),
    verdict: v.string(),
    final: v.boolean(),
    source: sourceValidator,
  })
    .index("by_run", ["runId"])
    .index("by_fight", ["runId", "bossId"]),

  /** A match between players. The spent words belong to both: whoever says something first takes it from the other. */
  duels: defineTable({
    /** For two strangers: the hashed connection of each seat and when they met, to notice who keeps walking away. Never sent to a browser. */
    strangerNetworks: v.optional(v.array(v.string())),
    pairedAt: v.optional(v.number()),
    code: v.string(),
    /** Waiting in public, so the next player who asks for a fight gets this one. */
    open: v.boolean(),
    state: v.union(v.literal("waiting"), v.literal("live"), v.literal("final"), v.literal("over")),
    /** Seat 1 is a practice bot, played by the browser of seat 0. */
    bot: v.boolean(),
    rumble: v.optional(v.boolean()),
    fillAt: v.optional(v.number()),
    keeper: v.optional(v.number()),
    last: v.optional(v.number()),
    /** Against a dummy: everything is free and nobody is knocked out. */
    training: v.optional(v.boolean()),
    players: v.array(
      v.object({
        key: v.string(),
        nickname: v.string(),
        /** What they wear, packed: this row is read and written at every blow. See shared/outfit.ts. */
        look: v.optional(v.string()),
        /** The same in matches from before January 2027. */
        outfit: v.optional(outfitValidator),
        hp: v.number(),
        kos: v.number(),
        level: v.optional(levelValidator),
        place: v.optional(v.number()),
        by: v.optional(v.number()),
        gone: v.optional(v.boolean()),
        /** Last known place for a held weapon to fall. */
        spot: v.optional(v.array(v.number())),
        credit: v.optional(v.object({ seat: v.number(), at: v.number() })),
        /** Bare hand damage admitted by each victim of this player. */
        struckEach: v.optional(v.array(v.number())),
        /** When this player sat down. Signs of life after that are in `heartbeats`. */
        seenAt: v.number(),
        /** A rival has heard nothing from them since. See `missing` in duels.ts. */
        doubt: v.optional(v.number()),
        boosts: v.optional(v.array(boostValidator)),
        /** Earned by a perfect dodge: the next word hits harder. */
        edge: v.optional(v.boolean()),
        mana: v.optional(tankValidator),
        /** A big attack of this player that is counting down. */
        charge: v.optional(chargeValidator),
        hype: v.optional(hypeValidator),
        ails: v.optional(v.array(ailValidator)),
        realm: v.optional(realmValidator),
        /** The next bare hand counts from here on. */
        fist: v.optional(v.number()),
        /** The next kick at the end of a series counts from here on. */
        kick: v.optional(v.number()),
        /** Health the bare hands of this player have taken in this match. */
        struck: v.optional(v.number()),
      }),
    ),
    usedKeys: v.array(v.string()),
    /** How many words were said in this match, and the first page of this round. See `page` in duelWords.ts. */
    said: v.optional(v.number()),
    opens: v.optional(v.number()),
    /** The hot words of the day this match began on. */
    hot: v.optional(v.array(v.string())),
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
    /** Called off, because the two browsers told two different fights. See witness.ts. */
    disputed: v.optional(v.boolean()),
    /** The rematch, once one of the two has asked for it. */
    next: v.optional(v.id("duels")),
  })
    .index("by_rumble", ["rumble", "state"])
    .index("by_open", ["open"])
    .index("by_code", ["code"]),

  /** Every word said in a match, with what it is worth. Both browsers watch this list and play the same fight. */
  casts: defineTable({
    duelId: v.id("duels"),
    page: v.optional(v.number()),
    seat: v.number(),
    round: v.number(),
    key: v.string(),
    shout: v.string(),
    state: v.union(v.literal("forging"), v.literal("ready"), v.literal("refused")),
    /** Why it was refused, for whoever said it. */
    answer: v.optional(refusalValidator),
    final: v.boolean(),
    recipe: v.optional(recipeValidator),
    source: v.optional(sourceValidator),
    inventor: v.optional(v.string()),
    worldFirst: v.optional(v.boolean()),
    worth: v.optional(worthValidator),
    target: v.optional(v.number()),
    fates: v.optional(v.array(v.object({
      landed: v.number(),
      reported: v.optional(v.number()),
      outcome: v.optional(v.union(v.literal("dodge"), v.literal("parry"))),
      used: v.optional(v.number()),
      damageBySeat: v.optional(v.array(v.number())),
    }))),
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
    /** When it became a weapon, and when somebody first picked it up. Nothing can happen sooner, see shared/pace.ts. */
    readyAt: v.optional(v.number()),
    takenAt: v.optional(v.number()),
  })
    .index("by_duel", ["duelId"])
    .index("by_page", ["duelId", "page"])
    .index("by_word", ["duelId", "key"])
    .index("by_speaker", ["duelId", "seat", "state"])
    .index("by_holder", ["duelId", "holder"]),

  /** Who sits where. Once play begins it never changes, so a subscription can check its caller without waking up at every blow. */
  seats: defineTable({ duelId: v.id("duels"), key: v.string(), seat: v.number(), rumble: v.optional(v.boolean()) }).index("by_player", ["duelId", "key"]),

  /** What each seat has said in a match, just enough to judge variety and to remember it afterwards. Saves reading all casts again. See lib/diary.ts. */
  diaries: defineTable({ duelId: v.id("duels"), seat: v.number(), words: v.array(noteValidator) }).index("by_duel", ["duelId", "seat"]),

  /** The last sign of life from each seat of a match. See lib/alive.ts. */
  heartbeats: defineTable({ duelId: v.id("duels"), seat: v.number(), at: v.number() }).index("by_duel", ["duelId", "seat"]),

  /** Blows that landed on a seat as the other browser saw it: words and things by cast, bare hands in health. See witness.ts. */
  sightings: defineTable({
    duelId: v.id("duels"),
    seat: v.number(),
    by: v.optional(v.number()),
    appealAt: v.optional(v.number()),
    fists: v.number(),
    /** `felt` and `due` are from the last look at the word, so that nobody has to look again when nothing new is told. */
    casts: v.array(v.object({ cast: v.id("casts"), seen: v.number(), felt: v.optional(v.number()), due: v.optional(v.number()) })),
  }).index("by_duel", ["duelId", "seat", "by"]),

  /** Matches against bots that have begun. The browser of the player runs them, see practice.ts. */
  practices: defineTable({ playerKey: v.string() }),

  /** Letters between two browsers that want to talk to each other directly. */
  signals: defineTable({ duelId: v.id("duels"), from: v.number(), to: v.optional(v.number()), data: v.string() })
    .index("by_duel", ["duelId"])
    .index("by_sender", ["duelId", "from", "to"]),

  /** Where a player is, for pairs whose networks forbid a direct line between the browsers. One row per seat, overwritten. */
  moves: defineTable({ duelId: v.id("duels"), seat: v.number(), data: v.string(), /** How many more may come at once, and when that was. */ left: v.optional(v.number()), at: v.optional(v.number()) }).index("by_duel", ["duelId", "seat"]),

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
