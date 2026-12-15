// Command-line flags for scripts/sync-historical.mjs.
//
// Every argument has to be one this file knows. A flag that is merely close to
// a real one — `--dryrun` for `--dry-run` — used to parse as "that flag is
// absent", which is the opposite of what the person typing it meant: the run
// they intended to write nothing wrote the archive for real.

export const DEFAULT_SINCE = "2016-01-01";

export const USAGE = `Usage: node scripts/sync-historical.mjs [options]

  --dry-run             report what would change, write nothing
  --since=YYYY-MM-DD    ignore upstream draws before this date (default ${DEFAULT_SINCE})
  --verify              re-read every draw already held and report any that no
                        longer match upstream (one request per held draw)
  --apply               with --verify, write the upstream values over the rows
                        that disagree
  --help, -h            print this and exit`;

/** Does this name a day that exists? "2026-02-30" does not. */
function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/**
 * Reads `argv` (process.argv.slice(2)). Returns every complaint it has; when
 * there are none it also returns the options to run with. `options` is absent
 * whenever `errors` is not empty, so a caller cannot act on a half-understood
 * command line.
 */
export function parseSyncArgs(argv) {
  const errors = [];
  const options = {
    dryRun: false,
    verify: false,
    apply: false,
    help: false,
    since: DEFAULT_SINCE,
  };

  for (const arg of argv) {
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--verify") options.verify = true;
    else if (arg === "--apply") options.apply = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg.startsWith("--since=")) {
      const value = arg.slice("--since=".length);
      if (isCalendarDate(value)) options.since = value;
      else errors.push(`--since needs a real date as YYYY-MM-DD, got "${value}"`);
    } else if (arg === "--since") {
      errors.push("--since needs a date: --since=YYYY-MM-DD");
    } else {
      errors.push(`unknown argument "${arg}"`);
    }
  }

  if (options.apply && !options.verify) {
    errors.push("--apply only means something together with --verify");
  }

  return errors.length > 0 ? { errors } : { options, errors };
}
