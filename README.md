# Big Mouth

**A 3D fighting game in the browser where your mouth is the weapon. Say any attack and it happens, but every idea works only once for everyone in the ring.**

**[Play it now](https://frugal-axolotl-455.convex.site)**: no login, no download, and typing works as well as talking. Made for Build Break with Convex, Firecrawl, AssemblyAI, Supermemory and Sentry.

![A player runs through a brick arena, aims, and shouts attacks at a rival](docs/play.webp)

Fighting games make you learn buttons. Here you only have to think of something: "uppercut", "ghost train", "falling piano". The no-repeat rule turns that into a duel of ideas: if both players shout "sword" in the same instant, one Convex transaction decides who gets it, and it is gone for the other one. You still have to run, aim, roll and parry like in any fighting game.

| Measured | |
|---|---|
| From the last sound of a shout to a weapon the world knows | 0.7 to 1.2 s |
| The same for a weapon the AI has to invent first | 1.7 to 2.2 s |
| From a hit in one browser to the damage on the other screen | 0.45 s at most in 4 attacks. In another run the server once took 2.3 s to count a hit |
| From the words to the weapon on the live site, as Sentry saw it | 0.38 s median, 0.49 s p95, 66 shouts, mostly our own tests |

The first three were measured by scripts, with synthetic speech played into Chrome as its microphone. More numbers, and what was not measured, are in the [build log](hackathon.md).

## The interesting part: two people shout the same word

Both players share one list of spent words. If both shout "uppercut" in the same instant, exactly one of them may have it. `take` in [`convex/duelWords.ts`](convex/duelWords.ts) reads the list, checks mana and marks the word as spent in **one Convex transaction**, so there is no lock, no queue and no tie. Both browsers subscribe to the same rows and play the same attack:

![The same match in two browsers side by side: a tornado and a fireball appear in both at once](docs/two-browsers.webp)

The same idea decides everything two people can reach for at once: the last free seat in a match, a sword on the floor ([`convex/duelItems.ts`](convex/duelItems.ts)), two mega attacks that meet ([`convex/duelClash.ts`](convex/duelClash.ts)), and who becomes the inventor of a new weapon ([`convex/armory.ts`](convex/armory.ts)). `tests/simulation.test.ts` plays 2,048 short random matches against the real server functions to look for a way around it.

## Try it in 60 seconds

1. Open the [game](https://frugal-axolotl-455.convex.site) and press **Fight a player**. If nobody else is there within nine seconds, a bot at a random level steps in.
2. Allow the microphone and say "fireball", or skip that and press Enter to type.
3. Say `katana`, run to it (W A S D), pick it up and click to swing.
4. Say `katana` again. It is spent now, and repeating it hurts you.
5. Turn your job, your lunch or your pet into an attack nobody has ever said, like `accountant kick` or `noodle whip`. The AI builds it in about two seconds and your nickname stays on it.
6. Press **Fight a friend** and open the link in a private window next to this one. Now you see both sides of the same match.

"How to play" on the title screen has the rules and the controls on one card.

## What the partners do

| Partner | What it does here | See it yourself | Code |
|---|---|---|---|
| **Convex** | The referee. Pairs players, decides who said a word first, owns health and rounds, hands out weapons on the floor, runs the clocks, and serves the site itself | Press "Fight a friend", and open the link in a private window | [`duelWords.ts`](convex/duelWords.ts), [`duels.ts`](convex/duels.ts), [`duelBlows.ts`](convex/duelBlows.ts), [`schema.ts`](convex/schema.ts) |
| **Firecrawl** | The news. Every night it searches the headlines of the day, and five words from them hit harder for everybody until the next night. The server adds that to the damage ([`arm.ts`](convex/lib/arm.ts)), and each pays once per match | The hot words on the title screen. Each links to the article it came from | [`hotWords.ts`](convex/hotWords.ts), [`firecrawl.ts`](convex/lib/firecrawl.ts) |
| **AssemblyAI** | Two jobs. **The ears:** streaming speech turns a shout into text. **The forge:** a small model behind its LLM gateway designs weapons nobody has said before | Allow the microphone, then say an attack that cannot exist | [`mic.ts`](src/voice/mic.ts), [`voice.ts`](convex/voice.ts), [`design.ts`](convex/lib/design.ts) |
| **Supermemory** | The memory of the bosses. They look up your earlier fights, name your favorite attack and take 40% less from your top three | "Fight a boss" twice and use the same attack in both. The second time the boss tells you | [`tapes.ts`](convex/tapes.ts), [`supermemory.ts`](convex/lib/supermemory.ts) |
| **Sentry** | The alarm. Errors from browser and server, the time from every shout to its weapon, and a monitor on the nightly job | [What it recorded](docs/sentry.md): the times of 307 shouts and the monitor of the nightly job. It reported our first failed news search before we looked | [`watchdog.ts`](src/net/watchdog.ts), [`sentry.ts`](convex/lib/sentry.ts) |

Convex also brings two components (rate limiter and static hosting), scheduled functions that end countdowns and give back words the AI never answered, and crons for the hot words and for clearing old fights.

When a partner is down or has no key, the game goes on without that part. [`hackathon.md`](hackathon.md) is the build log, with measured results and what went wrong.

The title screen with the hot words of the day from Firecrawl:

![Title screen. Under the buttons: Hot words from today's news hit harder, followed by five words](docs/title.jpg)

This is Supermemory at work: the boss has seen this player four times and takes less from their favorite attack.

![A boss with a lion's mane says: I watched 4 of your fights. Shark Attack? I trained for that.](docs/boss-remembers.jpg)

## What the server trusts

Movement and timing live in the browsers, everything else on the server. This is where the line runs:

| Claim of a browser | What the server does with it |
|---|---|
| "I said this word" | Checks mana, hype, decency and repeats itself |
| "It hurt this much" | Works out the damage itself. The browser of the victim only says which share arrived, and each part counts once |
| "It missed me" | Believed for a while. The browser of the attacker also tells which of its blows clearly landed, and when the two stories have nothing in common any more the match is called off and nobody wins ([`convex/witness.ts`](convex/witness.ts)) |
| "This is where I am, and my shot hit you" | Checked by the browser of whoever is shot at: impossible positions are dropped, no weapon shoots faster than it can, and a shot has to end near its target ([`track.ts`](src/engine/duel/track.ts), [`brawl.ts`](src/engine/duel/brawl.ts)) |
| "I dodged at the last moment" or "I parried" | Believed, because it happens within a fraction of a second on one screen. It pays, so it is capped: once per attack, never before the attack can have arrived, never while stunned, no parry against what fills the arena, like a tsunami, and both share one limit per player (`skillSeat` in [`convex/limits.ts`](convex/limits.ts)). Stopping bullets pays nothing and has no limit |
| "I reached the katana" | Whoever said the word has the first second and a half. After that it is believed, and the first to ask gets it |
| "It was empty" or "I punched that often" | Nothing is used faster than its pace, and only a full series ends in a kick ([`shared/pace.ts`](shared/pace.ts)) |
| "My shield is up now" or "I rolled out the fire" | A heal has to be used soon, a boost runs from when it could have been put on, and fire burns for at least a second |
| "I pushed this hard" | Capped at what a hand or a voice can do ([`convex/duelClash.ts`](convex/duelClash.ts)) |
| "I knocked the boss out" | Counts once per boss, and only after the words of this fight took a fifth of its health. The rest may be punches, which only the browser sees ([`convex/lib/fightLog.ts`](convex/lib/fightLog.ts)) |

So a program that parries and dodges with perfect timing, or admits just enough hits, is still hard to beat. A real ranking would need a server that simulates the fight; this game has none and shows no leaderboard.

## What is in the game

**Words**

- **Real moves, no waiting.** 84 kinds of attack, each with its own body language and effects, reached by several hundred phrases. Twists work too: an ice punch freezes, a thunder punch strikes. Anything else goes to the AI forge.
- **Say it, hold it.** "Katana" or "rocket launcher" falls into the arena, and whoever gets there first picks it up. 34 weapons have a model of their own, swords break, guns run empty, and a parry knocks a blade out of the hand.
- **Say it, wear it.** "Dragon wings", "iron armor", "super saiyan": 15 kinds of boost change your own fighter for some seconds.
- **Every attack has its own reason.** Fire burns until you roll it out, lightning hits wet skin half again as hard, poison stops healing. There are 37 of these in `shared/reasons.ts`.
- **Only attacks count.** "Rabbit" or "I am sorry" is no attack: nothing happens, and it costs you 15 mana.
- **The world armory.** The first player ever to say a weapon invents it. It is saved with their nickname and loads at once for everybody after that.

**Skill**

- **Aim, roll, jump, parry, fly.** A crosshair shows where you strike. Every blow glints before it lands: parry then and part of it flies back, or roll at the last moment and your next word hits 30% harder. With wings you shoot harder and can dive.
- **Mega attacks have to be earned.** Good play fills a hype meter, for about one mega in a match. It takes almost half of your mana and counts down "3, 2, 1". Where it will land glows red, so the rival can run, or hurt you in time and break it.
- **Domains and time stop.** "Domain expansion" takes over the arena for 14 seconds with a law on the side of its owner. "Stop time" freezes the rival and everything in the air.
- **Combos.** What the first attack leaves behind makes the right second one hit harder: soak them, then say lightning. There are five, and the plate of the rival says what fits now.
- **Push of war.** In a duel, when two mega attacks meet, both players hammer Space or scream into the microphone.

**Modes**

- **Player against player**, with strangers or by a link to a friend. First to two knockouts, no time limit. A friend link waits for your friend.
- **Royal Rumble.** Six fighters share one list of spent words. The fight starts when six join or after 20 seconds, when bots fill any empty places. One life each. A knockout earns you 20 health. Last one standing wins.
- **Fight a boss.** Choose Sir Rustalot, The Soup Giant or The Champion. Each has an attack that nobody dodges: the ground turns violet, a parry softens it, and a heavy hit stops it. Nothing gives you health back, and one knockout ends the fight. They remember you.
- **Practice.** A training dummy, where words are free and can be repeated, or a bot at a level you choose. The attack book lists the attacks with a scene of their own, and one tap tries them on the dummy.
- **Request a move.** Players vote for attacks they want animated by hand. [`docs/votes.md`](docs/votes.md) tells how votes are counted without a login.
- **Your own fighter.** Six heads, tops and legs to mix, hats, things for the back, dyes and skin colors.

**Controls:** W A S D run, mouse aims and strikes, Shift rolls, Space jumps, F parries, Enter types. Phones have a thumb stick and buttons. The whole list is in [`docs/controls.md`](docs/controls.md).

## How it works inside

- **A match.** Convex pairs the players and owns words, health, rounds and weapons. Movement goes straight from browser to browser over WebRTC, with Convex as the handshake and the backup path. Each browser decides whether its own fighter was hit.
- **A word.** Known moves start at once, without AI. Anything else is looked up in the armory, and a small model designs what is not there yet. It chooses looks and behavior; damage comes from a fixed power budget on the server.
- **When the AI is slow or down,** the word itself flies as a weapon in 3D letters.
- **Limits.** AI, voice and memory are limited per player, per internet connection and for the whole world ([`limits.ts`](convex/limits.ts), [`network.ts`](convex/lib/network.ts)).

Step by step, with the files: [`docs/how-it-works.md`](docs/how-it-works.md).

## What the game remembers

| What | Where | How long |
|---|---|---|
| Weapons you invented, with your nickname | Convex | For good, that is the point |
| Fights, words and scores | Convex | One day |
| Which attacks you used in your fights | Supermemory, in a space named by a hash of a random key in your browser | Until you press "Forget me" |
| Your votes for new moves, and that you have finished a match | Convex | For good, so nobody votes twice |
| Errors and timings, never words or nicknames | Sentry | As set in Sentry. No session recording |

"Forget me" on the title screen deletes the Supermemory space and your boss fights at once. Your voice goes from the browser straight to AssemblyAI, and the game keeps no recording. In a match the browsers learn each other's network addresses, as in any video call.

## Run it

```sh
npm install
npx convex dev      # creates a dev deployment and writes .env.local
npm run dev         # http://localhost:5199
```

What each key adds:

| Name | Where | Without it |
|---|---|---|
| `ASSEMBLYAI_API_KEY` | `npx convex env set` | Typing only. New words fly as 3D letters. |
| `FORGE_MODEL` | `npx convex env set` | New weapons come from `qwen3.5-4b-32k-fast`. |
| `FIRECRAWL_API_KEY` | `npx convex env set` | No hot words. They also need the AssemblyAI key. |
| `SUPERMEMORY_API_KEY` | `npx convex env set` | Bosses remember nobody. |
| `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` | `npx convex env set` | Players whose networks forbid a direct line move through Convex, which costs the most calls. Cloudflare Realtime gives out the keys. |
| `SENTRY_DSN` | `npx convex env set` | Failures of the backend are only in its own log. |
| `VITE_SENTRY_DSN` | `.env.local`, build time | Failures in the browser are not reported. |

`npx convex run hotWords:pick` fetches the hot words at once instead of waiting for the night.

513 tests cover the rules, the server functions and the screens. `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` check everything, also on every push (`.github/workflows/checks.yml`). The server tests drive the real Convex functions with `convex-test`. [`docs/running.md`](docs/running.md) has the scripts that play the real game in Chrome, how to put it online, and how fast it runs.

## Where things are

| Folder | What is in it |
|---|---|
| `convex/` | The server: matches, words, items, armory, votes, partners |
| `shared/` | The rules as plain functions. Server and browser run the same files |
| `src/engine/` | The 3D game: fighters, bosses, weapons, effects, camera, sound |
| `src/net/`, `src/voice/`, `src/ui/` | Connection, microphone, and everything in React |
| `tests/`, `scripts/` | Tests of rules and server, and browsers that play by themselves |

No character is a downloaded 3D model and nobody is animated by a recording. [`docs/art.md`](docs/art.md) tells how the art is made.

## Credits

- The paintings behind three earlier looks, which players no longer see, were generated with GPT Astra 6.3 ([`docs/art.md`](docs/art.md)).
- Every sound effect and the music are synthesized in the browser with Web Audio.
- Fonts: Lilita One, Rubik, Dela Gothic One, Chakra Petch, Cormorant Garamond and EB Garamond, all under the SIL Open Font License.
- Libraries: Three.js (MIT), postprocessing (Zlib), React (MIT), Convex and its components (Apache-2.0), Sentry browser SDK (MIT).

## License

[MIT](LICENSE) for the code. The fonts and libraries above keep their own licenses.
