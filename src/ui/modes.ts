/** The title and the still one in index.html share their cards. */
export const MODES = [
  { go: "player", art: "player", name: "Fight a player", tells: "Online, no login" },
  { go: "rumble", art: "rumble", name: "Royal Rumble", tells: "Six in one ring, last one stands" },
  { go: "friend", art: "friend", name: "Fight a friend", tells: "Send them a link" },
  { go: "boss", art: "show", name: "Fight a boss", tells: "Choose one of three" },
  { go: "practice", art: "practice", name: "Practice", tells: "Dummy, or a bot" },
] as const;
export const WARMING = "Warming up";
