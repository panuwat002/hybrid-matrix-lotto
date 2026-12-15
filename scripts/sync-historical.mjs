// Incremental sync of lib/data/historical.json against the upstream archive.
//
//   https://github.com/vicha-w/thai-lotto-archive
//
// Unlike the older update-historical-full.mjs, this does NOT guess draw dates
// from [1, 16] + offsets — that heuristic can never reach the 30 December or
// 31 July draws, so nine of them were silently missing. Instead it reads the
// upstream directory listing and treats that as the source of truth for which
// draws exist, then fetches only the ones we do not already hold.
//
// Run: `pnpm sync` (or `node scripts/sync-historical.mjs`)
//   --dry-run   report what would change, write nothing
//   --since=YYYY-MM-DD  ignore upstream draws before this date (default 2016-01-01)
//
// After a run that added draws, the hybrid-matrix golden snapshot moves
// (S_T is computed from the whole archive): `pnpm test -u`, then commit
// lib/data/historical.json and the snapshot together.

import { writeFileSync, readFileSync } from "node:fs";

const LISTING_URL =
  "https://api.github.com/repos/vicha-w/thai-lotto-archive/contents/lottonumbers";
const RAW_BASE =
  "https://raw.githubusercontent.com/vicha-w/thai-lotto-archive/master/lottonumbers";
const OUT = "lib/data/historical.json";
const POLITE_DELAY_MS = 80;

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const SINCE = (args.find((a) => a.startsWith("--since=")) ?? "--since=2016-01-01").slice(8);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** "2026-10-01" → "01102569" (DDMMYYYY, Buddhist Era) */
function isoToBe(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}${m}${Number(y) + 543}`;
}

/** "01102569" → "2026-10-01" */
function beToIso(be) {
  const d = be.slice(0, 2);
  const m = be.slice(2, 4);
  const y = Number(be.slice(4)) - 543;
  return `${y}-${m}-${d}`;
}

/** Chronological sort key: "16082569" → 25690816 */
function sortKey(be) {
  return Number(`${be.slice(4)}${be.slice(2, 4)}${be.slice(0, 2)}`);
}

async function listUpstreamDraws() {
  const res = await fetch(LISTING_URL, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!res.ok) {
    throw new Error(`listing failed: ${res.status} ${res.statusText}`);
  }
  const body = await res.json();
  if (!Array.isArray(body)) {
    throw new Error(`listing returned ${typeof body}, expected an array`);
  }
  if (body.length >= 1000) {
    console.warn(
      "! upstream listing hit 1000 entries — the API paginates past this, so newer draws may be missing from this page",
    );
  }
  return body
    .map((entry) => entry.name)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.txt$/.test(name))
    .map((name) => name.replace(/\.txt$/, ""))
    .filter((iso) => iso >= SINCE)
    .sort();
}

async function fetchDraw(iso) {
  const res = await fetch(`${RAW_BASE}/${iso}.txt`);
  if (!res.ok) return null;
  const text = await res.text();

  const first = text.match(/^FIRST\s+(\d{6})/m);
  if (!first) return null;

  const pick = (re, len) => {
    const m = text.match(re);
    if (!m) return [];
    return m[1]
      .trim()
      .split(/\s+/)
      .filter((s) => new RegExp(`^\\d{${len}}$`).test(s));
  };

  const two = text.match(/^TWO\s+(\d{2})/m);

  return {
    date: isoToBe(iso),
    firstPrize: first[1],
    twoDigits: two ? two[1] : undefined,
    threeFront: pick(/^THREE_FIRST\s+([\d\s]+)/m, 3),
    threeBack: pick(/^THREE_LAST\s+([\d\s]+)/m, 3),
    nearFirst: pick(/^NEAR_FIRST\s+([\d\s]+)/m, 6),
  };
}

/** A draw we would rather skip than store half-formed. */
function problemsWith(draw) {
  const problems = [];
  if (!/^\d{6}$/.test(draw.firstPrize)) problems.push("firstPrize not 6 digits");
  if (draw.twoDigits !== undefined && !/^\d{2}$/.test(draw.twoDigits))
    problems.push("twoDigits not 2 digits");
  if (draw.threeFront.length === 0) problems.push("no threeFront");
  if (draw.threeBack.length === 0) problems.push("no threeBack");
  if (draw.nearFirst.length === 0) problems.push("no nearFirst");
  return problems;
}

async function main() {
  const existing = JSON.parse(readFileSync(OUT, "utf8"));
  const held = new Set(existing.map((d) => d.date));
  console.log(`local archive: ${existing.length} draws, latest ${existing[existing.length - 1].date} (${beToIso(existing[existing.length - 1].date)})`);

  const upstream = await listUpstreamDraws();
  console.log(`upstream listing: ${upstream.length} draws since ${SINCE}`);

  const missing = upstream.filter((iso) => !held.has(isoToBe(iso)));
  if (missing.length === 0) {
    console.log("already in sync — nothing to fetch");
    return;
  }

  console.log(`missing ${missing.length}: ${missing.join(" ")}`);
  if (DRY_RUN) {
    console.log("--dry-run: nothing written");
    return;
  }

  const added = [];
  const skipped = [];
  for (const iso of missing) {
    const draw = await fetchDraw(iso);
    if (!draw) {
      skipped.push(`${iso} (no FIRST line / fetch failed)`);
    } else {
      const problems = problemsWith(draw);
      if (problems.length > 0) {
        skipped.push(`${iso} (${problems.join(", ")})`);
      } else {
        added.push(draw);
        console.log(`  + ${iso} → ${draw.date}  first=${draw.firstPrize} two=${draw.twoDigits}`);
      }
    }
    await sleep(POLITE_DELAY_MS);
  }

  if (added.length === 0) {
    console.log("fetched nothing usable — leaving the archive untouched");
    if (skipped.length) console.log(`skipped:\n  ${skipped.join("\n  ")}`);
    process.exitCode = 1;
    return;
  }

  const merged = [...existing, ...added].sort((a, b) => sortKey(a.date) - sortKey(b.date));

  // Guard against writing a file that lost draws or gained duplicates.
  const dates = merged.map((d) => d.date);
  if (new Set(dates).size !== dates.length) {
    throw new Error("merge produced duplicate dates — refusing to write");
  }
  if (merged.length !== existing.length + added.length) {
    throw new Error("merge lost rows — refusing to write");
  }

  writeFileSync(OUT, JSON.stringify(merged, null, 2) + "\n", "utf8");
  console.log(`\nwrote ${merged.length} draws to ${OUT} (+${added.length})`);
  if (skipped.length) console.log(`skipped ${skipped.length}:\n  ${skipped.join("\n  ")}`);
  console.log("\nnext: `pnpm test -u` to refresh the golden snapshot, then commit both files");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
