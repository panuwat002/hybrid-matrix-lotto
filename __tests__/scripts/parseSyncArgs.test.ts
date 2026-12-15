import { describe, it, expect } from "vitest";
import { parseSyncArgs, DEFAULT_SINCE } from "../../scripts/lib/parseSyncArgs.mjs";

describe("parseSyncArgs — accepted input", () => {
  it("defaults to a real run of every draw since the archive's start", () => {
    const { options, errors } = parseSyncArgs([]);
    expect(errors).toEqual([]);
    expect(options).toEqual({
      dryRun: false,
      verify: false,
      apply: false,
      help: false,
      since: DEFAULT_SINCE,
    });
  });

  it("recognises every documented flag together", () => {
    const { options, errors } = parseSyncArgs([
      "--dry-run",
      "--verify",
      "--apply",
      "--since=2020-05-01",
    ]);
    expect(errors).toEqual([]);
    expect(options).toEqual({
      dryRun: true,
      verify: true,
      apply: true,
      help: false,
      since: "2020-05-01",
    });
  });

  it("accepts --help on its own", () => {
    const { options, errors } = parseSyncArgs(["--help"]);
    expect(errors).toEqual([]);
    expect(options?.help).toBe(true);
  });
});

describe("parseSyncArgs — rejected input", () => {
  it("rejects a misspelt flag instead of treating it as absent", () => {
    // --dryrun used to parse as "no flags at all", so a run meant to write
    // nothing wrote the archive for real.
    const { errors } = parseSyncArgs(["--dryrun"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("--dryrun");
  });

  it("rejects a bare word", () => {
    const { errors } = parseSyncArgs(["2020-05-01"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("2020-05-01");
  });

  it("rejects --since with no value", () => {
    const { errors } = parseSyncArgs(["--since"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("--since");
  });

  it("rejects a --since value that is not a date", () => {
    const { errors } = parseSyncArgs(["--since=garbage"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("garbage");
  });

  it("rejects a --since date that does not exist on the calendar", () => {
    const { errors } = parseSyncArgs(["--since=2026-02-30"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("2026-02-30");
  });

  it("rejects --apply without --verify", () => {
    const { errors } = parseSyncArgs(["--apply"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("--verify");
  });

  it("reports every problem at once", () => {
    const { errors } = parseSyncArgs(["--dryrun", "--since=garbage", "--apply"]);
    expect(errors).toHaveLength(3);
  });

  it("returns no options to act on when anything is wrong", () => {
    const { options } = parseSyncArgs(["--dryrun"]);
    expect(options).toBeUndefined();
  });
});
