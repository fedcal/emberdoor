/**
 * Did a command of a shell line start (ROADMAP M94, rule of 2026-12-24)? A run whose result cannot
 * be read is reported and not refused, but only when it is certain that it ran: `x || npm test`
 * may never have reached the tests. Default deny: null is "not certain".
 *
 *   'yes'     the shell runs it whatever happens before it
 *   'if-ok'   it ran if the line ended with 0: an earlier failure would have been the line's
 *
 * Pure functions. Node standard library only.
 */

/** Builtins that do not fail in practice; `cd` counts only into a directory that exists (`sure`). */
const NEVER_FAILS = new Set(['echo', 'printf', 'true', ':', 'export', 'set', 'date', 'umask', 'sleep', '']);

/**
 * @param {Array} lists  the line as lib/shell-run.mjs reads it: lists of pipelines of segments
 * @param {{l: number, p: number}} at  the pipeline the command is in
 * @param {{segs: Array<{name: string}>, sure: Set<number>, errexit: boolean, guarded: boolean}} state
 *   guarded: an earlier list ends the line when it fails (`|| exit 1`)
 * @returns {'yes'|'if-ok'|null}
 */
export function startOf(lists, { l, p }, { segs, sure, errexit, guarded }) {
  const { pipelines, end } = lists[l];
  if (end === '&' || pipelines[p].before === '||') return null;
  const reached = l > 0 && (errexit || guarded) ? 'if-ok' : 'yes';
  if (p === 0) return reached;
  const certain = pipelines.slice(0, p).every((x) => x.before !== '||' && x.segs.length === 1 && (sure.has(x.segs[0]) || NEVER_FAILS.has(segs[x.segs[0]].name)));
  if (certain) return reached;
  // `a && npm test | tail`: when the list is the line's last and nothing catches a failure, 0 means `a` succeeded.
  return l === lists.length - 1 && !pipelines.slice(p + 1).some((x) => x.before === '||') ? 'if-ok' : null;
}

/**
 * The start of a command inside another one (`bash -c "…"`, `( … )`). `own`: the exit status of the
 * outer command is the line's, so what the inner one needs to end well is known too.
 */
export function startWithin(inner, outer, own) {
  if (inner === null || outer === null) return null;
  if (inner === 'if-ok') return own ? 'if-ok' : null;
  return outer;
}

/** Did it start, given how the call ended? */
export const hasStarted = (start, exitCode) => start === 'yes' || (start === 'if-ok' && exitCode === 0);
