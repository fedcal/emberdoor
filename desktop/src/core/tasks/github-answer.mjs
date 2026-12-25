/**
 * What one call to GitHub came to, for who writes there. For a reading a missing answer is only that. For a write it is the
 * question that everything turns on, so src/core/remote-answer.mjs, which calls it "offline", is not enough:
 *
 *   never     it is proven that nothing left: no program was started, or nobody is signed in to it
 *   refused   the platform said no, with a status that means that nothing was changed
 *   yes       the platform said yes. What it did is known only after it was read back
 *   unknown   everything else: no answer, a program that was ended, half an answer, a platform in trouble
 */
import { isLimit, split } from '../remote-answer.mjs';

const SIGNED_OUT = 4;
/** 408: the platform waited for the rest of the request. Whether it had enough of it is not said. */
const NOT_SURE = [408];

const parse = (body) => { try { return JSON.parse(body); } catch { return undefined; } };
const failed = (reason, detail) => ({ ok: false, reason, ...(detail ? { detail } : {}) });

function reasonOfStatus(answer) {
  if (isLimit(answer)) return failed('too-many-requests');
  const { status } = answer;
  if (status === 401) return failed('not-signed-in');
  if (status === 403 || status === 451) return failed('no-right');
  if (status === 404 || status === 410) return { ...failed('not-found-or-no-right'), missing: true };
  if (status === 409 || status === 422) return failed('not-allowed', 'platform-refused');
  return failed('unexpected-answer');
}
const REASON_OF_TYPE = { NOT_FOUND: 'not-found-or-no-right', FORBIDDEN: 'no-right', INSUFFICIENT_SCOPES: 'no-right', RATE_LIMITED: 'too-many-requests', UNPROCESSABLE: 'not-allowed' };
/** GraphQL answers 200 to a refusal too. Only types that are known to mean "nothing was done" are one. */
function refusalIn(body) {
  if (!Array.isArray(body?.errors) || body.errors.length === 0) return null;
  const types = body.errors.map((error) => error?.type);
  if (!types.every((type) => Object.hasOwn(REASON_OF_TYPE, String(type)))) return failed('unexpected-answer');
  return { ...failed(REASON_OF_TYPE[types[0]], types.includes('INSUFFICIENT_SCOPES') ? 'project-scope' : undefined), isSure: true };
}

/** The time of the platform in the headers, or NaN. */
const dateOf = (answer) => Date.parse(answer?.headers.get('date') ?? '');
const notAsked = ({ program, code }) => (program === null ? failed('program-missing') : code === SIGNED_OUT ? failed('not-signed-in') : null);

/** `{ ok, status, body, date }`, or `{ ok: false, reason, detail, missing, date }`. `ended` is what runProgram gives. */
export function readingOf(ended) {
  const answer = ended.code === null ? null : split(ended.stdout);
  if (!answer) return { ...(notAsked(ended) ?? failed(ended.reason === 'too-much' ? 'too-large' : 'no-network')), date: NaN };
  const date = dateOf(answer);
  if (answer.status === 204) return { ok: true, status: 204, body: null, date };
  if (answer.status !== 200) return { ...reasonOfStatus(answer), date };
  const body = parse(answer.body);
  return body === undefined ? { ...failed('unexpected-answer'), date } : { ...(refusalIn(body) ?? { ok: true, status: 200, body }), date };
}

/** `{ arrived, reason?, detail?, body? }` */
export function writingOf(ended) {
  const answer = ended.code === null ? null : split(ended.stdout);
  if (!answer) {
    const never = notAsked(ended);
    return never ? { arrived: 'never', reason: never.reason } : { arrived: 'unknown', reason: 'no-network', detail: 'no-answer' };
  }
  const { status } = answer;
  if (status >= 400 && status < 500 && !NOT_SURE.includes(status)) {
    const { reason, detail } = reasonOfStatus(answer);
    return { arrived: 'refused', reason, ...(detail ? { detail } : {}) };
  }
  const body = parse(answer.body);
  if (status < 200 || status >= 300 || body === undefined) return { arrived: 'unknown', reason: 'unexpected-answer' };
  const refusal = refusalIn(body);
  if (!refusal) return { arrived: 'yes', body };
  return { arrived: refusal.isSure ? 'refused' : 'unknown', reason: refusal.reason, ...(refusal.detail ? { detail: refusal.detail } : {}) };
}
