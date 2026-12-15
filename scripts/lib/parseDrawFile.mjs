// Parses one upstream draw file from the thai-lotto-archive mirror.
//
// Split out of sync-historical.mjs so it can be tested directly: that script
// calls main() on import, so importing it to test the parser would run a sync.

/** "2026-10-01" -> "01102569" (DDMMYYYY, Buddhist Era) */
function isoToBe(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}${m}${Number(y) + 543}`;
}

/**
 * Every field is anchored at BOTH ends.
 *
 * An unanchored tail silently truncated a malformed upstream value into a
 * plausible one: `FIRST 2723750` became `272375`, which then passed every
 * later check and entered the archive as a real prize. A wrong draw in the
 * archive is worse than a missing one, because nothing downstream can tell.
 *
 * Returns null when there is no well-formed FIRST — that draw is the row's
 * reason to exist. A malformed secondary field is dropped rather than
 * truncated, and named in `malformed` so the caller can report it instead of
 * shipping a degraded row that looks clean.
 */
export function parseDrawFile(text, iso) {
  const malformed = [];

  const firstLine = /^FIRST[ \t]+(\S+)/m.exec(text);
  if (!firstLine) return null;
  if (!/^\d{6}$/.test(firstLine[1])) return null;

  const twoLine = /^TWO[ \t]+(\S+)/m.exec(text);
  let twoDigits;
  if (twoLine) {
    if (/^\d{2}$/.test(twoLine[1])) twoDigits = twoLine[1];
    else malformed.push("TWO");
  }

  const pick = (key, len) => {
    const m = new RegExp(`^${key}[ \\t]+(.+)$`, "m").exec(text);
    if (!m) return [];
    const tokens = m[1].trim().split(/\s+/).filter(Boolean);
    const kept = tokens.filter((t) => new RegExp(`^\\d{${len}}$`).test(t));
    if (kept.length !== tokens.length) malformed.push(key);
    return kept;
  };

  const draw = {
    date: isoToBe(iso),
    firstPrize: firstLine[1],
    twoDigits,
    threeFront: pick("THREE_FIRST", 3),
    threeBack: pick("THREE_LAST", 3),
    nearFirst: pick("NEAR_FIRST", 6),
  };

  return malformed.length > 0 ? { ...draw, malformed } : draw;
}
