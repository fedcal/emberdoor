/**
 * The documents of a project: which files they are, where a link of one leads, and in which group each one stands. Each
 * group is a fact that the page can say in a sentence, never a judgement about the words of a document:
 *
 *   missing   another document leads to it, and git does not know it
 *   old       a file that it names has a commit later than its own; both dates are given
 *   fine      it names files of the project, and none of them has a later commit
 *   unknown   it names none, or the history does not say
 *
 * Paths are those of git: from the folder of the project, with `/` on every system.
 */
import { hidesSomething, plain } from '../../core/plain.mjs';
import { readDocument } from '../../core/tasks/document/read.mjs';

const FORMATS = Object.freeze({ md: 'markdown', markdown: 'markdown', html: 'html', htm: 'html' });
/**
 * What counts as a document: a file with one of the `endings` in one of the `folders`, at any depth, and Markdown at the
 * top of the project, such as a readme. An HTML file at the top is more often the page of an app.
 */
export const DOCUMENTS = Object.freeze({
  folders: Object.freeze(['docs', 'doc', 'documentation', 'documenti', 'documentazione']),
  endings: Object.freeze(Object.keys(FORMATS)), top: Object.freeze(Object.keys(FORMATS).filter((one) => FORMATS[one] === 'markdown')),
});

/** `markdown` or `html`, by the name of the file; null for a file that is no document. */
export const formatOf = (file) => FORMATS[/[^/]\.([a-z]+)$/i.exec(file)?.[1].toLowerCase()] ?? null;

const decoded = (text) => { try { return decodeURIComponent(text); } catch { return null; } };

/**
 * Where the address of a link of the kind `project` leads from the document `from`: `{ file, heading }`, or null when that
 * is outside the project or no name of a file. Only names are put together here: whether git knows the file, and what is
 * on the disk under that name, is asked afterwards.
 */
export function targetOf(from, address) {
  const [, way, , fragment] = /^([^?#]*)(\?[^#]*)?(?:#([\s\S]*))?$/.exec(address);
  const folders = from.split('/').slice(0, -1);
  if (way === '') folders.push(from.split('/').at(-1));
  for (const written of way.split('/')) {
    const name = decoded(written);
    if (name === null || /[/\\]/.test(name) || hidesSomething(name)) return null;
    if (name === '..') { if (folders.length === 0) return null; folders.pop(); } else if (name !== '' && name !== '.') folders.push(name);
  }
  return folders.length === 0 ? null : { file: folders.join('/'), heading: fragment ? decoded(fragment) : null };
}

/** Every inline node of the blocks, those inside links too. */
export function* inlinesOf(blocks) {
  for (const block of blocks) {
    if (block.blocks) yield* inlinesOf(block.blocks);
    for (const item of block.items ?? []) yield* inlinesOf(item.blocks);
    for (const nodes of [block.children ?? [], ...(block.head ?? []), ...(block.rows ?? []).flat()]) for (const node of nodes) { yield node; yield* node.children ?? []; }
  }
}

/** The words of some inline nodes, without their marks. */
export const wordsOf = (nodes) => nodes.map(({ text = '', children }) => (children ? wordsOf(children) : text)).join('');

/** A path as it is written between backticks: from the top of the project, with or without the number of a line. */
const NAMED = /^(?![./~])([^\s:*?"<>|\\]+\/[^\s:*?"<>|\\]*[^\s:*?"<>|\\/])(?::\d+(?:-\d+)?)?$/;
const pathIn = (words) => { const found = NAMED.exec(words)?.[1]; return found && !found.split('/').includes('..') ? found : null; };
const once = (names) => [...new Set(names)];

/** Each file that is led to once, as `{ file, words }`, with the first words of a link to it that there are, or null. */
function ledTo(links) {
  const words = new Map();
  for (const { file, said } of links) words.set(file, words.get(file) ?? (said || null));
  return [...words].map(([file, said]) => ({ file, words: said }));
}

/** What the list needs of a document: `{ title, wasRead, documents, code }`, with what it leads to or names. */
export function outlineOf(bytes, file) {
  const read = readDocument(bytes, { format: formatOf(file) });
  if (!read.ok) return { title: null, wasRead: false, documents: [], code: [] };
  const nodes = [...inlinesOf(read.blocks)];
  const led = nodes.filter(({ type, kind }) => type === 'link' && kind === 'project').map(({ address, children }) => ({ file: targetOf(file, address)?.file, said: plain(wordsOf(children)).trim() })).filter((one) => one.file);
  const named = nodes.filter(({ type }) => type === 'code').map(({ text }) => pathIn(text)).filter(Boolean);
  const title = (read.contents.find(({ level }) => level === 1) ?? read.contents[0])?.text;
  return {
    title: title ? plain(title) : null, wasRead: true,
    documents: ledTo(led.filter((one) => formatOf(one.file) && one.file !== file)),
    code: once([...led.map((one) => one.file), ...named].filter((one) => !formatOf(one))),
  };
}

const later = (one, other) => Date.parse(one) > Date.parse(other);

/** `[group, what is said of it]` for one document. */
function stateOf({ file, code, wasRead }, tracked, dates) {
  if (dates === null || tracked === null) return ['unknown', { why: 'no-history' }];
  if (!wasRead) return ['unknown', { why: 'unread' }];
  const named = code.filter((one) => tracked.has(one));
  if (named.length === 0) return ['unknown', { why: 'names-nothing' }];
  const own = dates.get(file);
  if (!own) return ['unknown', { why: 'no-date' }];
  const changed = named.filter((one) => dates.has(one) && later(dates.get(one).date, own.date));
  if (changed.length > 0) {
    const last = changed.reduce((one, other) => (later(dates.get(other).date, dates.get(one).date) ? other : one));
    return ['old', { because: { file: last, date: dates.get(last).date } }];
  }
  return named.every((one) => dates.has(one)) ? ['fine', {}] : ['unknown', { why: 'no-date' }];
}

function missingIn(outlines, tracked) {
  const led = new Map();
  for (const { file, title, documents } of outlines) {
    for (const one of documents.filter((named) => !tracked.has(named.file))) {
      const { words, from, others } = led.get(one.file) ?? { words: null, from: { file, title }, others: -1 };
      led.set(one.file, { words: words ?? one.words, from, others: others + 1 });
    }
  }
  return [...led].map(([file, said]) => ({ file, ...said }));
}

/**
 * The groups. `outlines` are those of `outlineOf`, each with its `id` and `file`; `tracked` holds the files that git knows
 * among those that are named; `dates` has `{ date, author }` of the last commit of a file. Either is null when git did not
 * say: then `missing` is null too, or no document is called old or fine.
 */
export function groupsOf({ outlines, tracked, dates }) {
  const groups = { old: [], fine: [], unknown: [] };
  for (const outline of outlines) {
    const [group, said] = stateOf(outline, tracked, dates);
    const { id, file, title } = outline;
    groups[group].push({ id, file, title, date: null, author: null, ...dates?.get(file), ...said });
  }
  return { missing: tracked && missingIn(outlines, tracked), ...groups };
}

/** The folders of the documents, with how many each holds, as `{ folder, count }`; the top of the project is ''. */
export function foldersOf(files) {
  const counted = new Map();
  for (const file of files) { const folder = file.split('/').slice(0, -1).join('/'); counted.set(folder, (counted.get(folder) ?? 0) + 1); }
  return [...counted].map(([folder, count]) => ({ folder, count }));
}
