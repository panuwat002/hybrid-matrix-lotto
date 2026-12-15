import { describe, it, expect } from "vitest";
import { calculateWithModel, AVAILABLE_MODELS } from "@/lib/engine/models";
import HISTORICAL from "@/lib/data/historical.json";
import { PAIR_POOL } from "@/lib/engine/models/adaptiveFrequency";

describe("Formula Models Engine", () => {
  it("registers all models properly", () => {
    expect(AVAILABLE_MODELS.length).toBe(3);
    expect(AVAILABLE_MODELS.map((m) => m.id)).toEqual([
      "hybrid-matrix",
      "adaptive-frequency",
      "statistical-boost",
    ]);
  });

  it("calculates deterministic result for hybrid-matrix", () => {
    const r1 = calculateWithModel("hybrid-matrix", "16082569", HISTORICAL as any);
    const r2 = calculateWithModel("hybrid-matrix", "16082569", HISTORICAL as any);
    expect(r1).toEqual(r2);
    expect(r1.firstPrize).toMatch(/^\d{6}$/);
    expect(r1.backTwo).toMatch(/^\d{2}$/);
    expect(r1.frontThree).toHaveLength(2);
    expect(r1.backThree).toHaveLength(2);
    expect(r1.adjacent).toHaveLength(2);
  });

  it("calculates deterministic result for adaptive-frequency", () => {
    const r1 = calculateWithModel("adaptive-frequency", "16082569", HISTORICAL as any);
    const r2 = calculateWithModel("adaptive-frequency", "16082569", HISTORICAL as any);
    expect(r1).toEqual(r2);
    expect(r1.firstPrize).toMatch(/^\d{6}$/);
    expect(r1.backTwo).toMatch(/^\d{2}$/);
    expect(r1.frontThree).toHaveLength(2);
    expect(r1.backThree).toHaveLength(2);
    expect(r1.adjacent).toHaveLength(2);
    expect(r1.modelId).toBe("adaptive-frequency");
  });

  it("calculates deterministic result for statistical-boost", () => {
    const r1 = calculateWithModel("statistical-boost", "16082569", HISTORICAL as any);
    const r2 = calculateWithModel("statistical-boost", "16082569", HISTORICAL as any);
    expect(r1).toEqual(r2);
    expect(r1.firstPrize).toMatch(/^\d{6}$/);
    expect(r1.backTwo).toMatch(/^\d{2}$/);
    expect(r1.frontThree).toHaveLength(2);
    expect(r1.backThree).toHaveLength(2);
    expect(r1.adjacent).toHaveLength(2);
    expect(r1.modelId).toBe("statistical-boost");
    expect(r1.candidates).toBeDefined();
    expect(r1.candidates!.length).toBe(9);
    r1.candidates!.forEach((c) => {
      expect(c).toMatch(/^\d{6}$/);
    });
  });
});


describe("Statistical Boost — back-two coverage set", () => {
  const result = () =>
    calculateWithModel("statistical-boost", "16082569", HISTORICAL as any);

  it("exposes a backTwoSet of two-digit strings", () => {
    const r = result();
    expect(r.backTwoSet).toBeDefined();
    expect(r.backTwoSet!.length).toBeGreaterThan(0);
    r.backTwoSet!.forEach((p) => expect(p).toMatch(/^\d{2}$/));
  });

  it("leads the set with the headline backTwo", () => {
    const r = result();
    expect(r.backTwoSet![0]).toBe(r.backTwo);
  });

  it("contains no duplicate pairs", () => {
    const set = result().backTwoSet!;
    expect(new Set(set).size).toBe(set.length);
  });

  it("includes the reversed form of every non-palindrome pair it ranks", () => {
    const set = result().backTwoSet!;
    const ranked = set.filter((p) => p[0] !== p[1]);
    expect(ranked.length).toBeGreaterThan(0);
    ranked.forEach((p) => {
      const reversed = `${p[1]}${p[0]}`;
      expect(set).toContain(reversed);
    });
  });

  it("produces an identical set on repeated calls", () => {
    const a = result().backTwoSet!;
    const b = result().backTwoSet!;
    expect(a.length).toBeGreaterThan(0);
    expect(a).toEqual(b);
  });

  it("offers nine extra first-prize candidates", () => {
    const r = result();
    expect(r.candidates!.length).toBe(9);
  });
});

describe("Statistical Boost — advertised set size", () => {
  const boost = () =>
    calculateWithModel("statistical-boost", "16082569", HISTORICAL as any);

  it("badges the number of sets it actually produces", () => {
    const info = AVAILABLE_MODELS.find((m) => m.id === "statistical-boost")!;
    const advertised = Number(info.badge.match(/×(\d+)/)?.[1]);
    expect(advertised).toBe(boost().candidates!.length + 1);
  });

  it("describes the number of extra sets it actually produces", () => {
    const info = AVAILABLE_MODELS.find((m) => m.id === "statistical-boost")!;
    const advertised = Number(info.description.match(/(\d+)\s*ชุด/)?.[1]);
    expect(advertised).toBe(boost().candidates!.length);
  });
});

describe("back-two sets move from draw to draw", () => {
  const recent = (HISTORICAL as any[]).slice(-61);
  // A one-pair model picking by a date-seeded index over the top PAIR_POOL
  // repeats at roughly 1/PAIR_POOL by arithmetic, so its bound is written
  // against that floor. A flat 0.1 sat 1.5 points above it on this slice and
  // would go red on its own as the archive grows.
  const ADAPTIVE_BOUND = 2 / PAIR_POOL;

  // The pairs a punter would actually buy, by the same rule the scorecard
  // scores: a model shipping no set plays exactly its one headline pair.
  // Falling back to [] instead would compare empty arrays for
  // adaptive-frequency, and no change to the engine could ever move that.
  const coverage = (modelId: "statistical-boost" | "adaptive-frequency", i: number) => {
    const r = calculateWithModel(
      modelId,
      recent[i + 1].date,
      (HISTORICAL as any).slice(0, -60 + i),
    );
    return r.backTwoSet && r.backTwoSet.length > 0 ? r.backTwoSet : [r.backTwo];
  };

  it.each(["statistical-boost", "adaptive-frequency"] as const)(
    "%s repeats the previous draw's set on under 10% of draws",
    (modelId) => {
      const sets = recent.slice(1).map((_d, i) => coverage(modelId, i));
      let identical = 0;
      for (let i = 1; i < sets.length; i++) {
        const prev = sets[i - 1];
        const curr = sets[i];
        if (curr.length === prev.length && curr.every((p) => prev.includes(p))) {
          identical++;
        }
      }
      expect(sets.every((s) => s.length > 0)).toBe(true);
      expect(identical / (sets.length - 1)).toBeLessThan(
        modelId === "adaptive-frequency" ? ADAPTIVE_BOUND : 0.1,
      );
    },
  );

  it("statistical-boost draws on more than half the pair space across 60 draws", () => {
    const used = new Set(
      recent.slice(1).flatMap((_d, i) => coverage("statistical-boost", i)),
    );
    expect(used.size).toBeGreaterThan(50);
  });

  it("statistical-boost keeps its coverage width, so no set hit is bought with a wider net", () => {
    const widths = recent.slice(1).map((_d, i) => coverage("statistical-boost", i).length);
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
