import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Feeds and unclaimed shouts are worthless after the show. Weapons and interviews stay forever.
crons.interval("sweep the arena", { hours: 1 }, internal.sweep.rooms, {});
crons.interval("sweep the matches", { hours: 1 }, internal.sweep.matches, {});

export default crons;
