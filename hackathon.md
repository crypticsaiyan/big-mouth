# Hackathon log

- **Project:** Big Mouth
- **Event:** Build Break
- **What it does:** A 3D fighting game for two players where any attack you say or type happens, and each idea works only once for both. Three bosses for playing alone.
- **Live app:** https://frugal-axolotl-455.convex.site
- **Repo:** https://github.com/crypticsaiyan/big-mouth
- **Frontend:** Convex static hosting
- **Convex deployment:** https://frugal-axolotl-455.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/presence, @convex-dev/static-hosting
- **Partner stack:** convex, firecrawl, assemblyai, supermemory, sentry
- **Convex features:** schema, indexes, queries, realtime queries, mutations, actions, scheduled functions, crons
- **Auth:** none
- **AI models:** qwen3.5-4b-32k-fast through the AssemblyAI LLM gateway (weapon recipes), gemma-4-31b through the same gateway (daily hot words), assemblyai-stt-3-7-realtime-agent (speech)
- **Started:** 2026-12-25T08:13:00Z
- **Last updated:** 2026-12-28T06:46:04Z

## Partner evidence

- **Convex:** matchmaking, the shared list of spent words, health and rounds, weapons on the floor, the WebRTC handshake and its backup path, the armory, crowd rooms, votes, nightly job and hosting (`convex/schema.ts`, `convex/duels.ts`, `convex/duelWords.ts`, `convex/duelBlows.ts`, `convex/duelItems.ts`, `convex/duelClash.ts`, `convex/duelAils.ts`, `convex/signals.ts`, `convex/crowd.ts`, `convex/requests.ts`, `convex/crons.ts`)
- **Firecrawl:** a daily Convex cron searches the news of the last day. Five words from the headlines hit harder for everybody until the next day, once per fight, so matches become a race for them (`convex/hotWords.ts`, `convex/lib/firecrawl.ts`, `shared/hotWords.ts`)
- **AssemblyAI:** live speech with a one-minute token made on the server, and weapon recipes through the LLM gateway (`src/voice/mic.ts`, `convex/voice.ts`, `convex/lib/assemblyai.ts`, `convex/lib/design.ts`)
- **Supermemory:** every finished fight is filed under a hash of an anonymous key. Before the next one the boss looks it up, names your favorite attack and takes 40% less from your top three. "Forget me" deletes it (`convex/tapes.ts`, `convex/lib/supermemory.ts`, `convex/lib/reel.ts`)
- **Sentry:** errors from browser and Convex, the time from every shout to its weapon as a trace, an alarm when the daily cron fails, and source maps per release. Never player words or nicknames (`src/net/watchdog.ts`, `convex/reports.ts`, `convex/lib/sentry.ts`, `scripts/deploy.sh`)

## Measured results

Measured on the build machine, a laptop with an RTX 4050, from 2026-12-25 to 2026-12-28. Spoken shouts are synthetic speech played into Chrome as its microphone.

| What | Result |
|---|---|
| From the words to the weapon on the live site, timed by Sentry, mostly our own tests (`docs/sentry.md`) | 0.38 s median, 0.49 s p95, 66 shouts in matches |
| Automated tests | 458 pass, one plays 2,048 short random matches |
| Two browsers, one match: gap between where a player is and where the rival sees them | 0.55 m median, 0.97 m p95 at a running speed of 6.6 m/s |
| Hit in one browser until the server has counted it | about 0.4 s, up to 2.3 s seen once |
| Hit in one browser until the attacker sees the damage, 4 attacks | 0.45 s at most in this run, before 1.2 s for a laser beam |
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

**Not measured:** how well speech works with many different voices and rooms, because the numbers above come from synthetic speech. Both browsers in the match test ran on one machine. Integrated graphics.

## Log

The code went into Git on the evening of 27 December. Entries from before that say "working tree", and the commits of that evening split up two days of work.

### 2026-12-25 - working tree
Built the rules first, as plain functions with tests: what counts as the same idea ("sword" and "big sword"), the fixed power budget, and the recipe validator. The AI picks looks and behavior, never damage (`shared/idea.ts`, `shared/power.ts`, `shared/readRecipe.ts`).

Built the backend. A shout claims its idea in one transaction, so two fast repeats cannot both land, and damage is worked out on the server. Convex features: schema, indexes, mutations, actions (`convex/runs.ts`, `convex/forge.ts`, `convex/armory.ts`). Friends open a link and yell weapons (`convex/crowd.ts`, `src/pages/Crowd.tsx`).

### 2026-12-26 - working tree
Turned on AssemblyAI and measured it. The small model was bad at 3D coordinates: a black hole came back as one dome and fourteen copies of the same rod. The model now says "bell top-left round 2 yellow" and code works out where that goes, so parts always touch (`shared/blueprint.ts`, `shared/readRecipe.ts`).

Made player against player the main game. The server owns words, health and rounds, each browser moves its own fighter and judges the hits on it, and movement goes from browser to browser with Convex as the backup path (`convex/duels.ts`, `convex/duelWords.ts`, `src/net/peer.ts`).

Players asked who in real life would shout "fridge magnet", so the game now knows several hundred real attacks without an AI call (`shared/moves.ts`). They wanted words that make you stronger (`shared/boosts.ts`) and swords they can pick up. Convex decides who got a weapon and counts what is left in it (`convex/duelItems.ts`). What went wrong: running in a circle dodged everything, so attacks now aim ahead.

### 2026-12-27 - ff3e614
Big attacks now cost something. Words cost mana, big ones count down three seconds in both browsers, and a mega has to be earned from the crowd (`shared/mana.ts`, `shared/hype.ts`, `convex/lib/bigOnes.ts`). When two meet, Convex counts the pushes of both players and decides once (`convex/duelClash.ts`).

Then came two bug hunts. The first fixed 26 bugs, the second played random matches against the real server functions. Closing the page after losing could hand the win to the loser, two simultaneous knockouts gave one player the win, and a wrong clock on one computer moved the bell (`convex/duels.ts`, `src/net/duelLine.ts`, `tests/simulation.test.ts`). Then the game went online.

### 2026-12-27 - 9979a9b
Gave the game a reason to come back. Bosses remember earlier fights with Supermemory, and Firecrawl brings new hot words from the news every day. The server counts both into the damage itself. Convex features: crons, internal actions (`convex/tapes.ts`, `convex/hotWords.ts`, `convex/crons.ts`).

What went wrong: the first news search failed on a wrong setting, and Sentry reported it before we looked. The small model picked dull words like "station", so a bigger one runs once a day, and code drops sad headlines and everything that is not in them.

### 2026-12-27 - 85e4b18
Broke matches on purpose with two real browsers (`scripts/whole.mjs`). Whoever looked at another tab could not be hurt, because a hidden page gets no frames, so a worker now keeps the fight going there (`src/net/pulse.ts`). Long attacks took more than a second to hurt, late news from one round could count in the next, and a reload lost the match (`src/engine/duel/duel.ts`, `convex/duelItems.ts`, `src/ui/useDuel.ts`).

Players asked for three changes: no time limit, the same health bar for both, and a knockout one can see. They can now also ask for moves of their own and vote. There is no login, so the server checks for a finished match, one vote per move and a cap per connection. Convex features: request metadata, indexes (`convex/requests.ts`, `convex/lib/match.ts`). We removed the interviews with the loser. A player called them lame, and a rematch is more fun.

### 2026-12-28 - 006cae9
Added "How to play" to the title screen (`src/ui/HowTo.tsx`), then let an AI reviewer read the code cold and fixed what it found. A page could claim a boss knockout after one word, or a parry for everything, so the server now caps both (`convex/lib/fightLog.ts`, `convex/duelBlows.ts`). AI, voice and memory limits also count per internet connection (`convex/limits.ts`). Perfect dodges had no limit at all until the fourth review; now they share one with parries, and nobody stunned can claim one. The microphone gave up for the whole match when its line dropped once. It now opens a new one (`src/voice/mic.ts`).

"Forget me" deleted the notes at Supermemory but not the fights in our own tables, and those tables grew forever. Now it deletes both, and a cron sweeps fights after a day (`convex/tapes.ts`, `convex/sweep.ts`). A word whose AI answer never comes is given back by a scheduled function (`convex/runs.ts`), an open rematch closes itself instead of a query asking for the time (`convex/duels.ts`), and heartbeats have rows of their own, so they no longer send the whole match to both browsers (`convex/lib/alive.ts`). Somebody who got up after a knockout was counted as two fights by the boss. Notes now carry a number (`shared/tapes.ts`).

### 2026-12-28, evening, after week 2 closed
Phones were an afterthought: held sideways, the Hit button lay outside the screen. The fight screen got new thumb controls (`src/ui/ThumbPad.tsx`), every menu fits both ways up, and a fight fills the screen by itself (`src/ui/usePhone.ts`). Phones draw 123 instead of 164 things per picture, and 629 thousand instead of 962 thousand triangles (simulated phone, no real one measured).

What went wrong: a phone that saves power and a phone that is too slow both show exactly 30 pictures a second, so the first version left the slow one alone. The game now tries its plainest picture once, and only the slow one gets faster by it (`src/engine/gfx/pace.ts`).

The first real phone then showed two more faults. It misheard attacks: its speaker plays the fight right beside its microphone. With 16 synthetic shouts over recorded fight sound the speech service got 12 right in quiet, 8 when the fight was as loud as the voice, and 5 when it was twice as loud. On phones the game now plays at a third while the microphone is open and almost stops while somebody speaks (`src/engine/audio/sound.ts`), and the service gets 100 expected phrases instead of 40. And the picture had hard, jagged edges, because phones drew few pixels without smoothing. They now draw up to 1.8 times as many and smooth them (`src/engine/gfx/pace.ts`).

### 2026-12-31
The game had 64 kinds of attack and no place to try them. It now has 84, from a guillotine and pirate ships to a T-rex and a judo throw that really throws the rival (`shared/moves.ts`, `src/engine/weapons/moves`). A new practice screen has a dummy that never tires, free mana and a book of every attack; whatever you have said once is marked in it (`shared/book.ts`, `src/ui/Practice.tsx`). Five pairs of attacks now belong together, such as soaking somebody before the lightning, and the server does that sum like all others (`shared/reasons.ts`). A menu inside the fight explains the keys and asks before you give up (`src/ui/FightMenu.tsx`).

What went wrong: when we filmed every old attack from where the player stands, many good looking scenes could not be read. Pieces started above the picture, hits were too small, and the name tag of the rival covered what had just happened to them. The worst ones were staged again and the tag now steps aside (`src/engine/duel/ring.ts`).
