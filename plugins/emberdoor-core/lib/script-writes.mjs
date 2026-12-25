/**
 * Which files a script given to an interpreter on the command line writes (ROADMAP M94, review of
 * 2026-12-24, R2). `python3 - <<'X' … open('README.md', 'w') … X` edits a README, and it was read as
 * an edit of code because nothing looked at the path.
 *
 * It reads literal paths, and follows a name only to literals: `p = 'a.md'`, `for p in ['a.md',
 * 'b.md']`, the argument of a function the script defines and calls, `Path('docs') / 'a.md'`. It
 * runs nothing and guesses nothing: a path from the environment, a glob or a computation, or an
 * argument the line does not spell out, is unknown, and one unknown write makes the script a write of files not known.
 *
 * Python and JavaScript. Bounded: a longer script, or one with more calls, is unknown. Pure
 * functions. Node standard library only.
 */
export const MAX_SCRIPT = 20_000;
const MAX_CALLS = 100;
const MAX_DEPTH = 6;
const MAX_VALUES = 200;

/** Calls that write the file(s) their first arguments name: how many of them. */
const FUNCTIONS = {
  writeFileSync: 1, writeFile: 1, appendFileSync: 1, appendFile: 1, unlinkSync: 1, unlink: 1, rmSync: 1, truncateSync: 1, truncate: 1, writeTextFile: 1, writeTextFileSync: 1,
  createWriteStream: 1, renameSync: 2, rename: 2, renames: 2, copyFileSync: 2, copyFile: 2, remove: 1, replace: 2, copy: 2, copy2: 2, copyfile: 2, move: 2, rmtree: 1,
};
const METHODS = new Set(['write_text', 'write_bytes', 'unlink', 'rename', 'replace', 'truncate']);
const MODULES = /(?:^|[^\w.])(?:os|fs|fsp|fsPromises|promises|shutil|Deno|fs\.promises)$/;
/** Names that make directories or write to a handle `open` gave: they name no file of their own. */
const NO_FILE = /^(?:mkdir\w*|rmdir\w*|makedirs|write|writelines|writable|written|writer|writers)$/;
const WRITE_NAME = /\b(write\w*|appendFile\w*|unlink\w*|rename\w*|rmSync|rmtree|rmdir\w*|mkdir\w*|copyFile\w*|truncate\w*|createWriteStream|copy2?|copyfile|copytree|move|remove|replace)\s*\(/g;
/** A name as it is, inside a pattern. */
const asText = (name) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
const LEAVES = /\bchdir\s*\(/;

const blank = (s, i) => { let j = i; while (j < s.length && /\s/.test(s[j])) j += 1; return j; };

/** A string literal at `i`: its value (null when it interpolates) and where it ends; null when there is none. */
function literalAt(s, i) {
  const m = /^([rbuf]{0,2})('''|"""|'|"|`)/i.exec(s.slice(i, i + 5));
  if (!m) return null;
  const quote = m[2];
  const from = i + m[0].length;
  let j = from;
  while (j < s.length && !s.startsWith(quote, j)) j += s[j] === '\\' ? 2 : 1;
  if (j >= s.length) return null;
  const value = s.slice(from, j);
  const open = (/f/i.test(m[1]) && value.includes('{')) || (quote === '`' && value.includes('${'));
  return { value: open || value.includes('\\') ? null : value, end: j + quote.length };
}

/** The end of the expression at `i`: the next `,`, closing bracket, `;` or newline outside brackets and strings. */
function skip(s, i) {
  let depth = 0;
  let j = i;
  while (j < s.length) {
    const lit = literalAt(s, j);
    if (lit) { j = lit.end; continue; }
    const ch = s[j];
    if ('([{'.includes(ch)) depth += 1;
    else if (')]}'.includes(ch)) { if (depth === 0) return j; depth -= 1; } else if (depth === 0 && ',;\n'.includes(ch)) return j;
    j += 1;
  }
  return j;
}

/** Where the items of a bracketed list start; `at`: the index after its opening bracket. */
function items(s, at) {
  const starts = [];
  let j = blank(s, at);
  while (j < s.length && !')]}'.includes(s[j]) && starts.length < MAX_VALUES) {
    starts.push(j);
    let end = skip(s, j);
    while (s[end] === '\n' || s[end] === ';') end = skip(s, end + 1);
    j = s[end] === ',' ? blank(s, end + 1) : end;
  }
  return { starts, end: j };
}

const product = (a, b, join) => (a === null || b === null || a.length * b.length > MAX_VALUES ? null : a.flatMap((x) => b.map((y) => join(x, y))));

/** Reads the values an expression can have; null means it cannot be known. */
class Reader {
  constructor(script, argv = []) { this.s = script; this.argv = argv; this.names = new Map(); }

  /** The values of the expression at `i`. */
  value(i, depth = 0) {
    if (depth > MAX_DEPTH) return null;
    let { values, end } = this.term(blank(this.s, i), depth);
    for (let n = 0; n < 8 && values !== null; n += 1) {
      const j = end + (/^[ \t]*/.exec(this.s.slice(end, end + 20))[0].length);
      const op = this.s[j];
      if (op === undefined || ',;\n)]}#:'.includes(op)) return values;
      if (op !== '+' && op !== '/') return null; // a member, a call, a condition: not a literal any more
      const next = this.term(blank(this.s, j + 1), depth);
      values = product(values, next.values, op === '+' ? (x, y) => x + y : (x, y) => `${x.replace(/\/$/, '')}/${y}`);
      end = next.end;
    }
    return null;
  }

  term(i, depth) {
    const lit = literalAt(this.s, i);
    if (lit) return { values: lit.value === null ? null : [lit.value], end: lit.end };
    const name = /^[A-Za-z_$][\w$.]{0,80}/.exec(this.s.slice(i, i + 90))?.[0];
    if (!name) return { values: null, end: i };
    const after = i + name.length;
    const nth = /^(?:sys|process)\.argv$/.test(name) ? /^\[(\d)\]/.exec(this.s.slice(after, after + 3)) : null;
    if (nth) return { values: typeof this.argv[Number(nth[1])] === 'string' ? [this.argv[Number(nth[1])]] : null, end: after + 3 };
    if (this.s[after] !== '(') return { values: name.includes('.') ? null : this.named(name, depth + 1), end: after };
    const { starts, end } = items(this.s, after + 1);
    if (!/^(?:(?:pathlib\.)?(?:Pure)?(?:Posix)?Path|str|(?:os\.)?path\.join|join)$/.test(name) || !starts.length) return { values: null, end: end + 1 };
    const parts = starts.map((at) => this.value(at, depth + 1));
    return { values: parts.reduce((a, b) => product(a, b, (x, y) => (y.startsWith('/') ? y : `${x.replace(/\/$/, '')}/${y}`))), end: end + 1 };
  }

  /** Every value a name is given anywhere in the script; null when one of them is not a literal. */
  named(name, depth) {
    if (this.names.has(name)) return this.names.get(name);
    this.names.set(name, null); // a name defined by itself is not known
    const found = depth > MAX_DEPTH ? null : this.definitions(name, depth);
    this.names.set(name, found);
    return found;
  }

  definitions(name, depth) {
    const { s } = this;
    const id = asText(name);
    const values = [];
    const take = (v) => { if (v === null || values.length + v.length > MAX_VALUES) return false; values.push(...v); return true; };
    // Given a value in a way that is not read here: `a, p = …`, `p += …`, `(p := …)`, `with … as p`, `except … as p`.
    const several = new RegExp(`(?:^|[\\n;:])[ \\t]*(?:[\\w$]{1,80}\\s*,\\s*){0,20}${id}\\s*(?:,\\s*[\\w$*]{1,80}\\s*){0,20}=[^=]`, 'g');
    const tuples = [...s.matchAll(several)].filter((m) => m[0].includes(','));
    if (tuples.length) return tuples.length === 1 ? this.unpacked(name, id, tuples[0], depth) : null;
    if (new RegExp(`(?<![\\w$.])${id}\\s*(?:[-+*/|&%]|:)=|\\bas\\s+${id}\\b`).test(s)) return null;
    for (const m of s.matchAll(new RegExp(`(?<![\\w$.])${id}\\s*(?::\\s*\\w{1,40}\\s*)?=(?![=>])`, 'g'))) {
      if (/[(,]\s*$/.test(s.slice(Math.max(0, m.index - 40), m.index))) {
        if (/\b(?:const|let|var)\s/.test(s)) return null; // JavaScript: `let a = 1, p = q`
        continue; // Python: a keyword argument
      }
      if (!take(this.value(m.index + m[0].length, depth))) return null;
    }
    for (const m of s.matchAll(/\bfor\s*\(?\s*(?:const\s|let\s|var\s)?\s*([\w$,\s[\]()]{1,200}?)\s+(?:in|of)\s+/g)) {
      const targets = m[1].replace(/[[\]()\s]/g, '').split(',');
      const at = targets.indexOf(name);
      if (at >= 0 && !take(this.listed(m.index + m[0].length, targets.length > 1 ? at : null, depth))) return null;
    }
    // A parameter of a function the script defines: what its calls pass.
    for (const m of s.matchAll(/\b(?:def|function)\s+([A-Za-z_$][\w$]{0,80})\s*\(([^()]{0,400})\)|(?:const|let|var)\s+([A-Za-z_$][\w$]{0,80})\s*=\s*(?:async\s*)?\(([^()]{0,400})\)\s*=>/g)) {
      const at = (m[2] ?? m[4]).split(',').findIndex((p) => new RegExp(`^\\s*${id}\\s*(?:[:=]|$)`).test(p));
      if (at >= 0 && !take(this.passed(m[1] ?? m[3], at, depth))) return null;
    }
    if (new RegExp(`(?:\\blambda\\b[^:\\n]{0,100}|\\(\\s*)\\b${id}\\s*(?::|\\)?\\s*=>)|(?<![\\w$])${id}\\s*=>`).test(s)) return null;
    return values.length ? values : null;
  }

  /** The value `a, b = X, Y` or `a, b = sys.argv[1:]` gives a name, when nothing else sets it. */
  unpacked(name, id, m, depth) {
    const { s } = this;
    const targets = m[0].replace(/^[\s;:]+/, '').replace(/\s*=[^=]$/, '').split(',').map((t) => t.trim());
    const alone = [...s.matchAll(new RegExp(`(?<![\\w$.])${id}\\s*(?::\\s*\\w{1,40}\\s*)?[-+*/|&%:]?=(?![=>])`, 'g'))].length - (targets.at(-1) === name ? 1 : 0);
    if (alone > 0 || targets.some((t) => t.startsWith('*')) || new RegExp(`\\bas\\s+${id}\\b|\\bfor\\b[^\\n:]{0,200}\\b${id}\\b|\\b(?:def|lambda|function)\\b[^\\n:]{0,200}\\b${id}\\b`).test(s)) return null;
    const at = targets.indexOf(name);
    const from = m.index + m[0].length - 1;
    const rest = /^\s*sys\.argv\[(\d):\][ \t]*(?=$|[\n;#])/.exec(s.slice(from, from + 200));
    if (rest) { const v = this.argv[Number(rest[1]) + at]; return typeof v === 'string' ? [v] : null; }
    const starts = [blank(s, from)];
    for (let end = skip(s, starts[0]); s[end] === ',' && starts.length < MAX_VALUES; end = skip(s, starts.at(-1))) starts.push(blank(s, end + 1));
    return starts.length === targets.length ? this.value(starts[at], depth) : null;
  }

  /** The items of a literal list at `i`; of each item, the one at `part` when a loop takes items apart. */
  listed(i, part, depth) {
    const { s } = this;
    const name = /^[A-Za-z_$][\w$]{0,80}(?=\s*[:)\n])/.exec(s.slice(i, i + 90))?.[0];
    if (name) {
      const defs = [...s.matchAll(new RegExp(`(?<![\\w$.])${asText(name)}\\s*=(?![=>])\\s*`, 'g'))];
      return defs.length === 1 && depth < MAX_DEPTH && '[('.includes(s[defs[0].index + defs[0][0].length]) ? this.listed(defs[0].index + defs[0][0].length, part, depth + 1) : null;
    }
    if (s[i] !== '[' && s[i] !== '(') return null;
    const { starts, end } = items(s, i + 1);
    if (starts.length >= MAX_VALUES || !/^[\])]\s*(?:$|[:)\n;])/.test(s.slice(end, end + 20))) return null;
    const out = [];
    for (const at of starts) {
      const from = part === null ? at : '[('.includes(s[at]) ? items(s, at + 1).starts[part] : undefined;
      const v = from === undefined ? null : this.value(from, depth);
      if (v === null) return null;
      out.push(...v);
    }
    return out;
  }

  /** What every call of `fn` passes as its argument number `at`. */
  passed(fn, at, depth) {
    const out = [];
    for (const m of this.s.matchAll(new RegExp(`(?<![\\w$.])${asText(fn)}\\s*\\(`, 'g'))) {
      if (/\b(?:def|function)\s+$/.test(this.s.slice(Math.max(0, m.index - 20), m.index))) continue;
      const from = items(this.s, m.index + m[0].length).starts[at];
      const v = from === undefined ? null : this.value(from, depth);
      if (v === null) return null;
      out.push(...v);
    }
    return out;
  }
}

/** Does an `open` at these arguments write? null when its mode is not a literal. */
function opensToWrite(s, starts, method) {
  const modes = starts.slice(method ? 0 : 1).filter((at, n) => n === 0 || /^mode\s*=/.test(s.slice(at, at + 12)));
  for (const at of modes) {
    const from = /^mode\s*=\s*/.exec(s.slice(at, at + 20))?.[0].length ?? 0;
    if (!from && /^[a-z_]+\s*=[^=]/.test(s.slice(at, at + 40))) continue; // encoding='utf-8'
    const lit = literalAt(s, at + from);
    if (!lit || lit.value === null) return null;
    return /[wax+]/.test(lit.value);
  }
  return false;
}

/** `os.unlink(f.name)`, where `f` is a temporary file and nothing else in the script. */
function isTemporary(s, at) {
  const name = /^([A-Za-z_]\w{0,60})\.name\s*\)/.exec(s.slice(at, at + 80))?.[1];
  if (!name) return false;
  const bound = s.match(new RegExp(`\\bas\\s+${name}\\b|(?<![\\w.])${name}\\s*=(?!=)`, 'g')) ?? [];
  return bound.length > 0 && bound.length === (s.match(new RegExp(`\\btempfile\\.\\w+\\([^\\n]{0,200}\\)\\s*as\\s+${name}\\b|(?<![\\w.])${name}\\s*=\\s*tempfile\\.`, 'g')) ?? []).length;
}

/**
 * @param {string} script
 * @param {Array<string|null>} [argv]  what `sys.argv` or `process.argv` holds, where the line spells it out
 * @returns {{files: string[], unknown: boolean}} the files it names as written; unknown: it writes one it does not name
 */
export function scriptWrites(script, argv = []) {
  const s = String(script ?? '');
  if (s.length > MAX_SCRIPT) return { files: [], unknown: true };
  const reader = new Reader(s, argv);
  const files = new Set();
  let unknown = false;
  let opened = false;
  let handles = false;
  /** A name can hold a directory elsewhere in the script; no file is written at `src/`. */
  const add = (values) => { if (values === null) unknown = true; else for (const v of values) if (!v.endsWith('/')) files.add(v); };
  const receiverOf = (dot) => {
    const m = /(?:^|[^\w$.)\]])((?:pathlib\.)?Path\([^()\n]{1,200}\)|[A-Za-z_$][\w$]{0,80})$/.exec(s.slice(Math.max(0, dot - 300), dot));
    if (!m) return null;
    return m[1].includes('(') ? reader.term(dot - m[1].length, 0).values : reader.named(m[1], 0);
  };
  const opens = [...s.matchAll(/\bopen\s*\(/g)];
  const calls = [...s.matchAll(WRITE_NAME)];
  if (opens.length + calls.length > MAX_CALLS || LEAVES.test(s)) return { files: [], unknown: opens.length + calls.length > 0 };
  for (const m of opens) {
    const method = s[m.index - 1] === '.' && !/(?:^|[^\w.])(?:io|codecs|gzip|os|builtins)$/.test(s.slice(Math.max(0, m.index - 10), m.index - 1));
    const { starts } = items(s, m.index + m[0].length);
    const writes = opensToWrite(s, starts, method);
    if (writes === false) continue;
    opened = true;
    add(writes === null ? null : method ? receiverOf(m.index - 1) : starts.length ? reader.value(starts[0]) : null);
  }
  for (const m of calls) {
    const name = m[1];
    const dotted = s[m.index - 1] === '.';
    const before = s.slice(Math.max(0, m.index - 60), dotted ? m.index - 1 : m.index);
    if (dotted && /\bstd(?:out|err)$/.test(before)) continue;
    const module = dotted && MODULES.test(before);
    if (/^(?:replace|remove|copy|move)$/.test(name) && !module) {
      // `s.replace(a, b)` works on text, `list.remove(x)` on a list. One argument to replace() is `Path.replace(target)`.
      if (name === 'replace' && dotted && items(s, m.index + m[0].length).starts.length === 1) unknown = true;
      continue;
    }
    if (!module && dotted && METHODS.has(name)) { add(receiverOf(m.index - 1)); if (/^rename$/.test(name)) add(reader.value(items(s, m.index + m[0].length).starts[0] ?? s.length)); continue; }
    if (NO_FILE.test(name)) { handles = handles || /^write/.test(name); continue; }
    const count = FUNCTIONS[name];
    const { starts } = items(s, m.index + m[0].length);
    if (!count || starts.length < count) { unknown = true; continue; }
    if (count === 1 && isTemporary(s, starts[0])) continue;
    for (const at of starts.slice(0, count)) add(reader.value(at));
  }
  // `f.write(x)` on something this script did not open for writing: a handle from elsewhere.
  if (handles && !opened && !/\btempfile\.\w+\(/.test(s)) unknown = true;
  return { files: [...files], unknown };
}
