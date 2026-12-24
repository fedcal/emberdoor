/**
 * The last check on what `emberdoor transcript` prints or writes (REQ-SP-026; M100 re-review N1, N4).
 *
 * Independent on purpose: it imports nothing, keeps its own name list and patterns, and works word
 * by word instead of by ranges, so a mistake in the redactor is not repeated here. It asks one
 * simple question per line: does a credential name still have an unredacted word of six or more
 * characters right after its separator, or does a known key shape still stand? A caller withholds
 * the excerpt that hits (`withheldIfUnsafe`), not the whole report.
 *
 * It is a second net, not a proof: a value with no name beside it and no known shape passes both.
 * Linear; pure.
 */

export const WITHHELD = '[WITHHELD: it still looked like a credential after redaction]';

const NAMES = /passw(?:or)?d|passphrase|passcode|pwd|secret|token|(?:api|access|account|private|encryption|signing)[-_]?key|auth|credential|cookie/i;
const NOT_NAMES = /tokeni[sz](?:er|ers|e|ed|es|ing|ation)(?![a-z])|author(?:s|ed|ship|ity|ities)?(?![a-z])|(?:max|input|output|total|prompt|completion|cached?|read|creation|reasoning|thinking|num)[-_]?tokens(?![a-z])/gi;
const SHAPES = Object.freeze([
  /AKIA[0-9A-Z]{16}/, /gh[pousr]_[A-Za-z0-9]{20}/, /github_pat_[A-Za-z0-9_]{20}/,
  /sk-(?:ant|proj|svcacct|admin)-[A-Za-z0-9_-]{16}/, /sk-[A-Za-z0-9]{32}/, /[sr]k_(?:live|test)_[A-Za-z0-9]{16}/,
  /xox[baprs]-[A-Za-z0-9-]{10}/, /AIza[0-9A-Za-z_-]{35}/, /glpat-[A-Za-z0-9_-]{20}/, /npm_[A-Za-z0-9]{20}/,
  /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY/,
  /(?<![A-Za-z0-9_-])(?:Bearer|Basic)[ \t]{1,8}(?=[A-Za-z._~+/=-]{0,64}[0-9])[A-Za-z0-9._~+/=-]{12}/,
]);

const WORD = /[\p{L}\p{N}_.-]+/gu;
const SEPARATOR = /[\\"'`\])*]*[ \t]*(?:[!?+]?=[=>~]*|:=|:(?!:)|%3[AaDd]|,(?=[ \t]*\\*["'`])|\((?=\\*["'`]))[ \t]*[\\"'`({[]*/y;
const SPACED = /[ \t]+(?:is[ \t]+)?[\\"'`]*/y;
const VALUE = /[^\s"'`,;(){}[\]\\<>]+/y;
const NEAR_CHARS = 120;
const NEAR_WORDS = 4;
const PATH = /^(?:~|\/[\w.-]+(?:\/|$)|\/$|[A-Za-z]:$)/;
const MARKER = /\[?(?:REDACTED|WITHHELD)/y;

const at = (re, s, i) => { re.lastIndex = i; return re.exec(s); };

/** JSON escapes resolved, so `\n` before a key and `\"` around a value read as they would print. */
function decoded(s) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|["\\/bfnrt])/g, (m, e) => {
    if (e[0] === 'u') return String.fromCharCode(parseInt(e.slice(1), 16));
    return { b: ' ', f: ' ', n: '\n', r: ' ', t: '\t' }[e] ?? e;
  });
}

/** True when the value that starts at `i` is still readable. */
function readable(line, i, name) {
  const back = line[i - 1] === '[' ? i - 1 : i;
  const mark = at(MARKER, line, back);
  if (mark) {
    const close = line.indexOf(']', back);
    return close !== -1 && /[A-Za-z0-9]/.test(line[close + 1] ?? ' ');
  }
  const v = at(VALUE, line, i);
  if (!v || v[0].length < 6 || /^[0-9]+$/.test(v[0])) return false;
  return !(/^(?:old)?pwd$/i.test(name) && PATH.test(v[0]));
}

/** A generated-looking word (letters and digits, 8 or more) among the next words, before any marker. */
function generatedNear(line, end) {
  const next = line.slice(end, end + NEAR_CHARS).split(/\[?(?:REDACTED|WITHHELD)/)[0];
  const words = next.split(/[\s"'`,;=:(){}[\]|<>\\]+/).filter(Boolean).slice(0, NEAR_WORDS);
  return words.some((w) => w.length >= 8 && /[A-Za-z]/.test(w) && /[0-9]/.test(w)
    && !/\/|\.[a-z]{1,5}$|^v?[0-9]+\.[0-9]|^[0-9]{4}-[0-9]{2}/i.test(w.replace(/[.!?]+$/, '')));
}

function namedValue(line) {
  for (const m of line.matchAll(WORD)) {
    const name = m[0].replace(NOT_NAMES, '|');
    if (!NAMES.test(name)) continue;
    const end = m.index + m[0].length - (/[.-]+$/.exec(m[0])?.[0].length ?? 0);
    if (generatedNear(line, end)) return true;
    if (line[m.index - 1] === '<' && line[end] === '>') { if (readable(line, end + 1, m[0])) return true; continue; }
    const sep = at(SEPARATOR, line, end);
    if (sep) { if (!(sep[0].includes(')') && sep[0].includes('=>')) && readable(line, end + sep[0].length, m[0])) return true; continue; }
    const gap = at(SPACED, line, end);
    if (!gap) continue;
    const flag = m[0].startsWith('-') && !m[0].startsWith('--no-');
    if (flag && readable(line, end + gap[0].length, m[0])) return true;
  }
  return false;
}

/** `scheme://user:password@host` with a readable password. */
function urlPassword(line) {
  for (const chunk of line.split(/[\s"'`<>]+/)) {
    const i = chunk.indexOf('://');
    if (i === -1 || chunk.indexOf('@', i) === -1) continue;
    for (const part of chunk.split('://').slice(1)) {
      const colon = part.search(/[:/?#@]/);
      const last = part.lastIndexOf('@');
      if (colon !== -1 && part[colon] === ':' && last > colon + 1 && !/^[0-9]{1,5}(?:[/?#]|$)/.test(part.slice(colon + 1, colon + 8)) && !part.startsWith('[REDACTED', colon + 1)) return true;
    }
  }
  return false;
}

/** `eyJ….….…`: three dot-separated runs, the first holding `eyJ`. */
function jwt(line) {
  for (const chunk of line.split(/[^A-Za-z0-9_.-]+/)) {
    if (!chunk.includes('eyJ')) continue;
    const runs = chunk.split('.');
    if (runs.some((r, i) => { const e = r.indexOf('eyJ'); return e !== -1 && r.length - e >= 13 && (runs[i + 1]?.length ?? 0) >= 10 && (runs[i + 2]?.length ?? 0) >= 10; })) return true;
  }
  return false;
}

function hits(text) {
  let n = 0;
  for (const line of text.split('\n')) {
    n += SHAPES.reduce((k, re) => k + (re.test(line) ? 1 : 0), 0);
    n += (jwt(line) ? 1 : 0) + (urlPassword(line) ? 1 : 0) + (namedValue(line) ? 1 : 0);
  }
  return n;
}

/** How many checks still hit `text` or its JSON-decoded view; 0 means it may be printed. */
export function auditOutput(text) {
  const s = String(text);
  const d = decoded(s);
  return hits(s) + (d === s ? 0 : hits(d));
}

/** `text`, or the fixed notice when the audit hits it as it would be printed (quoted, escapes included). */
export const withheldIfUnsafe = (text, notice = WITHHELD) => (auditOutput(JSON.stringify(String(text))) === 0 ? text : notice);
