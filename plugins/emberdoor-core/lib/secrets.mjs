/**
 * Credential shapes shared by the write gate (hooks/guard-write.mjs) and the correction capture
 * (lib/corrections.mjs), so a pattern added for one protects the other. Node standard library
 * only; no I/O.
 */

export const SECRETS = Object.freeze([
  { id: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/, label: 'AWS access key id' },
  // A raw AWS secret has no prefix, so it is only recognisable beside its key name.
  { id: 'aws-secret-key', re: /\baws_secret_access_key\s*[:=]\s*["']?[A-Za-z0-9/+=]{40,}/i, label: 'AWS secret access key' },
  // `github_pat_…` is the fine-grained personal access token, which `gh[pousr]_` never matched.
  { id: 'github-token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/, label: 'GitHub token' },
  { id: 'anthropic-key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/, label: 'Anthropic API key' },
  // The `{32,}` alphanumeric run is the legacy format. Every OpenAI key issued since 2024 is
  // `sk-proj-…`, whose second hyphen the alphanumeric class can never cross — so the gate that
  // names OpenAI missed OpenAI. The prefixes stay explicit: `sk-[A-Za-z0-9_-]{32,}` would also
  // match any long kebab-case identifier beginning with `sk-`, and this gate has no override.
  { id: 'openai-key', re: /\bsk-(?:(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}|[A-Za-z0-9]{32,})\b/, label: 'OpenAI-style API key' },
  { id: 'stripe-key', re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/, label: 'Stripe secret key' },
  { id: 'slack-token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, label: 'Slack token' },
  { id: 'private-key', re: /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/, label: 'private key block' },
  { id: 'jwt', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/, label: 'JWT' },
  { id: 'connection-string', re: /\b(postgres(ql)?|mysql|mongodb(\+srv)?):\/\/[^\s:@/]+:[^\s:@/]+@/, label: 'database URL with inline password' },
]);

// Values published by vendors specifically for documentation. Blocking these would stop
// anyone documenting the secret gate itself — including this project's own quickstart.
export const DOCUMENTED_EXAMPLES = Object.freeze([
  'AKIAIOSFODNN7EXAMPLE',                      // AWS documentation example access key id
  'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',  // AWS documentation example secret key
  'AKIAI44QH8DHBEXAMPLE',                      // AWS documentation example access key id
]);

const isTokenChar = (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 45 || c === 95;
const isWordChar = (c) => isTokenChar(c) && c !== 45;
const runEnd = (text, i) => { let k = i; while (k < text.length && isTokenChar(text.charCodeAt(k))) k += 1; return k; };

/**
 * `[start, end)` of every JWT-shaped token (`eyJ` and three dot-separated runs of 10 or more), by
 * hand: the `jwt` pattern above is quadratic on a long run of `eyJ…-` (M100 re-review N3). Every
 * `eyJ` in one run shares its end, so a failed run is skipped whole. With `wordBounded` the token
 * must start and end at a word boundary, which is exactly what the pattern asks.
 */
export function jwtSpans(text, { wordBounded = false } = {}) {
  const spans = [];
  let from = 0;
  for (let p = text.indexOf('eyJ'); p !== -1; p = text.indexOf('eyJ', from)) {
    if (wordBounded && p > 0 && isWordChar(text.charCodeAt(p - 1))) { from = p + 3; continue; }
    const e1 = runEnd(text, p + 3);
    from = e1;
    if (e1 - p < 13 || text[e1] !== '.') continue;
    const e2 = runEnd(text, e1 + 1);
    if (e2 - e1 - 1 < 10 || text[e2] !== '.') continue;
    let e3 = runEnd(text, e2 + 1);
    // `\b` after the last run: back to a letter, digit or underscore, or to a `-` with one after it.
    if (wordBounded) while (e3 > e2 && !(isWordChar(text.charCodeAt(e3 - 1)) || isWordChar(text.charCodeAt(e3)))) e3 -= 1;
    if (e3 - e2 - 1 < 10) continue;
    spans.push([p, e3]);
    from = e3;
  }
  return spans;
}

/** Every match of one detector of SECRETS, as strings; linear for `jwt` too. */
export function secretMatches(detector, content) {
  const text = String(content);
  if (detector.id === 'jwt') return jwtSpans(text, { wordBounded: true }).map(([a, b]) => text.slice(a, b));
  return [...text.matchAll(new RegExp(detector.re.source, `${detector.re.flags.replace('g', '')}g`))].map((m) => m[0]);
}

export const REDACTED = '[REDACTED]';

// `scheme://userinfo@` for any scheme. The userinfo runs to the last `@` before the host's path,
// query or fragment, so a password containing a literal `@` is covered too, as are
// `redis://:password@host` and token-only forms such as `https://TOKEN@host`.
// The scheme is at most 32 characters, so each start scans a bounded prefix: the old unbounded
// `[A-Za-z0-9+.-]*` let every `.` in `a.a.a…` start a scan to the end of the run (quadratic; M100
// review F2). No leading boundary: a scheme glued to a longer run is still found.
const URL_USERINFO = /([A-Za-z][A-Za-z0-9+.-]{0,31}:\/\/)[^\s/?#]*@(?=[^\s@/?#]*(?:[/?#\s]|$))/g;

/**
 * Replace the userinfo of every URL in `text` with REDACTED, keeping the scheme and host so the
 * sentence still reads (`postgres://[REDACTED]@db:5432/app`). Pure.
 */
export function redactUrlCredentials(text) {
  return String(text ?? '').replace(URL_USERINFO, `$1${REDACTED}@`);
}
