/**
 * Is a person there to answer? (ROADMAP M136). Pure.
 *
 *   presenceOf(env)   { state: 'attended' | 'declared' | 'unknown', run }
 *   inCi(env)         does this look like a CI job?
 *
 * `declared`   scripts/unattended-run.mjs started this session and named its run in EMBERDOOR_RUN: the gates refuse
 *              what is outward, paid, irreversible or regulated, unless a person allowed it for this run.
 * `attended`   CLAUDE_CODE_SESSION_ATTENDED is exactly "1": the gates say nothing more than they always did.
 * `unknown`    everything else: nothing is added, unless the project set `askWhenNobodyPresent`. Then the gates ASK,
 *              and never refuse for this reason. With nobody there the vendor documents that a question is denied
 *              in `claude -p`. Off by default until that was measured (maintainer, 2026-12-31).
 *
 * MEASURED on 2026-12-31, Claude Code 2.1.358, a terminal session on macOS: its hooks receive the variable with the
 * value 1. NOT MEASURED: `claude -p`, the desktop app, an editor, other versions. The variable is in no page of the
 * vendor read that day. A hook inherits the environment, so a session started from a shell that carries the variable
 * can show a person who is not there. The launcher takes it out, and the name of a run always wins over it.
 */
export const RUN_ENV = 'EMBERDOOR_RUN';
/** `<sheet>.<n>`: the sheet's name and which of its runs this is. */
export const RUN_ID = /^([a-z][a-z0-9-]{0,63})\.([1-9]\d{0,8})$/;

export function presenceOf(env = process.env) {
  if (env[RUN_ENV] !== undefined) return { state: 'declared', run: RUN_ID.test(env[RUN_ENV]) ? env[RUN_ENV] : null };
  return { state: env.CLAUDE_CODE_SESSION_ATTENDED === '1' ? 'attended' : 'unknown', run: null };
}

export const inCi = (env = process.env) => !['', '0', 'false', undefined].includes(env.CI?.toLowerCase());
