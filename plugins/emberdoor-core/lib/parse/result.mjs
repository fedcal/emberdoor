/**
 * Shared result convention for every parser in lib/parse.
 *
 *   { ok: true,  value, ...extras }
 *   { ok: false, status: 'could-not-measure', reason, detail?, line? }
 *
 * A parser never throws to its caller. A hook that gets `ok: false` must report
 * `could-not-measure`, never `pass` and never an empty "clean" result.
 */

export const COULD_NOT_MEASURE = 'could-not-measure';

export function ok(value, extras = {}) {
  return { ok: true, value, ...extras };
}

export function cnm(reason, detail, line) {
  const out = { ok: false, status: COULD_NOT_MEASURE, reason };
  if (detail !== undefined) out.detail = detail;
  if (line !== undefined) out.line = line;
  return out;
}

/** Run `fn`; convert any unexpected throw into a could-not-measure value. */
export function guard(fn) {
  try {
    return fn();
  } catch (error) {
    return cnm('internal-error', error instanceof Error ? error.message : String(error));
  }
}

/** A plain object with no prototype, so keys such as `__proto__` are ordinary data. */
export function dict() {
  return Object.create(null);
}
