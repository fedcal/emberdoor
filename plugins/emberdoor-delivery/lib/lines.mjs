/**
 * `emberdoor delivery lines <file> [--environment <id>]`: what one answer of `results`, `one-build`, `observe` or a build says, as lines
 * that a pipeline can put on the commit. Node standard library only. It writes nowhere.
 *
 *   <name> TAB <success|failure|error> TAB <text>
 *
 * The form of a test, `ran 120, failed 0, skipped 0`, is the one that the reader of the platform knows. A job with the code of a change wrote
 * these files, so each word is checked here, and no message of a test is repeated.
 */
import path from 'node:path';

const NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const STATE = { pass: 'success', fail: 'failure', 'could-not-measure': 'error' };
const isCount = (n) => Number.isSafeInteger(n) && n >= 0 && n < 10_000_000;
const isName = (v) => typeof v === 'string' && NAME.test(v);
const isDigest = (v) => typeof v === 'string' && DIGEST.test(v);

const LINES = {
  results({ evidence: e, kind }, place) {
    if (!e || !isName(kind) || !Object.hasOwn(STATE, e.status) || ![e.ran, e.failed, e.skipped].every(isCount)) return null;
    return [[`emberdoor/tests/${place}${kind}`, STATE[e.status], `ran ${e.ran}, failed ${e.failed}, skipped ${e.skipped}`]];
  },
  'one-build'({ verdict, files }) {
    const said = { none: 'pass', found: 'fail', 'could-not-measure': 'could-not-measure' }[verdict];
    return said && isCount(files) ? [['emberdoor/tests/one-build', STATE[said], `ran ${files}, failed ${said === 'fail' ? 1 : 0}, skipped 0`]] : null;
  },
  observe({ components }, place) {
    if (!place || !Array.isArray(components) || !components.length) return null;
    const lines = components.map((c) => {
      const targets = [...new Set(Array.isArray(c?.targets) ? c.targets : [])];
      return isName(c?.id) && targets.length === 1 && isDigest(targets[0]) ? [`emberdoor/runs/${place}${c.id}`, 'success', targets[0]] : null;
    });
    return lines.every(Boolean) ? lines : null;
  },
  build({ components }) {
    const whole = Array.isArray(components) && components.length > 0 && components.every((c) => isName(c?.id) && isDigest(c?.digest));
    return whole ? components.map((c) => [`emberdoor/build/${c.id}`, 'success', c.digest]) : null;
  },
};

const end = (lines, reason = null) => ({ command: 'lines', format: 1, verdict: lines.length ? 'found' : 'could-not-measure', exitCode: lines.length ? 0 : 2, lines, reason });

export function lines(ctx, { key, environment = null }) {
  if (environment !== null && !isName(environment)) return end([], 'that is not the id of an environment');
  const text = ctx.kernel.readInside(ctx.root, path.resolve(ctx.root, key));
  let data = null;
  try { data = text === null ? null : JSON.parse(text); } catch { return end([], 'that file is not JSON'); }
  const read = Object.hasOwn(LINES, data?.command ?? '') ? LINES[data.command] : null;
  const found = read?.(data, environment ? `${environment}/` : '') ?? null;
  return found ? end(found) : end([], 'that file is not an answer that can be put on a commit');
}
export const renderLines = (r) => (r.lines.length ? r.lines.map((l) => l.join('\t')).join('\n') : `${r.reason} (exit ${r.exitCode})`);
