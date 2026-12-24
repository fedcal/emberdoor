/**
 * The one HTTP client of the plugin, and the one retry policy (docs/adr/0009). Node standard library only.
 *
 *   createClient({ provider, baseUrl, headers, operations, run }) -> { request, log }
 *   request(operationId, path, { method, body }) ->
 *     { status: 'ok', data }  { status: 'not-found' }  { status: 'could-not-measure', reason }
 *
 * - Every call names an operation of data/operations.json. A name that is not there throws, and so
 *   does a call that writes under an operation of tier `read`: both are defects of an adapter.
 * - Reads are retried on a network error, a time-out, 408, 429, 502, 503 and 504. Writes never are:
 *   the next run computes the state again and sees whether the write arrived. Nothing else retries.
 * - The wait is random(0, min(20 s, 1 s x 2^attempt)), or what Retry-After asks when that is longer.
 * - A run has limits of its own (LIMITS). Past them the answer is could-not-measure, never a guess.
 * - Redirects are not followed, and an answer is never quoted: it is hostile text.
 *
 * Which limit stops first: `attempts` for one call, `retries` for a run whose platform is unwell,
 * `failures` for a platform that is down, `calls` and `totalMs` for everything else.
 */
export const LIMITS = Object.freeze({
  attempts: 3,            // for one call
  retries: 3,             // for a run, or a tenth of its calls when that is more
  failures: 3,            // failed calls in a row before a platform is left alone
  calls: 100,             // requests in a run, retries included
  totalMs: 5 * 60_000,    // a run
  bytes: 5 * 1024 * 1024, // one answer
});
const RETRYABLE = new Set([408, 429, 502, 503, 504]);
const BASE_MS = 1000;
const CAP_MS = 20_000;
const READS = new Set(['GET', 'HEAD']);

/** The counters shared by every client of one run. */
export function createRun({ now = Date.now } = {}) {
  return { startedAt: now(), calls: 0, retries: 0 };
}

const sleepFor = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** What Retry-After asks for, in milliseconds; 0 when it is absent or cannot be read. */
function retryAfterMs(value, now) {
  if (!value) return 0;
  if (/^\d{1,9}$/.test(value.trim())) return Number(value) * 1000;
  const at = Date.parse(value);
  return Number.isNaN(at) ? 0 : Math.max(0, at - now);
}

function checkBase(baseUrl) {
  const url = new URL(baseUrl);
  const local = url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error('the base address of a platform must use https');
  if (url.username || url.password) throw new Error('the base address of a platform holds a credential');
  return url;
}

/** The address of `path` on the platform; anything that could lead to another host throws. */
function addressOf(base, path) {
  if (typeof path !== 'string' || !/^\/(?![/\\])[^\\\s]*$/.test(path)) throw new Error('the path of a call must start with one slash');
  const url = new URL(path, base);
  if (url.origin !== base.origin) throw new Error('the path of a call leads to another host');
  return url;
}

/** The body as text, or null when it is larger than the limit. */
async function readBody(response) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > LIMITS.bytes) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function refusal(status, provider) {
  if (status === 401) return `${provider} answered 401: the credential was refused`;
  if (status === 403) return `${provider} answered 403: the credential may not read this, or a rate limit was reached`;
  if (status >= 300 && status < 400) return `${provider} answered with a redirect, which is not followed`;
  return `${provider} answered ${status}`;
}

/** One attempt: { result } when it is final, { reason, retryAfter } when it may be tried again. */
async function attemptOnce({ url, method, headers, body, timeoutMs, provider, now }) {
  const none = (reason) => ({ result: { status: 'could-not-measure', reason } });
  try {
    const response = await fetch(url, {
      method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
    });
    if (RETRYABLE.has(response.status)) {
      await response.body?.cancel();
      return { reason: refusal(response.status, provider), retryAfter: retryAfterMs(response.headers.get('retry-after'), now()) };
    }
    if (!response.ok) {
      await response.body?.cancel();
      return response.status === 404 ? { result: { status: 'not-found' } } : none(refusal(response.status, provider));
    }
    const text = await readBody(response);
    if (text === null) return none(`${provider} sent an answer larger than ${LIMITS.bytes} bytes`);
    if (text === '') return { result: { status: 'ok', data: null } };
    try { return { result: { status: 'ok', data: JSON.parse(text) } }; } catch { return none(`${provider} sent an answer that is not JSON`); }
  } catch (err) {
    return { reason: err?.name === 'TimeoutError' ? `${provider} did not answer in ${timeoutMs} ms` : `${provider} could not be reached`, retryAfter: 0 };
  }
}

export function createClient({
  provider, baseUrl, headers, operations, run, now = Date.now, sleep = sleepFor, random = Math.random,
}) {
  const base = checkBase(baseUrl);
  const shared = run ?? createRun({ now });
  const calls = [];
  let failures = 0;

  /** Why no further request may start, or null. */
  const stop = () => {
    if (failures >= LIMITS.failures) return `${provider} failed ${LIMITS.failures} times in a row and is left alone for this run`;
    if (now() - shared.startedAt >= LIMITS.totalMs) return 'the time limit of the run was reached';
    if (shared.calls >= LIMITS.calls) return `the limit of ${LIMITS.calls} calls in a run was reached`;
    return null;
  };
  const mayRetry = () => shared.retries < Math.max(LIMITS.retries, Math.floor(shared.calls / 10));

  async function attempts(operation, request) {
    let made = 0;
    let reason = null;
    for (;;) {
      const stopped = stop();
      if (stopped) return { made, result: { status: 'could-not-measure', reason: reason ? `${reason}; ${stopped}` : stopped } };
      shared.calls += 1;
      made += 1;
      const answer = await attemptOnce({ ...request, timeoutMs: operation.timeoutMs, provider, now });
      if (answer.result) { failures = 0; return { made, result: answer.result }; }
      reason = answer.reason;
      const last = operation.tier !== 'read' || made >= LIMITS.attempts || !mayRetry();
      const wait = Math.max(answer.retryAfter, random() * Math.min(CAP_MS, BASE_MS * 2 ** (made - 1)));
      const tooLong = now() - shared.startedAt + wait >= LIMITS.totalMs;
      if (last || tooLong) {
        failures += 1;
        const why = !last && answer.retryAfter ? `${reason}; it asked to wait longer than this run may last` : reason;
        return { made, result: { status: 'could-not-measure', reason: why } };
      }
      shared.retries += 1;
      await sleep(wait);
    }
  }

  return {
    async request(operationId, path, { method = 'GET', body } = {}) {
      const operation = operations.get(operationId);
      if (!operation) throw new Error(`"${operationId}" is not in the operation table`);
      if (operation.performedBy && operation.performedBy !== 'engine') throw new Error(`"${operationId}" is not done by Foundry`);
      if (operation.tier === 'read' && !READS.has(method)) throw new Error(`"${operationId}" is a read and cannot use ${method}`);
      const url = addressOf(base, path);
      const { made, result } = await attempts(operation, {
        url, method,
        headers: { 'user-agent': 'foundry-delivery', ...headers, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      calls.push({ operation: operationId, host: base.host, method, path, attempts: made, outcome: result.status });
      return result;
    },
    /** Every call of this client, without headers, bodies or answers. */
    log: () => calls.map((c) => ({ ...c })),
  };
}
