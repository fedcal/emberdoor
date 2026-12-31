/**
 * The one HTTP client of the plugin, and the one retry policy (docs/adr/0009). Node standard library only.
 *
 *   createClient({ provider, baseUrl, headers, operations, run }) -> { request, log }
 *   request(operationId, path, { method, body }) ->
 *     { status: 'ok', data }  { status: 'not-found' }  { status: 'could-not-measure', reason }
 *   download(operationId, path) -> the same, with the bytes as `data`
 *
 * A `reason` is a message of lib/messages.mjs: { code, values, text }.
 *
 * - Every call names an operation of data/operations.json. A name that is not there throws, and so
 *   does a call that writes under an operation of tier `read`: both are defects of an adapter.
 * - Reads are retried on a network error, a time-out, 408, 429, 502, 503 and 504. Writes never are:
 *   the next run computes the state again and sees whether the write arrived. Nothing else retries.
 * - The wait is random(0, min(20 s, 1 s x 2^attempt)), or what Retry-After asks when that is longer.
 * - A run has limits of its own (LIMITS). Past them the answer is could-not-measure, never a guess.
 * - `readOnly` makes a client that can only read: anything but GET and HEAD throws, whatever the table says.
 * - `send` replaces the network call, for a program that holds the credential itself; it gets what `fetch`
 *   gets and gives a Response. An error with `reason`, a message like the others, is final.
 * - A platform that says its rate limit is used up is not asked again in this run.
 * - Redirects are not followed, and an answer is never quoted: it is hostile text. `download` is the one exception: it takes one
 *   redirect, to where a platform keeps an archive, and asks there without any credential. The caller holds the bytes against a digest.
 *
 * Which limit stops first: `attempts` for one call, `retries` for a run whose platform is unwell,
 * `failures` for a platform that is down, `calls` and `totalMs` for everything else.
 */
import { say } from './messages.mjs';
import { utcSeconds } from './text.mjs';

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
  return Buffer.concat(chunks);
}

/** Where an archive is kept, or null: an address without a credential in it, over https unless the platform itself is on this machine. */
function placeOf(response, base) {
  let to;
  try { to = new URL(response.headers.get('location') ?? ''); } catch { return null; }
  const isLocal = base.protocol === 'http:' && to.protocol === 'http:' && to.hostname === base.hostname;
  return (to.protocol === 'https:' || isLocal) && !to.username && !to.password ? to : null;
}

function refusal(status, provider) {
  const code = status === 401 ? 'credential-refused' : status === 403 ? 'read-forbidden' : status >= 300 && status < 400 ? 'redirect-not-followed' : 'platform-error';
  return say(code, code === 'platform-error' ? { platform: provider, status } : { platform: provider });
}

/** When the limit is used up: the message, or null. */
function limitReached(response, provider) {
  if (![403, 429].includes(response.status) || response.headers.get('x-ratelimit-remaining') !== '0') return null;
  const reset = Number(response.headers.get('x-ratelimit-reset'));
  const until = Number.isSafeInteger(reset) && reset > 0 && reset < 1e11 ? utcSeconds(reset * 1000) : null;
  return say('rate-limit', { platform: provider, until });
}

/** One attempt: { result } when it is final, { reason, retryAfter } when it may be tried again. */
async function attemptOnce({ url, method, headers, body, timeoutMs, provider, now, send, want = 'json' }) {
  const none = (reason) => ({ result: { status: 'could-not-measure', reason } });
  try {
    const response = await send(url, { method, headers, body, redirect: 'manual', timeoutMs, signal: AbortSignal.timeout(timeoutMs) });
    const limited = limitReached(response, provider);
    if (limited) {
      await response.body?.cancel();
      return { ...none(limited), limited };
    }
    if (RETRYABLE.has(response.status)) {
      await response.body?.cancel();
      return { reason: refusal(response.status, provider), retryAfter: retryAfterMs(response.headers.get('retry-after'), now()) };
    }
    if (want === 'place') {
      await response.body?.cancel();
      const place = [302, 307].includes(response.status) ? placeOf(response, url) : null;
      if (place) return { result: { status: 'ok', data: place } };
      return response.status === 404 ? { result: { status: 'not-found' } } : none(refusal(response.status, provider));
    }
    if (!response.ok) {
      await response.body?.cancel();
      return response.status === 404 ? { result: { status: 'not-found' } } : none(refusal(response.status, provider));
    }
    const bytes = await readBody(response);
    if (bytes === null) return none(say('answer-too-large', { platform: provider, bytes: LIMITS.bytes }));
    if (want === 'bytes') return { result: { status: 'ok', data: bytes } };
    const text = bytes.toString('utf8');
    if (text === '') return { result: { status: 'ok', data: null } };
    try { return { result: { status: 'ok', data: JSON.parse(text) } }; } catch { return none(say('answer-not-json', { platform: provider })); }
  } catch (err) {
    if (typeof err?.reason?.code === 'string') return none(err.reason);
    const late = err?.name === 'TimeoutError';
    return { reason: late ? say('no-answer-in-time', { platform: provider, ms: timeoutMs }) : say('platform-unreachable', { platform: provider }), retryAfter: 0 };
  }
}

export function createClient({
  provider, baseUrl, headers, operations, run, now = Date.now, sleep = sleepFor, random = Math.random,
  readOnly = false, send = (url, init) => fetch(url, init),
}) {
  const base = checkBase(baseUrl);
  const shared = run ?? createRun({ now });
  const calls = [];
  let failures = 0;
  let limited = null;

  /** Why no further request may start, or null. */
  const stop = () => {
    if (limited) return limited;
    if (failures >= LIMITS.failures) return say('platform-left-alone', { platform: provider, times: LIMITS.failures });
    if (now() - shared.startedAt >= LIMITS.totalMs) return say('run-time-limit');
    if (shared.calls >= LIMITS.calls) return say('run-call-limit', { calls: LIMITS.calls });
    return null;
  };
  const mayRetry = () => shared.retries < Math.max(LIMITS.retries, Math.floor(shared.calls / 10));

  async function attempts(operation, request) {
    let made = 0;
    let reason = null;
    for (;;) {
      const stopped = stop();
      if (stopped) return { made, result: { status: 'could-not-measure', reason: reason ?? stopped } };
      shared.calls += 1;
      made += 1;
      const answer = await attemptOnce({ ...request, timeoutMs: operation.timeoutMs, provider, now, send });
      limited = answer.limited ?? null;
      if (answer.result) { failures = 0; return { made, result: answer.result }; }
      reason = answer.reason;
      const last = operation.tier !== 'read' || made >= LIMITS.attempts || !mayRetry();
      const wait = Math.max(answer.retryAfter, random() * Math.min(CAP_MS, BASE_MS * 2 ** (made - 1)));
      const tooLong = now() - shared.startedAt + wait >= LIMITS.totalMs;
      if (last || tooLong) {
        failures += 1;
        const why = !last && answer.retryAfter ? say('wait-too-long', { platform: provider }) : reason;
        return { made, result: { status: 'could-not-measure', reason: why } };
      }
      shared.retries += 1;
      await sleep(wait);
    }
  }

  const operationOf = (id) => {
    const operation = operations.get(id);
    if (!operation) throw new Error(`"${id}" is not in the operation table`);
    if (operation.performedBy && operation.performedBy !== 'engine') throw new Error(`"${id}" is not done by Emberdoor`);
    return operation;
  };
  const agent = { 'user-agent': 'emberdoor-delivery' };

  return {
    async download(operationId, path) {
      const operation = operationOf(operationId);
      if (operation.tier !== 'read') throw new Error(`"${operationId}" is not a read`);
      const first = await attempts(operation, { url: addressOf(base, path), method: 'GET', headers: { ...agent, ...headers }, want: 'place' });
      // The place may hold a right to read in its address, so it is neither kept nor said.
      const second = first.result.status === 'ok' ? await attempts(operation, { url: first.result.data, method: 'GET', headers: agent, want: 'bytes' }) : { made: 0, result: first.result };
      calls.push({ operation: operationId, host: base.host, method: 'GET', path, attempts: first.made + second.made, outcome: second.result.status });
      return second.result;
    },
    async request(operationId, path, { method = 'GET', body } = {}) {
      const operation = operationOf(operationId);
      if (operation.tier === 'read' && !READS.has(method)) throw new Error(`"${operationId}" is a read and cannot use ${method}`);
      if (readOnly && (!READS.has(method) || body !== undefined)) throw new Error(`this client only reads and cannot use ${method}`);
      const url = addressOf(base, path);
      const { made, result } = await attempts(operation, {
        url, method,
        headers: { ...agent, ...headers, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      calls.push({ operation: operationId, host: base.host, method, path, attempts: made, outcome: result.status });
      return result;
    },
    /** Every call of this client, without headers, bodies or answers. */
    log: () => calls.map((c) => ({ ...c })),
  };
}
