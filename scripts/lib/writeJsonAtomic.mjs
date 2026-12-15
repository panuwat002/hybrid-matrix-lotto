import { writeFileSync, renameSync, rmSync } from "node:fs";

/**
 * Writes JSON so a failure cannot leave the destination half-written.
 *
 * The archive is the single input to every number this app prints, and it is
 * rewritten by a script. Overwriting it in place means a kill or an I/O fault
 * mid-write leaves unparseable JSON where the archive was, and the app dies on
 * import. Writing a temp file and renaming it over the destination means the
 * destination only ever holds the old file or the whole new one — rename is
 * atomic within a filesystem, on POSIX and on Windows alike.
 *
 * Encoding happens first, before anything on disk is touched, so a value that
 * cannot be serialised throws while the destination is still intact.
 */
export function writeJsonAtomic(path, value) {
  const text = JSON.stringify(value, null, 2) + "\n";
  const tmp = `${path}.tmp`;

  try {
    writeFileSync(tmp, text, "utf8");
    renameSync(tmp, path);
  } catch (e) {
    // A temp file left behind would be mistaken for a partial sync later.
    rmSync(tmp, { force: true });
    throw e;
  }
}
