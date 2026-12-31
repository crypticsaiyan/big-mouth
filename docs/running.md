# Running, testing and deploying

## Play it with scripts

Scripts that play the real game in Chrome against `npm run dev`. Each writes pictures to the folder you name:

| Script | What it plays |
|---|---|
| `node scripts/duel.mjs <folder>` | A match against the practice bot |
| `node scripts/pair.mjs <folder>` | Two browsers that find and fight each other |
| `node scripts/rumble.mjs <folder> 3` | A royal rumble with that many browsers, bots in the other places. `relay`, `phone`, `slow`, `leave` and `reload` make it harder |
| `node scripts/whole.mjs <folder>` | A whole match with a look away, a reload and a rematch |
| `node scripts/skill.mjs <folder>` | Parries, dodges and flying, on cue |
| `node scripts/items.mjs <folder>` | Picking up, aiming, disarming, diving. `solo-items.mjs` does it against a boss |
| `node scripts/training.mjs <folder> legend [phone]` | Practice: attack book, dummy, a combo, the menu |
| `node scripts/clash.mjs <folder>` | Domains, stopped time and colliding attacks. `clash-pair.mjs` does it between two browsers |
| `node scripts/mega.mjs <folder> "giant fist,tsunami" me run` | Big attacks on somebody who runs |
| `node scripts/mic.mjs <folder>` | The microphone step |
| `node scripts/phone.mjs <folder>` | Several thumbs at once, full screen, turning the phone, the keyboard |
| `node scripts/pocket.mjs <folder> 844x390 tour` | Every menu as a phone shows it, with a list of what is cut off. `fight` and `duel` show the fight |
| `node scripts/mixed.mjs <folder>` | A slow phone against a computer |
| `node scripts/full.mjs <url> <folder> 0.7 champion` | A whole fight against the boss you name, dodging that part of its attacks |
| `node scripts/violet.mjs <folder> champion quake` | The boss attacks that nobody dodges, and that nothing heals |
| `node scripts/perf.mjs` | Frame time without the 60 fps cap |

## Put it online

```sh
npx convex env set --prod ASSEMBLYAI_API_KEY   # asks for the value, same for the other keys
npm run deploy                                 # backend and game, served from <deployment>.convex.site
```

`npm run deploy` sends the source maps to Sentry. It needs the Sentry CLI (`sentry auth login`) and your project in `SENTRY_PROJECT=<organization>/<project>`. Without Sentry use `npx @convex-dev/static-hosting deploy`. Set `SENTRY_ENVIRONMENT` to `production` there to turn on the alarm for the nightly job.

## Speed

Measured on a laptop with an RTX 4050 at 1920x1080: about 2.5 ms GPU and 1.3 ms CPU per frame in a fight, and no attack froze the picture for more than 39 ms when used for the first time. On a simulated 10 Mbit/s line the title can be clicked after 1.3 s. Integrated graphics were not measured. The game lowers its own quality when frames run late (`src/engine/gfx/pace.ts`). More numbers are in [`hackathon.md`](../hackathon.md).
