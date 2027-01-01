import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { clayData } from "../src/engine/gfx/clayData";

it("packs the Champion smaller and restores every byte of the sculpture", () => {
  const original = readFileSync("public/looks/blocks/champion-figure.clay");
  const raw = gunzipSync(original);
  const copy = Uint8Array.from(raw);
  clayData(copy.buffer, "pack");
  expect(gzipSync(copy, { level: 9 }).length).toBeLessThan(original.length);
  clayData(copy.buffer, "unpack");
  expect(raw.equals(copy)).toBe(true);
});
