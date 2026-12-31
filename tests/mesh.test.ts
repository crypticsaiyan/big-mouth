import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import type { Runner } from "../src/engine/actors/runner";
import { Vector3 } from "three";
import { AUTO, sampleOf, Track, type Deed } from "../src/engine/duel/track";
import type { Score } from "../src/engine/duel/types";
import { Mesh } from "../src/net/mesh";

const { mutation, watchQuery } = vi.hoisted(() => ({ mutation: vi.fn(async () => null), watchQuery: vi.fn() }));
vi.mock("../src/net/backend", () => ({ me: "player", convex: { mutation, watchQuery } }));

const wires: { send: ReturnType<typeof vi.fn>; readyState: string; close(): void; onopen(): void; onmessage(e: { data: string }): void }[] = [];
const relays = new Map<number, (text: string) => void>();
const duelId = "rumble" as Id<"duels">;
/** Seat 0 is me, 1 and 2 are people, the rest are bots. Seat 1 plays the bots. */
const score = (extra: object[] = []): Score => ({ seat: 0, keeper: 1, players: [0, 1, 2, 3, 4, 5].map((i) => ({ level: i > 2 ? "easy" : null, gone: false, ...extra[i] })) }) as unknown as Score;

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(1000);
  vi.stubGlobal("RTCPeerConnection", class {
    createDataChannel() {
      const wire = { send: vi.fn(), readyState: "open", close() {}, onopen() {}, onmessage() {} };
      wires.push(wire);
      return wire;
    }
    close() {}
  });
  watchQuery.mockImplementation((_, args: { of?: number }) => {
    let text: string | null = null, call = () => {};
    if (args.of !== undefined) relays.set(args.of, (t) => (text = t, call()));
    return { onUpdate: (f: () => void) => (call = f, () => (call = () => {})), localQueryResult: () => text };
  });
});
afterEach(() => {
  wires.length = 0;
  relays.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("opens a line to every person, and to no bot", () => {
  const mesh = new Mesh(duelId, () => {});
  mesh.update(score());
  mesh.update(score());
  expect(wires).toHaveLength(2);
  mesh.close();
});

it("believes people about themselves and the keeper about the bots, and nobody about anybody else", () => {
  const heard = vi.fn(), mesh = new Mesh(duelId, heard);
  mesh.update(score());
  relays.get(1)!(JSON.stringify([[1, 0, 7], [3, 0, 8], [2, 0, 9], [0, 1, 9]]));
  relays.get(2)!(JSON.stringify([[2, 1, 5], [4, 0, 6]]));
  expect(heard.mock.calls.map(([seat, foe, sample]) => [seat, foe, ...sample])).toEqual([[1, 0, 7], [3, 0, 8], [2, 1, 5]]);
  mesh.close();
});

it("sends all fighters of one moment together, and takes the long way as long as one line is missing", async () => {
  const mesh = new Mesh(duelId, () => {});
  mesh.update(score());
  wires[0]!.onopen();
  mesh.move(0, 1, [5]);
  mesh.move(3, 0, [6]);
  await vi.advanceTimersByTimeAsync(1);
  expect(wires[0]!.send).toHaveBeenCalledExactlyOnceWith("[[0,1,5],[3,0,6]]");
  expect(mutation).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ data: "[[0,1,5],[3,0,6]]" }));
  mutation.mockClear();
  wires[1]!.onopen();
  await vi.advanceTimersByTimeAsync(400);
  mesh.move(0, 1, [7]);
  await vi.advanceTimersByTimeAsync(1);
  expect(wires[1]!.send).toHaveBeenCalledOnce();
  expect(mutation).not.toHaveBeenCalled();
  mesh.close();
});

it("stays alive for others when there is nobody left to move", async () => {
  const mesh = new Mesh(duelId, () => {});
  mesh.update(score());
  for (const w of wires) w.onopen();
  await vi.advanceTimersByTimeAsync(1500);
  expect(wires[0]!.send).toHaveBeenCalledWith("[]");
  mesh.close();
});

it("carries whom a shot is for", () => {
  const runner = { at: new Vector3(), vel: new Vector3(), heading: 0, rolling: 0 } as never, heard: Deed[] = [];
  const shot = (seq: number, hit: boolean): Deed => ({ seq, kind: "shot", word: 1, use: 1, at: new Vector3(), hit, to: 4 });
  const track = new Track();
  track.crowd = true;
  track.onDeed = (d) => heard.push(d);
  track.push(sampleOf(1000, runner, 0, false, { at: new Vector3(), on: AUTO }, shot(1, true)), 1000);
  track.push(sampleOf(1050, runner, 0, false, { at: new Vector3(), on: AUTO }, shot(2, false)), 1050);
  track.play({ ghost() {} } as unknown as Runner, 1500, 0.01);
  expect(heard.map((d) => [d.hit, d.to])).toEqual([[true, 4], [false, undefined]]);
});
