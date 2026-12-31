/**
 * Is a person there to answer? (ROADMAP M136). Pure.
 *
 *   presenceOf(env)   { state: 'attended' | 'declared' | 'unknown', run }
 *
 * `declared`   scripts/unattended-run.mjs started this session and named its run in EMBERDOOR_RUN.
 * `attended`   Claude Code says so: CLAUDE_CODE_SESSION_ATTENDED is "1". Seen in an interactive session of
 *              2.1.358 on 2026-12-31. The variable is not in the vendor's list of environment variables
 *              (code.claude.com/docs/en/env-vars, read the same day), and its value in `claude -p` was not
 *              measured. So only the exact "1" counts, and a name of a run always wins over it.
 * `unknown`    everything else, and it is treated as nobody there. A wrong "nobody" holds an action that a
 *              person can still do; a wrong "somebody" would let one through.
 */
export const RUN_ENV = 'EMBERDOOR_RUN';
/** `<sheet>.<n>`: the sheet's name and which of its runs this is. */
export const RUN_ID = /^([a-z][a-z0-9-]{0,63})\.([1-9]\d{0,8})$/;

export function presenceOf(env = process.env) {
  if (env[RUN_ENV] !== undefined) return { state: 'declared', run: RUN_ID.test(env[RUN_ENV]) ? env[RUN_ENV] : null };
  return { state: env.CLAUDE_CODE_SESSION_ATTENDED === '1' ? 'attended' : 'unknown', run: null };
}
