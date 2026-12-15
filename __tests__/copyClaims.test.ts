import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { AVAILABLE_MODELS } from "@/lib/engine/models";
import { PAIR_WINDOW_DRAWS } from "@/lib/engine/models/pairFrequency";

/**
 * Claims the site must not make, because its own backtest does not support
 * them. Matched as phrases, not words: the about page legitimately says
 * "ไม่ทำนายผลรางวัลในอนาคต", and a bare word list would flag that.
 */
const BANNED = [
  "เพิ่มโอกาส",
  "แม่นยำสูง",
  "การันตี",
  "ถูกแน่",
  "พลังแห่งค่าคงที่",
];

const ROOTS = ["app", "components", "lib"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("site copy makes no claim the backtest cannot support", () => {
  const files = ROOTS.flatMap(sourceFiles);

  it("scans every source file under app, components and lib", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  for (const phrase of BANNED) {
    it(`never says "${phrase}"`, () => {
      const offenders = files.filter((f) =>
        readFileSync(f, "utf8").includes(phrase),
      );
      expect(offenders).toEqual([]);
    });
  }
});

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

/**
 * Counts that drift. The archive grows by two draws a month via `pnpm sync`,
 * so any archive-scale number written into copy is wrong within a fortnight —
 * and these are the app's own evidence statements. Model constants (the 24-draw
 * pair window) do not drift, hence the threshold rather than a blanket ban.
 */
describe("copy states no archive-scale count it cannot keep current", () => {
  const files = ROOTS.flatMap(sourceFiles);

  it("hard-codes no draw count above 100", () => {
    const offenders: string[] = [];
    for (const f of files) {
      for (const m of readFileSync(f, "utf8").matchAll(/(\d[\d,]*)\s*งวด/g)) {
        if (Number(m[1].replace(/,/g, "")) > 100) offenders.push(`${f}: ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

/**
 * Determinism holds for a fixed archive, not across time: syncing the archive
 * changed the golden snapshot for an unchanged targetDate. The copy has to say
 * which, because a punter comparing today's number against the one they bought
 * is entitled to know why they differ.
 */
describe("the determinism claim names the archive it depends on", () => {
  it("does not claim the result is the same at every time", () => {
    const about = readFileSync("app/about/page.tsx", "utf8");
    expect(about).not.toContain("ทุกเครื่อง ทุกเวลา");
  });

  it("states the archive clause where it claims determinism", () => {
    for (const f of ["app/about/page.tsx", "README.md"]) {
      expect(readFileSync(f, "utf8")).toContain("คลังข้อมูลเดียวกัน");
    }
  });
});
