import { describe, it, expect } from "vitest";
import {
  recentPairFrequency,
  PAIR_WINDOW_DRAWS,
  PAIR_DECAY_DRAWS,
} from "@/lib/engine/models/pairFrequency";
import type { HistoricalDraw } from "@/lib/types";

const draw = (date: string, firstPrize: string, twoDigits?: string): HistoricalDraw =>
  ({ date, firstPrize, twoDigits });

describe("recentPairFrequency", () => {
  it("ignores draws older than the window", () => {
    const old = Array.from({ length: 40 }, (_, i) => draw(`${i}`, "000011", "11"));
    const recent = Array.from({ length: PAIR_WINDOW_DRAWS }, (_, i) =>
      draw(`r${i}`, "000022", "22"),
    );
    const freq = recentPairFrequency([...old, ...recent], 2.0);
    expect(freq.has("11")).toBe(false);
    expect(freq.get("22")).toBeGreaterThan(0);
  });

  it("weighs the newest draw at 1 and decays with an absolute constant", () => {
    const draws = Array.from({ length: PAIR_WINDOW_DRAWS }, (_, i) =>
      draw(`${i}`, `0000${String(i).padStart(2, "0")}`),
    );
    const freq = recentPairFrequency(draws, 2.0);
    const newest = String(PAIR_WINDOW_DRAWS - 1).padStart(2, "0");
    const oneBack = String(PAIR_WINDOW_DRAWS - 2).padStart(2, "0");
    expect(freq.get(newest)).toBeCloseTo(1, 10);
    expect(freq.get(oneBack)).toBeCloseTo(Math.exp(-1 / PAIR_DECAY_DRAWS), 10);
  });

  it("counts an archive shorter than the window and adds no floor weight", () => {
    const freq = recentPairFrequency([draw("1", "000012", "34")], 2.0);
    expect(freq.has("56")).toBe(false);
    expect([...freq.keys()].sort()).toEqual(["12", "34"]);
  });

  it("applies twoDigitsWeight to the two-digit prize only", () => {
    const freq = recentPairFrequency([draw("1", "000012", "34")], 2.0);
    expect(freq.get("34")).toBeCloseTo(2 * freq.get("12")!, 10);
  });

  it("skips rows whose twoDigits is missing or malformed", () => {
    const freq = recentPairFrequency(
      [draw("1", "000012"), draw("2", "000034", "7")],
      2.0,
    );
    expect([...freq.keys()].sort()).toEqual(["12", "34"]);
  });

  it("returns an empty map for no draws", () => {
    expect(recentPairFrequency([], 2.0).size).toBe(0);
  });
});
