/**
 * Writes `value` as pretty JSON to `path` via a temp file and a rename, so the
 * destination only ever holds the old file or the whole new one. Throws without
 * touching `path` when `value` cannot be serialised, and removes the temp file
 * on any failure.
 */
export function writeJsonAtomic(path: string, value: unknown): void;
