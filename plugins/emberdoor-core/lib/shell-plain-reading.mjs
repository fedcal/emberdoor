/**
 * A command with only the words the shell hands to its programs (ROADMAP M95).
 *
 * Some of what stands on a command line is for the shell and never reaches a program.
 * readShell() writes the same command without it. The gate judges that text BESIDE the text as
 * typed and denies when either writes, so a mistake here can only add a refusal. Where a quote or a
 * heredoc never ends the reading is `lost`, and the gate denies a command that names a layer.
 *
 * One pass over the text, linear in its length. Node standard library only.
 */

const WORD_END = /[\s;&|()<>`]/;
const DESCRIPTOR = /^(?:\d+|\{\w+\})$/;

/** The end word of the heredoc whose `<<` is at `from`, read as the shell reads a word, or null. */
function endWord(s, from) {
  const tabs = s[from + 2] === '-';
  let i = from + (tabs ? 3 : 2);
  while (s[i] === ' ' || s[i] === '\t') i += 1;
  const start = i;
  let word = '';
  let quoted = false;
  while (i < s.length && !WORD_END.test(s[i])) {
    const ch = s[i];
    if (ch === "'" || ch === '"') {
      const close = s.indexOf(ch, i + 1);
      const part = close === -1 ? '\n' : s.slice(i + 1, close);
      if (/[\n\\]/.test(part)) return null;
      word += part; quoted = true; i = close + 1;
    } else if (ch === '\\') {
      if (s[i + 1] === undefined || s[i + 1] === '\n') return null;
      word += s[i + 1]; quoted = true; i += 2;
    } else if (ch === '$' && /['"({]/.test(s[i + 1] ?? '')) return null;
    else { word += ch; i += 1; }
  }
  return i === start || s[i] === '`' ? null : { tabs, word, quoted, end: i };
}

/** The bodies of the heredocs `delims` from `from` on, each ended by its `name`: `{ text, end }`, or null when one never ends. */
function readBodies(s, from, delims) {
  let at = from;
  let text = '';
  for (const { tabs, word, name } of delims) {
    for (;;) {
      if (at >= s.length) return null;
      const nl = s.indexOf('\n', at);
      const end = nl === -1 ? s.length : nl;
      const line = s.slice(at, end);
      const rest = nl === -1 ? '' : '\n';
      at = end + rest.length;
      const bare = tabs ? line.replace(/^\t+/, '') : line;
      if (bare === word) { text += line.slice(0, line.length - bare.length) + name + rest; break; }
      text += line + rest;
    }
  }
  return { text, end: at };
}

export const plainReading = (command, options) => readShell(command, options).text;

/**
 * `command` as the shell reads it: `{ text, lost }`. `pwsh` when it is PowerShell, where a
 * backslash escapes nothing. An end word that is more than letters and digits gets a plain name in
 * `text`, so that the next reader finds the end of the body.
 */
export function readShell(command, { pwsh = false } = {}) {
  const s = String(command);
  if (!/[#<\\{}]/.test(s)) return { text: s, lost: false };
  let lost = false;
  let names = 0;
  const nameFor = (word) => {
    if (/^\w+$/.test(word)) return word;
    do names += 1; while (s.includes(`END_${names}`));
    return `END_${names}`;
  };
  const out = [];
  // '"', "'", '`', '(', '{' (a parameter expansion), '((' (arithmetic) or 'a' (a parenthesis in it), innermost last
  const open = [];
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
    const sums = s[i + 1] === '(' && s[i + 2] === '(' && !pwsh;
    if (ch === '$' && s[i + 1] === '(') { begin(i); put(sums ? '$((' : '$('); open.push(sums ? '((' : '('); wordAt = -1; i += sums ? 3 : 2; continue; }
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
    // Inside "${…}" a single quote is a character like any other.
    if (ch === "'" && !(top === '{' && open[open.length - 2] === '"')) { begin(i); open.push("'"); put(ch); i += 1; continue; }
    if (top === '((' || top === 'a') {
      // Numbers and shifts: no comment, no redirection, no heredoc.
      put(ch); i += 1;
      if (ch === '(') open.push('a');
      else if (ch === ')') {
        open.pop();
        if (top === '((' && s[i] === ')') { put(')'); i += 1; } else if (top === '((') open.push('('); // `((a); b)`: two subshells
      }
      wordAt = -1;
      continue;
    }
    if (top === '{') { if (ch === '}') open.pop(); put(ch); i += 1; continue; }
    if (ch === '#' && wordAt === -1) { while (i < s.length && s[i] !== '\n' && !(s[i] === '`' && top === '`')) i += 1; continue; }
    if (ch === '}' && wordAt === -1 && (i + 1 >= s.length || WORD_END.test(s[i + 1]))) { put('; }'); i += 1; continue; }
    if (ch === '<' && s[i + 1] !== '(') {
      if (wordAt !== -1 && DESCRIPTOR.test(s.slice(wordAt, i))) out.length = outAt;
      const heredoc = s[i + 1] === '<' && s[i + 2] !== '<' && !pwsh;
      const delim = heredoc ? endWord(s, i) : null;
      wordAt = -1;
      if (delim) {
        const name = nameFor(delim.word);
        delims.push({ ...delim, name });
        put(name === delim.word && /^<<-?[ \t]*(['"]?)\w+\1$/.test(s.slice(i, delim.end)) ? ` ${s.slice(i, delim.end)}` : ` <<${delim.tabs ? '-' : ''}${delim.quoted ? `'${name}'` : name}`);
        i = delim.end;
        continue;
      }
      if (heredoc) lost = true;
      const op = /^<{1,3}[>&]?/.exec(s.slice(i, i + 4))[0];
      put(` ${op}`); i += op.length;
      continue;
    }
    if (ch === '>' && wordAt !== -1 && s[wordAt] === '{' && DESCRIPTOR.test(s.slice(wordAt, i))) { out.length = outAt; put(' '); }
    if (ch === '(' && s[i + 1] === '(' && wordAt === -1 && !pwsh) { put('(('); open.push('(('); i += 2; continue; }
    if (ch === '(') open.push('(');
    if (ch === ')' && top === '(') open.pop();
    if (WORD_END.test(ch)) wordAt = -1; else begin(i);
    put(ch);
    i += 1;
    if (ch === '\n' && delims.length) {
      const bodies = readBodies(s, i, delims);
      if (!bodies) lost = true;
      put(bodies ? bodies.text : s.slice(i)); i = bodies ? bodies.end : s.length; delims = [];
    }
  }
  return { text: out.join(''), lost: lost || delims.length > 0 || open.some((o) => o !== '(') };
}
