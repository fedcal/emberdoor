/**
 * The analysis of a task as a document of the repository (slice T7). Its form is described in docs/tasks/analysis.md of the
 * app; this is the only place here that knows it.
 *
 *   readAnalysis(input, { language })   what the document says and what it lacks, or why it cannot be read
 *   touchesIn(text)                     the table of what the task touches (interface 1.4), read strictly
 *   skeletonOf({ language, title })     a new one: every part empty, every row not known
 *   fileIn(key, names), branchOf(key)   where it is
 *   nextCondition(texts), movedNumbers(earlier, now)   the numbers of the conditions, which never change
 *
 * Who approves relies on `missing` and `open`, so what is not understood counts as missing, never as done. The words of the
 * document come from outside: they are compared with closed lists, and decide nothing else.
 */
import { withoutMark } from '../byte-order-mark.mjs';
import { hidesSomething, plain } from '../plain.mjs';
import { linesOf } from './document/lines.mjs';
import { markdown } from './document/markdown.mjs';
import { readWith } from './document/read.mjs';
import { cellsOf } from './document/table.mjs';
import { unclosedIn } from './document/unclosed.mjs';
import { isTaskKey } from './task.mjs';

export const LANGUAGES = Object.freeze(['en', 'it']);
const FILES = Object.freeze({ en: 'analysis.md', it: 'analisi.md' });

const section = (id, en, it) => Object.freeze({ id, title: Object.freeze({ en, it }) });
/** The parts of an analysis in their order (REQ-DESK-209). An id never changes; its names are the headings of the document. */
export const SECTIONS = Object.freeze([
  section('goal', 'Goal', 'Obiettivo'),
  section('outcome', 'What a person will be able to do', 'Che cosa potrà fare la persona'),
  section('changes', 'What changes', 'Che cosa cambia'),
  section('files', 'Files that change', 'File toccati'),
  section('discarded', 'Alternatives set aside', 'Alternative scartate'),
  section('risks', 'Risks', 'Rischi'),
  section('outside', 'Outside this task', 'Fuori da questa attività'),
  section('proofs', 'Planned proofs', 'Prove previste'),
  section('documents', 'Documents to update', 'Documenti da aggiornare'),
  section('estimate', 'Estimate', 'Stima'),
  section('questions', 'Questions', 'Domande'),
  section('unknown', 'What is not known', 'Che cosa non so'),
]);

/** What a task can touch, as in plugins/emberdoor-core/data/task-team.json, which the app cannot import. A test compares them. */
export const AREAS = Object.freeze([
  'code', 'customer-data', 'new-personal-data', 'access', 'screens', 'public-interface', 'documents', 'release', 'dependencies', 'licences', 'law', 'public-text',
  'speed', 'monitoring', 'ai-feature', 'data-analysis',
]);
/** A `no` about these lets a test writer or the security check go, so it says where somebody looked. */
const NEEDS_PLACE = Object.freeze(['code', 'customer-data']);
const MOST_PLACE = 1000;
const TOUCHES = 'emberdoor:touches';
const MARK = `<!-- ${TOUCHES} -->`;
const PLAIN_NAME = /^[\w -]+$/;
const KIND = /^[a-z0-9][a-z0-9+#.-]{0,40}$/;
export const isWholeKind = (kind) => typeof kind === 'string' && !kind.includes('\n') && KIND.test(kind);

const HAS_WORDS = /[\p{L}\p{N}]/u;
/** Somebody means to write it later. */
const LATER = /^(?:todo|tbd|to do|to be done|da fare|da scrivere)\W*$/i;
/** "None" as a proof, with no reason beside it. */
const BARE_NONE = /^(?:none|no|nothing|n\/a|nessuna|nessuno|niente)\W*$/i;
const isWritten = (words) => HAS_WORDS.test(words) && !LATER.test(words);
const folded = (words) => words.trim().toLowerCase().normalize('NFC').replace(/\s+/g, ' ');

/* ------------------------------------------------------------------ the words of the tree */

const inline = (nodes) => nodes.map((node) => (node.type === 'link' ? inline(node.children) : node.text ?? ' ')).join('');
const cellsIn = ({ head, rows }) => [head, ...rows].flat();

/** All the words of a block. Of a table only its rows: the names of its columns say nothing yet. */
function wordsOf(block) {
  if (block.type === 'code') return block.text;
  if (block.type === 'table') return block.rows.flat().map(inline).join(' ');
  if (block.type === 'quote') return block.blocks.map(wordsOf).join(' ');
  if (block.type === 'list') return block.items.flatMap((item) => item.blocks.map(wordsOf)).join(' ');
  return inline(block.children);
}

function tablesIn(blocks) {
  return blocks.flatMap((block) => {
    if (block.type === 'table') return [block];
    if (block.type === 'quote') return tablesIn(block.blocks);
    return block.type === 'list' ? block.items.flatMap((item) => tablesIn(item.blocks)) : [];
  });
}

/** The tree of the reader of documents, and where in the source each of its pieces is. */
function parse(input) {
  let source = null;
  let pieces = null;
  const read = readWith({ markdown(text) { const page = markdown(text); source = text; pieces = page.pieces; return page; } }, input);
  return read.ok ? { ...read, source, pieces, starts: pieces.filter(({ as }) => as === 'block'), left: pieces.filter(({ as }) => as === 'left') } : read;
}

/* ------------------------------------------------------------------ what the task touches */

const isUsable = (point) => point.length <= MOST_PLACE && HAS_WORDS.test(point) && !/[\p{Cc}\p{Cf}]/u.test(point);
const bare = (cell) => /^`([^`]*)`$/.exec(cell)?.[1].trim() ?? cell;
const foldedArea = (name) => name.trim().toLowerCase().replace(/[\s_]+/g, '-');

/** A row as it is written, and not as it is drawn: a name that only looks like one of ours is not one. */
function rowOf(line) {
  const cells = cellsOf(line).cells.map(({ text }) => text.replaceAll('\\|', '|'));
  const [area = '', answer = '', where = '', kinds = ''] = cells;
  return { area: bare(area), answer: bare(answer), point: isUsable(where) ? where : null, hasPlace: where !== '', kinds: [...new Set(kinds.split(',').map((kind) => bare(kind.trim())).filter(Boolean))], isLong: cells.length > 4 };
}

/** Why there is no table to read, or its rows. Two of them are none: nobody could say which one was meant. */
function rowsOf({ source, blocks, starts, left }) {
  const said = source.match(/emberdoor:touches/gi)?.length ?? 0;
  if (said !== 1) return { problem: said === 0 ? 'no-table' : 'two-tables' };
  const mark = left.find(({ from, to }) => source.slice(from, to) === MARK);
  const lines = linesOf(source);
  const at = mark ? lines.findIndex((line) => line.at === mark.from && line.text === MARK) : -1;
  const next = at === -1 ? null : lines[at + 1];
  const cells = starts.filter(({ type }) => type === 'cell');
  const first = cells.findIndex(({ from }) => from > (mark?.to ?? Infinity));
  if (!next || first === -1 || cells[first].from > next.at + next.text.length) return { problem: 'no-table' };
  let before = 0;
  const table = tablesIn(blocks).find((one) => { const isIt = before === first; before += cellsIn(one).length; return isIt; });
  if (table?.head.length !== 4) return { problem: 'other-columns' };
  const last = lines[at + 2 + table.rows.length];
  return { problem: null, table, rows: lines.slice(at + 3, at + 3 + table.rows.length).map(rowOf), from: mark.from, to: last.at + last.text.length };
}

/** Why the answer of a row counts as not known, or null. */
function doubtAbout({ area, answer, point, kinds, isLong }, { isUnclear }) {
  if (isLong) return 'too-many-cells';
  if (!['yes', 'no', 'not-known', ''].includes(answer)) return 'answer-not-understood';
  if (answer !== 'no') return null;
  if (area === 'code' && kinds.length > 0) return 'no-code-with-kinds';
  if (!NEEDS_PLACE.includes(area)) return null;
  if (point === null) return 'no-without-a-place';
  return isUnclear ? 'name-not-understood' : null;
}

function judge(rows) {
  const isUnclear = rows.some(({ area }) => !PLAIN_NAME.test(area));
  const first = AREAS.map((area) => {
    const row = rows.find((one) => one.area === area);
    if (!row) return { area, doubt: null, said: { answer: 'not-known', point: null } };
    if (rows.filter((one) => foldedArea(one.area) === area).length > 1) return { area, doubt: 'area-said-twice', said: { answer: 'not-known', point: null } };
    const doubt = doubtAbout(row, { isUnclear });
    return { area, doubt, said: { answer: doubt || row.answer === '' ? 'not-known' : row.answer, point: row.point, ...(row.kinds.length > 0 ? { kinds: row.kinds } : {}) } };
  });
  const answers = (area, answer) => first.some((one) => one.area === area && one.said.answer === answer);
  const isApart = answers('customer-data', 'no') && answers('new-personal-data', 'yes');
  const all = first.map((one) => (isApart && one.area === 'customer-data' ? { ...one, doubt: 'people-data-disagree', said: { ...one.said, answer: 'not-known' } } : one));
  return {
    touches: Object.fromEntries(all.map(({ area, said }) => [area, said])),
    doubts: Object.fromEntries(all.filter(({ doubt }) => doubt).map(({ area, doubt }) => [area, doubt])),
    bare: all.filter(({ said }) => said.answer === 'yes' && said.point === null).map(({ area }) => area),
  };
}

function touchesOf(page) {
  const { problem, table = null, rows = [] } = page.ok ? rowsOf(page) : { problem: 'unreadable' };
  return { table, found: { problem, ...judge(rows) } };
}

/**
 * `{ problem, touches, doubts, bare }`. `touches` always has the sixteen areas. `problem` is `no-table`, `two-tables`,
 * `other-columns`, `unreadable` or null; `doubts` says why the answer of an area counts as not known although there is one;
 * `bare` are those with a `yes` that names nothing.
 */
export const touchesIn = (input) => touchesOf(parse(input)).found;

/** What the form can write for one area, and nothing that would be read as something else. */
export const isPlace = (point) => isUsable(cell(point));
const isRowOfForm = ({ area, answer, point, hasPlace, kinds, isLong }) => AREAS.includes(area) && ['yes', 'no', 'not-known', ''].includes(answer) && !isLong && hasPlace === (point !== null) && kinds.every(isWholeKind);

/**
 * The same table for a form: `{ state: 'rows', from, to, rows, doubts }`, where `rows` has the answer of each area as it is written, also
 * one that does not count. `absent` when there is none, and `in-file` when a form could not give back all that is written there.
 */
export function touchesForm(input) {
  const page = parse(input);
  if (!page.ok) return { state: 'in-file' };
  const { problem, rows = [], from, to } = rowsOf(page);
  if (problem) return { state: /emberdoor:touches/i.test(page.source) ? 'in-file' : 'absent' };
  if (!rows.every(isRowOfForm) || new Set(rows.map(({ area }) => area)).size < rows.length) return { state: 'in-file' };
  const of = (area) => { const { answer = '', point = null, kinds = [] } = rows.find((one) => one.area === area) ?? {}; return { answer: answer || 'not-known', point, kinds }; };
  return { state: 'rows', from, to, rows: Object.fromEntries(AREAS.map((area) => [area, of(area)])), doubts: judge(rows).doubts };
}

/** One line, without what would end the cell or be read as the mark of a table. */
const cell = (text) => text.replaceAll(TOUCHES, TOUCHES.replace(':', ' ')).replace(/\s+/g, ' ').trim().replace(/(?<!\\)\|/g, '\\|');

/** The mark and the table, with a row for each area: those that are not given are not known. */
export function touchesTable(touches = {}) {
  const rows = AREAS.map((area) => {
    const { answer = 'not-known', point = null, kinds = [] } = touches[area] ?? {};
    return `| \`${area}\` | \`${answer}\` | ${cell(point ?? '')} | ${kinds.map((kind) => `\`${cell(kind)}\``).join(', ')} |`.replace(/ {2,}\|/g, ' |');
  });
  return [MARK, '| Area | Answer | Where | Made with |', '|---|---|---|---|', ...rows].join('\n');
}

/* ------------------------------------------------------------------ the parts */

/** The top headings of the page, each with its blocks. Only those of the first two levels begin and end a part. */
function partsIn({ blocks, contents, starts, source }) {
  const headings = starts.filter(({ type }) => type === 'heading');
  const placeOf = new Map(contents.map(({ id }, i) => [id, headings[i].from]));
  const parts = [];
  for (const block of blocks) {
    if (block.type === 'heading' && block.level <= 2) parts.push({ level: block.level, name: folded(inline(block.children)), at: placeOf.get(block.id), blocks: [] });
    else parts.at(-1)?.blocks.push(block);
  }
  return parts.map((part, i) => ({ ...part, end: parts[i + 1]?.at ?? null, source }));
}

/** From its heading to the next one: `from`, `body` after the heading, `to`. */
function placesOf({ at, end, source }) {
  const lineStart = (from) => Math.max(source.lastIndexOf('\n', from - 1), source.lastIndexOf('\r', from - 1)) + 1;
  const lineEnd = (from) => { const rest = /\r\n?|\n/g; rest.lastIndex = from; const found = rest.exec(source); return found ? found.index + found[0].length : source.length; };
  const from = lineStart(at);
  const after = lineEnd(at);
  const isUnderlined = !source.slice(from, after).trimStart().startsWith('#');
  return { from, body: isUnderlined ? lineEnd(after) : after, to: end === null ? source.length : lineStart(end) };
}

function sectionOf({ id, title }, parts, language, touches) {
  const mine = parts.filter(({ level, name }) => level === 2 && name === folded(title[language]));
  const isFull = ({ blocks }) => blocks.some((block) => block.type !== 'heading' && block !== touches && isWritten(wordsOf(block)));
  const state = mine.length === 0 ? 'absent' : mine.length > 1 ? 'twice' : isFull(mine[0]) ? 'there' : 'empty';
  return { id, state, ...(mine.length > 0 ? placesOf(mine[0]) : { from: null, body: null, to: null }) };
}

const blocksOf = (id, parts, language) => parts.filter(({ level, name }) => level === 2 && name === folded(SECTIONS.find((one) => one.id === id).title[language])).flatMap(({ blocks }) => blocks);

/* ------------------------------------------------------------------ the questions */

/** An item with a tick is answered. One without it is open, and so is any other sentence that asks something. */
function openIn(blocks) {
  return blocks.flatMap((block) => {
    if (block.type === 'quote') return openIn(block.blocks);
    if (block.type === 'list') return block.items.flatMap(openItem);
    const words = wordsOf(block).trim();
    return /[?？]/.test(words) ? [words] : [];
  });
}

function openItem({ checked, blocks }) {
  if (checked === null) return openIn(blocks);
  const inner = blocks.filter(({ type }) => type === 'list').flatMap(({ items }) => items.flatMap((item) => (checked && item.checked === null ? [] : openItem(item))));
  return checked ? inner : [blocks.filter(({ type }) => type !== 'list').map(wordsOf).join(' ').trim(), ...inner];
}

/* ------------------------------------------------------------------ the conditions */

const NUMBERED = /^(C[1-9][0-9]{0,2})[.:]?\s+(\S[^]*)$/;
/** The number and the words of a first cell as it is written, for a form: there a condition can have no words yet. */
export function numberedCell(source) {
  const [, id = null, what = ''] = /^(?:\*\*)?(C[1-9][0-9]{0,2})(?![\p{L}\p{N}])[.:]?(?:\*\*)?[ \t]*([^]*)$/u.exec(source) ?? [];
  return { id, what };
}
const isProof = (words) => isWritten(words) && !BARE_NONE.test(words);

/** Every row of every table of the part is a condition: its words, the proof of the code, the proof in the product. */
function conditionsIn(blocks) {
  const rows = tablesIn(blocks).flatMap((table) => table.rows).map((row) => row.map((nodes) => inline(nodes).trim()));
  const read = rows.map(([words = '', code = '', product = '']) => { const [, id = null, text = words] = NUMBERED.exec(words) ?? []; return { id, text, code, product }; });
  const seen = new Set();
  const gaps = read.flatMap(({ id, code, product }, i) => {
    if (id === null) return [`no-number:${i + 1}`];
    const isTwice = seen.has(id);
    seen.add(id);
    return [...(isTwice ? [`number-twice:${id}`] : []), ...(isProof(code) ? [] : [`code-proof:${id}`]), ...(isProof(product) ? [] : [`product-proof:${id}`])];
  });
  return { conditions: read.filter(({ id }) => id !== null), gaps: read.length === 0 ? ['no-conditions:'] : gaps };
}

/** Also of a version that cannot be read whole: a number that is skipped does no harm, one that is used again does. */
const EACH_NUMBER = /^[ \t>]*\|?[ \t]*(?:\*\*)?C([1-9][0-9]{0,2})(?![0-9])/gm;
/** The number of a new condition, above every one in `texts`: all the versions and the draft. Null after C999. */
export function nextCondition(texts) {
  const highest = texts.flatMap((text) => [...text.matchAll(EACH_NUMBER)]).reduce((most, [, number]) => Math.max(most, Number(number)), 0);
  return highest < 999 ? `C${highest + 1}` : null;
}

/**
 * The numbers that now stand for another condition. `earlier` has the conditions of each version, the oldest first. A
 * condition can get better words and keeps its number; it cannot take that of another one, nor one that was taken away.
 */
export function movedNumbers(earlier, now) {
  const last = earlier.at(-1) ?? [];
  const words = (conditions, id) => conditions.find((one) => one.id === id)?.text;
  const isMoved = ({ id, text }) => {
    const before = words(earlier.findLast((conditions) => words(conditions, id) !== undefined) ?? [], id);
    if (before === undefined || folded(before) === folded(text)) return false;
    return words(last, id) === undefined || last.some((one) => one.id !== id && folded(one.text) === folded(text));
  };
  return now.filter(isMoved).map(({ id }) => id);
}

/* ------------------------------------------------------------------ the document */

/**
 * `{ ok: true, approvable, warning, sections, conditions, open, touches, missing }`, or `{ ok: false, reason }` as the reader of
 * documents says it. `sections` has all twelve, `{ id, state, from, body, to }` with `there`, `empty`, `absent` or `twice`.
 * `open` are the words of the questions without an answer. `missing` are codes, `what:which`: `section`, `section-twice`,
 * `no-conditions`, `no-number`, `number-twice`, `code-proof`, `product-proof`, `left-open:<line>:<sign>` for what is opened and never
 * closed, and `shown-otherwise` for any other warning of the reader. Who approves looks only at `missing`, so no warning is only a flag.
 */
export function readAnalysis(input, { language }) {
  if (!LANGUAGES.includes(language)) throw new Error('no such language of an analysis');
  const page = parse(input);
  if (!page.ok) return page;
  const { table, found: touches } = touchesOf(page);
  const parts = partsIn(page);
  const sections = SECTIONS.map((one) => sectionOf(one, parts, language, table));
  const { conditions, gaps } = conditionsIn(blocksOf('proofs', parts, language).filter((block) => block !== table));
  const lacking = sections.flatMap(({ id, state }) => ({ there: [], twice: [`section-twice:${id}`] })[state] ?? [`section:${id}`]);
  const unclosed = unclosedIn(page.source, page.pieces);
  return {
    ok: true, approvable: page.approvable && unclosed.length === 0, warning: page.warning ?? (unclosed.length > 0 ? 'left-open' : null),
    sections, conditions, open: openIn(blocksOf('questions', parts, language)), touches,
    missing: [...lacking, ...gaps, ...unclosed.map(({ line, sign }) => `left-open:${line}:${sign}`), ...(page.approvable ? [] : ['shown-otherwise:'])],
  };
}

/** Whether these words, alone, open something that they do not close. */
export function leavesOpen(words) {
  const page = parse(words);
  return page.ok && unclosedIn(page.source, page.pieces).length > 0;
}

const HEADS = Object.freeze({
  en: { touches: 'What this task touches', conditions: ['It is done when', 'Proof of the code', 'Proof in the product'] },
  it: { touches: 'Che cosa tocca questa attività', conditions: ['È fatta quando', 'Prova del codice', 'Prova nel prodotto'] },
});
/** Words of a platform as words of the document: one line, no link, no heading, no mark of ours. */
export const asWords = (outside) => cell(outside).replaceAll('\\|', '|').replace(/[\\`*_[\]<>#|~&@]|:(?=\/\/)|(?<=www)\./gi, '\\$&');

export const touchesTitle = (language) => `### ${HEADS[language].touches}`;
/** The conditions, each `{ id, what, code, product }`, one row for each. */
export const conditionsTable = (language, rows = []) => [`| ${HEADS[language].conditions.join(' | ')} |`, '|---|---|---|', ...rows.map(({ id, what, code, product }) => `| **${id}.** ${cell(what)} | ${cell(code)} | ${cell(product)} |`.replace(/ {2,}\|/g, ' |'))].join('\n');

export function skeletonOf({ language, title }) {
  const under = { changes: [touchesTitle(language), touchesTable()], proofs: [conditionsTable(language)] };
  return `${[`# ${asWords(plain(title.replace(/\s+/g, ' ')))}`,...SECTIONS.flatMap(({ id, title: names }) => [`## ${names[language]}`, ...(under[id] ?? [])])].join('\n\n')}\n`;
}

/* ------------------------------------------------------------------ where it is */

function needKey(key) {
  if (!isTaskKey(key)) throw new Error('not the key of a task');
  return key;
}
export const folderOf = (key) => `docs/tasks/${needKey(key)}`;
/** With the key as a part of its own, which is how a branch of a task is recognised (`carriesKey`). */
export const branchOf = (key) => `analysis/${needKey(key)}`;
export const pathOf = (key, language) => `${folderOf(key)}/${FILES[language]}`;

/** Which of `names`, the files in the folder of the task, is its analysis. `other-name`: the same letters, but not all as they should be. */
export function fileIn(key, names) {
  const found = names.filter((name) => Object.values(FILES).includes(name.toLowerCase()));
  if (found.length === 0) return { state: 'absent' };
  if (found.length > 1) return { state: 'two-languages' };
  const language = LANGUAGES.find((one) => FILES[one] === found[0]);
  return language ? { state: 'found', path: pathOf(key, language), language } : { state: 'other-name' };
}

/** Whether a text that a person wrote can be kept: what is not seen would be approved by nobody. Tabs and line ends are seen. */
export const isClean = (text) => text.isWellFormed() && !hidesSomething(text.replace(/[\t\r\n]/g, ' '));
/** The same of a whole file, which can begin with the mark of the byte order. */
export const isCleanFile = (text) => isClean(withoutMark(text));
