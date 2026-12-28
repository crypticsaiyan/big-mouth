import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
import { DAILY } from "./hotWords";

const crons = cronJobs();

// Feeds, unclaimed shouts and finished fights are worthless after a day. Weapons stay forever.
crons.interval("sweep the arena", { hours: 1 }, internal.sweep.rooms, {});
crons.interval("sweep the matches", { hours: 1 }, internal.sweep.matches, {});
crons.interval("sweep the fights", { hours: 1 }, internal.sweep.fights, {});

// Firecrawl reads the news, and five words of it hit harder all day.
crons.cron("pick the hot words", DAILY, internal.hotWords.pick, {});

export default crons;
