/**
 * The shell's own ways to build a word from a variable: `${p/a/b}`, `${p:1}`, `${p#x}`, `${p%x}`,
 * `${p,,}` and `printf -v` (ROADMAP M95, re-review of 2026-12-18, finding N2). With the value
 * known, the result is known, so the gate computes it instead of calling it unknown.
 *
 * Each function returns the resulting text, or null when it cannot tell: a pattern with more than
 * one `*`, a value too long to scan, an operator not listed. The caller then stays strict.
 *
 * Pure functions. Node standard library only.
 */

/** Longest value scanned against a pattern: the scan is quadratic. */
const MAX_VALUE = 256;
const escapeRe = (s) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

/** The source of a regular expression for a shell pattern with at most one `*`, else null. */
function patternSource(pattern) {
  let re = '';
  let stars = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '\\' && i + 1 < pattern.length) { i += 1; re += escapeRe(pattern[i]); }
    else if (ch === '*') { stars += 1; re += '[\\s\\S]*'; }
    else if (ch === '?') re += '[\\s\\S]';
    else if (ch === '[') {
      const end = pattern.indexOf(']', i + 2);
      if (end === -1 || pattern.slice(i, end).includes('[:')) return null;
      const body = pattern.slice(i + 1, end).replace(/^!/, '^').replace(/\\/g, '\\\\').replace(/\[/g, '\\[');
      re += `[${body}]`;
      i = end;
    } else if (ch === '$' || ch === '`') return null;
    else re += escapeRe(ch);
  }
  return stars > 1 ? null : re;
}

function compiled(source, flags = '') {
  try { return new RegExp(source, flags); } catch { return null; }
}

/** `#p`, `##p`, `%p`, `%%p`: the shortest or the longest beginning or end that matches goes. */
function trimmedBy(value, pattern, { end, longest }) {
  const source = patternSource(pattern);
  const re = source === null ? null : compiled(`^(?:${source})$`);
  if (!re) return null;
  const n = value.length;
  for (let k = 0; k <= n; k += 1) {
    const cut = longest ? n - k : k; // how many characters go
    const part = end ? value.slice(n - cut) : value.slice(0, cut);
    if (re.test(part)) return end ? value.slice(0, n - cut) : value.slice(cut);
  }
  return value;
}

/** `/a/b`, `//a/b`, `/#a/b`, `/%a/b`. */
function replaced(value, op) {
  const kind = /^\/([/#%]?)/.exec(op)[1];
  const rest = op.slice(1 + kind.length);
  let at = 0;
  while (at < rest.length && rest[at] !== '/') at += rest[at] === '\\' ? 2 : 1;
  const to = rest.slice(at + 1).replace(/\\(.)/g, '$1');
  if (/[$`]/.test(to)) return null;
  const source = patternSource(rest.slice(0, at));
  if (source === null) return null;
  if (source === '') return value;
  const re = compiled(kind === '#' ? `^(?:${source})` : kind === '%' ? `(?:${source})$` : source, kind === '/' ? 'g' : '');
  return re && value.replace(re, () => to);
}

/** The value of `${name<op>}` for a name that holds `value`. */
export function applyOperator(value, op) {
  if (value.length > MAX_VALUE) return null;
  const slice = /^:\s*\(?\s*(-?\d+)\s*\)?\s*(?::\s*(-?\d+)\s*)?$/.exec(op);
  if (slice) {
    const from = Number(slice[1]);
    const start = from < 0 ? value.length + from : from;
    if (start < 0) return '';
    const len = slice[2] === undefined ? undefined : Number(slice[2]);
    return len === undefined ? value.slice(start) : value.slice(start, len < 0 ? value.length + len : start + len);
  }
  if (op === ',,') return value.toLowerCase();
  if (op === '^^') return value.toUpperCase();
  if (op === ',') return value.slice(0, 1).toLowerCase() + value.slice(1);
  if (op === '^') return value.slice(0, 1).toUpperCase() + value.slice(1);
  if (op.startsWith('##')) return trimmedBy(value, op.slice(2), { end: false, longest: true });
  if (op.startsWith('#')) return trimmedBy(value, op.slice(1), { end: false, longest: false });
  if (op.startsWith('%%')) return trimmedBy(value, op.slice(2), { end: true, longest: true });
  if (op.startsWith('%')) return trimmedBy(value, op.slice(1), { end: true, longest: false });
  if (op.startsWith('/')) return replaced(value, op);
  return null;
}

/** `%d` and its zero-padded form, for a whole number written out. */
const padded = (arg, width) => (/^\d*$/.test(arg) ? (arg.replace(/^0+(?=\d)/, '') || '0').padStart(Number(width), '0') : null);

/** What `printf FORMAT ARGS…` prints when the format holds only `%s`, `%d`, `%03d` and `%%`; else null. */
export function printfText(format, args) {
  if (/\\/.test(format)) return null;
  const wide = /%0(\d{1,2})d/g;
  if (wide.test(format)) {
    // One padded number: the only form read, a name such as `out-004`.
    const m = /^([^%]*)%0(\d{1,2})d([^%]*)$/.exec(format);
    const digits = m && args.length === 1 ? padded(args[0], m[2]) : null;
    return digits === null ? null : `${m[1]}${digits}${m[3]}`;
  }
  if (format.replace(/%[sd%]/g, '').includes('%')) return null;
  const holes = (format.match(/%[sd]/g) ?? []).length;
  if (args.length > holes && holes > 0 && args.length % holes !== 0) return null;
  const rounds = holes ? Math.max(1, args.length / holes) : 1;
  let k = 0;
  let out = '';
  for (let r = 0; r < rounds; r += 1) out += format.replace(/%([sd%])/g, (_, c) => { if (c === '%') return '%'; k += 1; return args[k - 1] ?? ''; });
  return out;
}
