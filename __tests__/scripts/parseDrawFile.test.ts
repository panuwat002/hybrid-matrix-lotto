import { describe, it, expect } from "vitest";
import { parseDrawFile } from "../../scripts/lib/parseDrawFile.mjs";

const file = (lines: string[]) => lines.join("\n") + "\n";

const good = file([
  "FIRST 272375",
  "TWO 83",
  "THREE_FIRST 791 912",
  "THREE_LAST 058 396",
  "NEAR_FIRST 272374 272376",
]);

describe("parseDrawFile", () => {
  it("reads a well-formed upstream file", () => {
    expect(parseDrawFile(good, "2026-12-01")).toEqual({
      date: "01122569",
      firstPrize: "272375",
      twoDigits: "83",
      threeFront: ["791", "912"],
      threeBack: ["058", "396"],
      nearFirst: ["272374", "272376"],
    });
  });

  it("returns null when there is no FIRST line", () => {
    expect(parseDrawFile(file(["TWO 83"]), "2026-12-01")).toBeNull();
  });

  // The anchoring bug: an upstream typo with one digit too many used to be
  // truncated to a plausible-looking prize and pass every later check.
  it("refuses a FIRST with too many digits instead of truncating it", () => {
    expect(parseDrawFile(file(["FIRST 2723750", "TWO 83"]), "2026-12-01")).toBeNull();
  });

  it("refuses a FIRST with too few digits", () => {
    expect(parseDrawFile(file(["FIRST 27237", "TWO 83"]), "2026-12-01")).toBeNull();
  });

  it("drops a TWO with too many digits instead of truncating it, and says so", () => {
    const d = parseDrawFile(file(["FIRST 272375", "TWO 835"]), "2026-12-01");
    expect(d?.twoDigits).toBeUndefined();
    // Dropping silently would leave a degraded row looking like a clean one.
    expect(d?.malformed).toEqual(["TWO"]);
  });

  it("reports a THREE_FIRST entry of the wrong width rather than dropping it quietly", () => {
    const d = parseDrawFile(
      file(["FIRST 272375", "TWO 83", "THREE_FIRST 7911 912"]),
      "2026-12-01",
    );
    expect(d?.threeFront).toEqual(["912"]);
    expect(d?.malformed).toEqual(["THREE_FIRST"]);
  });

  it("carries no malformed field when every line is clean", () => {
    expect(parseDrawFile(good, "2026-12-01")).not.toHaveProperty("malformed");
  });

  it("keeps a FIRST that ends the file without a trailing newline", () => {
    expect(parseDrawFile("FIRST 272375", "2026-12-01")?.firstPrize).toBe("272375");
  });

  it("keeps a FIRST followed by a carriage return", () => {
    expect(parseDrawFile("FIRST 272375\r\nTWO 83\r\n", "2026-12-01")?.firstPrize).toBe("272375");
  });

  it("keeps trailing spaces on a line from breaking the match", () => {
    expect(parseDrawFile("FIRST 272375   \nTWO 83  \n", "2026-12-01")?.twoDigits).toBe("83");
  });
});
