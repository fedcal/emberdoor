/**
 * What a word of a document may be a path of. A word is one path for certain only when a single file or folder fits
 * it: from the folder of the document, or from exactly one of the folders above it up to the top of the tree. Two
 * that fit, the end of a longer path and a pattern are possible links, with what they could be; a word is never cut
 * to make it fit.
 */
import path from 'node:path';
import { globMatch } from './glob.mjs';
import { join, upwards } from './resolve.mjs';
import { redact } from './redact.mjs';

/** A word that fits more files than this says little about one of them: it is named once, not listed for each. */
export const WIDE = 50;
const MAX_WORD = 300;
const MAX_GLOBS = 64;
/** Tags that Markdown takes, which are no placeholder: `src/a.mjs<br>`. */
const TAG = /<\/?(?:a|abbr|b|br|code|dd|del|details|div|dl|dt|em|h[1-6]|hr|i|img|ins|kbd|li|ol|p|pre|s|samp|small|span|strong|sub|summary|sup|table|tbody|td|th|thead|tr|u|ul)(?:\s[^<>]{0,300})?\/?>/gi;
/** Characters of a path, with `<name>`, `{a,b}` and `@(a|b)` whole. */
const WORD = /(?:<[A-Za-z][^<>`|/]{0,60}>|\{[^{}\s`"'<>|;=]{1,200}\}|[@+?*!]\([^()\s`]{1,100}\)|[^\s`"'<>|,;={}])+/g;
const PATTERN = /[*{}<>$[\]?\u2026]|[@+!]\([^()]{1,100}\)|(?:^|\/)\.\.\.(?:\/|$)/;
/** What a word ends at and a file name may hold. */
const SPLIT = /[,;='"]/;
const FILE_END = /\.[A-Za-z][A-Za-z0-9]{0,7}(?::\d+(?:-\d+)?)?$/;
/** A quoted text that begins so, or has an option in it, is a command: its words are apart. */
const COMMAND = /^(?:\$ |-{1,2}[A-Za-z]|\.{0,2}\/|(?:node|npx|npm|pnpm|yarn|bun|deno|tsx|sh|bash|zsh|python3?|pip3?|java|go|cargo|make|docker|git|gh|cat|ls|cp|mv|rm|cd|grep|rg|sed|awk|head|tail|less|open|source|chmod|curl|emberdoor|claude|sudo|env)\s)|\s-{1,2}[A-Za-z]/;

/** The word without the brackets and the marks of a sentence around it. */
function trimmed(word) {
  let w = word.replace(/^[([]+(?![^[\]]*\]\/)/, '').replace(/[).:!?]+$/, '');
  if (w.endsWith(']') && !w.includes('[')) w = w.replace(/\]+$/, '').replace(/[).:!?]+$/, '');
  return w;
}

/** The whole of a text without spaces that a comma, `;`, `=` or a quote divides, or null: it may be one name. */
function undivided(raw) {
  if (/=(["'])[^"']*\1[^\w]*$/.test(raw)) return null; // key="value"
  let run = raw.replace(/^[("'[,;=]+/, '').replace(/['"\],;:=).!?]+$/, '').replace(/'s$/, '');
  if (/^-{1,2}[\w-]+=/.test(run)) run = run.slice(run.indexOf('=') + 1); // --option=value
  return SPLIT.test(run.replace(/\{[^{}]*\}/g, '')) && FILE_END.test(run) && run.length <= MAX_WORD ? run : null;
}

/**
 * The words of one line that may be a path: `{ target, after?, within?, pieces? }`. A name may hold what words are
 * divided at. `within` are the longer texts of the line that the word may be a part of; each of these is in the list
 * too, with its `pieces`, and `command` when it is one. `after` are the words before it, up to four, a single space apart.
 */
export function wordsOf(line) {
  const text = line.replace(TAG, (m) => ' '.repeat(m.length)).replace(/\]\(/g, '  ');
  const code = [...text.matchAll(/`[^`]*`/g)].map((m) => [m.index, m.index + m[0].length]);
  const longer = [
    ...[...text.matchAll(/`([^`]{1,300})`|(?<!\w)"([^"`]{1,300})"|(?<!\w)'([^'`]{1,300})'(?!\w)/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, text: (m[1] ?? m[2] ?? m[3]).trim() })).filter((q) => /\S \S/.test(q.text) && FILE_END.test(q.text)).map((q) => ({ ...q, command: COMMAND.test(q.text) })),
    ...[...text.matchAll(/[^\s`<>|]+/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, text: undivided(m[0]) })).filter((q) => q.text !== null),
  ].map((q) => ({ ...q, pieces: [] }));
  const found = new Map();
  let stars = 0; // runs of `*` outside code so far: odd while a bold or italic text is open
  const before = []; // the words so far that a single space parts from the next
  let ended = -1;
  for (const m of text.matchAll(WORD)) {
    const end = m.index + m[0].length;
    let raw = m[0];
    if (!code.some(([a, b]) => m.index >= a && end <= b)) {
      const bullet = /^\s*$/.test(text.slice(0, m.index)) && /^[*+-]$/.test(raw);
      const opens = /^\*{1,3}(?=[^*/.\s])/.exec(raw)?.[0] ?? '';
      const closes = (stars + (opens ? 1 : 0)) % 2 === 1 ? /(?<=[^*/])\*{1,3}(?=[).,:;!?]*$)/.exec(raw)?.[0] ?? '' : '';
      if (!bullet) stars += (raw.match(/\*{1,100}/g) ?? []).length;
      raw = raw.slice(opens.length);
      if (closes) raw = raw.replace(/\*{1,3}(?=[).,:;!?]*$)/, '');
    }
    let target = trimmed(raw);
    if ('<{'.includes(text[end] ?? ' ')) target += text[end]; // cut in the middle of a pattern that is not closed
    if (text.slice(ended, m.index) !== ' ') before.length = 0;
    const after = before.join(' ');
    ended = end;
    before.push(target);
    if (before.length > 4) before.shift();
    const quoted = /["']/.test(text[m.index - 1] ?? '') && text[m.index - 1] === text[end] && !/\w/.test(text[m.index - 2] ?? '');
    const within = longer.filter((q) => m.index >= q.from && end <= q.to && q.text !== target && (!quoted || /\s/.test(q.text)));
    for (const q of within) q.pieces.push(target);
    if (target.length < 2 || target.length > MAX_WORD || !/[./\u2026]/.test(target)) continue;
    const there = found.get(target);
    if (there) there.within = there.within?.filter((w) => within.some((q) => q.text === w)); // alone in one place is enough
    else found.set(target, { target, ...(after ? { after } : {}), ...(within.length ? { within: within.map((q) => q.text) } : {}) });
  }
  return [...longer.filter((q) => q.pieces.length).map((q) => ({ target: q.text, pieces: q.pieces, ...(q.command ? { command: true } : {}) })), ...found.values()];
}

/** The files whose path has a space and ends the text `after` and `target` make together: `my b.mjs`, or `my docs/b.mjs`. */
export function longerNames(rel, { target, after }, tree) {
  const { spaced } = indexOf(tree);
  const word = plain(target);
  if (!after || !spaced.length || word === null) return [];
  const said = ` ${after} ${word}`;
  return spaced.filter((f) => f !== rel && f.endsWith(path.posix.basename(word))
    && f.split('/').some((_, i, parts) => { const end = parts.slice(i).join('/'); return end.length > word.length && said.endsWith(` ${end}`); }));
}

/** Is a divided text a list, whose pieces are names apart? When each piece is there, or ends as a file does. */
export const isList = (rel, pieces, tree) => pieces.length > 1 && (pieces.every((w) => FILE_END.test(w)) || pieces.every((w) => { const t = pointed(rel, w, tree, { loose: true }); return t !== null && (t.file !== undefined || t.folder !== undefined); }));

/** The path a word gives, without a line number or an anchor; null when it is an address or a path of the computer. */
function plain(word) {
  let t = word.replace(/#.*$/, '').replace(/:\d+(?:-\d+)?$/, '');
  try { t = decodeURIComponent(t); } catch { /* not percent-encoded */ }
  return !t || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(t) || t.startsWith('/') || t.startsWith('~') ? null : t;
}

/** `[ab]` and `[0-3]` as `{a,b}` and `{0,1,2,3}`; any one character for a set too long, or of what must not be there. */
function signs(set) {
  if (/^[!^]/.test(set)) return '?';
  const list = [...set.matchAll(/(.)-(.)|./gsu)].flatMap((m) => (m[1] === undefined ? [m[0]] : Array.from({ length: Math.max(0, Math.min(40, m[2].codePointAt(0) - m[1].codePointAt(0) + 1)) }, (_, i) => String.fromCodePoint(m[1].codePointAt(0) + i))));
  return list.length > 1 && list.length < 40 && !list.some((c) => /[,{}*?]/.test(c)) ? `{${list.join(',')}}` : '?';
}

/** The patterns of `lib/glob.mjs` a written one stands for. An unknown part, `<name>` or `$DIR`, may be anything. */
function globsOf(word) {
  let list = [word.replace(/\$\{[^{}]*\}|\$[A-Za-z_]\w*/g, '\u2026').replace(/<[^<>]*>/g, '*')
    .replace(/([@+?*!])\(([^()]*)\)/g, (m, how, names) => (how === '@' && !/[{}]/.test(names) ? `{${names.split('|').join(',')},${names.split('|')[0]}}` : '*'))
    .replace(/\[([^[\]/]{1,40})\]/g, (m, set) => signs(set))];
  while (list.some((g) => /\{[^{}]*\}/.test(g))) {
    list = list.flatMap((g) => { const m = /\{([^{}]*)\}/.exec(g); return m ? (m[1].includes(',') ? m[1].split(',') : ['*']).map((x) => g.slice(0, m.index) + x + g.slice(m.index + m[0].length)) : [g]; });
    if (list.length > MAX_GLOBS) return null;
  }
  list = [...new Set(list.map((g) => g.split('/').map((s) => (s === '\u2026' || s === '...' ? '**' : s.replaceAll('\u2026', '*'))).join('/').replace(/^(?:\.{1,2}\/)+/, '')))];
  return list.some((g) => /[<>{}[\]$]/.test(g) || !/[^*/.?]/.test(g)) ? null : list;
}

const indexes = new WeakMap();
/** Files and folders by their last part, and what each pattern met so far fits. One for each tree. */
function indexOf({ files, folders }) {
  if (!indexes.has(files)) {
    const by = (set) => { const m = new Map(); for (const p of set) { const k = path.posix.basename(p); const l = m.get(k); if (l) l.push(p); else m.set(k, [p]); } for (const l of m.values()) l.sort(); return m; };
    indexes.set(files, { files: by(files), folders: by(folders), patterns: new Map(), spaced: [...files].filter((f) => f.includes(' ')) });
  }
  return indexes.get(files);
}

export const shown = (word) => `\`${redact(word).text}\``;
const either = (list) => (list.length > 4 ? `${list.slice(0, 3).join(', ')} or ${list.length - 3} more` : list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : list[0]);

/** The files a pattern fits, from the folder of the document or any folder above it. */
function expand(rel, word, tree, check) {
  const globs = globsOf(word);
  if (globs === null) return { lost: `the pattern ${shown(word)} was not followed` };
  const all = globs.some((g) => !g.includes('/')) ? globs : [...new Set(upwards(path.posix.dirname(rel)).flatMap((dir) => globs.map((g) => (dir === '.' ? g : `${dir}/${g}`))))];
  const { patterns } = indexOf(tree);
  const key = all.join('\0');
  if (!patterns.has(key)) {
    check();
    // The folders written before the first unknown part: most patterns are ruled out by them alone.
    const led = all.map((g) => [g, g.includes('/') ? g.slice(0, g.slice(0, (g.search(/[*?]/) + 1 || g.length + 1) - 1).lastIndexOf('/') + 1) : '']).filter(([, lead]) => lead === '' || tree.folders.has(lead.slice(0, -1)));
    patterns.set(key, [...tree.files].filter((f) => led.some(([g, lead]) => f.startsWith(lead) && globMatch(g, f))));
  }
  const files = patterns.get(key).filter((f) => f !== rel);
  if (!files.length) return { lost: `the pattern ${shown(word)} fits no file` };
  if (files.length > WIDE) return { wide: { globs: all, count: files.length, what: 'the pattern', word: shown(word) }, lost: `the pattern ${shown(word)} fits ${files.length} files` };
  return { files, folders: [], why: `fits the pattern ${shown(word)}` };
}

/**
 * What `word`, written in `rel`, points at: `{ file }` or `{ folder }` for certain; `{ files, folders, why }` when it may
 * be one of these; `{ wide, lost }` for a pattern or a name that fits too many to list; `{ lost }` for a pattern that
 * fits none; `{ gone }` for a file missing from a folder that is there; null when nothing says it is a path of the tree.
 * `loose` is for a plain document: only a path that fits twice is in doubt there, and the ends of paths are not looked for.
 */
export function pointed(rel, word, tree, { loose = false, check = () => {} } = {}) {
  const { files, folders } = tree;
  const t = plain(word);
  if (t === null) return null;
  const there = (p) => p !== null && p !== rel && (files.has(p) || (t.includes('/') && folders.has(p)));
  const as = (p) => (files.has(p) ? { file: p } : { folder: p });
  const dir = path.posix.dirname(rel);
  const fits = (x) => [...new Set(upwards(dir).map((d) => join(d, x)).filter(there))].sort();
  let name = t;
  let found = fits(t);
  if (!found.length && t.includes('?')) { name = t.slice(0, t.indexOf('?')); found = name ? fits(name) : []; }
  if (/^\.{1,2}\//.test(name) && there(join(dir, name))) return as(join(dir, name));
  if (!found.length && PATTERN.test(t)) return loose ? null : expand(rel, t, tree, check);
  const index = indexOf(tree);
  const split = (list, why) => {
    if (list.length > WIDE) return { wide: { globs: [`**/${name}`], count: list.length, what: 'the name', word: shown(word) }, lost: `${shown(word)} is the name of ${list.length} files` };
    return { files: list.filter((p) => files.has(p)), folders: list.filter((p) => !files.has(p)), why };
  };
  if (!name.includes('/') && !loose) { // a bare name says no folder: it is certain when one file has it
    const same = (index.files.get(name) ?? []).filter((p) => p !== rel);
    if (same.length > 1) return split(same, `${shown(word)} could be ${either(same)}`);
    if (same.length === 1) return found.length ? { file: same[0] } : split(same, `${shown(word)} is the name of a file in another folder`);
    return null;
  }
  if (!found.length && upwards(dir).some((d) => join(d, name) === rel)) return null; // a document that names itself
  if (found.length === 1) return as(found[0]);
  if (found.length) return split(found, `${shown(word)} could be ${either(found)}`);
  if (loose) return null;
  const tail = name.replace(/^(?:\.{1,2}\/)+/, '').replace(/\/$/, '');
  if (tail.includes('/')) {
    const last = path.posix.basename(tail);
    const ends = [...(index.files.get(last) ?? []), ...(index.folders.get(last) ?? [])].filter((p) => p !== rel && p.endsWith(`/${tail}`)).sort();
    if (ends.length) return split(ends, ends.length > 1 ? `${shown(word)} could be ${either(ends)}` : `${shown(word)} is the end of its path`);
  }
  // Only a word with a file ending below a folder that is there: any other may be of another project, or no path at all.
  if (!/\/[^/]*[^/.]\.[a-z][a-z0-9]{0,7}$/i.test(name)) return null;
  const from = /^\.{1,2}\//.test(name) ? [dir] : upwards(dir);
  const lost = from.map((d) => join(d, name)).find((p) => p !== null && folders.has(path.posix.dirname(p)));
  return lost === undefined ? null : { gone: lost };
}
