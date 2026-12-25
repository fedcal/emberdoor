/**
 * A shell line made plain before it is split into commands (ROADMAP M94, review findings H2, N6).
 *
 * The tokenizer (lib/switchboard-write.mjs) splits on separators and quotes. It does not know a
 * comment, a here-document, a line continued with a backslash or a substitution, and text inside
 * any of them must never be taken for a command that ran. This pass removes what is certainly not
 * a command of the line (comments, the bodies of here-documents, the inside of `$( … )`) and names
 * a hazard for what it cannot follow. A line with a hazard proves nothing about any command in it.
 *
 * One pass over the characters, no backtracking. Node standard library only.
 */
import { SUBST } from './switchboard-write.mjs';

/** What may follow a here-document's delimiter word; anything else is a word bash reads longer than we do. */
const ENDS_WORD = new Set([undefined, ' ', '\t', '\n', ';', '|', '&', '<', '>', ')']);
const DELIMITER = /^<<(-?)[ \t]{0,64}(?:'(\w{1,64})'|"(\w{1,64})"|\\(\w{1,64})|(\w{1,64}))/;

/** Stands for a `( … )` group in the text; the index of the group follows it. A private character: no command is spelled with it. */
export const GROUP = '\uE0A1';

/**
 * @param {string} raw
 * @param {{shell?: 'bash'|'powershell'}} [options]
 * @returns {{text: string, bodies: string[], quoted: boolean[], inner: string[], groups: string[], hazard: string|null}}
 * text: the line without comments, continuations, here-document bodies and substitutions (each
 * substitution leaves one SUBST character); with a hazard, the line as it was. bodies: the
 * here-documents, in order; quoted: whether each delimiter was quoted, so that no substitution in it runs. inner: the text inside each outermost substitution, which can still
 * write a file. groups: the text inside each outermost `( … )` that stands where a command starts;
 * it is a line of its own that runs with the state of this one.
 */
export function plainLine(raw, { shell = 'bash' } = {}) {
  const s = String(raw ?? '').replace(/\r\n/g, '\n');
  const posix = shell !== 'powershell';
  const escape = posix ? '\\' : '`';
  const bodies = [];
  const quoted = [];
  const inner = [];
  const groups = [];
  let out = '';
  let hazard = null;
  let waiting = [];
  const problem = (what) => { hazard = hazard ?? what; };

  /** Skip the bodies that start after the newline at `i`; returns the index of the last character consumed. */
  const skipBodies = (i) => {
    let at = i;
    for (const { word, dash, literal, lost } of waiting) {
      const lines = [];
      for (;;) {
        if (at >= s.length) { problem('a here-document that never ends'); break; }
        const nl = s.indexOf('\n', at + 1);
        const line = s.slice(at + 1, nl < 0 ? s.length : nl);
        at = nl < 0 ? s.length : nl;
        if ((dash ? line.replace(/^\t+/, '') : line) === word) break;
        lines.push(line);
      }
      // One inside a substitution or a group belongs to that text, which is read on its own.
      if (lost) continue;
      bodies.push(lines.join('\n'));
      quoted.push(literal);
    }
    waiting = [];
    return at;
  };

  // Contexts: 'top', 'dq' (double quotes), 'sub' (inside `$( … )`, whose text is dropped).
  const stack = [{ kind: 'top', depth: 0 }];
  const dropped = () => stack.some((c) => c.kind === 'sub');
  const put = (text) => { if (!dropped()) out += text; };
  let wordStart = true;
  /** Does a command start here? Only blanks since the start of the line or the last separator. */
  const commandStarts = () => /(?:^|[;\n|]|&&)[ \t]*$/.test(out.slice(-200));
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    const here = stack[stack.length - 1];
    if (ch === escape) {
      if (s[i + 1] === '\n') { i += 1; continue; } // the line goes on
      if (here.kind === 'top' && s[i + 1] === undefined) { problem('a line that ends in an escape'); break; }
      // PowerShell: the escaped character is text, so it must not act as a quote or a separator below.
      put(posix ? ch + (s[i + 1] ?? '') : /[\w./:-]/.test(s[i + 1] ?? '') ? s[i + 1] : '_');
      i += 1;
      wordStart = false;
      continue;
    }
    if (here.kind === 'dq') {
      if (ch === '"') { stack.pop(); put(ch); continue; }
      if (ch === '$' && s[i + 1] === '(') { put(SUBST); stack.push({ kind: 'sub', depth: 1, from: i + 2 }); i += 1; wordStart = true; continue; }
      if (posix && ch === '`') { problem('a command substitution'); break; }
      put(ch);
      continue;
    }
    if (ch === '"') { stack.push({ kind: 'dq' }); put(ch); wordStart = false; continue; }
    if (ch === "'") {
      // `$'…'` knows escapes; a plain single quote ends at the next one, whatever comes before it.
      const ansi = posix && s[i - 1] === '$';
      let j = i + 1;
      while (j < s.length && s[j] !== "'") j += ansi && s[j] === '\\' ? 2 : 1;
      if (j >= s.length) { problem('a quote that never ends'); break; }
      put(s.slice(i, j + 1));
      i = j;
      wordStart = false;
      continue;
    }
    if (ch === '#' && wordStart) {
      const nl = s.indexOf('\n', i);
      if (nl < 0) break;
      i = nl - 1;
      continue;
    }
    if (ch === '<' && s[i + 1] === '#') { problem('a block comment'); break; }
    if (ch === '<' && s[i + 1] === '<') {
      if (!posix) { problem('a here-document'); break; }
      if (s[i + 2] === '<') { put('<<<'); i += 2; wordStart = true; continue; }
      const m = DELIMITER.exec(s.slice(i, i + 140));
      if (!m || !ENDS_WORD.has(s[i + m[0].length])) { problem('a here-document'); break; }
      waiting.push({ word: m[2] ?? m[3] ?? m[4] ?? m[5], dash: m[1] === '-', literal: m[5] === undefined, lost: dropped() });
      put('<<EOF');
      i += m[0].length - 1;
      wordStart = false;
      continue;
    }
    if (ch === '`') { problem('a command substitution'); break; }
    if (ch === '$' && s[i + 1] === '(') {
      put(SUBST);
      stack.push({ kind: 'sub', depth: 1, from: i + 2 });
      i += 1;
      wordStart = true;
      continue;
    }
    if (ch === '(' || ch === ')') {
      if (here.kind !== 'sub') {
        if (!posix || ch === ')' || s[i + 1] === '(' || !commandStarts()) { problem('a subshell or a function'); break; }
        put(`${GROUP}${groups.length} `);
        stack.push({ kind: 'sub', depth: 1, from: i + 1, group: true });
        wordStart = true;
        continue;
      }
      here.depth += ch === '(' ? 1 : -1;
      if (here.depth === 0) {
        stack.pop();
        if (!dropped()) (here.group ? groups : inner).push(s.slice(here.from, i));
        if (here.group && !/^[ \t]*(?:$|[;\n|&)]|\d?[<>])/.test(s.slice(i + 1, i + 200))) { problem('a subshell or a function'); break; }
        wordStart = here.group === true;
      } else wordStart = true;
      continue;
    }
    put(ch);
    if (ch === '\n' && waiting.length) { i = skipBodies(i); wordStart = true; continue; }
    wordStart = /[\s;&|]/.test(ch);
  }
  if (!hazard && stack.length > 1) problem(stack.some((c) => c.kind === 'sub') ? 'a substitution that never ends' : 'a quote that never ends');
  if (waiting.length) problem('a here-document that never ends');
  return { text: hazard ? s : out, bodies, quoted, inner, groups, hazard };
}
