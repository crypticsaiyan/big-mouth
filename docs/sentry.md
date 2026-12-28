# What Sentry recorded

A judge cannot open our Sentry project, so this is a copy of what it shows, read with the Sentry CLI on 2026-12-28. The game sends no words and no nicknames.

## From the words to the weapon

`timeShout` in [`src/net/watchdog.ts`](../src/net/watchdog.ts) sends one span per shout. The clock starts when the browser has the words, typed or heard, and stops when the weapon is known. Speech recognition is not in it.

```sh
sentry explore <org>/<project> --dataset spans --query "span.op:game.shout" --environment production \
  --field mode --field outcome --field 'count()' --field 'p50(span.duration)' --field 'p95(span.duration)' --period 14d
```

| Where | Mode | Outcome | Shouts | Median | p95 |
|---|---|---|---|---|---|
| Live site | match | weapon ready | 66 | 379 ms | 487 ms |
| Live site | boss | known move | 7 | 410 ms | 608 ms |
| Live site | match | already said | 4 | 367 ms | 475 ms |
| Live site | match | round was over | 2 | 349 ms | 351 ms |
| Development | match | weapon ready | 189 | 377 ms | 615 ms |
| Development | boss | known move | 19 | 380 ms | 444 ms |
| Development | match | no attack | 14 | 319 ms | 937 ms |
| Development | match | already said | 3 | 320 ms | 366 ms |
| Development | boss | invented by the AI | 2 | 1,202 ms | 1,287 ms |
| Development | match | round was over | 1 | 348 ms | 348 ms |

Most of these shouts are from our own tests and scripts, because the game is days old.

## The nightly job

A cron monitor waits for the search for hot words every night at 00:05 UTC ([`convex/crons.ts`](../convex/crons.ts), [`convex/lib/sentry.ts`](../convex/lib/sentry.ts)) and raises an alarm if it fails or does not come. The first search failed on a wrong setting, and this is how we learned about it.
