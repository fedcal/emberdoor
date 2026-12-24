/**
 * Preloaded into every check the runner spawns (`node --import <this file> <check>`).
 *
 * Node exits 1 on an uncaught exception or an unhandled rejection, and 1 is also what a check
 * returns for "violations found". Without this file a check that crashed before measuring
 * anything would be reported as `fail` with findings it never produced. The listener turns
 * every uncaught error, including a syntax error or a failed import in the check itself, into
 * exit code 70 plus a marker line on stderr, which `lib/checks.mjs` maps to
 * `could-not-measure` with reason `crash`.
 *
 * Keep both constants in step with CRASH_EXIT_CODE and CRASH_MARKER in lib/checks.mjs; the
 * runner's tests fail when they drift.
 */

const CRASH_EXIT_CODE = 70;
const CRASH_MARKER = 'EMBERDOOR_CHECK_CRASH';

process.on('uncaughtException', (error, origin) => {
  try {
    const detail = error instanceof Error ? (error.stack || error.message) : String(error);
    process.stderr.write(`\n${CRASH_MARKER} (${origin}) ${detail}\n`);
  } finally {
    process.exit(CRASH_EXIT_CODE);
  }
});
