# How it works

## How a match works

1. **Finding each other.** `convex/duels.ts` pairs two waiting players in one transaction, so nobody is matched twice. A link carries a five-letter code instead.
2. **Words, health, rounds.** The server owns them. It works out the worth of every word from fixed rules, and `convex/duelBlows.ts` settles hits, parries and dodges, boosts included.
3. **Movement.** It goes straight from browser to browser over WebRTC. Convex carries the handshake (`convex/signals.ts`), and the movement too when no direct connection is possible or a player has switched it off in the settings to keep their address to themselves (`convex/moves.ts`). A line that breaks is called again (`src/net/peer.ts`). With TURN keys, a server of Cloudflare stands in between instead of Convex (`convex/turn.ts`).
4. **Hits.** Each browser decides whether its own fighter was hit, because that is where the dodge happened. The attacker's browser is the witness: if clear hits are never admitted, the match ends without a winner (`convex/witness.ts`).
5. **Things to hold.** A weapon on the ground is a row in Convex. `convex/duelItems.ts` counts its swings and shots, so a broken sword is broken for both.
6. **Big attacks.** The server names the moment one goes off, so both browsers count down together (`convex/lib/bigOnes.ts`). It keeps the hype meters, says who stands still when time does, and decides once who wins a push. What sticks to a player is counted by a scheduled function (`convex/duelAils.ts`).
7. **Looking away.** The fight goes on in a hidden tab (`src/net/pulse.ts`). When a rival goes silent, the other browser reports them missing, and the server ends the match unless they answer within six seconds. A reload returns to the match.
8. **Matches against bots.** No second person needs a referee, so these run in the browser on the same rule files (`src/net/home`). The server hears of the beginning and the end (`convex/practice.ts`). A fight against a boss sends its words in one message (`report` in `convex/runs.ts`).

## How any word becomes a weapon

1. `shared/sense.ts` turns away what is no attack, and only asks the AI when it is unsure. `shared/wish.ts` understands "make me big". `shared/idea.ts` reduces the rest to an idea key and compares it with the ideas already spent.
2. `shared/moves.ts` knows the real fighting moves. They need no AI, so the attack starts at once (`src/engine/weapons/moves/`).
3. `convex/forge.ts` looks for anything else in the armory. A known weapon returns straight away.
4. For a new one, a small model returns a plan in plain words, like `bell top-left round 2 yellow`, plus an attack type, an element and tags. `shared/readRecipe.ts` repairs or rejects it and `shared/blueprint.ts` turns the words into placed 3D parts.
5. The browser builds the parts, gives them their material, and animates the attack.
6. `shared/temper.ts` decides that the word points at the rival. `shared/boosts.ts` holds what makes you stronger.
7. `shared/power.ts` sets the damage from a fixed power budget, and `shared/duel.ts` scales it to a person. The model never decides damage, and the server recomputes it.

If the model is slow or fails, the word itself becomes the weapon in 3D letters. That result is not saved to the armory.

AI, voice and memory have a limit per player, per internet connection and for the whole world (`convex/limits.ts`, `mayUse` in `convex/lib/network.ts`).
