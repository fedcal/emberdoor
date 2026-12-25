/**
 * What one call to the platform came to: `{ state, body, until }`. The state comes from the status that the platform
 * gave and not from how the program ended, which is the same for a refusal and for no answer at all.
 *
 *   read        `body` is what it said
 *   signed-out  the program has no sign-in, or it is no longer good
 *   no-access   refused, or not there: the platform gives the same answer for both on purpose
 *   limit       too many questions; `until` is when it can be asked again, if it said so
 *   offline     no answer came: no network, a proxy, a certificate, or the program itself in trouble
 *   unfinished  the clock stopped it, it did not start, or the platform was in trouble
 *   unreadable  an answer that is not what was expected
 */
const SIGNED_OUT = 4;
const TOO_LONG = 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER';
const FIRST_LINE = /^HTTP\/[\d.]+ (\d{3})\b/;
/** Longer than any wait that the platform gives: more is not a time to show. */
const LONGEST_WAIT_S = 7 * 24 * 60 * 60;

const outcome = (state, more = {}) => ({ state, body: null, until: null, ...more });

function readHeaders(lines) {
  return new Map(lines.map((line) => { const at = line.indexOf(':'); return [line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()]; }));
}

/** The status, the headers and the body of what `--include` printed; null when no answer is there. */
export function split(printed) {
  const status = FIRST_LINE.exec(printed);
  if (!status) return null;
  const end = /\r?\n\r?\n/.exec(printed);
  const head = end ? printed.slice(0, end.index) : printed;
  return { status: Number(status[1]), headers: readHeaders(head.split(/\r?\n/).slice(1)), body: end ? printed.slice(end.index + end[0].length) : '' };
}

/** In seconds from now: the wait that was asked for, or the end of the hour that is used up. */
function untilOf(headers, now) {
  const wait = /^\d{1,9}$/.test(headers.get('retry-after') ?? '') ? Number(headers.get('retry-after')) : null;
  const reset = /^\d{1,12}$/.test(headers.get('x-ratelimit-reset') ?? '') && headers.get('x-ratelimit-remaining') === '0' ? Number(headers.get('x-ratelimit-reset')) - now.getTime() / 1000 : null;
  const seconds = wait ?? reset;
  return seconds === null || Math.abs(seconds) > LONGEST_WAIT_S ? null : new Date(now.getTime() + seconds * 1000).toISOString();
}

export const isLimit = ({ status, headers, body }) => status === 429 || (status === 403 && (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after') || /secondary rate limit/i.test(body)));

function parse(body) {
  try { return outcome('read', { body: JSON.parse(body) }); } catch { return outcome('unreadable'); }
}

/** `ended` is what `run` gives. */
export function answerOf(ended, now) {
  if (ended.code === null) return outcome(ended.reason === TOO_LONG ? 'unreadable' : 'unfinished');
  if (ended.code === SIGNED_OUT) return outcome('signed-out');
  const answer = split(ended.stdout);
  if (!answer) return outcome('offline');
  if (isLimit(answer)) return outcome('limit', { until: untilOf(answer.headers, now) });
  const { status, body } = answer;
  if (status === 200) return parse(body);
  if (status === 401) return outcome('signed-out');
  if (status === 404) return outcome('no-access', { missing: true });
  if (status === 403 || status === 451) return outcome('no-access');
  return outcome(status >= 500 ? 'unfinished' : 'unreadable');
}

/** After one of these every other question would end the same way, so none is asked. */
export const endsAll = ({ state }) => ['signed-out', 'limit', 'offline'].includes(state);
/** The same for one part of the reading, where what ended everything is only "not finished". */
export const partState = ({ state }) => (['read', 'no-access', 'unreadable'].includes(state) ? state : 'unfinished');
