import type { HistoricalDraw } from "../../lib/types";

/**
 * Field-level differences between a stored draw and the upstream one, as
 * sentences that stand alone in a log. Empty means they agree.
 *
 * Lists compare order-insensitively: a reordering upstream is not a change in
 * the result, while a replaced or dropped entry still shows up.
 */
export function drawDifferences(
  stored: HistoricalDraw,
  upstream: HistoricalDraw,
): string[];
