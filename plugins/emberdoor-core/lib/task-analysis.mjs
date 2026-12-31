/**
 * The analysis of one task: who works on it, its form, and what a text lacks (slice K2 of docs/requirements/app-tasks-plan.md,
 * interfaces 1.4 and 3.3). Node standard library only. No model is asked.
 *   analysisTeam(depth, { installed, rules })   who works on it: `[{ id, does, available }]`; throws for another depth.
 *   analysisWork(depth)                         the same with the parts and the contract of each, and what the depth asks.
 *   formOf({ language, key, depth, commit })    a new document: every part empty, every row not known.
 *   touchesIn(text)                             `{ problem, touches, doubts, bare }`: the table, for all sixteen areas.
 *   readAnalysis(text, { language })            `{ missing, open, asked, conditions, touches, problem, doubts, bare }`.
 *   checkAnalysis(text, { language })           `what:which` for each thing to put right before the document is handed over.
 *
 * The app has a reader of its own (desktop/src/core/tasks/analysis.mjs), and neither can import the other. The cases of
 * test/fixtures/task-touches.json hold the two tables together, and test/task-playbooks.test.mjs the rest. This one reads
 * line by line, so what it cannot tell counts as missing or not known, never as done. `missing` has the codes of the app.
 */
import { fileURLToPath } from 'node:url';

import { readText } from './read-whole.mjs';
import { loadTeamRules, proposeTeam } from './task-team.mjs';

export const DEPTHS = Object.freeze(['short', 'full', 'deep']);
export const FILES = Object.freeze({ en: 'analysis.md', it: 'analisi.md' });
/** Asked of the person, answered or not. What would be the sixth is written under "What is not known", or the task is too large. */
export const MOST_QUESTIONS = 5;

const section = (id, en, it) => Object.freeze({ id, title: Object.freeze({ en, it }) });
/** The parts in their order (REQ-DESK-209). The names are those of the app, and a test compares them. */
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

/* ------------------------------------------------------------------ who works on it */

const TEAM_FILE = fileURLToPath(new URL('../data/task-analysis-team.json', import.meta.url));

export function analysisWork(depth) {
  if (!DEPTHS.includes(depth)) throw new Error(`The depth of an analysis is not one of: ${DEPTHS.join(', ')}.`);
  const { agents, depths } = JSON.parse(readText(TEAM_FILE));
  const { without, asks } = depths[depth];
  return { depth, asks, agents: agents.filter(({ id }) => !without.includes(id)) };
}

export function analysisTeam(depth, { installed = null, rules = loadTeamRules() } = {}) {
  const { agents } = analysisWork(depth);
  const shipped = proposeTeam({ touches: {} }, { installed, rules }).agents;
  return agents.map(({ id, does }) => {
    const row = shipped.find((one) => one.id === id);
    if (!row) throw new Error(`task-analysis-team.json names ${id}, who is in no department.`);
    return { id, does, available: row.available };
  });
}

/* ------------------------------------------------------------------ the lines of the document */

const BLANK = /^[ \t]*$/;
/** By hand: a search for blanks at the end takes time with the square of a long run of blanks. */
function trim(text) {
  let [from, to] = [0, text.length];
  while (from < to && (text[from] === ' ' || text[from] === '\t')) from += 1;
  while (to > from && (text[to - 1] === ' ' || text[to - 1] === '\t')) to -= 1;
  return text.slice(from, to);
}

/** What is seen of a line, and whether a comment is still open after it. Code between backticks opens none. */
function seen(raw, inside) {
  const covered = raw.replace(/`[^`]*`/g, (code) => ' '.repeat(code.length));
  let [text, at, open] = ['', 0, inside];
  for (;;) {
    const next = covered.indexOf(open ? '-->' : '<!--', at);
    if (!open) text += raw.slice(at, next === -1 ? raw.length : next);
    if (next === -1) return { text, open };
    at = next + (open ? 3 : 4);
    open = !open;
  }
}

/** `{ raw, text, code, hidden }` for each line. `hidden`: it begins inside a comment. The marks of a block of code are not text. */
function linesOf(source) {
  let [fence, open] = [null, false];
  return source.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).map((raw) => {
    const [, mark, info] = (open ? null : /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(raw)) ?? [];
    if (fence) {
      const closes = mark && mark[0] === fence[0] && mark.length >= fence.length && BLANK.test(info);
      if (closes) fence = null;
      return { raw, text: closes ? '' : raw, code: true, hidden: false };
    }
    if (mark && !(mark[0] === '`' && info.includes('`'))) {
      fence = mark;
      return { raw, text: '', code: true, hidden: false };
    }
    const hidden = open;
    const read = seen(raw, open);
    open = read.open;
    return { raw, text: read.text, code: false, hidden };
  });
}

/** The cells of a row, as they are written. A bar after `\` is part of its cell. */
function cellsOf(line) {
  const text = trim(line);
  const from = text.startsWith('|') ? 1 : 0;
  const to = text.length > from && text.endsWith('|') && !text.endsWith('\\|') ? -1 : undefined;
  return text.slice(from, to).split(/(?<!\\)\|/).map((cell) => trim(cell).replaceAll('\\|', '|'));
}

/** The table that begins at `from`: its first row, and the lines under it up to an empty one. Null when there is none. */
function tableAt(lines, from) {
  const [head, under] = [lines[from], lines[from + 1]];
  if (!head || !under || head.code || under.code || /^(?: {4}|\t)/.test(head.raw) || /^(?: {4}|\t)/.test(under.raw) || !head.raw.includes('|')) return null;
  const columns = cellsOf(head.raw).length;
  const marks = cellsOf(under.raw);
  if (marks.length !== columns || !marks.every((mark) => /^:?-+:?$/.test(mark))) return null;
  const rows = lines.slice(from + 2);
  const end = rows.findIndex(({ raw }) => BLANK.test(raw));
  const to = from + 2 + (end === -1 ? rows.length : end);
  return { from, to, columns, rows: lines.slice(from + 2, to).map(({ raw }) => cellsOf(raw)) };
}

/* ------------------------------------------------------------------ what the task touches */

const TOUCHES = '<!-- emberdoor:touches -->';
/** Read when it is needed: a damaged file is an answer of the program that asks, and not a crash while it loads. */
const areaNames = () => Object.keys(loadTeamRules().areas);
const NEEDS_PLACE = ['code', 'customer-data'];
const PLAIN_NAME = /^[\w -]+$/;
const isPlace = (text) => text.length <= 1000 && /[\p{L}\p{N}]/u.test(text) && !/[\p{Cc}\p{Cf}]/u.test(text);
const bare = (cell) => trim(/^`([^`]*)`$/.exec(cell)?.[1] ?? cell);
const folded = (name) => name.trim().toLowerCase().replace(/[\s_]+/g, '-');

function touchesTable(lines) {
  const said = lines.reduce((n, { raw }) => n + (raw.match(/emberdoor:touches/gi)?.length ?? 0), 0);
  if (said !== 1) return { problem: said === 0 ? 'no-table' : 'two-tables' };
  const at = lines.findIndex(({ raw, code, hidden }) => raw === TOUCHES && !code && !hidden);
  const table = at === -1 ? null : tableAt(lines, at + 1);
  if (!table) return { problem: 'no-table' };
  return { problem: table.columns === 4 ? null : 'other-columns', at, table };
}

function rowOf([area = '', answer = '', where = '', kinds = '', ...more]) {
  return { area: bare(area), answer: bare(answer), point: isPlace(where) ? where : null, kinds: [...new Set(kinds.split(',').map((kind) => bare(trim(kind))).filter(Boolean))], isLong: more.length > 0 };
}

function doubtAbout({ area, answer, point, kinds, isLong }, isUnclear) {
  if (isLong) return 'too-many-cells';
  if (!['yes', 'no', 'not-known', ''].includes(answer)) return 'answer-not-understood';
  if (answer !== 'no') return null;
  if (area === 'code' && kinds.length > 0) return 'no-code-with-kinds';
  if (!NEEDS_PLACE.includes(area)) return null;
  if (point === null) return 'no-without-a-place';
  return isUnclear ? 'name-not-understood' : null;
}

function answerAbout(area, rows, isUnclear) {
  const row = rows.find((one) => one.area === area);
  if (!row) return { area, doubt: null, said: { answer: 'not-known', point: null } };
  if (rows.filter((one) => folded(one.area) === area).length > 1) return { area, doubt: 'area-said-twice', said: { answer: 'not-known', point: null } };
  const doubt = doubtAbout(row, isUnclear);
  return { area, doubt, said: { answer: doubt || row.answer === '' ? 'not-known' : row.answer, point: row.point, ...(row.kinds.length > 0 ? { kinds: row.kinds } : {}) } };
}

function touchesOf({ problem, table }) {
  const rows = problem ? [] : table.rows.map(rowOf);
  const isUnclear = rows.some(({ area }) => !PLAIN_NAME.test(area));
  const first = areaNames().map((area) => answerAbout(area, rows, isUnclear));
  const says = (area, answer) => first.some((one) => one.area === area && one.said.answer === answer);
  const isApart = says('customer-data', 'no') && says('new-personal-data', 'yes');
  const all = first.map((one) => (isApart && one.area === 'customer-data' ? { ...one, doubt: 'people-data-disagree', said: { ...one.said, answer: 'not-known' } } : one));
  return {
    problem,
    touches: Object.fromEntries(all.map(({ area, said }) => [area, said])),
    doubts: Object.fromEntries(all.filter(({ doubt }) => doubt).map(({ area, doubt }) => [area, doubt])),
    bare: all.filter(({ said }) => said.answer === 'yes' && said.point === null).map(({ area }) => area),
  };
}

export const touchesIn = (text) => touchesOf(touchesTable(linesOf(text)));

/* ------------------------------------------------------------------ the parts */

const HAS_WORDS = /[\p{L}\p{N}]/u;
const LATER = /^(?:todo|tbd|to do|to be done|da fare|da scrivere)\W*$/i;
const BARE_NONE = /^(?:none|no|nothing|n\/a|nessuna|nessuno|niente)\W*$/i;
const plain = (text) => trim(text.replace(/!?\[([^[\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1').replace(/[*`]/g, ''));
const isWritten = (text) => HAS_WORDS.test(text) && !LATER.test(text);
const ITEM = /^([ \t]*)(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[([ xX])\][ \t]+)?(.*)$/;
const wordsOf = (text) => plain(text.replace(/^[ \t>]+/, '').replace(ITEM, '$3').replaceAll('|', ' '));
const sameName = (text) => plain(text).toLowerCase().normalize('NFC').replace(/\s+/g, ' ');

/** The headings, as `{ at, to, level, name }`: with `#`, or underlined, which a person who writes by hand can use. */
function headingsIn(lines) {
  return lines.flatMap(({ text, code }, at) => {
    if (code) return [];
    const [, marks, rest] = /^ {0,3}(#{1,6})(?![^ \t])(.*)$/.exec(text) ?? [];
    // The marks that close a heading are not part of its name.
    if (marks) return [{ at, to: at + 1, level: marks.length, name: sameName(trim(rest).replace(/(^|[ \t])#+$/, '')) }];
    const under = lines[at + 1];
    const line = under && !under.code ? /^ {0,3}(=+|-+)[ \t]*$/.exec(under.text)?.[1] : null;
    return line && HAS_WORDS.test(text) && !/^(?: {4}|\t|[ \t]*(?:[-*+>|]|\d+[.)]))/.test(text) ? [{ at, to: at + 2, level: line[0] === '=' ? 1 : 2, name: sameName(text) }] : [];
  });
}

/** The parts begin and end at a heading of the first two levels. `skip`: the lines of the table of what the task touches. */
function partsIn(lines, skip) {
  const headings = headingsIn(lines);
  const tops = headings.filter(({ level }) => level <= 2);
  const isHeading = (i) => headings.some(({ at, to }) => i >= at && i < to);
  return tops.map(({ level, name, to }, i) => {
    const end = tops[i + 1]?.at ?? lines.length;
    return { level, name, lines: lines.slice(to, end).map((line, j) => (isHeading(to + j) || skip(to + j) ? { ...line, raw: '', text: '' } : line)) };
  });
}

function tablesIn(lines) {
  const found = [];
  for (let i = 0; i < lines.length; i += 1) {
    const table = tableAt(lines, i);
    if (table) { found.push(table); i = table.to - 1; }
  }
  return found;
}

function isFull({ lines }) {
  const heads = tablesIn(lines).flatMap(({ from }) => [from, from + 1]);
  return lines.some(({ text }, i) => !heads.includes(i) && isWritten(wordsOf(text)));
}

function conditionsIn(lines) {
  const rows = tablesIn(lines).flatMap((table) => table.rows).map((row) => row.map(plain));
  const read = rows.map(([words = '', code = '', product = '']) => {
    const [, id = null, text = words] = /^(C[1-9][0-9]{0,2})[.:]?\s+(\S[^]*)$/.exec(words) ?? [];
    return { id, text, code, product };
  });
  const isProof = (words) => isWritten(words) && !BARE_NONE.test(words);
  const gaps = read.flatMap(({ id, code, product }, i) => (id === null ? [`no-number:${i + 1}`] : [
    ...(read.findIndex((one) => one.id === id) < i ? [`number-twice:${id}`] : []), ...(isProof(code) ? [] : [`code-proof:${id}`]), ...(isProof(product) ? [] : [`product-proof:${id}`]),
  ]));
  return { conditions: read.filter(({ id }) => id !== null), gaps: read.length === 0 ? ['no-conditions:'] : gaps };
}

/** An item with a tick is answered, with the lines that belong to it. One without a tick is open, and so is any other question. */
function questionsIn(lines) {
  const start = { open: [], asked: 0, item: null, after: null };
  return lines.reduce((so, { text }) => {
    if (BLANK.test(text)) return { ...so, after: 'blank' };
    const [, space, box, words] = ITEM.exec(text) ?? [];
    const deep = (space ?? /^[ \t]*/.exec(text)[0]).length;
    const belongs = so.item !== null && (deep > so.item || (words === undefined && so.after === 'line'));
    if (box) return { open: box === ' ' ? [...so.open, words] : so.open, asked: so.asked + 1, item: belongs ? so.item : deep, after: 'line' };
    if (belongs) return { ...so, after: 'line' };
    const isNew = /[?？]/.test(text);
    return { open: isNew ? [...so.open, wordsOf(text)] : so.open, asked: so.asked + (isNew ? 1 : 0), item: isNew ? deep : null, after: 'line' };
  }, start);
}

export function readAnalysis(text, { language }) {
  if (!Object.hasOwn(FILES, language)) throw new Error('An analysis is in English (en) or in Italian (it).');
  const lines = linesOf(text);
  const found = touchesTable(lines);
  const parts = partsIn(lines, (i) => Boolean(found.table) && i >= found.at && i < found.table.to);
  const named = (id) => parts.filter(({ level, name }) => level === 2 && name === sameName(SECTIONS.find((one) => one.id === id).title[language]));
  const lacking = SECTIONS.flatMap(({ id }) => {
    const mine = named(id);
    if (mine.length > 1) return [`section-twice:${id}`];
    return mine.length === 1 && isFull(mine[0]) ? [] : [`section:${id}`];
  });
  const { conditions, gaps } = conditionsIn(named('proofs').flatMap((part) => part.lines));
  const { open, asked } = questionsIn(named('questions').flatMap((part) => part.lines));
  return { missing: [...lacking, ...gaps], open, asked, conditions, ...touchesOf(found) };
}

export function checkAnalysis(text, options) {
  const { missing, open, asked, problem, doubts, bare: placeless } = readAnalysis(text, options);
  return [
    ...missing,
    ...(open.length > 0 ? [`open-question:${open.length}`] : []),
    ...(asked > MOST_QUESTIONS ? [`too-many-questions:${asked}`] : []),
    ...(problem ? [`table:${problem}`] : []),
    ...Object.entries(doubts).map(([area, doubt]) => `${doubt}:${area}`),
    ...placeless.map((area) => `yes-without-a-place:${area}`),
  ];
}

/* ------------------------------------------------------------------ a new document */

const WORDS = Object.freeze({
  en: { depth: 'Depth', short: 'short', full: 'full', deep: 'deep', read: 'Read at commit', touches: 'What this task touches', conditions: ['It is done when', 'Proof of the code', 'Proof in the product'] },
  it: { depth: 'Misura', short: 'breve', full: 'completa', deep: 'approfondita', read: 'Letto al commit', touches: 'Che cosa tocca questa attività', conditions: ['È fatta quando', 'Prova del codice', 'Prova nel prodotto'] },
});

/** The key is the only thing in it that comes from the task. `commit` is what the agents read, or null when it is not known. */
export function formOf({ language, key, depth, commit }) {
  const words = WORDS[language];
  const table = [TOUCHES, '| Area | Answer | Where | Made with |', '|---|---|---|---|', ...areaNames().map((area) => `| \`${area}\` | \`not-known\` | | |`)].join('\n');
  const under = { changes: [`### ${words.touches}`, table], proofs: [`| ${words.conditions.join(' | ')} |\n|---|---|---|`] };
  const head = `> ${words.depth}: ${words[depth]}.${commit ? ` ${words.read} \`${commit}\`.` : ''}`;
  return `${[`# ${key}`, head, ...SECTIONS.flatMap(({ id, title }) => [`## ${title[language]}`, ...(under[id] ?? [])])].join('\n\n')}\n`;
}
