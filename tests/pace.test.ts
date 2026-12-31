import { afterEach, describe, expect, it, vi } from "vitest";
import { Pace } from "../src/engine/gfx/pace";

function screen(phone = true, chip = "Apple GPU") {
  const gl = { getExtension: () => null, getParameter: () => chip } as unknown as WebGL2RenderingContext;
  const pace = new Pace(gl, phone);
  let now = 1000;
  const play = (frames: number, gap: number, work = 4) => {
    let drawn = 0;
    for (let i = 0; i < frames; i++) {
      now += gap;
      if (!pace.draw(now)) continue;
      pace.tick(now, work);
      drawn++;
    }
    return drawn;
  };
  return { pace, play };
}

afterEach(() => vi.unstubAllGlobals());

describe("picture quality", () => {
  it("distinguishes touch screens from Macs even when both say Apple GPU", () => {
    vi.stubGlobal("localStorage", { getItem: () => "0|Apple GPU" });
    expect(screen().pace.level).toBe(1);
    expect(screen(false).pace.level).toBe(0);
    expect(screen(false, "Intel Iris").pace.level).toBe(1);
    expect(screen(true, "SwiftShader").pace.level).toBe(4);
  });

  it("starts a new phone in the middle", () => expect(screen().pace.level).toBe(2));

  it("draws evenly at 90 and 120 Hz", () => {
    for (const [hz, frames] of [[90, 90], [120, 60]] as const) {
      const { play, pace } = screen();
      expect(play(hz, 1000 / hz)).toBe(frames);
      expect(pace.level).toBe(2);
    }
    expect(screen(false).play(120, 1000 / 120)).toBe(120);
  });

  it("holds a quiet 30 Hz cap, but responds to expensive frames", () => {
    const { play, pace } = screen();
    play(900, 1000 / 30);
    expect(pace.level).toBe(2);
    expect(pace.mean).toBeCloseTo(1000 / 30);
    play(90, 1000 / 30, 27);
    expect(pace.level).toBe(4);
  });

  it("helps a chip that misses every second refresh, which looks like a 30 Hz cap", () => {
    const { play, pace } = screen();
    // It needs 25 ms for the picture of level 2, and is quick enough from level 3 on.
    for (let i = 0; i < 400; i++) play(1, pace.level < 3 ? 1000 / 30 : 1000 / 60);
    expect(pace.level).toBe(3);
  });

  it("tries the plain picture only once under a 30 Hz cap", () => {
    const { play, pace } = screen(), seen: number[] = [];
    for (let i = 0; i < 3000; i++) {
      play(1, 1000 / 30);
      if (seen.at(-1) !== pace.level) seen.push(pace.level);
    }
    expect(seen).toEqual([2, 4, 2]);
  });

  it("does not blame the chip for loading", () => {
    const { play, pace } = screen();
    for (let i = 0, now = 0; i < 40; i++) pace.settle((now += 150));
    play(60, 60);
    expect(pace.level).toBe(2);
  });

  it("keeps the picture a player chose, and watches again on auto", () => {
    const { play, pace } = screen();
    pace.choose("high");
    play(600, 40);
    expect(pace.level).toBe(1);
    expect(screen(false).pace.level).toBe(0);
    pace.choose("low");
    play(6000, 1000 / 60);
    expect(pace.level).toBe(4);
    pace.choose("auto");
    expect(pace.level).toBe(2);
    play(60, 24);
    expect(pace.level).toBe(3);
  });

  it("forgives isolated hitches and a sleeping tab", () => {
    const { play, pace } = screen(false);
    play(32, 16.7);
    play(1, 100, 95);
    play(1, 1500, 900);
    play(20, 16.7);
    play(2, 50);
    play(10, 16.7);
    expect(pace.level).toBe(0);
  });

  it("recovers after a hot spell and backs off after a failed upgrade", () => {
    const { play, pace } = screen();
    play(12000, 1000 / 60);
    expect(pace.level).toBe(1);
    play(24, 24);
    expect(pace.level).toBe(2);
    play(48, 24);
    expect(pace.level).toBe(3);
    play(660, 1000 / 60);
    expect(pace.level).toBe(2);
    for (let i = 0; i < 60 && pace.level === 2; i++) play(1, 25);
    expect(pace.level).toBe(3);
    play(1800, 1000 / 60);
    expect(pace.level).toBe(3);
    play(1200, 1000 / 60);
    expect(pace.level).toBe(2);
  });
});
