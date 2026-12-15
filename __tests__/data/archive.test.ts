import { describe, it, expect } from "vitest";
import HISTORICAL from "@/lib/data/historical.json";
import { archiveProblems } from "@/lib/data/validateArchive";
import type { HistoricalDraw } from "@/lib/types";

const draw = (date: string, firstPrize: string, twoDigits?: string): HistoricalDraw =>
  ({ date, firstPrize, twoDigits });

/**
 * The archive is rewritten by `pnpm sync` from a third-party mirror and is the
 * single input to every number this app prints, so it gets a guard of its own.
 *
 * Chronological order is load-bearing: recentPairFrequency takes `slice(-24)`
 * as "the recent window", so an unsorted file silently makes the window the
 * OLDEST draws instead, with no error anywhere. These cases prove the detector
 * actually catches each way that can go wrong.
 */
describe("archiveProblems catches a broken archive", () => {
  it("reports an out-of-order archive", () => {
    const out = archiveProblems([draw("16092569", "111111"), draw("01012559", "222222")]);
    expect(out.join(" ")).toContain("out of order");
  });

  it("reports a duplicate draw date", () => {
    const out = archiveProblems([draw("01012559", "111111"), draw("01012559", "222222")]);
    expect(out.join(" ")).toContain("duplicate");
  });

  it("reports a malformed date", () => {
    expect(archiveProblems([draw("1234", "111111")]).join(" ")).toContain("date");
  });

  it("reports a first prize that is not six digits", () => {
    expect(archiveProblems([draw("01012559", "1111")]).join(" ")).toContain("firstPrize");
  });

  it("reports a malformed twoDigits but accepts an absent one", () => {
    expect(archiveProblems([draw("01012559", "111111", "7")]).join(" ")).toContain("twoDigits");
    expect(archiveProblems([draw("01012559", "111111")])).toEqual([]);
  });

  it("passes a well-formed archive", () => {
    expect(archiveProblems([draw("01012559", "111111", "22"), draw("16012559", "333333")])).toEqual([]);
  });
});

describe("the archive this app ships", () => {
  it("has no problems", () => {
    expect(archiveProblems(HISTORICAL as HistoricalDraw[])).toEqual([]);
  });

  it("holds draws", () => {
    expect((HISTORICAL as HistoricalDraw[]).length).toBeGreaterThan(200);
  });
});
