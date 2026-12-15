import type { HistoricalDraw } from "@/lib/types";

/** "16082569" -> 25690816, so draws compare chronologically. */
function sortKey(be: string): number {
  return Number(`${be.slice(4)}${be.slice(2, 4)}${be.slice(0, 2)}`);
}

/**
 * Everything wrong with an archive, as plain sentences; empty means it is fine.
 *
 * `pnpm sync` rewrites `lib/data/historical.json` from a third-party mirror,
 * and that file is the single input to every number this app prints. Order
 * matters most: `recentPairFrequency` reads `slice(-24)` as "the recent
 * window", so an unsorted archive quietly makes the window the OLDEST draws.
 */
export function archiveProblems(draws: HistoricalDraw[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();

  draws.forEach((draw, i) => {
    if (!/^\d{8}$/.test(draw.date)) {
      problems.push(`row ${i}: date '${draw.date}' is not DDMMYYYY`);
      return;
    }
    if (!/^\d{6}$/.test(draw.firstPrize)) {
      problems.push(`${draw.date}: firstPrize '${draw.firstPrize}' is not 6 digits`);
    }
    if (draw.twoDigits !== undefined && !/^\d{2}$/.test(draw.twoDigits)) {
      problems.push(`${draw.date}: twoDigits '${draw.twoDigits}' is not 2 digits`);
    }
    if (seen.has(draw.date)) problems.push(`${draw.date}: duplicate draw date`);
    seen.add(draw.date);
    if (i > 0 && sortKey(draw.date) <= sortKey(draws[i - 1].date)) {
      problems.push(`${draw.date}: out of order, it follows ${draws[i - 1].date}`);
    }
  });

  return problems;
}
