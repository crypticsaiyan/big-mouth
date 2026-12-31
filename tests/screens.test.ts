import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { DuelHud, RumbleHud } from "../src/engine/state";
import { Lobby } from "../src/ui/Lobby";
import { Practice } from "../src/ui/Practice";
import { RumbleCard, Standings, Watch } from "../src/ui/Rumble";
import { DuelCard } from "../src/ui/Versus";
import { PATIENCE, type Lobby as State } from "../src/ui/useDuel";
import { expect, it, vi } from "vitest";
import { Duel } from "../src/engine/duel/duel";
import type { Reply } from "../src/engine/duel/types";

vi.mock("convex/react", () => ({ useQuery: () => undefined }));
vi.mock("../src/net/backend", () => ({ me: "player" }));
vi.mock("three/examples/jsm/loaders/TTFLoader.js", () => ({}));

/** Only what saying a word needs, without a stage. */
function speaker(reply: Reply) {
  const banner = vi.fn(), me = {
    seat: 0,
    foe: { seat: 1 },
    forging: null as { shout: string; word: unknown } | null,
    open(shout: string) {
      me.forging = { shout, word: null };
    },
    hush: vi.fn(() => (me.forging = null)),
  };
  const duel: Duel = Object.assign(Object.create(Duel.prototype), {
    me, score: { round: 1 }, brawl: { spot: () => [0, 0] },
    line: { say: () => new Promise<Reply>((done) => setTimeout(() => done(reply), 0)) },
    s: { hud: { set: vi.fn() }, sound: { buzz: vi.fn() }, banner },
  });
  return { duel, me, banner };
}

it("keeps a word the server already took when its slow reply gives up", async () => {
  vi.useFakeTimers();
  const { duel, me, banner } = speaker({ status: "offline" });
  const said = Reflect.get(duel, "utter").call(duel, me, "black hole") as Promise<void>;
  // The row of the word arrives while the AI still builds it.
  me.forging!.word = { id: "w1", state: "forging" };
  await vi.advanceTimersByTimeAsync(5000);
  expect(me.hush).not.toHaveBeenCalled();
  expect(banner).not.toHaveBeenCalled();
  // A forge that never ends does not shut the mouth for good.
  await vi.advanceTimersByTimeAsync(5000);
  await said;
  expect(me.hush).toHaveBeenCalled();
  vi.useRealTimers();
});

it("still asks to say it again when the server never heard it", async () => {
  const { duel, me, banner } = speaker({ status: "offline" });
  await (Reflect.get(duel, "utter").call(duel, me, "black hole") as Promise<void>);
  expect(me.hush).toHaveBeenCalled();
  expect(banner).toHaveBeenCalledWith("The line is bad", "Say it again", expect.anything());
});

/** Two fighters and a struggle that seat 0 won, without a stage. */
function pushers(live: boolean) {
  const body = (seat: number) => ({ seat, name: `P${seat}`, hero: { skin: [], rig: { play: vi.fn() } }, runner: { at: { x: 0, y: 0, z: 0 }, knock: vi.fn(), stun: 0 } });
  const banner = vi.fn(), me = body(0), rival = body(1);
  const duel: Duel = Object.assign(Object.create(Duel.prototype), {
    me, rival, live, bot: null, known: new Map(), number: vi.fn(), owns: (f: unknown) => f === me, other: (f: unknown) => (f === me ? rival : me),
    score: { seat: 0, halt: null, struggle: { won: 0, hurts: 30, sides: [{ name: "Spirit Bomb", world: null }, { name: "Tsunami", world: null }] } },
    s: { hud: { set: vi.fn() }, sound: { cheer: vi.fn() }, arena: { crowd: { cheer: vi.fn() } }, banner },
  });
  return { duel, banner };
}

it("keeps the knockout banner when the struggle that ended the round lands", () => {
  const { duel, banner } = pushers(false);
  Reflect.get(duel, "decided").call(duel, true);
  expect(banner).not.toHaveBeenCalled();
  const fight = pushers(true);
  Reflect.get(fight.duel, "decided").call(fight.duel, true);
  expect(fight.banner).toHaveBeenCalledWith("You broke through with", "Spirit Bomb", expect.anything(), undefined);
});

it("shows the attacker a parry that only the other screen saw in time", async () => {
  const { Brawl } = await import("../src/engine/duel/brawl");
  const { Vector3 } = await import("three");
  const body = () => ({ base: (v: InstanceType<typeof Vector3>) => v.set(0, 0, 0), boosts: { size: 1, end: vi.fn(), has: () => false }, hero: { rig: { play: vi.fn() } }, runner: { at: new Vector3(), knock: vi.fn(), stun: 0 }, parried: vi.fn() });
  const me = body(), rival = Object.assign(body(), { foe: me }), add = vi.fn();
  const brawl = Object.assign(Object.create(Brawl.prototype), {
    outs: new Map(), seen: new Set<number>(), things: { all: new Map() }, words: new Map(), hands: new Map(),
    bout: { me, live: () => true, owns: (f: unknown) => f === me, close: () => true, excuse: vi.fn() },
    s: { popups: { add }, particles: { impact: vi.fn(), burst: vi.fn(), ring: vi.fn() }, sound: { tink: vi.fn(), hit: vi.fn() }, freeze: vi.fn(), cam: { shake: vi.fn() }, stage: { camera: {} } },
  });
  // Bo parried my punch number 7. His news says so twice.
  const answer = { seq: 9, kind: "parry", word: 7, use: 0, at: new Vector3(), hit: false };
  brawl.play(rival, answer);
  brawl.play(rival, { ...answer, seq: 10 });
  expect(add).toHaveBeenCalledTimes(1);
  expect(add.mock.calls[0]![0]).toBe("Parried");
  expect(me.runner.knock).toHaveBeenCalledTimes(1);
  expect(me.runner.stun).toBeGreaterThan(0.5);
});

it("carries an answer to a blow from one screen to the other", async () => {
  const { Track, sampleOf, AUTO } = await import("../src/engine/duel/track");
  const { Vector3 } = await import("three");
  const runner = { at: new Vector3(1, 0, 2), vel: new Vector3(), heading: 0, rolling: 0 } as never;
  const s = sampleOf(1000, runner, 0, false, { at: new Vector3(), on: AUTO }, { seq: 5, kind: "dodge", word: 3, use: 1, at: new Vector3(), hit: false }, 0.4);
  const track = new Track(), got = vi.fn();
  track.onDeed = got;
  track.push(s, 1000);
  expect(track.breath).toBe(0.4);
  track.play({ ghost: vi.fn() } as never, 1500, 0.016);
  expect(got).toHaveBeenCalledWith(expect.objectContaining({ kind: "dodge", word: 3, use: 1 }));
});

const actions = { onNext: vi.fn(), onTitle: vi.fn(), onAsk: vi.fn(), onCancel: vi.fn() };

function waiting(lobby: Partial<State> & Pick<State, "kind">) {
  vi.stubGlobal("location", { origin: "https://game.test" });
  try {
    return renderToStaticMarkup(createElement(Lobby, { lobby: { code: "ring", error: "", ...lobby }, ...actions }));
  } finally {
    vi.unstubAllGlobals();
  }
}

it.each(["find", "host", "join", "again", "rumble", "train", "bot"] as const)("offers no bot or levels in the %s lobby", (kind) => {
  const html = waiting({ kind });
  expect(html).not.toMatch(/<button[^>]*>[^<]*bot|class="levels"|aria-pressed/i);
  if (kind === "find") expect(html).toContain(`a bot steps in after ${PATIENCE} seconds`);
  if (kind === "host") {
    expect(html).toContain("Copy the link");
    expect(html).not.toContain("bot");
  }
});

it("offers a new try when the place in a rumble is gone", () => {
  expect(waiting({ kind: "rumble", code: "", error: "Gone." })).toContain("Try again");
  expect(waiting({ kind: "find", code: "", error: "Gone." })).not.toContain("Try again");
});

it("offers no rematch with a bot that only stepped in for a player", () => {
  const duel = { rival: { name: "Bot Gus", kos: 1, face: null }, spent: [], won: true, walkover: false, disputed: false, lastWord: null, mine: 2, rematch: false } as unknown as DuelHud;
  const card = (again: boolean) => renderToStaticMarkup(createElement(DuelCard, { duel, again, onRematch: vi.fn(), ...actions }));
  expect(card(true)).toContain("Rematch");
  expect(card(false)).not.toContain("Rematch");
  expect(card(false)).toMatch(/btn-main[^>]*>Next player/);
});

it("still lets the player pick a bot and its level in practice", () => {
  vi.stubGlobal("localStorage", { getItem: () => "normal" });
  try {
    const html = renderToStaticMarkup(createElement(Practice, { onTrain: vi.fn(), onBot: vi.fn(), onBook: vi.fn(), onBack: vi.fn() }));
    expect(html).toMatch(/Fight the bot.*easy.*aria-pressed="true">normal.*hard/);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("shows all six places and the time left for a late arrival", () => {
  const html = waiting({ kind: "rumble", crew: ["Ray", "Meg"], startsAt: Date.now() + 12000 });
  expect(html).toContain("Royal Rumble");
  expect(html).toMatch(/Ray.*Meg/);
  expect(html.match(/>Open</g)).toHaveLength(4);
  expect(html).toContain("Bots take the empty places in 12 s");
  expect(html).toContain("lobby-wait");
  expect(waiting({ kind: "rumble", startsAt: Date.now() - 1 })).toContain("Get ready!");
});

const rumble: RumbleHud = {
  place: 4, by: "Meg", standing: 3,
  all: ["Ray", "Bo", "Sal", "Meg", "Kit", "Ash"].map((name, seat) => ({
    name, seat, me: seat === 0, bot: false, face: null, focus: seat === 3, kos: seat === 3 ? 2 : 0,
    place: [4, 6, null, null, null, 5][seat] ?? null, hp: [2, 3, 4].includes(seat) ? 80 : 0,
  })),
};

it("marks the player, target and eliminated fighters in the live standings", () => {
  const html = renderToStaticMarkup(createElement(Standings, { rumble }));
  expect(html.match(/<li /g)).toHaveLength(6);
  expect(html).toMatch(/is-me is-out.*Ray.*4th/);
  expect(html).toMatch(/is-target.*Meg.*Target.*2 knockouts/);
  expect(html).toContain("80 health");
});

it("lets a knocked out player leave while the others fight on", () => {
  const html = renderToStaticMarkup(createElement(Watch, { rumble, ...actions }));
  expect(html).toMatch(/You are out.*4th of 6/);
  expect(html).toContain("Meg knocked you out");
  expect(html).toMatch(/Next rumble.*Back to the title/);
  expect(html).not.toContain("Rematch");
});

it("ranks all six by place, shows only my best words and offers a new rumble", () => {
  const all = rumble.all.map((p) => ({ ...p, place: p.place ?? [3, 1, 2][p.seat - 2]! }));
  const spent = ["Fireball", "Ice storm", "Finale"].map((name, i) => ({ key: name, name, mine: i !== 1, final: i === 2, hurt: 20, worldFirst: false }));
  const html = renderToStaticMarkup(createElement(RumbleCard, { rumble: { ...rumble, all, standing: 1 }, spent, ...actions }));
  expect(html).toContain("4th of 6");
  expect(html).toMatch(/1st.*Meg.*2 KO.*2nd.*Kit.*3rd.*Sal.*4th.*Ray.*5th.*Ash.*6th.*Bo/);
  expect(html).toContain("Fireball");
  expect(html).not.toMatch(/Ice storm|Finale|Rematch/);
  expect(html).toMatch(/Next rumble.*Back to the title.*Request a move/);
  const win = renderToStaticMarkup(createElement(RumbleCard, { rumble: { ...rumble, all, place: 1 }, spent: [], ...actions }));
  expect(win).toContain("Victory");
});
