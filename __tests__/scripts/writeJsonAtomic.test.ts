import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { writeJsonAtomic } from "../../scripts/lib/writeJsonAtomic.mjs";

let dir: string;
let target: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "atomic-"));
  target = join(dir, "archive.json");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("writeJsonAtomic", () => {
  it("writes pretty JSON with a trailing newline", () => {
    writeJsonAtomic(target, [{ date: "01122569" }]);
    const text = readFileSync(target, "utf8");
    expect(JSON.parse(text)).toEqual([{ date: "01122569" }]);
    expect(text.endsWith("\n")).toBe(true);
    expect(text).toContain("\n  ");
  });

  it("replaces a file that already exists", () => {
    writeFileSync(target, "old\n", "utf8");
    writeJsonAtomic(target, { replaced: true });
    expect(JSON.parse(readFileSync(target, "utf8"))).toEqual({ replaced: true });
  });

  it("leaves no temp file behind", () => {
    writeJsonAtomic(target, { a: 1 });
    expect(readdirSync(dir)).toEqual(["archive.json"]);
  });

  // The point of the change: a failure must not destroy the archive. Encoding
  // happens before anything on disk is touched, so unserialisable data cannot
  // leave a half-written or truncated file where the archive used to be.
  it("does not touch the existing file when the value cannot be encoded", () => {
    writeFileSync(target, '{"keep":"me"}\n', "utf8");
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => writeJsonAtomic(target, circular)).toThrow();
    expect(JSON.parse(readFileSync(target, "utf8"))).toEqual({ keep: "me" });
  });

  it("leaves no temp file behind when encoding fails", () => {
    writeFileSync(target, '{"keep":"me"}\n', "utf8");
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => writeJsonAtomic(target, circular)).toThrow();
    expect(readdirSync(dir)).toEqual(["archive.json"]);
  });

  it("reports the failure rather than swallowing it", () => {
    expect(() => writeJsonAtomic(join(dir, "no", "such", "dir", "a.json"), { a: 1 })).toThrow();
    expect(existsSync(join(dir, "no"))).toBe(false);
  });
});

describe("writeJsonAtomic cleans up after a failed rename", () => {
  // Only the new implementation creates a temp file at all, so this pins the
  // cleanup path: a stray .tmp beside the archive would read as a partial sync.
  it("removes the temp file and leaves the destination alone", () => {
    const dest = join(dir, "blocked");
    mkdirSync(dest); // a directory cannot be replaced by a rename
    expect(() => writeJsonAtomic(dest, { a: 1 })).toThrow();
    expect(existsSync(`${dest}.tmp`)).toBe(false);
    expect(readdirSync(dir)).toEqual(["blocked"]);
  });
});
