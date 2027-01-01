import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { getFunctionName } from "convex/server";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { WAITING_MS } from "../shared/duel";
import { FIRST_OUTFIT } from "../shared/outfit";
import { DuelLine } from "../src/net/duelLine";
import { Mic } from "../src/voice/mic";

const convex = vi.hoisted(() => ({ action: vi.fn(), mutation: vi.fn(), query: vi.fn(), watchQuery: vi.fn() }));
const { action } = convex;
vi.mock("../src/net/backend", () => ({ me: "player", convex }));
vi.mock("../src/net/closet", () => ({ shownOutfit: vi.fn() }));
vi.mock("../src/net/watchdog", () => ({ noteFailure: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function microphone() {
  const stop = vi.fn(), onState = vi.fn();
  const track = new EventTarget();
  const stream = { getTracks: () => [{ stop }], getAudioTracks: () => [track] };
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  const mic = new Mic({ onState, onLevel: vi.fn(), onShout: vi.fn(), onPartial: vi.fn() });
  return { mic, getUserMedia, stream, track, stop, onState };
}

it("turns off the microphone if the token fails", async () => {
  const { mic, stop, onState } = microphone();
  action.mockRejectedValue({ data: "Voice unavailable" });
  await mic.start([]);
  expect(onState).toHaveBeenLastCalledWith("unavailable", "Voice unavailable");
  expect(stop).toHaveBeenCalledOnce();
});

it("opens a new line when one drops, and gives up only if none holds", async () => {
  const { mic, onState } = microphone(), lines: Line[] = [];
  class Line {
    static OPEN = 1;
    readyState = 1;
    onmessage?: (e: { data: string }) => void;
    onclose?: () => void;
    constructor() { lines.push(this); }
    send() {}
    close() {}
  }
  vi.stubGlobal("WebSocket", Line);
  vi.stubGlobal("AudioContext", class { state = "running"; audioWorklet = { addModule: () => Promise.resolve() }; createMediaStreamSource = () => ({ connect() {} }); close = () => Promise.resolve(); });
  vi.stubGlobal("AudioWorkletNode", class { port = {}; });
  vi.useFakeTimers();
  action.mockResolvedValue("token");
  await mic.start([]);
  const drop = async () => { lines.at(-1)!.onclose!(); await vi.advanceTimersByTimeAsync(3000); };
  await drop();
  expect(lines).toHaveLength(2);
  // It was understood in between, so the count starts anew.
  lines.at(-1)!.onmessage!({ data: JSON.stringify({ type: "Turn", transcript: "fireball", end_of_turn: true }) });
  await drop(); await drop(); await drop();
  expect(lines).toHaveLength(5);
  expect(onState).not.toHaveBeenCalledWith("unavailable", expect.anything());
  await drop();
  expect(lines).toHaveLength(5);
  expect(onState).toHaveBeenLastCalledWith("unavailable", "The microphone line dropped. Typing works.");
});

it("closes a silent line, and the next sound opens it again with nothing lost", async () => {
  const { mic, onState } = microphone(), lines: Line[] = [];
  class Line {
    static OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    onmessage?: (e: { data: string }) => void;
    sent: unknown[] = [];
    constructor() { lines.push(this); }
    send(data: unknown) { this.sent.push(data); }
    close() { this.readyState = 3; }
  }
  let port!: { onmessage(e: { data: { pcm: ArrayBuffer; peak: number } }): void };
  vi.stubGlobal("WebSocket", Line);
  vi.stubGlobal("AudioContext", class { state = "running"; audioWorklet = { addModule: () => Promise.resolve() }; createMediaStreamSource = () => ({ connect() {} }); close = () => Promise.resolve(); });
  vi.stubGlobal("AudioWorkletNode", class { port = (port = { onmessage() {} }); });
  vi.useFakeTimers();
  action.mockResolvedValue("token");
  await mic.start([]);
  lines[0]!.onmessage!({ data: '{"type":"Begin"}' });
  const hear = async (peak: number, times: number) => {
    for (let i = 0; i < times; i++) {
      port.onmessage({ data: { pcm: new ArrayBuffer(2), peak } });
      await vi.advanceTimersByTimeAsync(60);
    }
  };
  await hear(0.001, 990);
  expect(lines[0]!.readyState).toBe(1);
  // A whisper is a word, even if it is not loud.
  lines[0]!.onmessage!({ data: JSON.stringify({ type: "Turn", transcript: "fire", end_of_turn: false }) });
  await hear(0.001, 990);
  expect(lines[0]!.readyState).toBe(1);
  await hear(0.001, 30);
  expect(lines[0]!.readyState).toBe(3);
  expect(lines).toHaveLength(1);
  await hear(0.03, 4);
  expect(lines).toHaveLength(2);
  expect(lines[1]!.sent.length).toBeGreaterThan(2);
  expect(onState).not.toHaveBeenCalledWith("ready");
  mic.stop();
});

it("turns off the microphone even while the token is pending", async () => {
  const { mic, stop } = microphone();
  action.mockReturnValue(new Promise(() => {}));
  void mic.start([]);
  await Promise.resolve();
  mic.stop();
  expect(stop).toHaveBeenCalledOnce();
});

it("releases a microphone granted after the token failed", async () => {
  const { mic, getUserMedia, stop, stream } = microphone();
  let grant!: (value: typeof stream) => void;
  getUserMedia.mockReturnValue(new Promise((done) => { grant = done; }));
  action.mockRejectedValue(new Error("Offline"));
  await mic.start([]);
  grant(stream);
  await Promise.resolve();
  expect(stop).toHaveBeenCalledOnce();
});

it("stops the first device when the player changes microphones during startup", async () => {
  const { mic, stop, getUserMedia } = microphone();
  action.mockReturnValue(new Promise(() => {}));
  void mic.start([]);
  await Promise.resolve();
  void mic.start([]);
  await Promise.resolve();
  expect(getUserMedia).toHaveBeenCalledTimes(2);
  expect(stop).toHaveBeenCalledOnce();
  mic.stop();
  expect(stop).toHaveBeenCalledTimes(2);
});

it("does not open the default microphone after canceling a device switch", async () => {
  const { mic, getUserMedia } = microphone();
  vi.stubGlobal("localStorage", { getItem: () => "headset" });
  getUserMedia.mockRejectedValueOnce(new DOMException("Unplugged", "NotFoundError"));
  const opening = mic.start([], true);
  mic.stop();
  await opening;
  expect(getUserMedia).toHaveBeenCalledOnce();
});

it("reports an unplugged microphone while the token is pending", async () => {
  const { mic, onState, track, stop } = microphone();
  action.mockReturnValue(new Promise(() => {}));
  void mic.start([]);
  await Promise.resolve();
  track.dispatchEvent(new Event("ended"));
  expect(onState).toHaveBeenLastCalledWith("unavailable", expect.stringContaining("gone"));
  expect(stop).toHaveBeenCalledOnce();
});

function cachedMatch(state: "waiting" | "over") {
  const score = { state, code: "HELLO", players: [{}], said: 1, opens: 0 };
  convex.query.mockImplementation(async (fn) => (getFunctionName(fn) === "duels:watch" ? score : 0));
  convex.mutation.mockResolvedValue(Date.now());
  convex.watchQuery.mockImplementation((fn) => ({
    onUpdate: () => () => {},
    localQueryResult: () => ({ "duels:watch": score, "duels:seat": 0 })[getFunctionName(fn)] ?? [{ key: "fireball" }],
  }));
  return DuelLine.resume("duel" as Id<"duels">, "Ana");
}

it("restores a cached result without waiting for another update or sending a heartbeat", async () => {
  const line = await cachedMatch("over");
  expect(line?.score?.state).toBe("over");
  expect(line?.words[0]?.key).toBe("fireball");
  line?.close();
  expect(convex.mutation).not.toHaveBeenCalled();
});

it("detaches a cached tab without forfeiting the seat", async () => {
  const line = await cachedMatch("waiting");
  line?.close(false);
  expect(convex.mutation.mock.calls.map(([fn]) => getFunctionName(fn))).toEqual(["duels:beat"]);
});

it("says so when the place in a waiting room is gone, but keeps a result card whose match was cleared away", async () => {
  for (const [state, times] of [["waiting", 1], ["over", 0]] as const) {
    let result: object | null = { state, code: "HELLO", players: [{}] }, news = () => {};
    convex.query.mockImplementation(async (fn) => (getFunctionName(fn) === "duels:watch" ? result : 0));
    convex.mutation.mockResolvedValue(Date.now());
    convex.watchQuery.mockImplementation((fn) => {
      const watch = getFunctionName(fn) === "duels:watch";
      return { onUpdate: (f: () => void) => (watch && (news = f), () => {}), localQueryResult: () => (watch ? result : getFunctionName(fn) === "duels:seat" ? 0 : []) };
    });
    const line = (await DuelLine.resume("duel" as Id<"duels">, "Ana"))!, lost = (line.onLost = vi.fn());
    result = null;
    news();
    expect(lost).toHaveBeenCalledTimes(times);
    line.close(false);
  }
});

it("shows a pending rematch only to the rival, until cancel, timeout or acceptance", async () => {
  vi.useFakeTimers();
  const t = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  limiterTest.register(t);
  const ana = { me: "test-player-ana-12345678", nickname: "Ana", outfit: FIRST_OUTFIT };
  const bo = { me: "test-player-bo-123456789", nickname: "Bo", outfit: FIRST_OUTFIT };
  const { duelId } = await t.mutation(api.duels.find, ana);
  await t.mutation(api.duels.find, bo);
  await t.run((ctx) => ctx.db.patch("duels", duelId, { state: "over", winner: 0 }));
  const read = (me: string) => t.query(api.duels.watch, { duelId, me });
  const ask = () => t.mutation(api.duels.again, { ...bo, duelId });
  expect(await read(ana.me)).toMatchObject({ rematch: false });
  const first = await ask();
  expect(await read(bo.me)).toMatchObject({ rematch: false });
  const card = await read(ana.me);
  expect(card).toMatchObject({ rematch: true });
  expect(JSON.stringify(card)).not.toContain(ana.me);
  expect(JSON.stringify(card)).not.toContain(bo.me);
  await t.mutation(api.duels.leave, { duelId: first.duelId, me: bo.me });
  expect(await read(ana.me)).toMatchObject({ rematch: false });
  await ask();
  // Nobody asks again: the server itself takes the offer back.
  await vi.advanceTimersByTimeAsync(WAITING_MS + 1000);
  await t.finishInProgressScheduledFunctions();
  expect(await read(ana.me)).toMatchObject({ rematch: false });
  await ask();
  expect(await read(ana.me)).toMatchObject({ rematch: true });
  await t.mutation(api.duels.again, { ...ana, duelId });
  expect(await read(ana.me)).toMatchObject({ rematch: false });
});
