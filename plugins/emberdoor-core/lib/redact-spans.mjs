/**
 * The credential finders behind `emberdoor transcript` (REQ-SP-026; M100 review F1, F2; re-review N1).
 *
 * `findSpans(text)` returns the `[start, end)` ranges to redact. Finding is separate from replacing,
 * so one text can be read in several views (lib/diagnose-redact.mjs) and the ranges united. Every
 * finder is linear: a pattern finds a fixed anchor, the rest is one forward scan that consumes what
 * it read (test/diagnose-redaction.test.mjs times each on 64 and 256 KiB of hostile input).
 * Node standard library only; pure.
 */
import { jwtSpans } from './secrets.mjs';
import { createReader, isPathAt, isQuote } from './redact-value.mjs';
import { isCredentialName, isDirectoryName, NAME_SEED } from './redact-names.mjs';

const at = (re, text, i) => { re.lastIndex = i; return re.exec(text); };
const WIDE_NAME = /[\p{L}\p{N}\p{M}]/u;
const isNameChar = (text, i) => {
  const c = text.charCodeAt(i);
  if (c < 128) return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 45 || c === 46 || c === 95;
  return WIDE_NAME.test(text[i]);
};

/* -------------------------------------------------- vendor shapes */

// No leading boundary where the prefix is distinctive: a key glued to a word, to an escape or to
// the text block before it is still a key. The shapes are those of lib/secrets.mjs, of
// emberdoor-dev's secret-hygiene patterns (Google, GitLab) and of emberdoor-business's ledger (npm).
const VENDOR = Object.freeze([
  /AKIA[0-9A-Z]{16}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g, /github_pat_[A-Za-z0-9_]{20,}/g,
  /sk-(?:ant|proj|svcacct|admin)-[A-Za-z0-9_-]{16,}/g, /sk-[A-Za-z0-9]{32,}/g,
  /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{20,}/g,
  /[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g, /xox[baprs]-[A-Za-z0-9-]{10,}/g,
  /AIza[0-9A-Za-z_-]{35}/g, /glpat-[A-Za-z0-9_-]{20,}/g, /npm_[A-Za-z0-9]{20,}/g,
]);

export function vendorSpans(text) {
  const out = jwtSpans(text);
  for (const re of VENDOR) for (const m of text.matchAll(re)) out.push([m.index, m.index + m[0].length]);
  return out;
}

const PEM_EDGE = /-----(BEGIN|END) [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----/g;

/** Header to footer; to the end when the footer is missing; from the base64 before a lone footer. */
function pemSpans(text) {
  const out = [];
  let begin = -1;
  let floor = 0;
  for (const m of text.matchAll(PEM_EDGE)) {
    const end = m.index + m[0].length;
    if (m[1] === 'BEGIN') { if (begin === -1) begin = m.index; continue; }
    let start = begin;
    if (start === -1) {
      start = m.index;
      while (start > floor && /[A-Za-z0-9+/=\s\\]/.test(text[start - 1])) start -= 1;
    }
    out.push([start, end]);
    begin = -1;
    floor = end;
  }
  if (begin !== -1) out.push([begin, text.length]);
  return out;
}

/** `scheme://user:password@host`, the password holding `/`, `#` or `?` too; and `scheme://token@host`. */
function urlSpans(text) {
  const out = [];
  let from = 0;
  let end = 0;
  let lastAt = -1;
  for (let i = text.indexOf('://'); i !== -1; i = text.indexOf('://', i + 3)) {
    const s = i + 3;
    if (s < from || i === 0 || !/[A-Za-z0-9+.-]/.test(text[i - 1])) continue;
    if (s >= end) {
      end = s;
      while (end < text.length && !/[\s"'`<>]/.test(text[end])) end += 1;
      lastAt = text.lastIndexOf('@', end - 1);
    }
    if (lastAt < s) continue;
    const head = /^[^/?#:@]{0,256}(?:@|:(?![0-9]{1,5}(?:[/?#]|$)))/.exec(text.slice(s, Math.min(end, s + 270)));
    if (!head) continue;
    let stop = lastAt;
    // A bare token ends at its own `@`; only a `user:password` pair may hold a slash.
    if (head[0].endsWith('@')) stop = s + head[0].length - 1;
    if (stop > s) { out.push([s, stop]); from = stop; }
  }
  return out;
}

/* ------------------------------------------ `-u user:pass`, clients, schemes */

const USER_FLAG = /(?<![A-Za-z0-9_-])(?:-u|-U|--user|--proxy-user)/g;
const FLAG_GAP = /(?:\\*["'][ \t]*,)?[ \t=]*(?:\\\r?\n[ \t]*)?/y;

function userSpans(text, reader) {
  const out = [];
  const re = new RegExp(USER_FLAG.source, 'g');
  let m;
  while ((m = re.exec(text)) !== null) {
    let p = re.lastIndex;
    p += at(FLAG_GAP, text, p)[0].length;
    const qt = reader.quoteAt(p);
    let end;
    if (qt) {
      p = qt.open + 1;
      end = reader.findClose(p, qt.q, qt.k);
      if (end === -1) end = text.length;
    } else {
      end = p;
      while (end < text.length && !/\s/.test(text[end])) {
        const close = isQuote(text[end]) ? reader.findClose(end + 1, text[end], 0) : -1;
        end = close !== -1 ? close + 1 : end + (text[end] === '\\' ? 2 : 1);
      }
      end = Math.min(end, text.length);
    }
    const colon = text.slice(p, end).indexOf(':');
    if (colon > 0 && !text.startsWith('://', p + colon)) out.push([p + colon + 1, end]);
    re.lastIndex = Math.max(end, re.lastIndex);
  }
  return out;
}

// Clients whose short flag carries a password: `mysql -pVALUE`, `sshpass -p VALUE`, `docker login -p`.
const CLIENT = /(?<![A-Za-z0-9_-])(?:mysql(?:dump|admin|import)?|mariadb(?:-dump)?|mongo(?:sh|dump|restore|import|export)?|sshpass|redis-cli|ldap(?:search|modify|add|delete|passwd|whoami)|login)(?![A-Za-z0-9_-])/gi;
const CLIENT_FLAG = /(?<=[\s"'`,])-([paw])(?:["'][ \t]*,)?[ \t]*/g;

/** From the password flag to the end of the logical command line. */
function clientSpans(text, reader) {
  const out = [];
  const re = new RegExp(CLIENT.source, 'gi');
  let m;
  while ((m = re.exec(text)) !== null) {
    const end = reader.lineMode(re.lastIndex, null);
    const line = text.slice(m.index, end);
    const redis = /redis-cli/i.test(line);
    const ldap = /ldap/i.test(line);
    for (const f of line.matchAll(CLIENT_FLAG)) {
      if ((f[1] === 'a' && !redis) || (f[1] === 'w' && !ldap)) continue;
      out.push([m.index + f.index + f[0].length, end]);
      break;
    }
    re.lastIndex = Math.max(end, re.lastIndex);
  }
  return out;
}

// A bare scheme and a token-like value: `Bearer <value>`. A value without a digit and shorter than 24
// characters is prose ("Basic authentication").
const SCHEME = /(?<![A-Za-z0-9_-])(?:[Bb]earer|Basic|Token|Digest|ApiKey|Api-Key|NTLM|Negotiate)[ \t]+/g;
const SCHEME_VALUE = /[A-Za-z0-9._~+/=-]{8,}/y;

function schemeSpans(text) {
  const out = [];
  for (const m of text.matchAll(SCHEME)) {
    const start = m.index + m[0].length;
    const v = at(SCHEME_VALUE, text, start);
    if (v && (/[0-9]/.test(v[0]) || v[0].length >= 24)) out.push([start, start + v[0].length]);
  }
  return out;
}

/* ----------------------------------------------- `name: API_KEY`, `value: …` */

const PAIR_NAME = /(?<![A-Za-z0-9_])(?:name|key|id|variable|header|field)["'`\\]*[ \t]*[:=][ \t]*["'`\\]*([A-Za-z0-9_.-]+)/gi;
const PAIR_VALUE = /(?<![A-Za-z0-9_])(?:value|val|content|data|default)["'`\\]*[ \t]*[:=]/gi;
const PAIR_REACH = 4096;

/** The value field next to a name field that holds a credential name, on either side of it. */
function pairSpans(text, reader) {
  const names = [...text.matchAll(PAIR_NAME)];
  if (!names.some((m) => isCredentialName(m[1]))) return [];
  const values = [...text.matchAll(PAIR_VALUE)];
  const out = [];
  let v = 0;
  let last = 0;
  names.forEach((m, i) => {
    while (v < values.length && values[v].index < m.index) v += 1;
    if (!isCredentialName(m[1])) return;
    const before = values[v - 1];
    const after = values[v];
    const prev = names[i - 1]?.index ?? -1;
    const next = names[i + 1]?.index ?? Infinity;
    for (const h of [before, after]) {
      if (!h || h.index < prev || h.index > next || Math.abs(h.index - m.index) > PAIR_REACH) continue;
      const from = h.index + h[0].length;
      if (from < last) continue;
      const low = Math.max(0, h.index - PAIR_REACH);
      const ls = low + text.slice(low, h.index).lastIndexOf('\n') + 1;
      const span = reader.value(from, { sep: ':', enc: null, direct: false, ls, nameStart: h.index });
      if (span) { out.push([span.start, span.end]); last = span.end; }
    }
  });
  return out;
}

/* ------------------------------------------------------- names and separators */

const GLUE = /(?:[\\"'`\])*?\u2018\u2019\u201c\u201d\u00ab\u00bb]|&quot;|&#3[49];|%2[27])*/iy;
const SPACE = /(?:[^\S\n]|\\\r?\n)*/y;
const ASSIGN = /(?:[!+~^<>|&?]?=[=>~]*|:=|:(?!:)|%3[ad])(?:%2[27])?/iy;
const SHELL_SET = /(?:^|[\s;&|"'`(])(?:ENV|ARG|set|setx|export|declare|#define|configure set|config set|(?:login|user)\s+\S+)(?:\s+-{1,2}\w+)*\s+$/i;
const FALLBACK = /(?:\|\||\?\?|or\b)[ \t]*(?=\\*["'`])/y;
const XML_MISSES = 400;
const BLANK_LINE = /[^\S\n]*\n[^\S\n]*\n/y;
// `<key>API_KEY</key><string>` and `<name>…</name> <value>`: the value is the next element.
const NEXT_ELEMENT = /<\/[\w:-]{1,64}>\s*<[\w:-]{1,64}(?:\s[^<>]{0,256})?>/y;
const DIRECTIVE = /^(?:requirepass|masterauth)$/i;
// A parser's `Unexpected token '}'` names a character, and `auth.test.mjs:12:5` a place in a file.
const PARSER_TOKEN = /\b(?:un)?expected\s+$/i;
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|py|rb|go|rs|java|kts?|php|cs|c|h|cc|cpp|hpp|swift|exs?|sh|json|jsonl|ya?ml|toml|mdx?|html?|s?css|vue|svelte|sql|txt|log)$/i;
const PLACE = /[0-9]{1,6}(?=[:,)\s]|$)/y;
const PROSE_WORDS = 6;
const PROSE_REACH = 160;

/** A word that looks like a generated value: 8 or more characters, letters and digits, no path or version. */
const looksSecret = (word) => {
  const w = word.replace(/^[("'`[{<*]+|[)"'`\]}>*.,;:!?]+$/g, '');
  return w.length >= 8 && /[A-Za-z]/.test(w) && /[0-9]/.test(w) && !/[/\\]|\.[A-Za-z]{1,5}(?::[0-9]+)*$|^v?[0-9]+(?:\.[0-9]+)+|^[0-9]{4}-[0-9]{2}-|\[REDACTED/.test(w);
};

/** Where a secret-looking word starts among the next words of the line (`the password is Abc…`), or -1. */
function proseStart(text, from) {
  const line = text.slice(from, from + PROSE_REACH).split('\n')[0];
  let words = 0;
  for (const m of line.matchAll(/\S+/g)) {
    words += 1;
    if (words > PROSE_WORDS) return -1;
    if (m.index + m[0].length === PROSE_REACH || looksSecret(m[0])) return looksSecret(m[0]) ? from + m.index : -1;
  }
  return -1;
}

/** The value of `<password …>value</password>`: from the name to the closing tag, or to the line end. */
function xmlSpan(text, end, name, reader, state) {
  const from = text[end] === '>' ? end + 1 : end;
  const own = state.xmlMisses < XML_MISSES
    ? text.slice(from, from + 65536).search(new RegExp(`</(?:[\\w-]{1,64}:)?${name.slice(0, 128).replace(/[^\w-]/g, '.')}`)) : -1;
  if (own !== -1) return { start: from, end: from + own };
  state.xmlMisses += 1;
  return { start: from, end: reader.lineMode(from, null) };
}

/** What separates the name ending at `end` from its value: `{ sep, from }`, or null. */
function separator(text, start, end, prefix, reader) {
  const glue = at(GLUE, text, end)[0];
  const quoted = /["'`\u201d]|&quot;|&#3|%2/i.test(glue);
  const g = end + glue.length;
  const p = g + at(SPACE, text, g)[0].length;
  const assign = at(ASSIGN, text, p);
  // `(token) => …` is a function, not a value.
  if (assign && assign[0] === '=>' && glue.includes(')') && !quoted) return null;
  if (assign && assign[0] === ':' && p === end && SOURCE_FILE.test(text.slice(Math.max(start, end - 8), end)) && at(PLACE, text, p + 1)) return null;
  if (assign) return { sep: assign[0].includes(':') || /%3a/i.test(assign[0]) ? ':' : '=', from: p + assign[0].length, quoted };
  if (text[p] === ',' && quoted) {
    const v = p + 1 + /^\s*/.exec(text.slice(p + 1, p + 257))[0].length;
    const qt = reader.quoteAt(v);
    if (!qt) return null;
    // `"API_KEY", "value": …`: the string after the comma is the next key, not the value.
    const close = reader.findClose(qt.open + 1, qt.q, qt.k);
    return close !== -1 && /^[ \t]*:/.test(text.slice(close + 1, close + 32)) ? null : { sep: ',', from: v, quoted };
  }
  if (text[p] === '(' && !quoted) {
    const v = p + 1 + /^\s*/.exec(text.slice(p + 1, p + 257))[0].length;
    return isQuote(text[v]) ? { sep: '(', from: v, quoted } : null;
  }
  // `variable "db_password" { default = "…" }`: the block belongs to the name.
  if (text[p] === '{' && quoted) return { sep: '{', from: p, quoted };
  // A form part: `name="password"`, a blank line, the value.
  const form = /name=\\*"$/.test(prefix) ? at(BLANK_LINE, text, g) : null;
  if (form) return { sep: ' ', from: g + form[0].length, quoted };
  if (text[p] === '|' && /\|[\s*`"']*$/.test(prefix)) return { sep: '|', from: p + 1, quoted };
  const fallback = at(FALLBACK, text, p);
  if (fallback) return { sep: ' ', from: p + fallback[0].length, quoted };
  if (p === g) return null;
  if (text[start] === '-' && !text.startsWith('--no-', start)) return { sep: ' ', from: p, quoted };
  const parser = PARSER_TOKEN.test(prefix) && /^tokens?$/i.test(text.slice(start, Math.min(end, start + 8)));
  if (isQuote(text[p]) && !quoted && !parser) return { sep: ' ', from: p, quoted };
  if (SHELL_SET.test(prefix) || DIRECTIVE.test(text.slice(start, Math.min(end, start + 16)))) return { sep: ' ', from: p, quoted };
  const prose = proseStart(text, p);
  return prose === -1 ? null : { sep: ' ', from: prose, quoted, prose: true };
}

/** Every value that a credential name introduces. */
function nameSpans(text, reader) {
  const out = [];
  const seed = new RegExp(NAME_SEED.source, 'gi');
  // The line and the quote state at the current position, advanced once over the text.
  const state = { pos: 0, ls: 0, open: null, xmlMisses: 0 };
  const advance = (to) => {
    while (state.pos < to) {
      const c = text[state.pos];
      if (c === '\n') { state.ls = state.pos + 1; state.open = null; } else if (c === '\\' || isQuote(c)) {
        const qt = reader.quoteAt(state.pos);
        if (!qt) { while (state.pos < to && text[state.pos] === '\\') state.pos += 1; continue; }
        const word = qt.q === "'" && /[A-Za-z]/.test(text[qt.open - 1] ?? '') && /[A-Za-z]/.test(text[qt.open + 1] ?? '');
        if (state.open) { if (qt.q === state.open.q && qt.k % (2 * (state.open.k + 1)) === state.open.k) state.open = null; }
        else if (!word) state.open = qt;
        state.pos = qt.open;
      }
      state.pos += 1;
    }
  };
  let proseEnd = 0;
  let m;
  while ((m = seed.exec(text)) !== null) {
    let start = m.index;
    while (start > state.pos && isNameChar(text, start - 1)) start -= 1;
    let end = m.index + m[0].length;
    while (end < text.length && isNameChar(text, end)) end += 1;
    seed.lastIndex = end;
    while (end > start && /[.-]/.test(text[end - 1])) end -= 1;
    const name = text.slice(start, end);
    if (!isCredentialName(name)) continue;
    advance(start);
    const prefix = text.slice(Math.max(state.ls, start - 96), start);
    let span;
    if (/<(?:[\w-]{1,64}:)?$/.test(prefix) && /[\s>]/.test(text[end] ?? '')) {
      span = xmlSpan(text, end, name, reader, state);
    } else if (text[start - 1] === '>' && at(NEXT_ELEMENT, text, end)) {
      const from = NEXT_ELEMENT.lastIndex;
      const close = text.slice(from, from + 65536).indexOf('</');
      span = { start: from, end: close === -1 ? reader.lineMode(from, null) : from + close };
    } else {
      const found = separator(text, start, end, prefix, reader);
      if (!found) continue;
      if (found.prose) {
        // Words lie between the name and the value, and one of them may be a name with a value of
        // its own: take the range, and go on reading after this name, not after the value.
        if (found.from < proseEnd) continue;
        proseEnd = reader.lineMode(found.from, null);
        out.push([found.from, proseEnd]);
        continue;
      }
      if (isDirectoryName(name) && isPathAt(text, found.from + /^[^\S\n]*/.exec(text.slice(found.from, found.from + 64))[0].length)) continue;
      const before = isQuote(text[start - 1]);
      let enc = state.open;
      if (before && enc?.open === start - 1) enc = found.quoted ? null : enc;
      else if (before && !found.quoted) {
        let k = start - 1;
        while (k > 0 && text[k - 1] === '\\') k -= 1;
        enc = { q: text[start - 1], k: start - 1 - k, open: start - 1 };
      }
      const direct = before && !found.quoted && enc?.open === start - 1;
      span = reader.value(found.from, { sep: found.sep, enc, direct, ls: state.ls, nameStart: start });
    }
    if (!span || span.end <= span.start) continue;
    out.push([span.start, span.end]);
    advance(Math.min(span.end, text.length));
    seed.lastIndex = Math.max(span.end, end);
  }
  return out;
}

/** Every range of `text` to redact, unsorted; ranges may overlap. */
export function findSpans(text) {
  const reader = createReader(text);
  return [
    ...pemSpans(text), ...vendorSpans(text), ...urlSpans(text), ...nameSpans(text, reader),
    ...pairSpans(text, reader), ...userSpans(text, reader), ...clientSpans(text, reader), ...schemeSpans(text),
  ];
}
