# Hackathon log

- **Project:** Big Mouth
- **Event:** Build Break
- **What it does:** A 3D fighting game for two players where any attack you say or type happens, and each idea works only once for both. Three bosses for playing alone.
- **Live app:** https://frugal-axolotl-455.convex.site
- **Repo:** https://github.com/crypticsaiyan/big-mouth
- **Frontend:** Convex static hosting, https://frugal-axolotl-455.convex.site
- **Convex deployment:** frugal-axolotl-455 (production)
- **Components:** @convex-dev/rate-limiter, @convex-dev/presence, @convex-dev/static-hosting
- **Partner stack:** convex, assemblyai, firecrawl, supermemory, sentry
- **Convex features:** schema, indexes, realtime queries, mutations, actions, scheduled functions, crons
- **Auth:** none
- **AI models:** qwen3.5-4b-32k-fast through the AssemblyAI LLM gateway (weapon recipes), gemma-4-31b through the same gateway (daily hot words), assemblyai-stt-3-7-realtime-agent (speech)
- **Started:** 2026-12-25T08:13:00Z
- **Last updated:** 2026-12-27T20:13:00Z

## Partner evidence

- **Convex:** matchmaking, the shared words, health and rounds of a match, the WebRTC handshake and its backup path, the armory and crowd rooms (`convex/duels.ts`, `convex/duelWords.ts`, `convex/duelBlows.ts`, `convex/duelClash.ts`, `convex/duelAils.ts`, `convex/duelItems.ts`, `convex/signals.ts`, `convex/moves.ts`, `convex/forge.ts`, `convex/crowd.ts`)
- **AssemblyAI:** live speech with a one-minute token made on the server, and weapon recipes through the LLM gateway (`convex/lib/assemblyai.ts`, `convex/voice.ts`, `src/voice/mic.ts`)
- **Firecrawl:** a daily Convex cron searches the news of the last day. Five words from the headlines hit harder for everybody until the next day, once per fight, so matches become a race for them (`convex/hotWords.ts`, `convex/lib/firecrawl.ts`, `shared/hotWords.ts`)
- **Supermemory:** every finished fight is filed under a hash of an anonymous key. Before the next one the boss looks it up, names your favorite attack and takes 40% less from your top three. "Forget me" deletes it (`convex/tapes.ts`, `convex/lib/supermemory.ts`, `convex/lib/reel.ts`)
- **Sentry:** errors from browser and Convex, the time from every shout to its weapon as a trace, an alarm when the daily cron fails, and source maps per release. Never player words or nicknames (`src/net/watchdog.ts`, `convex/reports.ts`, `convex/lib/sentry.ts`, `scripts/deploy.sh`)

## Measured results

Measured on the build machine, a laptop with an RTX 4050, from 2026-12-25 to 2026-12-28. Spoken shouts are synthetic speech played into Chrome as its microphone.

| What | Result |
|---|---|
| Automated tests | 399 pass, one plays 2,048 short random matches |
| Two browsers, one match: gap between where a player is and where the rival sees them | 0.55 m median, 0.97 m p95 at a running speed of 6.6 m/s |
| Hit in one browser until the server has counted it | about 0.4 s, up to 2.3 s seen once |
| Hit in one browser until the attacker sees the damage, 4 attacks | 0.45 s at most, before 1.2 s for a laser beam |
| Full match between two scripted browsers on the live site | 92 s, 39 words, no browser errors, rematch works |
| New spoken weapon, from last sound to weapon ready | 1.7 to 2.2 s, median 1.8 s, 5 shouts |
| Known spoken weapon, same measure | 0.7 to 1.2 s, 5 shouts |
| Speech recognition alone | about 0.7 s, all 5 names right in each of 2 runs |
| AI recipe time from a script | median 0.9 s, slowest 2.0 s, 18 words |
| All three bosses, each beaten by a script that dodges 70% of attacks | 63, 94 and 211 s, 92 words, 5 falls, no browser errors |
| Supermemory lookup before a fight | about 1 s, 3 earlier attacks named on the live site |
| Hot words, from news search to finished weapons | about 11 s, once a day |
| Crowd word, from phone to the fighter's screen | 0.8 s |
| GPU and CPU time per frame at 1920x1080, boss fight | 2.4 ms and 1.3 ms, before the tuning 4.1 ms and 1.2 ms |
| Longest freeze when an attack is used first, 66 attacks | 39 ms, before 93 ms |
| Title can be clicked, simulated 10 Mbit/s | 1.3 s, before 4 s |

**Limits we hit:** the free AssemblyAI plan allows 30,000 model tokens a minute, which is about 18 new weapons a minute for all players together. Known weapons do not use any. On a weak mobile connection with packet loss, a shout arrived up to 30 s late.

**Not measured yet:** No person has tested the microphone yet, and both browsers in the match test ran on one machine. Integrated graphics were not measured.

## Log

### 2026-12-25 - working tree
Built the rules first, as plain functions with tests: what counts as the same idea ("sword" and "big sword"), the fixed power budget, and the recipe validator. The AI picks looks and behavior. It never picks damage (`shared/idea.ts`, `shared/power.ts`, `shared/recipe.ts`).

Built the backend. A shout claims its idea in one transaction, so two fast repeats cannot both land. Damage is recomputed on the server. A new weapon goes into the armory only when it came from the AI and passed the validator (`convex/runs.ts`, `convex/forge.ts`, `convex/armory.ts`).

Built the interview as a durable workflow: script, then voice. Code fills in the weapon names, so nobody complains about a weapon that was not used (`convex/interviews.ts`, `shared/interview.ts`).

Built the crowd. Friends open a link and yell weapons (`convex/crowd.ts`, `src/pages/Crowd.tsx`).

### 2026-12-26 - working tree
Turned on AssemblyAI and measured it. The small model on our plan was bad at 3D coordinates: a black hole came back as one dome and fourteen copies of the same rod. The model now says "bell top-left round 2 yellow" and code works out where that goes, so parts always touch. (`shared/blueprint.ts`, `shared/readRecipe.ts`, `shared/shapeWords.ts`).

Added powers. The AI can now answer with a short scene made of 21 effects, from a cut to stopped time, and the engine plays it in order. (`shared/scene.ts`, `src/engine/weapons/scene.ts`).

Then we played it and it was too easy. We rebuilt the fight: both roam the arena, the camera follows from behind and locks on, the hero rolls and jumps, and the boss stalks, charges, leaps and chains attacks (`src/engine/bossBrain.ts`, `src/engine/bossMoves.ts`).

Rebuilt how everybody moves, after a player said it did not feel like a real game: planted feet, soft joints, simulated cloth (`src/engine/actors/legs.ts`, `src/engine/actors/cloth.ts`).

Then a player asked for a character of their own, so there is a dressing room (`src/ui/Closet.tsx`). Convex stores the outfit as words from a fixed list.

Made player against player the main game. The server owns words, health and rounds. Each browser moves its own fighter and judges the hits on it. Movement goes from browser to browser, with Convex as the backup path (`convex/duels.ts`, `convex/duelWords.ts`, `src/net/peer.ts`, `src/engine/duel/duel.ts`). The interview now belongs to the losing player, with a voice and a press photo of their own character (`convex/headshots.ts`). When nobody is online a practice bot fights, and its words never count as inventions.

What went wrong:

- Running in a circle dodged everything. Attacks now aim ahead.

A player asked who in real life would shout "fridge magnet". The game now knows several hundred real attacks without an AI call (`shared/moves.ts`, `src/engine/weapons/moves/`). The AI forge still takes everything else.

Players asked for words that make you stronger, and for a game that takes skill. There are now 15 boosts, from wings to a cactus suit. Convex holds them per player and counts them into every blow, so both browsers agree. Each blow glints before it lands, so it can be parried. (`shared/boosts.ts`, `convex/duelBlows.ts`, `src/engine/actors/boosted.ts`).

A player said flying should be useful, and that a better game drops the sword and lets you fight with it. So now words for things fall into the arena, to pick up, aim, swing and shoot. Convex decides who got a weapon and counts what is left in it (`convex/duelItems.ts`, `shared/items.ts`, `src/engine/duel/brawl.ts`, `src/engine/aim.ts`).

### 2026-12-27 - working tree
Players wanted big attacks to cost something, and every attack to have its own reason. Words now cost mana, and big ones count down three seconds in both browsers, long enough to break them or to answer (`shared/mana.ts`, `convex/lib/bigOnes.ts`). Each kind of attack leaves something behind, like fire that burns until you roll (`shared/reasons.ts`, `convex/duelAils.ts`). A domain now stays, with a law on the side of its owner (`shared/realm.ts`).

When two big attacks meet, both players push by hammering a key or screaming. Convex counts the pushes, caps them, and decides once who broke through (`convex/duelClash.ts`, `shared/struggle.ts`).

Then the game had to reward skill. Big attacks are now locked until the crowd wants one: parries, late dodges and combos fill a meter that Convex keeps, for about one mega per match (`shared/hype.ts`). Time stop only stops time, and Convex stops the match clock with it (`shared/halt.ts`). Words that are no attack do nothing and cost mana (`shared/sense.ts`). A mic check comes before the match (`src/ui/MicCheck.tsx`).

What went wrong:

- "Make me big" did nothing, because the rule against "big sword" throws away "big". Wishes are now read first (`shared/wish.ts`).

Then we hunted bugs and fixed 26:

- Closing the page after losing could hand the win to the loser. The server now keeps the winner (`convex/duels.ts`).
- A shield could not finish a match, and a draw hurt only one side (`convex/lib/match.ts`, `tests/fairness.test.ts`).

A player called the characters bad, and they were: boxes with mittens. Three AI helpers built the same hero, we kept the best one and rebuilt all outfits and bosses in its style (`src/engine/looks/blocks/figure/`). Weapons got real models too, 34 of them (`src/engine/weapons/armory.ts`).

A second bug hunt played random matches against the real server functions:

- A parried uppercut could still hurt, and two simultaneous knockouts gave one player the win (`convex/duelBlows.ts`, `tests/simulation.test.ts`).
- A wrong clock on one computer moved the bell (`src/net/duelLine.ts`).

### 2026-12-28 - commits 6532992 to f0542df
Went online, then gave the game a reason to come back. Bosses remember earlier fights with Supermemory, and Firecrawl brings new hot words from the news every day (`convex/tapes.ts`, `convex/hotWords.ts`). The server counts both into the damage itself.

What went wrong:

- The first news search failed on a wrong setting. Sentry reported it before we looked.
- The small model picked dull words like "station". A bigger one runs once a day now, and code drops sad headlines and everything that is not in them.
- The crowd suggested the very attacks the boss had trained for. It no longer does.

Then the third hunt, only for player against player. AI helpers broke matches with two real browsers on purpose, and a script now plays a whole match with a look away, a reload and a rematch (`scripts/whole.mjs`):

- Whoever looked at another tab could not be hurt. A hidden page gets no frames, so its fighter stood still in time. A worker now keeps the fight going there (`src/net/pulse.ts`, `src/engine/game.ts`).
- Long attacks took more than a second to hurt. The first part of a hit is now sent at once (`src/engine/duel/duel.ts`).
- Late news from one round could count in the next. Punches, rolls and pushes now name their round (`convex/duelItems.ts`, `tests/flawless.test.ts`).
- Clones hid nothing from the rival: the real body changed places a third of a second before its copies. Now they move in the same frame (`src/engine/fx/costumes.ts`).
- A parry showed only on the screen of whoever parried (`src/engine/duel/brawl.ts`).
- A reload lost the match. The page now returns to it (`src/ui/useDuel.ts`).

We removed the interviews. A player called them lame, and a rematch is more fun.
