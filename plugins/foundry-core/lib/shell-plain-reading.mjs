/**
 * A command with only the words the shell hands to its programs (ROADMAP M95).
 *
 * Some of what stands on a command line is for the shell and never reaches a program.
 * plainReading() writes the same command without it. The gate judges that text BESIDE the text as
 * typed and denies when either writes, so a mistake here can only add a refusal.
 *
 * One pass over the text, linear in its length. Node standard library only.
 */

const WORD_END = /[\s;&|()<>`]/;
const DELIMITER = /^<<-?[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([\w.+-]+))/;
const DESCRIPTOR = /^(?:\d+|\{\w+\})$/;

/** The index after the bodies of the heredocs `delims`, whose first line starts at `from`. */
function afterBodies(s, from, delims) {
  let at = from;
  for (const delim of delims) {
    for (let done = false; !done && at < s.length;) {
      const nl = s.indexOf('\n', at);
      const end = nl === -1 ? s.length : nl;
      done = s.slice(at, end).replace(/^\t+/, '') === delim;
      at = nl === -1 ? s.length : nl + 1;
    }
  }
  return at;
}

/** `command` as the shell reads it; `pwsh` when it is PowerShell, where a backslash escapes nothing. */
export function plainReading(command, { pwsh = false } = {}) {
  const s = String(command);
  if (!/[#<\\{}]/.test(s)) return s;
  const out = [];
  const open = []; // '"', "'", '`', '(' or '{' (a parameter expansion), innermost last
  let wordAt = -1; // where the current unquoted word starts in `s`, and in `out`
  let outAt = 0;
  let delims = [];
  const put = (text) => { out.push(text); };
  const begin = (i) => { if (wordAt === -1) { wordAt = i; outAt = out.length; } };
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const top = open[open.length - 1];
    if (top === "'") { if (ch === "'") open.pop(); put(ch); i += 1; continue; }
    if (ch === '\\' && !pwsh) {
      if (s[i + 1] !== '\n') { begin(i); put(s.slice(i, i + 2)); }
      i += 2; // a backslash at the end of a line joins it to the next one
      continue;
    }
    if (ch === '$' && s[i + 1] === '(') { begin(i); put('$('); open.push('('); wordAt = -1; i += 2; continue; }
    if (ch === '$' && s[i + 1] === '{') { begin(i); put('${'); open.push('{'); i += 2; continue; }
    if (ch === '`' && !pwsh) { if (top === '`') open.pop(); else open.push('`'); put(ch); wordAt = -1; i += 1; continue; }
    if (ch === '"') { begin(i); if (top === '"') open.pop(); else open.push('"'); put(ch); i += 1; continue; }
    if (top === '"') { put(ch); i += 1; continue; }
    if (ch === '$' && s[i + 1] === "'" && !pwsh) {
      let j = i + 2;
      while (j < s.length && s[j] !== "'") j += s[j] === '\\' ? 2 : 1;
      begin(i); put(s.slice(i, j + 1)); i = j + 1;
      continue;
    }
    if (ch === "'") { begin(i); open.push("'"); put(ch); i += 1; continue; }
    if (top === '{') { if (ch === '}') open.pop(); put(ch); i += 1; continue; }
    if (ch === '#' && wordAt === -1) { while (i < s.length && s[i] !== '\n' && !(s[i] === '`' && top === '`')) i += 1; continue; }
    if (ch === '}' && wordAt === -1 && (i + 1 >= s.length || WORD_END.test(s[i + 1]))) { put('; }'); i += 1; continue; }
    if (ch === '<' && s[i + 1] !== '(') {
      if (wordAt !== -1 && DESCRIPTOR.test(s.slice(wordAt, i))) out.length = outAt;
      const m = s[i + 1] === '<' && s[i + 2] !== '<' ? DELIMITER.exec(s.slice(i, i + 300)) : null;
      if (m) delims.push(m[1] ?? m[2] ?? m[3]);
      const op = m ? m[0] : /^<{1,3}[>&]?/.exec(s.slice(i, i + 4))[0];
      put(` ${op}`); wordAt = -1; i += op.length;
      continue;
    }
    if (ch === '>' && wordAt !== -1 && s[wordAt] === '{' && DESCRIPTOR.test(s.slice(wordAt, i))) { out.length = outAt; put(' '); }
    if (ch === '(') open.push('(');
    if (ch === ')' && top === '(') open.pop();
    if (WORD_END.test(ch)) wordAt = -1; else begin(i);
    put(ch);
    i += 1;
    if (ch === '\n' && delims.length) {
      const end = afterBodies(s, i, delims);
      put(s.slice(i, end)); i = end; delims = [];
    }
  }
  return out.join('');
}
