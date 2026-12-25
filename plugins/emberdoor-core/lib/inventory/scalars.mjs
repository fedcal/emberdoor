/**
 * The value side of a declaration: where it ends, and whether something is there. A value is looked
 * at and never returned. Every function here reads its text once. Pure; no I/O.
 */

/** Characters no declaration needs; a line that holds one is not understood. */
export const ODD = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\uFFFD]/;

/** Lines, for files of any system; a file with no line feed at all may be an old Mac one. */
export const linesOf = (text) => (text.includes('\n') ? text.split(/\r?\n/) : text.split('\r'));

/** The index of the quote that closes `s`, from `from` on, or -1. `doubled`: YAML writes `''` for one quote. */
export function closing(s, quote, from = 0, { doubled = false } = {}) {
  for (let i = from; i < s.length; i += 1) {
    if (s[i] === '\\' && quote !== "'") i += 1;
    else if (s[i] === quote) {
      if (doubled && quote === "'" && s[i + 1] === "'") i += 1;
      else return i;
    }
  }
  return -1;
}

/** `s` up to a comment: a `#` at the start or after a space. */
export function uncomment(s) {
  for (let i = s.indexOf('#'); i !== -1; i = s.indexOf('#', i + 1)) if (i === 0 || s[i - 1] === ' ' || s[i - 1] === '\t') return s.slice(0, i).trim();
  return s.trim();
}

/** Whether nothing but a comment follows. */
export const isEnd = (s) => uncomment(s) === '' || s.startsWith('#');

/** `present`, `empty` or `reference` (it only names another variable), for a value without its quotes. */
export function stateOf(bare, { literal = false } = {}) {
  if (bare === '') return 'empty';
  if (literal) return 'present';
  if (/^\$(?:[A-Za-z_]\w*|\{[A-Za-z_]\w*\})$/.test(bare)) return 'reference';
  if (/^\$\{\{[^{}'"]*\}\}$/.test(bare)) return 'reference'; // a workflow expression with no literal in it
  return 'present';
}

/**
 * The state of a YAML value written on one line, `null` when it is not understood, or `open` when
 * its quote does not close there.
 */
export function yamlState(raw) {
  const s = raw.trim();
  if (s === '' || s.startsWith('#')) return 'empty';
  if (s[0] === '"' || s[0] === "'") {
    const end = closing(s, s[0], 1, { doubled: true });
    if (end === -1) return 'open';
    return isEnd(s.slice(end + 1)) ? stateOf(s.slice(1, end)) : null;
  }
  const bare = uncomment(s);
  if (bare === '~' || bare === 'null') return 'empty';
  if (/^[|>&*!{[]/.test(bare)) return 'present';
  return /:(?:\s|$)/.test(bare) ? null : stateOf(bare);
}
