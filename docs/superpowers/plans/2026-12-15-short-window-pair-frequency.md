# Short-window pair frequency Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the back-two coverage set move from draw to draw by counting pairs over a fixed recent window instead of accumulating over the whole archive.

**Architecture:** Both frequency models grow one shared dependency, `recentPairFrequency`, which counts pairs over the last `PAIR_WINDOW_DRAWS` draws with an absolute exponential decay and no weight floor. The models keep their own ranking, reversal and set-assembly code; only the counting changes. `scripts/run-backtest.mjs` carries hand copies of both models and mirrors the same change.

**Tech Stack:** TypeScript, Next.js 14 App Router, Vitest, decimal.js (untouched here)

**Spec:** `docs/superpowers/specs/2026-12-15-short-window-pair-frequency-design.md`

## Global Constraints

- `MatrixResult.backTwoSet` stays closed under reversal, deduped, with `backTwoSet[0] === pred.backTwo`.
- Engine files keep `import "server-only";` as their first line.
- `hybrid-matrix` is untouched: `__tests__/engine/__snapshots__/determinism.test.ts.snap` must not change.
- Window: last **24** draws. Decay constant: **8** draws. No additive weight floor.
- `twoDigits` keeps weight ×2.0 in statistical-boost and ×1.5 in adaptive-frequency.
- No copy change claims the refreshed ranking predicts a draw; the backtest set rate keeps printing its chance baseline beside it.

## Review Focus

- **Archive shorter than the window** — `calculateWithModel` accepts any `draws` array, so a 5-draw archive must still yield a usable set, not a crash or an empty one. (Task 1)
- **Rows with no `twoDigits`** — `HistoricalDraw.twoDigits` is optional; a missing value must never enter the map as a pair. (Task 1)
- **Fewer than 5 distinct pairs in the window** — a thin window must still produce a non-empty set whose first element equals `backTwo`. (Task 2)
- **Palindrome pairs ranked top** — `"77"` reverses to itself, so dedupe must not leave a duplicate or a short-by-one set that breaks `backTwoSet[0] === backTwo`. (Task 2)
- **The set actually changing** — the point of the work; asserted as a property over consecutive draws, not as fixed digits. (Task 2)

---

### Task 1: Windowed pair frequency

**Files:**
- Create: `lib/engine/models/pairFrequency.ts`
- Test: `__tests__/engine/pairFrequency.test.ts`

**Interfaces:**
- Consumes: `HistoricalDraw` from `@/lib/types`
- Produces:
  ```ts
  export const PAIR_WINDOW_DRAWS = 24;
  export const PAIR_DECAY_DRAWS = 8;
  export function recentPairFrequency(
    draws: HistoricalDraw[],
    twoDigitsWeight: number,
  ): Map<string, number>;
  ```
  Counts the last `PAIR_WINDOW_DRAWS` draws only. A draw at index `i` of that
  window (length `L`) carries `Math.exp((i - L + 1) / PAIR_DECAY_DRAWS)`, so the
  newest draw weighs 1. Each draw adds its weight for `firstPrize.slice(-2)` and
  `twoDigitsWeight ×` its weight for `twoDigits` when that field is a 2-digit
  string.

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run __tests__/engine/pairFrequency.test.ts`
Expected: FAIL — cannot resolve `@/lib/engine/models/pairFrequency`

- [ ] **Step 3: Implement `recentPairFrequency` and the two constants in `lib/engine/models/pairFrequency.ts`**

File starts with `import "server-only";`. A pair counts only when it matches
`/^\d{2}$/`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run __tests__/engine/pairFrequency.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add lib/engine/models/pairFrequency.ts __tests__/engine/pairFrequency.test.ts
git commit -m "feat(engine): add windowed pair frequency with absolute decay"
```

---

### Task 2: Move both models onto the window

**Files:**
- Modify: `lib/engine/models/statisticalBoost.ts` (the `pairFreq` block under `── 9. Back-2 …`)
- Modify: `lib/engine/models/adaptiveFrequency.ts` (the `pairFreq` accumulation inside the `draws.forEach` at step 1, and the `sortedPairs` read at step 4)
- Test: `__tests__/engine/models.test.ts`

**Interfaces:**
- Consumes: `recentPairFrequency`, `PAIR_WINDOW_DRAWS` from Task 1
- Produces: no signature change. `calculateStatisticalBoost` and
  `calculateAdaptiveFrequency` keep their parameters and return `MatrixResult`.

Adaptive-frequency's `pairFreq` disappears from its `forEach`; its positional and
digit score loops stay on the full archive. Its `backTwo` keeps reading
`sortedPairs[pairIndex]` with the same `rand()`-derived index.

- [ ] **Step 1: Write the failing tests**

Append to `__tests__/engine/models.test.ts`:

```ts
describe("back-two sets move from draw to draw", () => {
  const recent = (HISTORICAL as any[]).slice(-61);

  it.each(["statistical-boost", "adaptive-frequency"] as const)(
    "%s repeats the previous draw's set on under 10% of draws",
    (modelId) => {
      const sets = recent.slice(1).map((d, i) =>
        calculateWithModel(modelId, d.date, (HISTORICAL as any).slice(0, -60 + i))
          .backTwoSet ?? [],
      );
      let identical = 0;
      for (let i = 1; i < sets.length; i++) {
        const prev = sets[i - 1];
        const curr = sets[i];
        if (curr.length === prev.length && curr.every((p) => prev.includes(p))) {
          identical++;
        }
      }
      expect(identical / (sets.length - 1)).toBeLessThan(0.1);
    },
  );

  it("statistical-boost draws on more than half the pair space across 60 draws", () => {
    const used = new Set(
      recent.slice(1).flatMap((d, i) =>
        calculateWithModel("statistical-boost", d.date, (HISTORICAL as any).slice(0, -60 + i))
          .backTwoSet ?? [],
      ),
    );
    expect(used.size).toBeGreaterThan(50);
  });

  it("statistical-boost keeps its coverage width, so no set hit is bought with a wider net", () => {
    const widths = recent.slice(1).map((d, i) =>
      (calculateWithModel("statistical-boost", d.date, (HISTORICAL as any).slice(0, -60 + i))
        .backTwoSet ?? []).length,
    );
    widths.forEach((w) => expect(w).toBeLessThanOrEqual(10));
  });
});

describe("thin archives still yield a valid set", () => {
  it.each(["statistical-boost", "adaptive-frequency"] as const)(
    "%s leads a non-empty deduped set with backTwo on a 3-draw archive",
    (modelId) => {
      const thin = [
        { date: "01012569", firstPrize: "000077", twoDigits: "77" },
        { date: "16012569", firstPrize: "000077", twoDigits: "77" },
        { date: "01022569", firstPrize: "000012", twoDigits: "77" },
      ];
      const r = calculateWithModel(modelId, "16022569", thin as any);
      const set = r.backTwoSet ?? [r.backTwo];
      expect(set.length).toBeGreaterThan(0);
      expect(set[0]).toBe(r.backTwo);
      expect(new Set(set).size).toBe(set.length);
      set.forEach((p) => expect(p).toMatch(/^\d{2}$/));
    },
  );
});
```

`adaptive-frequency` ships no `backTwoSet`, so its sets above collapse to
`[backTwo]`; the repetition assertion still holds and is the point.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run __tests__/engine/models.test.ts`
Expected: FAIL — the repetition rate sits near 0.53 for statistical-boost

- [ ] **Step 3: Replace the pair accumulation in both models with `recentPairFrequency(draws, 2.0)` and `recentPairFrequency(draws, 1.5)`**

Delete the `+ 0.1` floor and the `total`-relative `Math.exp` from the pair paths
only. Leave `adaptiveFrequency`'s `recencyWeight` alone where it feeds
`digitScores` and `positionalScores`, and leave `statisticalBoost`'s recency,
Markov and gap-pressure signals alone — none of those is the pair count. Where
a model's `backTwoSet` could come back empty on a thin archive, keep its
existing `firstPrize.slice(-2)` fallback.

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: PASS, and `determinism.test.ts` reports no snapshot change

- [ ] **Step 5: Commit**

```bash
git add lib/engine/models/statisticalBoost.ts lib/engine/models/adaptiveFrequency.ts __tests__/engine/models.test.ts
git commit -m "fix(engine): count pairs over a recent window so sets stop repeating"
```

---

### Task 3: Mirror the change in the backtest CLI

**Files:**
- Modify: `scripts/run-backtest.mjs` (`runAdaptiveFrequency` and `runStatisticalBoost` pair blocks)

**Interfaces:**
- Consumes: nothing from Tasks 1–2 at runtime. The script is a standalone hand
  copy with no imports from `lib/`, so it repeats the window logic inline with
  the same constants, 24 and 8.

- [ ] **Step 1: Apply the same window to both hand-copied pair blocks**

- [ ] **Step 2: Run the benchmark and read the set rows**

Run: `node scripts/run-backtest.mjs`
Expected: the `เลขท้าย 2 ตัวล่าง (นับทั้งชุด)` row for Stat. Boost reads near
10.5% against a chance baseline near 9.4% — within noise of today's 11.35% /
9.55%, which is the expected outcome, not a regression.

- [ ] **Step 3: Commit**

```bash
git add scripts/run-backtest.mjs
git commit -m "chore(backtest): mirror the windowed pair count in the CLI copy"
```

---

### Task 4: Record what the models now do

**Files:**
- Modify: `lib/engine/models/index.ts` (`AVAILABLE_MODELS` descriptions)
- Test: `__tests__/copyClaims.test.ts`

**Interfaces:**
- Consumes: `PAIR_WINDOW_DRAWS` from Task 1

- [ ] **Step 1: Read `__tests__/copyClaims.test.ts` and add a claim test**

`copyClaims.test.ts` scans source files for banned phrases, which cannot see
what a description *should* say. Add a describe block that reads
`AVAILABLE_MODELS` directly instead:

```ts
import { AVAILABLE_MODELS } from "@/lib/engine/models";
import { PAIR_WINDOW_DRAWS } from "@/lib/engine/models/pairFrequency";

describe("frequency models describe the window they actually use", () => {
  it.each(["adaptive-frequency", "statistical-boost"] as const)(
    "%s names the draw window in its description",
    (id) => {
      const info = AVAILABLE_MODELS.find((m) => m.id === id)!;
      expect(info.description).toContain(String(PAIR_WINDOW_DRAWS));
    },
  );

  it.each(["adaptive-frequency", "statistical-boost"] as const)(
    "%s claims no accuracy in its description or badge",
    (id) => {
      const info = AVAILABLE_MODELS.find((m) => m.id === id)!;
      for (const phrase of ["แม่น", "โอกาส", "ทำนาย"]) {
        expect(info.description).not.toContain(phrase);
        expect(info.badge).not.toContain(phrase);
      }
    },
  );
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run __tests__/copyClaims.test.ts`
Expected: FAIL — descriptions still describe an all-time ranking

- [ ] **Step 3: Update the two descriptions in `AVAILABLE_MODELS`**

State that pairs are ranked over the most recent `PAIR_WINDOW_DRAWS` draws,
writing the number itself into the Thai text so the test above pins it. Say
nothing about hit rate.

- [ ] **Step 4: Run the full suite**

Run: `npx vitest run`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/engine/models/index.ts __tests__/copyClaims.test.ts
git commit -m "docs(copy): describe the pair window instead of an all-time ranking"
```
