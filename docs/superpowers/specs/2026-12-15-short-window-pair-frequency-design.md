# Short-window pair frequency — design

**Date:** 2026-12-15
**Size:** small change
**Status:** approved 2026-12-15

## Intent and why

The owner buys real tickets off these sets. Today the back-two coverage set
repeats: measured over 229 walk-forward draws on the 259-draw archive, the set
is **identical to the previous draw 53.1% of the time**, overlaps it **90.0%**
on average, and draws on only **35 of 100 pairs** across any 60 draws. So the
app keeps telling him to buy the numbers he already bought.

The cause is structural, not cosmetic. `pairFreq` in
`lib/engine/models/statisticalBoost.ts` accumulates over the whole archive with
a recency weight of `Math.exp(((idx - total + 1) / total) * 3) + 0.1`:

- the decay is **relative to `total`**, so the effective window grows with the
  archive instead of staying fixed;
- the **`+ 0.1` floor** gives all 259 old draws a permanent vote that recency
  can never decay away — 23.9% of all weight sits in that floor;
- so one new draw adds at most ~2.20 against a top cluster at 6.1–11.7, and
  only a pair already near rank 6 can break into the top 5.

`lib/engine/models/adaptiveFrequency.ts` accumulates the same way (linear
`0.5 + (idx / total) * 1.5`, no window) and repeats for the same reason.

## Goals

- The set changes from draw to draw: identical-to-previous well under 10%.
- Every one of the 100 pairs stays reachable, not just a frozen top cluster.
- Determinism holds: same `targetDate` + same archive → same output.

## Non-goals

- Raising the hit rate. A control run of the current ranking over five purely
  random archives of the same size reproduced the real archive's behaviour
  (identical-set 56.9% vs 53.1%, overlap 91.4% vs 90.0%, top-pair weight 9.45
  vs 11.65), so the ranking carries no information about future draws. This
  change makes the set move; it does not make it land.
- Touching `hybrid-matrix`. Its `backTwo` comes off the `φ³ × π` chain, not
  pair frequency, so it is not part of this and keeps its current numbers.

## Anti-goals

Failures even if the repetition number improves:

- Any copy that implies the refreshed ranking predicts a draw.
- Widening coverage to buy a better set-hit rate. The reported set rate must
  stay next to its chance baseline (mean set size), as it is today.

## Constraints

- `MatrixResult.backTwoSet` stays closed under reversal, deduped, with
  `backTwoSet[0] === pred.backTwo` (`lib/types.ts`, and `coverageSetOf` in
  `hitRules.ts` depends on it).
- Engine files stay `server-only`; `scripts/run-backtest.mjs` carries a hand
  copy of each model and has to move in step or the benchmark reports stale
  behaviour.
- The determinism golden snapshot covers `hybrid-matrix` only, so it should
  not move; if it does, something leaked across models.

## Approaches

Measured over 229 walk-forward draws, coverage width held at 10 pairs:

| | identical to prev | overlap | pairs used / 60 draws | set hit | chance baseline |
|---|---|---|---|---|---|
| current | 53.1% | 90.0% | 35 | 11.35% | 9.55% |
| **A — short window** | **4.8%** | 77.8% | 71 | 10.48% | 9.43% |
| B — coverage rotation | 0.0% | 28.3% | 100 | 9.17% | 10.00% |

**A (chosen).** Count pairs over a fixed recent window with an absolute
half-life and no floor. Smallest change that removes the actual cause, keeps
the model's shape and its explanation, and the diff stays reviewable.

**B (not chosen).** Walk a low-discrepancy sequence over all 100 pairs seeded
by draw date. Statistically the cleanest — every pair is equally likely, so a
deliberate spread is exactly as accurate — and it drives repetition to zero.
Rejected because it leaves nothing to say about why a set is the set, which is
not what was asked for. The 9.17% / 11.35% gap between B and today is under
one standard deviation (~4.4 hits at this baseline), so no accuracy is being
traded away by not taking it.

## The how, as decided

- Window: the **last 24 draws** (~1 year) feed the pair count; older draws drop
  out entirely rather than decaying to a floor.
- Weight: `Math.exp((idx - windowLength + 1) / 8)` — an absolute decay constant
  of 8 draws (half-life ≈ 5.5 draws) that does not stretch as the archive grows.
- Remove the `+ 0.1` floor.
- Apply to **both** `statisticalBoost.ts` and `adaptiveFrequency.ts`; leaving
  one of them accumulating would fix the complaint for only half the models.
- Keep the existing `twoDigits` ×2 vs last-two-of-first-prize ×1 weighting.
  Mixing two different prize draws into one pair count is a modelling smell,
  but it is not what repeats, so it stays flagged and untouched here.

## Left to the builder

- Where the window length and decay constant live (named constants in each
  model, or shared) and what they are called.
- Whether the short window needs a floor for archives shorter than the window
  (the backtest starts at 30 draws, so the window is always full in practice,
  but `calculateWithModel` accepts any `draws` array).
- Test shape for the new behaviour: the repetition property is the thing worth
  asserting, not a fixed set of digits.
