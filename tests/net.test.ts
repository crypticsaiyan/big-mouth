import { getFunctionName } from "convex/server";
import { afterEach, expect, it, vi } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import { FIRST_OUTFIT } from "../shared/outfit";
import type { Runner } from "../src/engine/actors/runner";
import { Track } from "../src/engine/duel/track";
import { DuelLine } from "../src/net/duelLine";
import { Peer } from "../src/net/peer";

const { mutation, watchQuery } = vi.hoisted(() => ({ mutation: vi.fn(), watchQuery: vi.fn() }));
vi.mock("../src/net/backend", () => ({ me: "player", convex: { mutation, watchQuery } }));
vi.mock("../src/net/closet", () => ({ shownOutfit: () => FIRST_OUTFIT }));
const duelId = "test" as Id<"duels">;
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("plays the last teleport and parry when movement packets stop", () => {
  const track = new Track(), ghost = vi.fn();
  track.push([100, 0, 0, 0, 0, 0, 0, 0, 0, 0], 100);
  track.push([150, 9, 0, 0, 0, 0, 0, 0, 1, 1], 150);
  track.push([120, 1, 0, 0, 0, 0, 0, 0, 0, 0], 170);
  track.play({ ghost } as unknown as Runner, 300, 0.01);
  expect(ghost.mock.calls[0]![0].x).toBe(9);
  expect(track.parrying).toBe(true);
});

it("ignores a fractional punch and still plays the next valid one once", () => {
  const track = new Track(), heard: number[] = [];
  track.onDeed = (d) => heard.push(d.use);
  for (const i of [1, 2, 3]) {
    track.push([100 * i, ...Array<number>(13).fill(0), Math.min(i, 2), 0, 0, i === 1 ? 1.5 : 2, 0, 0, 0, 1], 100 * i);
  }
  track.play({ ghost() {} } as unknown as Runner, 500, 0.01);
  expect(heard).toEqual([2]);
});

it("keeps a live match on server time when the wall clock changes by minutes", async () => {
  vi.useFakeTimers();
  const server = 1234567890000;
  vi.setSystemTime(server + 300_000);
  watchQuery.mockReturnValue({ onUpdate: () => () => {}, localQueryResult: () => null });
  mutation.mockImplementation(async (fn) => getFunctionName(fn) === "duels:find" ? { duelId, code: "TESTS" } : server);
  const line = (await DuelLine.open("find", "Player", "", null))!;
  try {
    await Promise.resolve();
    expect(line.now()).toBe(server);
    vi.setSystemTime(server - 300_000);
    vi.advanceTimersByTime(100);
    expect(line.now()).toBe(server + 100);
  } finally {
    line.close();
  }
});

it("falls back to the relay when a channel fails during send", () => {
  const wire = { readyState: "open", send: () => { throw Error("closed"); }, close() {}, onopen: () => {} };
  vi.stubGlobal("RTCPeerConnection", class { createDataChannel() { return wire; } close() {} });
  vi.useFakeTimers();
  vi.advanceTimersByTime(300);
  watchQuery.mockReturnValue({ onUpdate: () => () => {} });
  mutation.mockResolvedValue(null);
  const peer = new Peer(duelId, 0, () => {});
  try {
    wire.onopen();
    peer.send([300, 1, 2, 3]);
    expect(peer.direct).toBe(false);
    expect(mutation).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ data: "[[300,1,2,3]]" }));
  } finally {
    peer.close();
  }
});

it("discards a stale relay snapshot when a tab wakes", () => {
  const track = new Track(), heard = vi.fn();
  track.onDeed = heard;
  track.push([100, ...Array<number>(13).fill(0), 10, 0, 0, 1, 0, 0, 0, 1], 10_000);
  track.push([10_010, ...Array<number>(13).fill(0), 11, 0, 0, 2, 0, 0, 0, 1], 10_020);
  track.play({ ghost() {} } as unknown as Runner, 10_500, 0.01);
  expect(heard.mock.calls.map(([d]) => d.use)).toEqual([2]);
});

it("relays again if the other tab reloads while the channel still looks open", () => {
  const wire = { readyState: "open", send: vi.fn(), close() {}, onopen: () => {} };
  vi.stubGlobal("RTCPeerConnection", class { createDataChannel() { return wire; } close() {} });
  vi.useFakeTimers();
  watchQuery.mockReturnValue({ onUpdate: () => () => {} });
  mutation.mockResolvedValue(null);
  const peer = new Peer(duelId, 0, () => {});
  try {
    wire.onopen();
    peer.send([1, 1, 2, 3]);
    expect(wire.send).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(3000);
    peer.send([3000, 1, 2, 3]);
    expect(peer.direct).toBe(false);
    expect(mutation).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ data: "[[3000,1,2,3]]" }));
  } finally {
    peer.close();
  }
});

it("waits for the first server clock before starting the round", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("document", { hidden: false });
  const server = 1234567890000, score = { state: "live", code: "TESTS", bot: true, since: server + 3400, players: [{}] };
  vi.setSystemTime(server + 300_000);
  let resolve!: (time: number) => void;
  const first = new Promise<number>((done) => { resolve = done; });
  let read = () => {};
  watchQuery.mockImplementation((fn) => ({
    onUpdate: (callback: () => void) => {
      if (getFunctionName(fn) === "duels:watch") read = callback;
      return () => {};
    },
    localQueryResult: () => ({ "duels:seat": 0, "duels:watch": score })[getFunctionName(fn)],
  }));
  mutation.mockImplementation(async (fn) => getFunctionName(fn) === "duels:find" ? { duelId, code: "TESTS" } : first);
  const line = (await DuelLine.open("find", "Player", "", null))!;
  try {
    read();
    expect(line.score).toBeNull();
    resolve(server);
    await vi.advanceTimersByTimeAsync(1);
    expect(line.score).toMatchObject({ ...score, seat: 0 });
    expect(line.now()).toBeLessThan(score.since);
  } finally {
    line.close();
  }
});
