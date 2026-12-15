import { describe, it, expect } from "vitest";
import { drawDifferences } from "../../scripts/lib/compareDraws.mjs";

const base = {
  date: "01122569",
  firstPrize: "272375",
  twoDigits: "83",
  threeFront: ["791", "912"],
  threeBack: ["058", "396"],
  nearFirst: ["272374", "272376"],
};

describe("drawDifferences", () => {
  it("finds nothing between a row and itself", () => {
    expect(drawDifferences(base, { ...base })).toEqual([]);
  });

  it("reports a corrected first prize", () => {
    const out = drawDifferences(base, { ...base, firstPrize: "272376" });
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("firstPrize");
    expect(out[0]).toContain("272375");
    expect(out[0]).toContain("272376");
  });

  it("reports a corrected two-digit prize", () => {
    expect(drawDifferences(base, { ...base, twoDigits: "38" }).join(" ")).toContain("twoDigits");
  });

  it("reports a two-digit prize upstream has but the archive lacks", () => {
    const stored = { ...base, twoDigits: undefined };
    expect(drawDifferences(stored, base).join(" ")).toContain("twoDigits");
  });

  it("reports a changed three-digit prize", () => {
    const out = drawDifferences(base, { ...base, threeFront: ["791", "913"] });
    expect(out.join(" ")).toContain("threeFront");
  });

  it("ignores a reordered list, because order upstream is not data", () => {
    expect(drawDifferences(base, { ...base, threeFront: ["912", "791"] })).toEqual([]);
  });

  it("reports a list that lost an entry", () => {
    expect(drawDifferences(base, { ...base, threeBack: ["058"] }).join(" ")).toContain("threeBack");
  });

  it("reports every changed field at once, not just the first", () => {
    const out = drawDifferences(base, { ...base, firstPrize: "000000", twoDigits: "00" });
    expect(out).toHaveLength(2);
  });

  it("names the draw date in each difference so a log line stands alone", () => {
    const out = drawDifferences(base, { ...base, firstPrize: "000000" });
    expect(out[0]).toContain("01122569");
  });
});
