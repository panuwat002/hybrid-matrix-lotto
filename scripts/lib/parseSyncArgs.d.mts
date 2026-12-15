export const DEFAULT_SINCE: string;
export const USAGE: string;

export interface SyncOptions {
  dryRun: boolean;
  verify: boolean;
  apply: boolean;
  help: boolean;
  since: string;
}

/**
 * Reads the command line of scripts/sync-historical.mjs. `options` is present
 * only when `errors` is empty, so an unrecognised or malformed argument can
 * never be mistaken for an absent one.
 */
export function parseSyncArgs(argv: string[]): {
  options?: SyncOptions;
  errors: string[];
};
