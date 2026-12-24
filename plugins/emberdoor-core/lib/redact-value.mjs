/**
 * Where does the value after a credential name end? (REQ-SP-026; M100 re-review N1.)
 *
 * One rule instead of one pattern per file format. After a name and a separator the WHOLE logical
 * value is taken: a quoted value to its closing quote (escapes and line breaks honoured), a bracket
 * to its match, a heredoc to its tag, a YAML block or list by indentation, anything else to the end
 * of the line, following a trailing backslash. When in doubt the value is longer: losing readable
 * text is cheaper than printing a credential.
 *
 * Linear: every scan either consumes what it read or is remembered as failed (`noClose`), and a
 * failed bracket or heredoc search may happen `MAX_MISSES` times before the rest of the text is
 * taken. Node standard library only; pure.
 */

const MAX_MISSES = 16;
const PEEK_MAX = 4096;
const MARK = '[REDACTED]';
const LETTER = /\p{L}/u;
const PATH_VALUE = /["'`]?(?:~(?:\/|$)|\/[\w.-]+(?:[/\s"'`]|$)|\/(?:[\s"'`]|$)|[A-Za-z]:\\)/y;
const HEREDOC = /<<[-~]?[ \t]*["']?([A-Za-z_][A-Za-z0-9_]{0,63})["']?/y;
const BLOCK_HEAD = /[|>][+-]?[0-9]?[+-]?[ \t]*(?:#[^\n]*)?(?=\r?\n|$)/y;
const YAML_PROP = /(?:!{1,2}[\w:./-]*|&[\w-]+)[ \t]*/y;
// What `cat -n`, the Read tool and `grep -n` (`file:12:`, `file-13-`) put before each line.
const GUTTER = /[ \t]*[0-9]{1,8}(?:\t|\u2192|[:|] ?)|[^\s:]{1,200}?[:-][0-9]{1,8}[:-]/y;
const CLOSERS = { '[': ']', '{': '}', '(': ')' };
const CONTINUES = new Set(['or', 'if', 'unless', 'else', 'and']);

const isInline = (c) => c === ' ' || c === '\t' || c === '\r' || c === '\u00a0' || c === '\u3000';
export const isQuote = (c) => c === '"' || c === "'" || c === '`';

const at = (re, text, i) => { re.lastIndex = i; return re.exec(text); };

/** True when a path, not a secret, starts at `i` (`PWD=/Users/ann/project`). */
export const isPathAt = (text, i) => at(PATH_VALUE, text, i) !== null;

/** A reader over one text. `enclosure` is the open quote around the name: `{ q, k }` or null. */
export function createReader(text) {
  const n = text.length;
  const noClose = new Map();
  let misses = 0;

  const skipInline = (i) => { let p = i; while (p < n && isInline(text[p])) p += 1; return p; };
  const lineEndAt = (i) => { const e = text.indexOf('\n', i); return e === -1 ? n : e; };
  /** Backslashes right before `i`, not looking before `from`. */
  const slashes = (i, from) => { let k = i; while (k > from && text[k - 1] === '\\') k -= 1; return i - k; };
  /** With an opening quote behind `k` backslashes, a quote behind `r` closes it when this holds. */
  const closes = (r, k) => r % (2 * (k + 1)) === k;
  const apostrophe = (i) => text[i] === "'" && i > 0 && i + 1 < n && LETTER.test(text[i - 1]) && LETTER.test(text[i + 1]);

  /** Index of the quote that closes `q` (opened behind `k` backslashes) at or after `from`, or -1. */
  function findClose(from, q, k) {
    const key = `${q}${k}`;
    if (noClose.has(key) && noClose.get(key) <= from) return -1;
    let i = text.indexOf(q, from);
    while (i !== -1) {
      if (closes(slashes(i, from), k)) return i;
      i = text.indexOf(q, i + 1);
    }
    noClose.set(key, from);
    return -1;
  }

  /** `{ q, k, open }` when a quote, behind any backslashes, starts at `i`. */
  function quoteAt(i) {
    let p = i;
    while (p < n && text[p] === '\\') p += 1;
    return p < n && isQuote(text[p]) ? { q: text[p], k: p - i, open: p } : null;
  }
  const closesEnclosure = (qt, enc) => Boolean(enc) && qt.q === enc.q && closes(qt.k, enc.k);

  /** To the end of the logical line, or to the enclosing quote. A quote still open at the break is followed. */
  function lineMode(from, enc) {
    let open = null;
    let i = from;
    while (i < n) {
      const c = text[i];
      if (c === '\n') {
        if (!open) return i;
        const close = findClose(open.open + 1, open.q, open.k);
        if (close === -1) return i;
        i = close + 1;
        open = null;
      } else if (c === '\\' || isQuote(c)) {
        const qt = quoteAt(i);
        if (!qt) {
          let e = i;
          while (e < n && text[e] === '\\') e += 1;
          const nl = text[e] === '\r' ? e + 1 : e;
          i = text[nl] === '\n' && (e - i) % 2 === 1 ? nl + 1 : e;
          continue;
        }
        if (open) { if (qt.q === open.q && closes(qt.k, open.k)) open = null; }
        else if (closesEnclosure(qt, enc)) return i;
        else if (!apostrophe(qt.open)) open = qt;
        i = qt.open + 1;
      } else i += 1;
    }
    return n;
  }

  /** The index after the bracket that matches the one at `from`, or -1. */
  function balanced(from) {
    const stack = [];
    let i = from;
    while (i < n) {
      const c = text[i];
      if (CLOSERS[c]) stack.push(CLOSERS[c]);
      else if (c === ']' || c === '}' || c === ')') {
        if (stack.pop() !== c) break;
        if (!stack.length) return i + 1;
      } else if (c === '\\' || isQuote(c)) {
        const qt = quoteAt(i);
        if (qt && !apostrophe(qt.open)) {
          const close = findClose(qt.open + 1, qt.q, qt.k);
          if (close === -1) break;
          i = close;
        } else if (qt) i = qt.open;
      }
      i += 1;
    }
    misses += 1;
    return -1;
  }

  /** `{ indent, start }` of the text of the line at `ls`, after the gutter and the diff sign. */
  function lineShape(ls, gutter, sign) {
    let p = ls;
    if (gutter) { const g = at(GUTTER, text, p); if (g) p += g[0].length; }
    if (sign && (text[p] === '+' || text[p] === '-' || text[p] === ' ')) p += 1;
    const s = p;
    while (p < n && (text[p] === ' ' || text[p] === '\t')) p += 1;
    return { indent: p - s, start: p };
  }

  /** The end of the lines after `lineEnd` that are indented deeper than `base` (or are its list items). */
  function blockEnd(lineEnd, base, list, gutter, sign) {
    let end = lineEnd;
    let pos = lineEnd;
    while (pos < n) {
      const { indent, start } = lineShape(pos + 1, gutter, sign);
      const c = text[start];
      if (start >= n) break;
      if (c === '\n' || c === '\r') { pos = lineEndAt(start); continue; }
      if (!(indent > base || (list && indent === base && c === '-' && /\s/.test(text[start + 1] ?? '\n')))) break;
      pos = lineEndAt(start);
      end = pos;
    }
    return end;
  }

  /** The layout of the line a name sits on: its column, and whether it is the first thing there. */
  function layout(ls, nameStart) {
    const gutter = at(GUTTER, text, ls) !== null && at(GUTTER, text, ls)[0].length <= nameStart - ls;
    const p = gutter ? ls + at(GUTTER, text, ls)[0].length : ls;
    const sign = text[p] === '+' || (text[p] === '-' && (text[p + 1] !== ' ' || text[p + 2] === ' '));
    const first = lineShape(ls, gutter, sign);
    const col = nameStart - (first.start - first.indent);
    const leads = nameStart - first.start <= 64 && /^(?:-[ \t]+)*[\\"'`*]*$/.test(text.slice(first.start, nameStart));
    return { gutter, sign, leads, base: leads ? col - (isQuote(text[nameStart - 1]) ? 1 : 0) : first.indent };
  }

  /** After a closing quote or bracket at `e`: does the value go on (`"a" + "b"`, `'a'"b"`)? */
  function afterClose(e, enc, list) {
    const p = skipInline(e);
    if (p >= n || text[p] === '\n') return e;
    const c = text[p];
    const qt = quoteAt(p);
    if (qt && closesEnclosure(qt, enc)) return e;
    if (c === ',' && list) {
      const next = quoteAt(skipInline(p + 1));
      if (!next || closesEnclosure(next, enc)) return e;
      let i = next.open + 1;
      const stop = Math.min(n, i + PEEK_MAX);
      while (i < stop && !(text[i] === next.q && closes(slashes(i, next.open + 1), next.k))) i += 1;
      if (i >= stop) return e;
      const after = text[skipInline(i + 1)];
      return after === ':' || after === '=' ? e : afterClose(i + 1, enc, list);
    }
    if (',;)}]>&'.includes(c)) return e;
    if (c === '/' && (text[p + 1] === '>' || text[p + 1] === '/')) return e;
    if (p > e) {
      if (c === '#' || c === '-' || c === '$') return e;
      const word = /^[A-Za-z0-9_]+/.exec(text.slice(p, p + 24));
      if (word && !CONTINUES.has(word[0])) return e;
    }
    return lineMode(e, enc);
  }

  /**
   * The span `[start, end)` to redact for the value that follows a separator ending at `i`, or null
   * when it is empty. `ctx`: `{ sep, enc, direct, ls, nameStart }`; `direct` means the enclosing
   * quote opens right before the name, so the whole string is the assignment.
   */
  function value(i, ctx) {
    const first = skipInline(i);
    const span = valueSpan(first, ctx);
    // A YAML tag or anchor before the value may itself be the value (`password: !Abc123`): keep it in.
    const c = text[first];
    return span && ctx.sep === ':' && (c === '!' || c === '&') ? { start: first, end: span.end } : span;
  }

  function valueSpan(i, ctx) {
    const { enc, sep } = ctx;
    let p = i;
    while (text[p] === '\\' && /^\\\r?\n/.test(text.slice(p, p + 3))) p = skipInline(text.indexOf('\n', p) + 1);
    if (p >= n) return null;
    const shape = layout(ctx.ls, ctx.nameStart);
    const deeper = (end, list) => (text[end] === '\n' ? blockEnd(end, shape.base, list, shape.gutter, shape.sign) : end);
    const list = sep === ':' || sep === '=';

    if (text[p] === '\n') {
      if (sep !== ':' && sep !== '=') return null;
      const end = deeper(p, true);
      if (end > p) return { start: p + 1, end };
      // `Your token:` and the value alone on the next line.
      const next = lineShape(p + 1, shape.gutter, shape.sign).start;
      const word = /^[^\s:=]{6,}(?=\s*(?:\n|$))/.exec(text.slice(next, Math.min(lineEndAt(next), next + PEEK_MAX)));
      return word ? { start: next, end: next + word[0].length } : null;
    }

    for (let prop = at(YAML_PROP, text, p); sep === ':' && prop && prop[0]; prop = at(YAML_PROP, text, p)) {
      p += prop[0].length;
      if (p >= n || text[p] === '\n') return { start: i, end: deeper(Math.min(p, n), true) };
    }
    if (at(BLOCK_HEAD, text, p)) return { start: p, end: deeper(lineEndAt(p), false) };

    const hd = at(HEREDOC, text, p);
    if (hd) {
      const re = new RegExp(`\\n[ \\t]*${hd[1]}(?![A-Za-z0-9_])`, 'g');
      const m = misses < MAX_MISSES ? at(re, text, p + hd[0].length) : null;
      if (!m) misses += 1;
      return { start: p, end: m ? m.index + m[0].length : n };
    }

    const qt = quoteAt(p);
    if (qt && closesEnclosure(qt, enc)) {
      const go = afterClose(qt.open + 1, null, false);
      return go > qt.open + 1 ? { start: qt.open + 1, end: go } : null;
    }
    if (qt) {
      const triple = qt.k === 0 && text.startsWith(qt.q.repeat(3), qt.open);
      const start = qt.open + (triple ? 3 : 1);
      const close = triple ? text.indexOf(qt.q.repeat(3), start) : findClose(start, qt.q, qt.k);
      if (close === -1) return { start, end: n };
      const past = close + (triple ? 3 : 1);
      const go = afterClose(past, enc, list);
      const inner = close - slashes(close, start) % (2 * (qt.k + 1));
      return go > past ? { start, end: go } : { start, end: inner };
    }
    if (text.startsWith(MARK, p)) {
      // Already redacted and closed by a bracket; anything else after the marker is still the value.
      const e = p + MARK.length;
      if (e >= n || ')}]'.includes(text[e])) return { start: p, end: e };
    } else if (CLOSERS[text[p]]) {
      const close = misses < MAX_MISSES ? balanced(p) : n;
      if (close !== -1) return { start: p, end: close === n ? n : afterClose(close, enc, false) };
    }
    if (ctx.direct) {
      const close = findClose(p, enc.q, enc.k);
      if (close !== -1) {
        const past = close + 1;
        const go = afterClose(past, null, false);
        return { start: p, end: go > past ? go : close - slashes(close, p) % (2 * (enc.k + 1)) };
      }
    }
    let end = lineMode(p, enc);
    const last = text.slice(Math.max(p, end - 8), end).trimEnd().at(-1);
    if (text[end] === '\n' && ((sep === ':' && shape.leads) || (last && '=+(|?&'.includes(last)))) end = deeper(end, sep === ':');
    return { start: p, end };
  }

  return { value, lineMode, findClose, quoteAt };
}
