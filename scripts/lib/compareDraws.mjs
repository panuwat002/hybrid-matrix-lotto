// Compares a draw the archive already holds against the same draw upstream.
//
// The sync keys what it holds by date, so a draw it already has is skipped
// forever — including one upstream later corrected. A silently wrong past row
// feeds every model's window and the scorecard's hit counting, so `--verify`
// re-reads held rows and reports what moved.

const SCALARS = ["firstPrize", "twoDigits"];
const LISTS = ["threeFront", "threeBack", "nearFirst"];

const show = (v) =>
  v === undefined ? "(absent)" : Array.isArray(v) ? `[${v.join(" ")}]` : `'${v}'`;

/**
 * Field-level differences between a stored draw and the upstream one, as
 * sentences that stand alone in a log.
 *
 * Lists compare order-insensitively: upstream listing the same three-digit
 * prizes in another order is not a change in the result, while a replaced or
 * dropped entry still shows up.
 */
export function drawDifferences(stored, upstream) {
  const differences = [];
  const date = stored.date ?? upstream.date;

  for (const field of SCALARS) {
    if (stored[field] !== upstream[field]) {
      differences.push(
        `${date}: ${field} ${show(stored[field])} -> ${show(upstream[field])}`,
      );
    }
  }

  for (const field of LISTS) {
    const a = [...(stored[field] ?? [])].sort();
    const b = [...(upstream[field] ?? [])].sort();
    if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
      differences.push(
        `${date}: ${field} ${show(stored[field])} -> ${show(upstream[field])}`,
      );
    }
  }

  return differences;
}
