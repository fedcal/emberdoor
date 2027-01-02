/**
 * A PowerShell command line split into statements and pipeline stages, for `shell-pwsh.mjs`.
 *
 * This is a conservative scanner, not the PowerShell parser. It knows the constructs that decide
 * where one command ends and the next begins:
 *  - statement separators `;`, newline (LF, CR, and U+0085/U+2028/U+2029), `&&`, `||`, and a
 *    trailing `&` (the PowerShell 7 background operator, which also ends the statement). An `&`
 *    at the start of a stage is the call operator and stays put; `>&` is a redirection.
 *  - the pipe `|`, which separates stages of one statement;
 *  - single quotes (`''` is an escaped quote), double quotes (`""` and a backtick escape a quote;
 *    `$( … )` inside them may hold further quotes), and the here-strings `@' … '@` and
 *    `@" … "@`, whose terminator must start a line;
 *  - the backtick escape outside quotes, including a backtick line continuation.
 *
 * [UNVERIFIED] PowerShell is assumed to treat the typographic quotes U+2018–U+201B as single
 * quotes and U+201C–U+201E as double quotes, and lone CR and U+0085/U+2028/U+2029 as newlines.
 * No PowerShell was available to confirm this. Callers resolve the doubt in the safe direction:
 * detection runs over both readings, and the mention-only exemption refuses typographic quotes.
 *
 * [UNVERIFIED] The separator grammar (PS 7 `&` background operator ending a statement, `&&` and
 * `||` pipeline chains, here-string terminators at the start of a line) is from documentation
 * recall, not from a run.
 *
 * Comments (`#`, `<# … #>`), the stop-parsing token `--%` and braced variable names (`${a'b}`)
 * are not recognised. A quote inside one of them is read as opening a string, which can swallow
 * a separator. Detection survives that because every string body is scanned again as a command;
 * the mention-only exemption does not, so it refuses any text containing `#`, `--%` or `${`.
 *
 * Node standard library only. Nothing here reads the disk or the environment.
 */
import { step } from './judge-budget.mjs';


const SMART_SINGLE = '‘’‚‛';
const SMART_DOUBLE = '“”„';
export const SMART_QUOTE = /[‘-„]/;
const NEWLINE = /[\n\r\u0085\u2028\u2029]/;

const quoteKinds = (smart) => ({
  single: (c) => c === "'" || (smart && SMART_SINGLE.includes(c)),
  double: (c) => c === '"' || (smart && SMART_DOUBLE.includes(c)),
});

/** Index just past a single-quoted string whose opening quote is at `open`, or -1. */
function endSingle(src, open, q) {
  for (let j = open + 1; j < src.length; j += 1) {
    if (!q.single(src[j])) continue;
    if (q.single(src[j + 1])) { j += 1; continue; }
    return j + 1;
  }
  return -1;
}

/** Index just past the `)` that closes a `$(` whose contents start at `from`, or -1. */
function endSubexpression(src, from, q) {
  let depth = 1;
  for (let k = from; k < src.length;) {
    const c = src[k];
    if (c === '`') { k += 2; continue; }
    if (q.single(c)) { k = endSingle(src, k, q); if (k < 0) return -1; continue; }
    if (q.double(c)) { k = endDouble(src, k, q); if (k < 0) return -1; continue; }
    if (c === '(') depth += 1;
    if (c === ')' && --depth === 0) return k + 1;
    k += 1;
  }
  return -1;
}

/** Index just past a double-quoted string whose opening quote is at `open`, or -1. */
function endDouble(src, open, q) {
  for (let j = open + 1; j < src.length;) {
    const c = src[j];
    if (c === '`') { j += 2; continue; }
    if (c === '$' && src[j + 1] === '(') { j = endSubexpression(src, j + 2, q); if (j < 0) return -1; continue; }
    if (q.double(c)) {
      if (q.double(src[j + 1])) { j += 2; continue; }
      return j + 1;
    }
    j += 1;
  }
  return -1;
}

/** A here-string opening at `at` (`@'` or `@"` then only blanks to the end of the line), or null. */
function hereString(src, at, q) {
  if (src[at] !== '@') return null;
  const quote = src[at + 1];
  const single = q.single(quote);
  if (!single && !q.double(quote)) return null;
  const header = /^[ \t]*(?:\r\n|\n|\r)/.exec(src.slice(at + 2));
  if (!header) return null;
  const bodyStart = at + 2 + header[0].length;
  const isQuote = single ? q.single : q.double;
  for (let j = bodyStart; j < src.length; j += 1) {
    if (!NEWLINE.test(src[j])) continue;
    let k = j + 1;
    if (src[j] === '\r' && src[k] === '\n') k += 1;
    if (isQuote(src[k]) && src[k + 1] === '@') {
      return { end: k + 2, body: src.slice(bodyStart, j), expands: !single };
    }
  }
  return { end: -1, body: src.slice(bodyStart), expands: !single };
}

/**
 * Split `src` into statements, each an array of stages. Every stage carries three views:
 *   raw     the text as written;
 *   masked  every quoted string and here-string replaced by `''`;
 *   expand  only single-quoted text masked, because `$( … )` still runs inside double quotes.
 * `strings` holds the body of every quoted string and here-string, outermost first.
 * `ok` is false when a quote, here-string or subexpression is not closed.
 */
export function scanPwsh(src, { smartQuotes = true } = {}) {
  step(src.length);
  const q = quoteKinds(smartQuotes);
  const statements = [];
  const strings = [];
  let ok = true;
  let stages = [];
  let raw = '';
  let masked = '';
  let expand = '';
  const add = (r, m = r, e = r) => { raw += r; masked += m; expand += e; };
  const endStage = () => { stages.push({ raw, masked, expand }); raw = ''; masked = ''; expand = ''; };
  const endStatement = () => { endStage(); statements.push(stages); stages = []; };

  for (let i = 0; i < src.length;) {
    const c = src[i];
    const next = src[i + 1];
    if (c === '`') {
      const width = next === '\r' && src[i + 2] === '\n' ? 3 : 2;
      add(src.slice(i, i + width));
      i += width;
      continue;
    }
    const here = hereString(src, i, q);
    if (here) {
      if (here.end < 0) { ok = false; add(src.slice(i), "''", here.expands ? src.slice(i) : "''"); strings.push(here); break; }
      const text = src.slice(i, here.end);
      strings.push({ body: here.body, expands: here.expands });
      add(text, "''", here.expands ? text : "''");
      i = here.end;
      continue;
    }
    if (q.single(c) || q.double(c)) {
      const single = q.single(c);
      const end = single ? endSingle(src, i, q) : endDouble(src, i, q);
      if (end < 0) {
        ok = false;
        strings.push({ body: src.slice(i + 1), expands: !single });
        add(src.slice(i), "''", single ? "''" : src.slice(i));
        break;
      }
      const text = src.slice(i, end);
      strings.push({ body: src.slice(i + 1, end - 1), expands: !single });
      add(text, "''", single ? "''" : text);
      i = end;
      continue;
    }
    if ((c === '|' && next === '|') || (c === '&' && next === '&')) { endStatement(); i += 2; continue; }
    if (c === '|') { endStage(); i += 1; continue; }
    if (c === '&') {
      // `>&1` is a redirection; `&` before any word of the stage is the call operator.
      if (raw.endsWith('>') || !raw.trim()) add(c); else endStatement();
      i += 1;
      continue;
    }
    if (c === ';' || NEWLINE.test(c)) { endStatement(); i += 1; continue; }
    add(c);
    i += 1;
  }
  endStatement();
  return { statements, strings, ok };
}

/** The commands that run inside the strings of `src`: each `$( … )` of a string that PowerShell fills in, without the ones inside it. */
export function commandsInStrings(src) {
  const readings = SMART_QUOTE.test(src) ? [true, false] : [true];
  return readings.flatMap((smart) => scanPwsh(src, { smartQuotes: smart }).strings.filter((s) => s.expands).flatMap(({ body }) => {
    const found = [];
    for (let i = 0; i < body.length; i += 1) {
      if (body[i] === '`') { i += 1; continue; }
      if (body[i] !== '$' || body[i + 1] !== '(') continue;
      const end = endSubexpression(body, i + 2, quoteKinds(smart));
      found.push(body.slice(i + 2, end < 0 ? body.length : end - 1));
      if (end < 0) break;
      i = end - 1;
    }
    return found;
  }));
}

// A backtick before one of these keeps it literal; anything else it precedes is just itself.
const STRUCTURAL = /[\s'"`$();|&@{}#,‘-„]/;
const neutral = (ch) => (STRUCTURAL.test(ch) ? '_' : ch);

/**
 * Remove backtick escapes without changing where statements, stages and strings begin and end.
 * `` Remove-It`em `` becomes `Remove-Item`; an escaped quote, separator or `$` becomes `_`, so
 * the escape cannot turn literal text into structure. A backtick line continuation becomes a
 * space. Single-quoted text and single-quoted here-strings keep their backticks: they are
 * literal there.
 */
export function stripBackticks(src, { smartQuotes = true } = {}) {
  const q = quoteKinds(smartQuotes);
  const escaped = (from, to) => src.slice(from, to).replace(/`(\r\n|[\s\S])?/g, (_m, ch) => {
    if (ch === undefined) return '';
    if (/^(?:\r\n|[\n\r\u0085\u2028\u2029])$/.test(ch)) return ' ';
    return neutral(ch);
  });
  let out = '';
  for (let i = 0; i < src.length;) {
    const c = src[i];
    if (c === '`') {
      const width = src[i + 1] === '\r' && src[i + 2] === '\n' ? 3 : 2;
      out += escaped(i, i + width);
      i += width;
      continue;
    }
    const here = hereString(src, i, q);
    if (here) {
      const end = here.end < 0 ? src.length : here.end;
      out += here.expands ? escaped(i, end) : src.slice(i, end);
      i = end;
      continue;
    }
    if (q.single(c) || q.double(c)) {
      const single = q.single(c);
      let end = single ? endSingle(src, i, q) : endDouble(src, i, q);
      if (end < 0) end = src.length;
      out += single ? src.slice(i, end) : escaped(i, end);
      i = end;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

/** The old quote-blind split, kept as one more view for detection when quoting is in doubt. */
export const naiveStages = (src) => src.split(/\|\||&&|[;|&\n\r\u0085\u2028\u2029]/).map((raw) => ({ raw, masked: raw, expand: raw }));

/**
 * `-EncodedCommand` as the PowerShell CLI accepts it: any prefix of `encodedcommand` down to
 * `-e`, plus `-ec`, with `-`, `/` or a dash as the prefix, optionally `:value`.
 * [UNVERIFIED] the alias list (`-e`, `-ec`, `-enc`) and the `/` prefix come from recall of the
 * powershell.exe and pwsh documentation, not from a run. `-ex…` (ExecutionPolicy) is excluded.
 */
export function encodedFlag(token) {
  const m = /^[-/]([a-z]+)(?::(.*))?$/i.exec(token);
  if (!m) return null;
  const name = m[1].toLowerCase();
  if (name !== 'ec' && !'encodedcommand'.startsWith(name)) return null;
  return { inlineValue: m[2] };
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Decode an `-EncodedCommand` payload: base64 of UTF-16LE text. Node's decoder never throws,
 * so the payload is checked strictly and must round-trip; anything else is null (undecodable).
 */
export function decodeEncodedCommand(payload) {
  const text = String(payload ?? '').replace(/^['"]|['"]$/g, '');
  if (!text || text.length % 4 !== 0 || !BASE64.test(text)) return null;
  const bytes = Buffer.from(text, 'base64');
  if (bytes.length === 0 || bytes.length % 2 !== 0) return null;
  const decoded = bytes.toString('utf16le');
  if (Buffer.from(decoded, 'utf16le').toString('base64') !== text) return null;
  if (/[\uD800-\uDFFF]/.test(decoded.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''))) return null;
  return decoded;
}
