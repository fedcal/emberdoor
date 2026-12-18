/**
 * Redaction and output audit for `foundry transcript` (REQ-SP-026, REQ-ECCS-024; M100 review F1,
 * F2, F11).
 *
 * The promise is that `slice`, `diagnose` (text, `--json`, `--out`) and `stats` never print a
 * credential. A transcript is untrusted data and may hold anything the session ever touched. Rules:
 *  1. Redact DECODED string leaves, never serialised text. A parsed record is walked (keys and
 *     values); a string that is itself JSON is parsed and walked too, so `{"body":"{\"password\":…}"}`
 *     is seen as the password it holds. Only then is anything serialised.
 *  2. Before matching, ANSI escapes and invisible characters (zero-width, bidi controls, tag
 *     characters) are removed, so `pass<ESC>[0mword=` and a key split by U+200B are seen whole.
 *  3. A credential-named key (`password`, `api_key`, …) redacts every leaf under it, and a
 *     `{"name":"API_KEY","value":…}` pair redacts its value.
 *  4. Redact the full text first, then cut, and never cut inside the redaction marker.
 *  5. Every printed or written string goes through `auditOutput`, a separate second pass that reads
 *     both the text and its escape-decoded view. A hit fails closed: nothing is emitted.
 *  6. Every pattern runs in linear time. Patterns find a keyword or a fixed anchor first and then
 *     extend over bounded classes; value spans are read by hand, not by backtracking. A test times
 *     each one on 64 KiB of adversarial input (test/diagnose-redaction.test.mjs).
 *
 * The credential shapes of lib/secrets.mjs (shared with the write gate) are reused, with the
 * leading `\b` widened so a key right after an escape letter (`\nAKIA…`) is still found. The jwt
 * shape is matched by hand here, because its regular expression is quadratic on hostile input.
 * Node standard library only; no I/O.
 */
import { SECRETS, REDACTED, redactUrlCredentials } from './secrets.mjs';

export { REDACTED };

const MAX_DEPTH = 64;
const MAX_NESTED_JSON = 1024 * 1024;

/* ------------------------------------------------------------ normalisation */

// CSI and OSC sequences, and the two-byte escapes. Removed, not replaced by a space, so a name
// split by an escape is read whole.
const ANSI = /\u001b(?:\[[0-?]{0,32}[ -/]{0,8}[@-~]|\][^\u0007\u001b]{0,2048}(?:\u0007|\u001b\\)?|[@-Z\\-_])|\u009b[0-?]{0,32}[ -/]{0,8}[@-~]/g;
// Zero-width, joiners, bidi embeddings, overrides and isolates, invisible separators, variation
// selectors, the BOM, and the tag block (U+E0000 to U+E0FFF).
const INVISIBLE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\u{E0000}-\u{E0FFF}]/gu;

/** ANSI escapes and invisible characters removed. Other control characters are kept for `flatten`. */
export function normalise(text) {
  return String(text ?? '').replace(ANSI, '').replace(INVISIBLE, '');
}

/** Control characters become one space; the text stays one line. */
export function flatten(text) {
  return String(text)
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/* ------------------------------------------------------- credential names */

// A name says "credential" when it contains one of these. Case-insensitive, anywhere in the name.
const KW = 'pass(?:word|wd|phrase)|pwd|secret|token|api[_-]?key|apikey|auth|credential|private[_-]?key';
const KW_RE = new RegExp(KW, 'i');
const NAME_CHAR = /[A-Za-z0-9_.-]/;
// Words that contain a keyword and name no credential: a token COUNT, an author, the working directory.
// Narrow on purpose: `authorization` and a bare `*_TOKENS` name stay credentials.
const BENIGN_WORDS = /author(?:s|ed|ship|ity|ities)?(?![a-z])|(?:max|input|output|total|prompt|completion|cache|cached|read|creation|reasoning|thinking|num)[_-]?tokens(?![a-z])|tokeni[sz]\w*/gi;

/** True when `name` says credential (after the benign words are taken out). */
export function isCredentialName(name) {
  const s = String(name);
  if (s === 'PWD' || s === 'OLDPWD') return false;
  return KW_RE.test(s.replace(BENIGN_WORDS, ''));
}

/** Start of the name that ends at `i` (at most 64 name characters back). */
function nameStart(text, i) {
  let k = i;
  while (k > 0 && i - k < 64 && NAME_CHAR.test(text[k - 1])) k -= 1;
  return k;
}

/* ------------------------------------------------------------- value spans */

const isSpace = (c) => c === ' ' || c === '\t' || c === '\r' || c === '\n';
const QUOTES = new Set(['"', "'", '`']);

/**
 * The value that starts at `i`: `{ start, end }` of the characters to replace, or null when there
 * is nothing to redact (an empty value, or one already redacted). A quoted value runs to its
 * closing quote on the same line; an unquoted one to the next space or quote, so `ab;rest` and
 * `abcdef,rest` are taken whole. One forward scan; never backtracks.
 */
function valueSpan(text, i) {
  let p = i;
  const n = text.length;
  if (p < n && (text[p] === '[' || text[p] === '{' || text[p] === '(') && !text.startsWith(REDACTED, p)) {
    p += 1;
    while (p < n && p - i < 9 && isSpace(text[p])) p += 1;
  }
  let q = p;
  while (q < n && q - p < 4 && text[q] === '\\') q += 1;
  if (q < n && QUOTES.has(text[q])) {
    const quote = text[q];
    const start = q + 1;
    let end = start;
    while (end < n && text[end] !== quote && text[end] !== '\n') end += 1;
    if (end === start || text.startsWith(REDACTED, start)) return null;
    return { start, end };
  }
  if (text.startsWith(REDACTED, p)) return null;
  let end = p;
  while (end < n && !isSpace(text[end]) && !QUOTES.has(text[end])) end += 1;
  return end === p ? null : { start: p, end };
}

/**
 * Run a head pattern over `text`; for each head, `span(match)` names the characters to replace
 * (or null). The scan resumes after the replaced value, so every character is read a bounded
 * number of times.
 */
function replaceSpans(text, head, span) {
  const re = new RegExp(head.source, head.flags.includes('g') ? head.flags : `${head.flags}g`);
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    const headEnd = m.index + m[0].length;
    const v = span(m, text, headEnd);
    if (v && v.start >= last) {
      out += text.slice(last, v.start) + REDACTED;
      last = v.end;
      re.lastIndex = Math.max(v.end, headEnd);
    } else {
      re.lastIndex = Math.max(headEnd, m.index + 1);
    }
  }
  return last === 0 ? text : out + text.slice(last);
}

/* ------------------------------------------------------------ the patterns */

// Glue between a name and its value: optional closing quote (escaped or not), `:` or `=` (or their
// URL encodings), optional opening quote. Whitespace may be long; it is the end of the head, so a
// long run cannot make the pattern backtrack.
const GLUE = String.raw`(?:\\{0,4}["'])?[ \t]*(?:%22)?(?:[:=]|%3[AaDd])(?:%22)?\s*`;

// `name = value`, `"name": "value"`, `name: value`, `name%3Dvalue`, where the name says credential.
const ASSIGNMENT = new RegExp(`(?:${KW})[A-Za-z0-9_.-]{0,64}${GLUE}`, 'gi');
// `Authorization: <scheme> <value>` (any scheme, or none). The scheme and the value are replaced.
const AUTH_HEADER = new RegExp(`(?:proxy-)?authori[sz]ation[A-Za-z0-9_.-]{0,32}${GLUE}`, 'gi');
// `--password value`, `-token value`, `--pass value` (the `=` form is an assignment).
const FLAG = new RegExp(String.raw`(?<![A-Za-z0-9_-])--?[A-Za-z0-9-]{0,32}?(?:${KW}|pass)[A-Za-z0-9_-]{0,32}[ \t]{1,8}(?!-)`, 'gi');
// `-u user:pass`, `--user user:pass`, `--proxy-user user:pass`.
const USERPASS = /(?<![A-Za-z0-9_-])(?:-u|-U|--user|--proxy-user)(?:[ \t]{1,8}|=)(?:\\{0,4}["'])?[^\s"':@/]{1,128}:/g;
// A bare scheme and a token-like value: `Bearer <value>`. Case-sensitive; a value without a digit
// shorter than 24 characters is prose ("Basic authentication").
const BARE_SCHEME = /(?<![A-Za-z0-9_-])(?:Bearer|Basic|Token|Digest|ApiKey|Api-Key|NTLM|Negotiate)[ \t]{1,8}/g;
const SCHEME_VALUE = /[A-Za-z0-9._~+/=-]{8,}/y;
// Database and SSH clients whose short flag carries a password: `mysql -pVALUE`, `sshpass -p VALUE`,
// `redis-cli -a VALUE`. Applied to the rest of the command segment, at most 2048 characters.
const CLIENT = /(?<![A-Za-z0-9_-])(mysql|mysqldump|mysqladmin|mysqlimport|mariadb|mariadb-dump|mongo|mongosh|mongodump|mongorestore|mongoimport|mongoexport|sshpass|redis-cli)(?![A-Za-z0-9_-])([^;&|\n]{0,2048})/gi;
const CLIENT_FLAG = { 'redis-cli': /(?<=[ \t])-a(?:[ \t]{1,8}(?!-)|(?=[^\s"'`-]))/g, other: /(?<=[ \t])-p(?:[ \t]{1,8}(?!-)|(?=[^\s"'`-]))/g };
// `{"name":"API_KEY","value":"…"}` in text that did not parse as JSON.
const NAME_VALUE = /(["']?)(?:name|key)\1[ \t]{0,8}[:=][ \t]{0,8}\\{0,4}["']([A-Za-z0-9_.-]{1,96})\\{0,4}["'][ \t]{0,8},[ \t]{0,8}\\{0,4}["']?(?:value|val)\\{0,4}["']?[ \t]{0,8}[:=][ \t]{0,8}/gi;
// A private key from its header to its footer, or to the end of the text when the footer is missing.
const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----|$)/g;

// The shared detectors, each global, with a leading `\b` widened to also accept a position right
// after an escape letter (`\n`, `\t`, …), which escaped text puts before a key.
const LEAD = String.raw`(?:(?<![A-Za-z0-9_])|(?<=\\[nrtfbv0]))`;
const widen = (re) => new RegExp(re.source.startsWith(String.raw`\b`) ? LEAD + re.source.slice(2) : re.source, `${re.flags.replace('g', '')}g`);
export const LINEAR_SECRETS = Object.freeze([
  ...SECRETS.filter((s) => s.id !== 'jwt').map((s) => ({ id: s.id, re: widen(s.re) })),
  // The audit's wider vendor shapes, redacted too so the audit never refuses what it could have cut.
  { id: 'github-token-short', re: /(?<![A-Za-z0-9_])(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/g },
  { id: 'sk-prefixed-key', re: /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{20,}/g },
]);

const JWT_CHAR = (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 45 || c === 95;
const runEnd = (text, i) => { let k = i; while (k < text.length && JWT_CHAR(text.charCodeAt(k))) k += 1; return k; };

/**
 * Spans of JWT-shaped tokens (`eyJ` + three dot-separated runs of 10 or more), found by hand: every
 * `eyJ` in one run of token characters shares the same outcome, so a failed run is skipped whole.
 */
export function jwtSpans(text) {
  const spans = [];
  const anchor = /eyJ/g;
  let skip = 0;
  let m;
  while ((m = anchor.exec(text)) !== null) {
    const p = m.index;
    if (p < skip) { anchor.lastIndex = skip; continue; }
    const e1 = runEnd(text, p + 3);
    skip = e1;
    if (e1 - p < 13 || text[e1] !== '.') continue;
    const e2 = runEnd(text, e1 + 1);
    if (e2 - e1 - 1 < 10 || text[e2] !== '.') continue;
    const e3 = runEnd(text, e2 + 1);
    if (e3 - e2 - 1 < 10) continue;
    spans.push([p, e3]);
    skip = e3;
    anchor.lastIndex = e3;
  }
  return spans;
}

function redactJwt(text) {
  const spans = jwtSpans(text);
  if (!spans.length) return text;
  let out = '';
  let last = 0;
  for (const [a, b] of spans) { out += text.slice(last, a) + REDACTED; last = b; }
  return out + text.slice(last);
}

const assignmentSpan = (m, text, headEnd) => {
  const start = nameStart(text, m.index);
  const name = /^[A-Za-z0-9_.-]*/.exec(text.slice(start, headEnd))[0];
  return isCredentialName(name) ? valueSpan(text, headEnd) : null;
};

/** The header's value: the scheme and the token after it, or the whole quoted value. */
const authSpan = (m, text, headEnd) => {
  const v = valueSpan(text, headEnd);
  if (!v) return null;
  if (QUOTES.has(text[v.start - 1])) return v;
  let k = v.end;
  let gap = k;
  while (gap < text.length && (text[gap] === ' ' || text[gap] === '\t') && gap - k < 8) gap += 1;
  if (gap > k && /^[A-Za-z][A-Za-z0-9._-]{0,31}$/.test(text.slice(v.start, v.end))) {
    const tail = valueSpan(text, gap);
    if (tail) k = tail.end;
  }
  return { start: v.start, end: k };
};

const flagSpan = (m, text, headEnd) => {
  const name = m[0].trim().replace(/^-+/, '');
  return isCredentialName(name) || /pass/i.test(name.replace(BENIGN_WORDS, '')) ? valueSpan(text, headEnd) : null;
};

const plainSpan = (m, text, headEnd) => valueSpan(text, headEnd);

const schemeSpan = (m, text, headEnd) => {
  SCHEME_VALUE.lastIndex = headEnd;
  const v = SCHEME_VALUE.exec(text);
  if (!v || (!/[0-9]/.test(v[0]) && v[0].length < 24)) return null;
  return { start: headEnd, end: headEnd + v[0].length };
};

const nameValueSpan = (m, text, headEnd) => (isCredentialName(m[2]) ? valueSpan(text, headEnd) : null);

function redactClients(text) {
  return text.replace(CLIENT, (whole, client, rest) => {
    const flag = CLIENT_FLAG[client.toLowerCase()] ?? CLIENT_FLAG.other;
    return client + replaceSpans(rest, flag, plainSpan);
  });
}

/**
 * Replace every credential shape in one string. Pure, linear in the length of the text; run it on
 * a decoded leaf, in full, before any cut. Idempotent.
 */
export function redactText(text) {
  let out = normalise(text).replace(PRIVATE_KEY_BLOCK, REDACTED);
  for (const { re } of LINEAR_SECRETS) out = out.replace(re, REDACTED);
  out = redactJwt(out);
  out = redactUrlCredentials(out);
  out = replaceSpans(out, AUTH_HEADER, authSpan);
  out = replaceSpans(out, NAME_VALUE, nameValueSpan);
  out = replaceSpans(out, ASSIGNMENT, assignmentSpan);
  out = replaceSpans(out, FLAG, flagSpan);
  out = replaceSpans(out, USERPASS, plainSpan);
  out = replaceSpans(out, BARE_SCHEME, schemeSpan);
  return redactClients(out);
}

/* ---------------------------------------------------------- structured data */

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const WITHHELD_DEEP = '[WITHHELD: nested too deep]';

/** A string that is itself a JSON object or array, parsed; otherwise undefined. */
function nestedJson(s) {
  const t = s.trim();
  if (t.length < 2 || t.length > MAX_NESTED_JSON || !((t[0] === '{' && t.endsWith('}')) || (t[0] === '[' && t.endsWith(']')))) return undefined;
  try {
    const v = JSON.parse(t);
    return v !== null && typeof v === 'object' ? v : undefined;
  } catch { return undefined; }
}

/** The siblings that hold a value named by a `name`/`key` field: `{"name":"API_KEY","value":"…"}`. */
function namedValueKeys(obj) {
  const named = ['name', 'Name', 'key', 'Key', 'id', 'variable'].some((k) => typeof obj[k] === 'string' && isCredentialName(obj[k]));
  return named ? new Set(['value', 'Value', 'val', 'secret', 'data', 'default']) : null;
}

/**
 * Walk a parsed value and return a redacted copy: keys and string values through `redactString`,
 * every leaf under a credential-named key (or a named-credential `value`) replaced whole. Depth is
 * capped; deeper content is withheld, never printed.
 */
export function redactTree(value, credential = false, depth = 0) {
  if (depth > MAX_DEPTH) return WITHHELD_DEEP;
  if (typeof value === 'string') return credential && value !== '' ? REDACTED : redactString(value, depth + 1);
  if (typeof value === 'number' || typeof value === 'boolean') return credential ? REDACTED : value;
  if (Array.isArray(value)) return value.map((v) => redactTree(v, credential, depth + 1));
  if (!isRecord(value)) return value ?? null;
  const valued = namedValueKeys(value);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    const key = redactString(k, depth + 1);
    out[key] = redactTree(v, credential || isCredentialName(k) || Boolean(valued?.has(k)), depth + 1);
  }
  return out;
}

/**
 * Redact one decoded string. A string that is JSON is parsed and walked; when the walk changed
 * nothing the original spelling is kept (and still passes the text redaction).
 */
export function redactString(text, depth = 0) {
  const s = normalise(text);
  const parsed = depth <= MAX_DEPTH ? nestedJson(s) : undefined;
  if (parsed !== undefined) {
    const red = redactTree(parsed, false, depth + 1);
    const before = JSON.stringify(parsed);
    const after = JSON.stringify(red);
    if (after !== before) return after;
  }
  return redactText(s);
}

/**
 * A tool name, agent type or session id for printing: the value, `withheld`, or `fallback`. A name
 * the redactor would change is withheld; with `strictKeywords` (session ids, which are never words)
 * so is any id that merely contains a credential keyword.
 */
export function printableName(value, allowed, fallback = 'other', strictKeywords = false) {
  if (typeof value !== 'string') return fallback;
  const s = normalise(value);
  if (!allowed.test(s)) return fallback;
  return (strictKeywords && isCredentialName(s)) || redactText(s) !== s ? 'withheld' : s;
}

/* ------------------------------------------------------------------- cutting */

/**
 * Cut `text` to at most `max` characters, ending with `...` when cut. Never splits the redaction
 * marker or a surrogate pair: the cut moves back to the start of either.
 */
export function cutSafe(text, max) {
  const s = String(text);
  const limit = Math.max(8, Math.floor(max));
  if (s.length <= limit) return s;
  let cut = limit - 3;
  const open = s.lastIndexOf('[', cut);
  if (open !== -1 && cut - open < REDACTED.length && s.startsWith(REDACTED, open) && open + REDACTED.length > cut) cut = open;
  const c = s.charCodeAt(cut - 1);
  if (c >= 0xd800 && c <= 0xdbff) cut -= 1;
  return `${s.slice(0, cut)}...`;
}

/** Redact (structured when the text is JSON), flatten, then cut to `max` characters. */
export function excerpt(text, max) {
  return cutSafe(flatten(redactString(text)), max);
}

/* --------------------------------------------------------------------- audit */

// The audit pass. It does not call the redactor: it re-detects with its own patterns, including the
// vendor documentation examples the write gate allows and a report has no reason to print. Every
// pattern is linear: an anchor first, then bounded classes.
const AUDIT_KW = 'pass(?:word|wd|phrase)|pwd|secret|token|api[_-]?key|apikey|auth|credential|private[_-]?key';
const AUDIT = Object.freeze([
  ...LINEAR_SECRETS.map((s) => new RegExp(s.re.source, s.re.flags.replace('g', ''))),
  /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY/,
  /[A-Za-z][A-Za-z0-9+.-]{0,31}:\/\/[^\s/?#@:]{0,256}:(?!\[REDACTED)[^\s/?#@]{1,256}@/,
  /(?<![A-Za-z0-9_-])(?:Bearer|Basic|Token)[ \t]{1,8}(?!\[REDACTED)(?=[A-Za-z._~+/=-]{0,64}[0-9])[A-Za-z0-9._~+/=-]{12,}/,
  /(?<![A-Za-z0-9_])AKIA[0-9A-Z]{16}(?![A-Za-z0-9])/,
  /(?<![A-Za-z0-9_])(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/,
  /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{20,}/,
]);
const AUDIT_ASSIGNMENT = new RegExp(`(?:${AUDIT_KW})[A-Za-z0-9_.-]{0,64}(?:\\\\{0,4}["'])?[ \\t]{0,16}(?:%22)?(?:[:=]|%3[AaDd])(?:%22)?\\s{0,16}(?:[\\[{(](?!REDACTED\\])\\s{0,8})?(?:\\\\{0,4}["'\`])?(?!\\[REDACTED)[^\\s"'\`\\\\]{6,}`, 'gi');

/** JSON escapes resolved, so `\n` before a key and `\"` around a value read as they would print. */
function decodedView(s) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|["\\/bfnrt])/g, (m, e) => {
    if (e[0] === 'u') return String.fromCharCode(parseInt(e.slice(1), 16));
    return { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }[e];
  });
}

function auditOne(s) {
  let hits = AUDIT.reduce((n, re) => n + (re.test(s) ? 1 : 0), 0);
  hits += jwtSpans(s).length ? 1 : 0;
  AUDIT_ASSIGNMENT.lastIndex = 0;
  let m;
  while ((m = AUDIT_ASSIGNMENT.exec(s)) !== null) {
    const start = nameStart(s, m.index);
    const name = /^[A-Za-z0-9_.-]*/.exec(s.slice(start))[0];
    if (isCredentialName(name)) { hits += 1; break; }
    AUDIT_ASSIGNMENT.lastIndex = Math.max(AUDIT_ASSIGNMENT.lastIndex, m.index + 1);
  }
  return hits;
}

/** The number of audit patterns that still match `text` or its decoded view; 0 means it may be emitted. */
export function auditOutput(text) {
  const s = normalise(String(text));
  const d = decodedView(s);
  return auditOne(s) + (d === s ? 0 : auditOne(d));
}
