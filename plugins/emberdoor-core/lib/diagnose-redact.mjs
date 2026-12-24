/**
 * Redaction for `emberdoor transcript` (REQ-SP-026, REQ-ECCS-024; M100 review F1, F2, F11; re-review
 * N1). A transcript is untrusted data and may hold anything the session ever touched. No redactor
 * can promise that no credential prints; this one redacts the shapes that
 * skills/diagnose-session/SKILL.md lists and test/diagnose-redaction.test.mjs checks. Rules:
 *  1. Redact DECODED string leaves, never serialised text. A parsed record is walked (keys and
 *     values); a string that is itself JSON is parsed and walked too. Only then is anything serialised.
 *  2. Before matching, ANSI escapes and invisible characters are removed, full-width forms become
 *     ASCII and a letter written as `\u0061` is decoded, so a name split or disguised by one is read whole.
 *  3. After a credential name and a separator the whole logical value goes (lib/redact-value.mjs).
 *     When in doubt more is redacted, not less.
 *  4. One text is read in several views, and a hit in any view redacts: result blocks joined with a
 *     newline and with nothing, control characters removed, and, for vendor key shapes, line breaks
 *     removed. Ranges are mapped back and united.
 *  5. Redact the full text first, then cut, and never cut inside the redaction marker.
 *  6. What is printed then passes lib/diagnose-audit.mjs, which shares no code with this file.
 *  7. Everything is linear on hostile input.
 *
 * Node standard library only; no I/O.
 */
import { REDACTED } from './secrets.mjs';
import { findSpans, vendorSpans } from './redact-spans.mjs';
import { isCredentialName, isDirectoryName } from './redact-names.mjs';
import { isPathAt } from './redact-value.mjs';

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

const FULL_WIDTH = /[\uFF01-\uFF5E]/g;
// A letter, digit or name punctuation written as a unicode escape. Quotes and backslashes are left
// alone: decoding them would change where a string ends.
const ESCAPED_ASCII = /(?<!\\)\\+u00(2[def]|3[0-9ad]|[46][1-9a-f]|[57][0-9a]|5f)/gi;

/**
 * ANSI escapes and invisible characters removed, full-width forms and escaped letters decoded.
 * Other control characters are kept for `flatten`.
 */
export function normalise(text) {
  return String(text ?? '').replace(ANSI, '').replace(INVISIBLE, '')
    .replace(FULL_WIDTH, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(ESCAPED_ASCII, (m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/** Control characters become one space; the text stays one line. */
export function flatten(text) {
  return String(text)
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/* ------------------------------------------------------------------- views */

/** `text` without the characters at `cuts` (sorted), and a map from its positions back to `text`. */
function viewWithout(text, cuts) {
  let out = '';
  let last = 0;
  for (const c of cuts) { out += text.slice(last, c); last = c + 1; }
  out += text.slice(last);
  /** How many cuts lie at or before the character that `i` names in the view. */
  const back = (i) => {
    let lo = 0;
    let hi = cuts.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cuts[mid] - mid <= i) lo = mid + 1; else hi = mid; }
    return i + lo;
  };
  return { text: out, toBase: ([a, b]) => [back(a), back(b - 1) + 1] };
}

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const LINE_BREAK = /\r?\n[ \t]*/g;

// A short one-line string without any of these has nothing a finder could start from. A transcript
// can hold a hundred thousand such strings, so they leave early.
const ANCHOR = /pass|pwd|pswd|secret|token|key|auth|credential|cookie|sig|pw|:\/\/|AKIA|gh[pousr]_|github_pat_|sk-|[sr]k_|xox|AIza|glpat-|npm_|eyJ|PRIVATE|-[upaw]|--user|--proxy|bearer|basic|digest|negotiate|ntlm|mysql|mariadb|mongo|redis|login/i;
const ONE_LINE = /^[^\u0000-\u001f\u007f-\u009f]{0,256}$/;

/** The ranges of `text` to redact, over every view, sorted and united. `joints`: newlines between blocks. */
function allSpans(text, joints) {
  if (!joints.length && ONE_LINE.test(text) && !ANCHOR.test(text)) return [];
  const spans = findSpans(text);
  const cuts = [...joints, ...[...text.matchAll(CONTROL)].map((m) => m.index)].sort((a, b) => a - b);
  if (cuts.length) {
    const v = viewWithout(text, cuts);
    for (const s of findSpans(v.text)) spans.push(v.toBase(s));
  }
  // A key wrapped over two lines: vendor shapes only, and only a range that crosses a line break.
  const breaks = [...text.matchAll(LINE_BREAK)];
  if (breaks.length) {
    const chars = breaks.flatMap((m) => Array.from({ length: m[0].length }, (_, k) => m.index + k));
    const v = viewWithout(text, chars);
    for (const s of vendorSpans(v.text)) {
      const base = v.toBase(s);
      if (base[1] - base[0] > s[1] - s[0]) spans.push(base);
    }
  }
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out = [];
  for (const [a, b] of spans) {
    const top = out[out.length - 1];
    if (top && a <= top[1]) out[out.length - 1] = [top[0], Math.max(top[1], b)];
    else if (b > a) out.push([a, b]);
  }
  return out;
}

/** Redact blocks of decoded, normalised text, joined with a newline. */
function redactJoined(blocks) {
  const text = blocks.join('\n');
  const joints = [];
  let p = -1;
  for (const b of blocks.slice(0, -1)) { p += b.length + 1; joints.push(p); }
  let out = '';
  let last = 0;
  for (const [a, b] of allSpans(text, joints)) { out += text.slice(last, a) + REDACTED; last = b; }
  return out + text.slice(last);
}

/**
 * Replace every credential shape in one string. Pure, linear in the length of the text; run it on
 * a decoded leaf, in full, before any cut.
 */
export const redactText = (text) => redactJoined([normalise(text)]);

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

const NAME_FIELDS = ['name', 'Name', 'key', 'Key', 'id', 'variable', 'header', 'Header', 'field'];
const VALUE_FIELDS = new Set(['value', 'Value', 'val', 'secret', 'data', 'default', 'content']);

/** The siblings that hold a value named by a `name`/`key` field: `{"name":"API_KEY","value":"…"}`. */
function namedValueKeys(obj) {
  const named = NAME_FIELDS.some((k) => typeof obj[k] === 'string' && isCredentialName(obj[k]));
  return named ? VALUE_FIELDS : null;
}

const pathLike = (v) => typeof v === 'string' && isPathAt(v, 0);
const LONE_NAME = /^(?:-{1,2}[\p{L}\p{N}_.-]+|[\p{L}\p{N}_.-]+)$/u;

/**
 * A list of plain strings is also read as one command line, so `["--password", "…"]`,
 * `["mysql", "-p…"]` and `["X-Api-Key", "…"]` hold what they mean. From the first item that the
 * joined reading redacts and the item alone does not, the rest of the list is replaced.
 */
function redactList(items, original) {
  if (items.length < 2 || !original.every((v) => typeof v === 'string')) return items;
  if (!original.some((v) => v.startsWith('-') || (LONE_NAME.test(v) && isCredentialName(v)))) return items;
  const lone = original.findIndex((v, i) => i < items.length - 1 && LONE_NAME.test(v) && isCredentialName(v) && !v.startsWith('--no-'));
  const line = items.map((v) => (/\s/.test(v) ? JSON.stringify(v) : v)).join(' ');
  const red = redactText(line);
  let from = lone === -1 ? items.length : lone + 1;
  if (red !== line) {
    let same = 0;
    while (same < line.length && line[same] === red[same]) same += 1;
    let pos = 0;
    const hit = items.findIndex((v) => { pos += (/\s/.test(v) ? JSON.stringify(v) : v).length + 1; return same < pos; });
    if (hit !== -1) from = Math.min(from, hit);
  }
  return items.map((v, i) => (i >= from ? REDACTED : v));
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
  if (Array.isArray(value)) return redactList(value.map((v) => redactTree(v, credential, depth + 1)), value);
  if (!isRecord(value)) return value ?? null;
  const valued = namedValueKeys(value);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    const key = redactString(k, depth + 1);
    const named = isCredentialName(k) && !(isDirectoryName(k) && pathLike(v));
    out[key] = redactTree(v, credential || named || Boolean(valued?.has(k)), depth + 1);
  }
  return out;
}

/** The redacted text of a string that is JSON, or null when it is not or nothing in it changed. */
function redactJson(s, depth) {
  const parsed = depth <= MAX_DEPTH ? nestedJson(s) : undefined;
  if (parsed === undefined) return null;
  const after = JSON.stringify(redactTree(parsed, false, depth + 1));
  return after === JSON.stringify(parsed) ? null : after;
}

/**
 * Redact one decoded string. A string that is JSON is parsed and walked; when the walk changed
 * nothing the original spelling is kept (and still passes the text redaction).
 */
export function redactString(text, depth = 0) {
  const s = normalise(text);
  return redactJson(s, depth) ?? redactJoined([s]);
}

/**
 * Redact the text blocks of one message or tool result as one text, joined with a newline. A key
 * split over two blocks, and a key glued to the end of the block before it, are both found.
 */
export function redactBlocks(texts) {
  const blocks = texts.map(normalise);
  if (blocks.length < 2) return redactString(blocks[0] ?? '');
  return redactJson(blocks.join(''), 0) ?? redactJoined(blocks.map((b) => redactJson(b, 0) ?? b));
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** A run of 10 or more letters and digits that mixes both: a generated value, not a word. */
const GENERATED = /(?=[A-Za-z0-9]{10})(?=[A-Za-z0-9]{0,64}[0-9])(?=[A-Za-z0-9]{0,64}[A-Za-z])/;

/**
 * A tool name or session id for printing: the value, `withheld`, or `fallback`. A name the redactor
 * would change is withheld, and so is one that holds a generated-looking run (a UUID is an id and
 * prints); with `strictKeywords` (session ids, which are never words) so is any id that merely
 * contains a credential keyword.
 */
export function printableName(value, allowed, fallback = 'other', strictKeywords = false) {
  if (typeof value !== 'string') return fallback;
  const s = normalise(value);
  if (!allowed.test(s)) return fallback;
  if (UUID.test(s)) return s;
  return (strictKeywords && isCredentialName(s)) || GENERATED.test(s) || redactText(s) !== s ? 'withheld' : s;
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
