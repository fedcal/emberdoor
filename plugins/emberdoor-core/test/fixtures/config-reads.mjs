/**
 * Which configuration keys a plugin's source reads, whatever name it gives the parsed file (issue
 * #251, ROADMAP M95). The key registry test used to know a fixed list of variable names (`cfg`,
 * `gateCfg`, …), so a plugin that wrote `const settings = JSON.parse(…'.emberdoor','config.json'…)`
 * and declared nothing was not seen.
 *
 * The search follows the value inside one file: from the parse, through the functions that return
 * it, assignments, parameters and callbacks, to the members read from it. It is a search over text,
 * not a compiler. What it cannot follow it says: a file that parses the configuration and has no
 * key the search can see comes back as `blind`, and the caller fails on it.
 */
const WORD = '[A-Za-z_$][\\w$]*';
const escape = (s) => s.replace(/[$]/g, '\\$&');
const isComment = (line) => /^\s*(?:\*|\/\/|\/\*)/.test(line);
/** The file's path in code: `'.emberdoor', 'config.json'`, `'.emberdoor/config.json'`, `STATE_DIR … 'config.json'`. */
const NAMES_FILE = /\.emberdoor['"`]?\s*[,/+]\s*['"`]?config\.json|(?:STATE_DIR|\bbase|\bstate(?:Base|Files))\b[^\n]*config\.json/;
const PARSES = /\bJSON\.parse\(|\breadJson\(/;

/** `[{ name, params, body }]` for each function whose body ends at its own indentation. */
function functionsIn(code) {
  const out = [];
  const head = new RegExp(`^([ \\t]*)(?:export\\s+)?(?:async\\s+)?(?:function\\s+(${WORD})\\s*\\(([^)]*)\\)|(?:const|let)\\s+(${WORD})\\s*=\\s*(?:async\\s*)?(?:\\(([^()\\n]*)\\)|(${WORD}))\\s*=>)`, 'gm');
  for (const m of code.matchAll(head)) {
    const end = code.indexOf(`\n${m[1]}}`, m.index);
    const line = code.indexOf('\n', m.index);
    const oneLine = !/\{\s*$/.test(code.slice(m.index, line === -1 ? undefined : line));
    out.push({ name: m[2] ?? m[4], start: m.index, params: (m[3] ?? m[5] ?? m[6] ?? '').split(',').map((p) => p.split('=')[0].trim()), body: code.slice(m.index, oneLine ? (line === -1 ? undefined : line) : end === -1 ? undefined : end) });
  }
  return out;
}

const PARSED = new RegExp(`(${WORD})\\s*=\\s*(?:JSON\\.parse|readJson)\\(`, 'g');

/** The variables of `code` that hold the parsed configuration, or a list of them. */
function holdersIn(code) {
  const functions = functionsIn(code);
  const locates = functions.filter((f) => NAMES_FILE.test(f.body) && !PARSES.test(f.body)).map((f) => f.name);
  const fromFile = (text) => NAMES_FILE.test(text) || locates.some((n) => new RegExp(`\\b${escape(n)}\\(`).test(text));
  // The file is named in the function that parses it, or where that function is called.
  const parsesIt = (f) => PARSES.test(f.body) && (fromFile(f.body) || new RegExp(`\\b${escape(f.name)}\\([^;\\n]*config\\.json|config\\.json[^;\\n]*\\b${escape(f.name)}\\(`).test(code));
  // A name found by following the value, and where it holds: a parameter only inside its function.
  const holders = new Set();
  const within = new Map();
  const whole = (name) => { holders.add(name); within.set(name, null); };
  const inside = (name, f) => { if (holders.has(name) && within.get(name) === null) return; holders.add(name); within.set(name, [...(within.get(name) ?? []).filter(([a]) => a !== f.start), [f.start, f.start + f.body.length]]); };
  const lists = new Set();
  const readers = new Set(functions.filter(parsesIt).filter((f) => /\breturn\b/.test(f.body) || /=>/.test(f.body.split('\n')[0])).map((f) => f.name));
  const pieces = functions.filter(parsesIt).map((f) => f.body);
  for (const f of functions.filter((x) => pieces.includes(x.body))) for (const m of f.body.matchAll(PARSED)) inside(m[1], f);
  if (!pieces.length && fromFile(code)) for (const m of code.matchAll(PARSED)) whole(m[1]);
  for (let before = -1; before !== holders.size + lists.size;) {
    before = holders.size + lists.size;
    const names = [...holders].map(escape).join('|') || '(?!)';
    const calls = [...readers].map(escape).join('|') || '(?!)';
    // `x = reader(…)`, `x = holder`, `x = holder || {}`: the value itself, not one of its members.
    for (const m of code.matchAll(new RegExp(`(?:const|let|var)\\s+(${WORD})\\s*=\\s*(?:await\\s+)?(?:(?:${calls})\\(|(?:${names})\\s*(?:[;,)\\n]|\\|\\||\\?\\?))`, 'g'))) whole(m[1]);
    for (const m of code.matchAll(new RegExp(`(${WORD})\\s*=\\s*[^;\\n]*\\.map\\((?:(?:${calls})\\)|\\(?${WORD}\\)?\\s*=>\\s*(?:${calls})\\()`, 'g'))) lists.add(m[1]);
    const all = [...lists].map(escape).join('|') || '(?!)';
    for (const m of code.matchAll(new RegExp(`(?:const|let)\\s+\\[\\s*(${WORD})[^\\]\\n]*\\]\\s*=\\s*(?:${all})\\b`, 'g'))) whole(m[1]);
    for (const m of code.matchAll(new RegExp(`\\b(?:${all})\\s*\\.\\w+\\(\\(?\\s*(${WORD})\\s*\\)?\\s*=>`, 'g'))) whole(m[1]);
    for (const m of code.matchAll(new RegExp(`\\bof\\s+(?:${all})\\b`, 'g'))) { const v = new RegExp(`(${WORD})\\s+$`).exec(code.slice(0, m.index)); if (v) whole(v[1]); }
    // A parameter that receives it.
    for (const f of functions) for (const m of code.matchAll(new RegExp(`\\b${escape(f.name)}\\(([^()]*)\\)`, 'g'))) m[1].split(',').forEach((arg, i) => { if (new RegExp(`^(?:${names})$`).test(arg.trim()) && f.params[i]) inside(f.params[i], f); });
  }
  return { holders: [...holders], readers: [...readers], holds: (name, at) => { const r = within.get(name); return !r || r.some(([a, b]) => at >= a && at <= b); } };
}

/**
 * `{ parses, blind, reads: [{ line, parts }] }` for one source file: does it parse the
 * configuration itself, and which keys does it read from it.
 */
export function configReads(source) {
  const code = source.split('\n').map((line) => (isComment(line) ? '' : line)).join('\n');
  const parses = NAMES_FILE.test(code) && PARSES.test(code);
  if (!parses) return { parses, blind: false, reads: [] };
  const { holders, readers, holds } = holdersIn(code);
  const holder = [...holders.map((h) => `(?<![\\w$.])${escape(h)}`), ...readers.map((r) => `(?<![\\w$.])${escape(r)}\\((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*\\)`)].join('|') || '(?!)';
  const member = `\\??\\.${WORD}|(?:\\?\\.)?\\[\\s*['"]${WORD}['"]\\s*\\]`;
  const reads = [];
  let at = 0;
  code.split('\n').forEach((line, i) => {
    const start = at;
    at += line.length + 1;
    for (const m of line.matchAll(new RegExp(`(?:${holder})((?:${member})+)`, 'g'))) if (holds(m[0].slice(0, m[0].length - m[1].length), start + m.index)) reads.push({ line: i + 1, parts: m[1].match(new RegExp(WORD, 'g')) });
    for (const m of line.matchAll(new RegExp(`\\{([^{}]*)\\}\\s*=\\s*(?:${holder})\\s*(?:[;,]|\\|\\||\\?\\?|$)`, 'g'))) for (const part of m[1].split(',')) { const key = new RegExp(`^\\s*(${WORD})`).exec(part); if (key) reads.push({ line: i + 1, parts: [key[1]] }); }
  });
  return { parses, blind: reads.length === 0, reads };
}
