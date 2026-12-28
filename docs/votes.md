# Votes without a login

"Request a move" on the title screen and after a match collects wishes. `npx convex run requests:tally` lists the most wanted ones, and a wish leaves the list by itself once its move exists in `shared/moves.ts`. `convex/requests.ts` decides what counts:

- Only players who have finished a match can vote, against a person or the bot: at least 40 seconds, with four words of their own.
- One vote for each move, three a day, and at most three votes for a move from one internet connection. Only a salted hash of the address is stored.
- The same wish in other words is one request, and the page can never send a number.

Somebody with many connections and a lot of patience can still cheat, so the tally also shows how many connections and how much time are behind the votes.
