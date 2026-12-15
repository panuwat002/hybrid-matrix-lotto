import type { HistoricalDraw } from "../../lib/types";

/**
 * Parses one upstream draw file. Every field is anchored at both ends, so a
 * malformed upstream value is rejected or dropped rather than truncated into a
 * plausible-looking one.
 *
 * Returns null when the file carries no well-formed 6-digit FIRST.
 * `malformed` is present only when a secondary field was dropped, and names
 * the upstream keys, so the caller can report a degraded row.
 */
export function parseDrawFile(
  text: string,
  iso: string,
): (HistoricalDraw & { malformed?: string[] }) | null;
