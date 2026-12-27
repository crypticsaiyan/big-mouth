# Big Mouth

**Play it: https://frugal-axolotl-455.convex.site**

A 3D fighting game in the browser where your mouth is your weapon. Say any attack and it happens, but each idea works only once, for both of you.

- **Mic check.** Before a match you say "fireball" once and see that the game hears you. You can pick another microphone there, which helps when a Bluetooth headset makes the game sound muffled. Or you type; everything works without a microphone.
- **Player against player.** Press one button and fight whoever else is there, or send a friend a link. First to two knockouts wins, and there is no time limit. If nobody shows up within nine seconds, a practice bot steps in, and it says that it is one. You pick easy, normal or hard, and it gets careless when it is far ahead.
- **Real moves, no waiting.** "Uppercut", "roundhouse kick", "fireball", "machine gun", "fire dragon", "ghost train", "falling piano", "grim reaper": 64 kinds of attack, each with its own body language and effects, reached by several hundred phrases. Twists work too: an ice punch freezes, a thunder punch strikes. Anything else goes to the AI forge.
- **Say it, hold it.** "Katana", "shotgun" or "rocket launcher" falls into the arena. Whoever gets there first picks it up, even if the other one said it. Then aim and click: 34 weapons have a model of their own, swords break after a few swings, guns run empty, and a parried swing knocks the weapon out of the hand.
- **Your aim counts.** A crosshair shows where you strike. Fireballs and beams go where you point, not where the rival is.
- **Say it, wear it.** "Dragon wings", "iron armor", "energy drink", "health potion", "super saiyan", "invisibility cloak", "cactus suit": 15 kinds of boost change your own fighter for some seconds, and everybody can see it. New ideas like "bouncy castle shoes" work too.
- **Skill decides.** Every blow glints just before it lands. Parry then, and part of it flies back. Roll at the last moment for a perfect dodge: breath back, and your next word hits 30% harder. Or fly over it.
- **Flying is an attack.** From the air you shoot 30% harder, and you can dive: crash down where you point, up to three times per pair of wings.
- **Every attack has its own reason.** Fire burns until you roll it out. Water soaks, and lightning hits wet skin half again as hard. A blade finds the gap in armor, a black hole swallows boosts and mana, light blinds, poison stops healing. There are 37 of these, all in `shared/reasons.ts`.
- **Mana and a countdown.** Words cost mana, which comes back with time, punches, parries and perfect dodges. The big ones take almost half of the bar, and both players see "3, 2, 1" before they go off. Hurt the speaker in time and the attack breaks.
- **A mega attack has to be earned.** Parries, late dodges, combos and good hits win over the crowd. A full hype meter unlocks one big attack, which is about one per match. The second is harder to earn, and there is no third.
- **Big attacks can be dodged.** A giant fist, a meteor or a tsunami shows in red where it will land. Run out of it, roll at the last moment, or jump over what comes along the floor.
- **Time stop stops time.** It does no damage. The rival and everything in the air stand still for four and a half seconds, and only you can move and strike.
- **Domains are places.** "Domain expansion" takes over the arena for 14 seconds. It does no damage by itself. Inside, the words of its owner hit harder and cost half, and one of six laws applies: fire makes the owner's bare hands burn, deep water slows the guest, silence heals the owner. Hurt the owner enough and the world breaks like glass, or open your own domain and fight for the ring.
- **Push of war.** When two big attacks meet, the arena is cut in two and both players push: hammer Space, or scream into the microphone. The border moves with every push, the element that beats the other starts ahead, and the clearer the win, the more it hurts.
- **Clones and teleports that work.** Clones copy every step, trade places in smoke, and all carry your name tag, so nobody can tell who is real. A teleport puts you behind the rival with a stronger next word.
- **Bare hands.** No word ready? Click for left, right, hook and kick. Punches hurt little but bring back mana.
- **No repeats.** Say "sword", and "sword" and "big sword" are gone for you and for your rival. Say it anyway and it hurts you.
- **The final word.** The winner may say one last new thing.
- **Only attacks count.** "Rabbit", "lock" or "I am sorry" is no attack: nothing happens, and it costs you 15 mana. "Make me big" is fine, and does exactly that.
- **Real footwork.** An attack goes where you were heading, so turn, roll or jump. Hide behind stacks of bricks and parked taxis, or jump on the low ones.
- **Three bosses.** For playing alone: Sir Rustalot, The Soup Giant and The Champion. They stalk, leap and charge, and a charging boss can be tricked into running into things.
- **Bosses remember you.** Come back another day and the boss has watched your earlier fights. It names your favorite attack and takes 40% less from your top three. "Forget me" on the title screen makes you a stranger again.
- **Hot words.** Every day five words from the news hit harder, like "robot" or "storm". Each pays once per fight, for whoever says it first.
- **Shout a power, see the power.** "Dimension slash", "domain expansion", "stop time" and "spirit bomb" are not objects, so they play as scenes with their own light and sound.
- **Toy fighters in a world of bricks.** The arena and the crowd are bricks. The fighters are sculpted like designer toys: they blink, grin and shout with your voice.
- **Your own fighter.** The dressing room has six heads, tops and legs to mix, eight hats, six things for the back, dyes and skin colors. The boss has opinions about your clothes.
- **The world armory.** The first player ever to say a weapon invents it. It is saved with their nickname and loads at once for everybody after that.
- **The crowd.** Friends join by link on a phone and shout weapons for the fighter to catch.

There is no login anywhere, and typing works as well as talking. "Fight a boss" on the title screen is one boss for one player; after 60 seconds the boss is enraged.

## Controls

| | Keyboard and mouse | Phone |
|---|---|---|
| Speak | Enter, type, Enter, or the microphone | The line at the bottom, or the microphone |
| Run | W A S D or arrows. Arrows also work while typing | Left thumb |
| Aim | Click the arena once, then move the mouse. Esc lets the mouse go | Right thumb |
| Punch, strike, shoot or dive | Left mouse button, or R | Hit |
| Swap for a weapon on the ground, or dive | E | Walk over it with empty hands |
| Roll | Shift | Roll |
| Parry | F or the right mouse button | Parry |
| Jump, or climb while flying | Space | Jump |
| Push when two big attacks meet | Any key, or scream | Any button, or scream |
| Crosshair, or camera locked on the rival | Q | Always locked on |

The ground burns where a blow will land. Against a boss, time slows while you type, until your breath runs out, and getting hit while a weapon charges halves it. If a boss knocks you down you can get up, but it gets a fifth of its strength back, and less each time after that.

## Run it

```sh
npm install
npx convex dev      # creates a dev deployment and writes .env.local
npm run dev         # http://localhost:5199
```

The game runs without any partner key. What each key adds:

| Name | Where | Without it |
|---|---|---|
| `ASSEMBLYAI_API_KEY` | `npx convex env set` | Typing only. New words fly as 3D letters. |
| `FIRECRAWL_API_KEY` | `npx convex env set` | No hot words. They also need the AssemblyAI key. |
| `SUPERMEMORY_API_KEY` | `npx convex env set` | Bosses remember nobody. |
| `SENTRY_DSN` | `npx convex env set` | Failures of the backend are only in its own log. |
| `VITE_SENTRY_DSN` | `.env.local`, build time | Failures in the browser are not reported. |

`npx convex run hotWords:pick` fetches the hot words at once instead of waiting for the night.

To watch scripts play against `npm run dev`: `node scripts/duel.mjs <folder>` fights the practice bot, `node scripts/pair.mjs <folder>` makes two browsers find and fight each other, `node scripts/skill.mjs <folder>` parries, dodges and flies on cue, `node scripts/items.mjs <folder>` picks up, aims, disarms and dives, `node scripts/solo-items.mjs <folder>` does it against a boss, `node scripts/clash.mjs <folder>` opens domains, stops time and lets attacks collide, `node scripts/clash-pair.mjs <folder> <rays|domains|stop|fist>` does it between two browsers, `node scripts/solo-realm.mjs <folder>` against a boss, `node scripts/tricks.mjs <folder>` checks clones and teleports, `node scripts/mana.mjs <folder>` the countdown, `node scripts/mega.mjs <folder> "giant fist,tsunami" me run` lets big attacks fall on somebody who runs, `node scripts/mic.mjs <folder>` checks the microphone step, `node scripts/full.mjs` plays the three-boss show, and `node scripts/moves.mjs <folder> <look> "fireball"` films one move frame by frame. Checks: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## Put it online

```sh
npx convex env set --prod ASSEMBLYAI_API_KEY   # asks for the value, same for the other keys
npm run deploy                                 # backend and game, served from <deployment>.convex.site
```

`npm run deploy` sends the source maps to Sentry and needs its CLI (`sentry auth login`). Without Sentry use `npx @convex-dev/static-hosting deploy`. Set `SENTRY_ENVIRONMENT` to `production` there to turn on the alarm for the daily job.

## Speed

Measured on a laptop with an RTX 4050 at 1920x1080: about 2.5 ms GPU and 1.3 ms CPU per frame in a fight, and no attack froze the picture for more than 39 ms when used for the first time. On a simulated 10 Mbit/s line the title can be clicked after 1.3 s. Integrated graphics were not measured. The game lowers its own quality when frames run late (`src/engine/gfx/pace.ts`). `node scripts/perf.mjs` measures the frame time without the 60 fps cap.

## How a match works

1. **Finding each other.** `convex/duels.ts` pairs two waiting players in one transaction, so nobody is matched twice. A link carries a five-letter code instead.
2. **Words, health, rounds.** The server owns them. `convex/duelWords.ts` claims an idea for the match in one transaction, so if both shout "uppercut" at once, one gets it. `convex/duelBlows.ts` settles what a blow, a parry or a perfect dodge is worth, boosts included. Both browsers watch the same rows and play the same attack.
3. **Movement.** It goes straight from browser to browser over WebRTC. Convex carries the handshake (`convex/signals.ts`), and also the movement itself when no direct connection is possible (`convex/moves.ts`).
4. **Hits.** Each browser decides whether its own fighter was hit, because that is where the dodge happened. The server decides what a hit is worth. A cheater could claim to have dodged, but cannot deal extra damage.
5. **Things to hold.** A weapon on the ground is a row in Convex. `convex/duelItems.ts` gives it to one player in one transaction and counts its swings and shots, so a broken sword is broken for both. `shared/items.ts` says what can be held and how it handles.
6. **Big attacks.** The server names the moment one goes off, so both browsers count down together (`convex/lib/bigOnes.ts`). It also keeps the hype meters (`shared/hype.ts`) and says who stands still when time does (`shared/halt.ts`). When two meet, `convex/duelClash.ts` adds up the pushes of both players, with a limit no hand can beat, and decides once who broke through. What sticks to a player and what a domain does each second is counted by a scheduled function (`convex/duelAils.ts`).
7. **Looking away.** A hidden or covered tab is not drawn, but its fight goes on (`src/net/pulse.ts`), so nobody is safe behind another window.
8. **Leaving.** A player who is silent for twelve seconds loses the match.

A direct connection means that the two browsers learn each other's network address, as in any video call. The public STUN servers of Cloudflare and Google help to set it up.

## How any word becomes a weapon

1. `shared/sense.ts` turns away what is no attack, and only asks the AI when it is unsure. `shared/wish.ts` understands "make me big". `shared/idea.ts` reduces the rest to an idea key and compares it with the ideas already spent.
2. `shared/moves.ts` knows the real fighting moves. They need no AI, so the attack starts at once (`src/engine/weapons/moves/`).
3. `convex/forge.ts` looks for anything else in the armory. A known weapon returns straight away.
4. For a new one, a small model returns a plan in plain words, like `bell top-left round 2 yellow`, plus an attack type, an element and tags. `shared/readRecipe.ts` repairs or rejects it and `shared/blueprint.ts` turns the words into placed 3D parts.
5. The browser builds the parts, gives them their material, and animates the attack.
6. `shared/temper.ts` decides that the word points at the rival. `shared/boosts.ts` holds what makes you stronger.
7. `shared/power.ts` sets the damage from a fixed power budget, and `shared/duel.ts` scales it to a person. The model never decides damage, and the server recomputes it.

If the model is slow or fails, the word itself becomes the weapon in 3D letters. That result is not saved to the armory.

## Requesting a move

"Request a move" on the title screen and after a match collects moves that players want animated by hand. `npx convex run requests:tally` lists the most wanted ones. Once a move exists in `shared/moves.ts`, it leaves the list by itself.

There is no login, so `convex/requests.ts` decides on the server what counts:

- Only players who finished a real match can vote: at least 40 seconds, with four words of their own.
- One vote for each move, three a day.
- At most three votes for a move from one internet connection. The server sees the address itself and stores only a salted hash.
- The same wish in other words is one request, and the page can never send a number.

Somebody with many connections and a lot of patience can still cheat, so the tally also shows how many connections and how much time are behind the votes.

## What the game remembers

After a fight, `convex/lib/reel.ts` writes a short note: who it was against, who won, and the attacks that hit. `convex/tapes.ts` stores it at Supermemory in a space of its own for each player. The name of that space is a hash of the random key in the player's browser. No nickname and no voice goes there. Before the next boss fight the notes are searched, and `shared/tapes.ts` counts the favorites.

Sentry gets errors and timings, never words or nicknames, and there is no session recording.

## How the art is made

No character is a downloaded 3D model. The game plays in the Blocks look (`src/engine/looks/blocks/`). The town is built in code, brick by brick. The six outfits are sculpted in code too, from rings and curves (`figure/`), so any head goes with any top and any legs. The bosses (`bosses/`) follow the same toy style. The Champion is carved from blended shapes by `art/figures/bake.ts` and stored as one file.

Three earlier looks, Toon, Anime and Legend, are still in the code but not offered to players. In development, `?look=toon` opens one. Their bosses, heroes and crowd started as flat paintings. `art/split.py` cuts a painted sheet into body parts, `art/paint.py` gives each part a depth, and `art/bake.ts` turns the parts into a jointed 3D model. The results are committed in `public/looks`, so the game does not need the `art/` folder to run.

A look is one entry in `src/engine/looks/look.ts` plus a kit with a world, a hero and three bosses. Only the chosen one is downloaded. A look never touches the rules.

Nobody is animated by a recording. Feet are planted in the world and the legs bend to reach them (`src/engine/actors/legs.ts`), joints fold softly (`src/engine/gfx/skin.ts`), and coats and capes are simulated cloth (`src/engine/actors/cloth.ts`). Attack poses are short lists of angles with springs on top.

There are three ways to shade: soft sculpted paint, flat drawn cels with an ink line, and measured materials (`src/engine/gfx/shading/`). Attack effects are drawn by shaders that change twelve times a second, like hand-drawn animation (`src/engine/fx/sheets.ts`).

## Credits

- Paintings were generated with GPT Astra 6.3 for this project.
- Legend uses surface scans, a sky photograph and one statue from Poly Haven (CC0).
- Every sound effect and the music are synthesized in the browser with Web Audio.
- Fonts: Lilita One, Rubik, Dela Gothic One, Chakra Petch, Cormorant Garamond and EB Garamond, all under the SIL Open Font License.
- Libraries: Three.js (MIT), postprocessing (Zlib), React (MIT), Convex and its components (Apache-2.0), Sentry browser SDK (MIT).
