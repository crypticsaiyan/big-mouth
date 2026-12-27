# Hackathon log

- **Project:** Big Mouth
- **Event:** Build Break
- **What it does:** A 3D fighting game for two players where any attack you say or type happens, each idea works only once for both, and the loser gives a furious interview about what hit them. Three bosses for playing alone.
- **Live app:** https://frugal-axolotl-455.convex.site
- **Repo:** https://github.com/crypticsaiyan/big-mouth
- **Frontend:** Convex static hosting, https://frugal-axolotl-455.convex.site
- **Convex deployment:** frugal-axolotl-455 (production)
- **Components:** @convex-dev/rate-limiter, @convex-dev/workflow, @convex-dev/presence, @convex-dev/static-hosting
- **Partner stack:** convex, assemblyai, sentry
- **Convex features:** schema, indexes, realtime queries, mutations, actions, scheduled functions, crons, file storage, durable workflow
- **Auth:** none
- **AI models:** qwen3.5-4b-32k-fast through the AssemblyAI LLM gateway (weapon recipes and interview scripts), assemblyai-stt-3-7-realtime-agent (speech)
- **Started:** 2026-12-25T08:13:00Z
- **Last updated:** 2026-12-27T18:40:00Z

## Partner evidence

- **Convex:** matchmaking, the shared words, health and rounds of a match, the WebRTC handshake and its backup path, the armory, crowd rooms, the interview workflow and the wall (`convex/duels.ts`, `convex/duelWords.ts`, `convex/duelBlows.ts`, `convex/duelClash.ts`, `convex/duelAils.ts`, `convex/duelItems.ts`, `convex/signals.ts`, `convex/moves.ts`, `convex/forge.ts`, `convex/interviews.ts`, `convex/crowd.ts`)
- **AssemblyAI:** live speech with a one-minute token made on the server, weapon recipes and scripts through the LLM gateway, and the voices of bosses and players (`convex/lib/assemblyai.ts`, `convex/voice.ts`, `src/voice/mic.ts`)
- **Sentry:** browser error reporting without player words or nicknames. Off until a DSN is set at build time (`src/net/watchdog.ts`, `src/main.tsx`)

## Measured results

Measured on the build machine, a laptop with an RTX 4050, from 2026-12-25 to 2026-12-27. Spoken shouts are synthetic speech played into Chrome as its microphone.

| What | Result |
|---|---|
| Automated tests | 333 pass, one plays 2,048 short random matches |
| Two browsers, one match: gap between where a player is and where the rival sees them | 0.55 m median, 0.97 m p95 at a running speed of 6.6 m/s |
| Hit in one browser until the server has counted it | about 0.4 s, up to 2.3 s seen once |
| Full match between two scripted browsers on the live site | 60 s, 27 words, no browser errors, rematch works |
| New spoken weapon, from last sound to weapon ready | 1.7 to 2.2 s, median 1.8 s, 5 shouts |
| Known spoken weapon, same measure | 0.7 to 1.2 s, 5 shouts |
| Speech recognition alone | about 0.7 s, all 5 names right in each of 2 runs |
| AI recipe time from a script | median 0.9 s, slowest 2.0 s, 18 words |
| All three bosses, each beaten by a script that dodges 70% of attacks | 63, 94 and 211 s, 92 words, 5 falls, no browser errors |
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
Turned on AssemblyAI and measured it. The small model on our plan was bad at 3D coordinates: a black hole came back as one dome and fourteen copies of the same rod. We stopped asking for numbers. The model now says "bell top-left round 2 yellow" and code works out where that goes, so parts always touch. (`shared/blueprint.ts`, `shared/readRecipe.ts`, `shared/shapeWords.ts`).

Added powers. "Dimension slash" used to come out as a plain beam, because the game only knew objects. The AI can now answer with a short scene made of 21 effects, from a cut to stopped time, and the engine plays it in order. All 11 test ideas gave usable answers (`shared/scene.ts`, `src/engine/weapons/scene.ts`, `src/engine/fx/sheets.ts`).

Changed the look to an old stone arena at dusk. GPT Astra 6.3 painted body parts, and our own scripts turned the pictures into jointed 3D models (`art/paint.py`, `art/bake.ts`).

Then we played it and it was too easy. We rebuilt the fight: both roam the arena, the camera follows from behind and locks on, the hero rolls and jumps, and the boss stalks, charges, leaps and chains attacks (`src/engine/bossBrain.ts`, `src/engine/bossMoves.ts`).

Rebuilt how everybody moves, after a player said it did not feel like a real game. Now a foot stands still in the world until its next step, the legs bend to reach it, joints fold softly, and coats and capes are simulated cloth (`src/engine/actors/legs.ts`, `src/engine/actors/cloth.ts`, `src/engine/gfx/skin.ts`).

Then a player asked for more styles and a character of their own. A look is now a plug-in, loaded only when chosen (`src/engine/looks/look.ts`). A dressing room followed (`src/ui/Closet.tsx`, `shared/outfit.ts`). Convex stores the outfit as words from a fixed list.

Made player against player the main game. The server owns words, health and rounds. Each browser moves its own fighter and judges the hits on it. Movement goes from browser to browser, with Convex as the backup path (`convex/duels.ts`, `convex/duelWords.ts`, `src/net/peer.ts`, `src/engine/duel/duel.ts`). The interview now belongs to the losing player, with a voice and a press photo of their own character (`convex/headshots.ts`). When nobody is online a practice bot fights, and its words never count as inventions.

What went wrong:

- Running in a circle dodged everything. Attacks now aim a little ahead of a runner.

A player asked who in real life would shout "fridge magnet". The game now knows real attacks by several hundred phrases. They need no AI call (`shared/moves.ts`, `src/engine/weapons/moves/`). The AI forge still takes everything else.

Players asked for words that make you stronger, and for a game that takes skill. There are now 15 boosts, from wings to a cactus suit. Convex holds them per player and counts them into every blow, so both browsers agree. Each blow glints before it lands, so it can be parried. (`shared/boosts.ts`, `convex/duelBlows.ts`, `src/engine/actors/boosted.ts`).

A player said flying should be useful, and that a better game drops the sword and lets you fight with it. So now words for things fall into the arena, to pick up, aim, swing and shoot. Convex decides who got a weapon and counts what is left in it (`convex/duelItems.ts`, `shared/items.ts`, `src/engine/duel/brawl.ts`, `src/engine/aim.ts`).

What went wrong:

- When both reached for one sword, the slower one swung a ghost for a moment. Such swings no longer count.

### 2026-12-27 - working tree
Players wanted big attacks to cost something, and every attack to have its own reason. Words now cost mana, and big ones count down three seconds in both browsers, long enough to break them or to answer (`shared/mana.ts`, `convex/lib/bigOnes.ts`). Each kind of attack leaves something behind, like fire that burns until you roll (`shared/reasons.ts`, `convex/duelAils.ts`). A domain now stays, with a law on the side of its owner (`shared/realm.ts`).

When two big attacks meet, both players push by hammering a key or screaming. Convex counts the pushes, caps them, and decides once who broke through (`convex/duelClash.ts`, `shared/struggle.ts`).

Then the game had to reward skill. Big attacks are now locked until the crowd wants one: parries, late dodges and combos fill a meter that Convex keeps, for about one mega per match (`shared/hype.ts`). They show in red where they land, so a giant fist can be dodged (`src/engine/weapons/live.ts`). Time stop only stops time, and Convex stops the match clock with it (`shared/halt.ts`). Words that are no attack do nothing and cost mana (`shared/sense.ts`). The arena grew by 30%, and a mic check comes before the match (`src/ui/MicCheck.tsx`).

What went wrong:

- "Make me big" did nothing, because the rule against "big sword" throws away "big". Wishes are now read first (`shared/wish.ts`).

A player said the bot was too strong. It now has three levels and starts on easy (`src/engine/duel/level.ts`). There are 32 more attacks, 64 kinds in all, among them a dragon, a falling piano and a lasso that pulls the rival in.

Then we hunted bugs and fixed 26:

- Closing the page after losing could hand the win to the loser. The server now keeps the winner (`convex/duels.ts`).
- A shield could not finish a match, and a draw hurt only one side (`convex/lib/match.ts`, `tests/fairness.test.ts`).
- Pressing Cancel on a slow line started a match anyway.

A player called the characters bad, and they were: boxes with mittens. Three AI helpers built the same hero, we kept the best one and rebuilt all outfits and bosses in its style (`src/engine/looks/blocks/figure/`). Weapons got real models too, 34 of them (`src/engine/weapons/armory.ts`).

A second bug hunt played random matches against the real server functions:

- A parried uppercut could still hurt, and two simultaneous knockouts gave one player the win (`convex/duelBlows.ts`, `tests/simulation.test.ts`).
- A wrong clock on one computer moved the bell (`src/net/duelLine.ts`).

The interview after every match kept people from the rematch, so it is now only a link.
