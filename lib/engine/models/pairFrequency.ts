import "server-only";
import type { HistoricalDraw } from "@/lib/types";

/**
 * How many of the most recent draws feed a pair count. Draws older than this
 * drop out entirely rather than decaying towards a floor, so the ranking is
 * not pinned by draws from years back.
 */
export const PAIR_WINDOW_DRAWS = 24;

/**
 * Decay constant, in draws. Absolute, not a fraction of the archive, so the
 * effective window does not stretch as the archive grows.
 */
export const PAIR_DECAY_DRAWS = 8;

const TWO_DIGITS = /^\d{2}$/;

/**
 * Weighted count of two-digit pairs over the recent window.
 *
 * Each draw contributes its last-two-of-first-prize at the draw's weight, and
 * its two-digit prize at `twoDigitsWeight ×` that weight. The newest draw in
 * the window weighs 1 and older ones decay from there.
 *
 * Counting says nothing about what the next draw will be — pairs are drawn
 * independently, and a control run over random archives reproduces the same
 * ranking shape. This exists so the ranking moves with recent draws, not so
 * it predicts.
 */
export function recentPairFrequency(
  draws: HistoricalDraw[],
  twoDigitsWeight: number,
): Map<string, number> {
  const window = draws.slice(-PAIR_WINDOW_DRAWS);
  const freq = new Map<string, number>();

  const add = (pair: string | undefined, weight: number) => {
    if (pair === undefined || !TWO_DIGITS.test(pair)) return;
    freq.set(pair, (freq.get(pair) ?? 0) + weight);
  };

  window.forEach((draw, i) => {
    const weight = Math.exp((i - window.length + 1) / PAIR_DECAY_DRAWS);
    add(draw.firstPrize.slice(-2), weight);
    add(draw.twoDigits, twoDigitsWeight * weight);
  });

  return freq;
}
