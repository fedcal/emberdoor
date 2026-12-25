/**
 * An analysis as a form (E-41 to E-45). The document is the only thing that is kept: a field is a place in it, read from it and
 * written back to it. What could not be read again as it was typed is not written, and the reason is said.
 *
 *   formOf(text, language)                     `{ parts, conditions, questions, touches }`, or null when it cannot be read
 *   withField(text, language, field, value)    `{ ok, text }` or `{ ok: false, reason }`. The fields are `part:<id>`, `questions`,
 *                                              `condition:<C1>:what|code|product` and `touch:<area>:answer|where|kinds`
 *   withAct(text, language, act)               the same, for a condition that is added, taken away, put back or taken from outside
 *   isBlank(text, language)                    whether nothing was written or answered yet
 */
import { asWords, conditionsTable, isClean, isPlace, isWholeKind, nextCondition, numberedCell, readAnalysis, SECTIONS, skeletonOf, touchesForm, touchesTable, touchesTitle } from '../../core/tasks/analysis.mjs';
import { partsOf, placedIn } from './pieces.mjs';

/** What is empty on purpose is written, so that who reads it knows that somebody thought of it. */
export const NOTHING_TO_SAY = Object.freeze({
  en: Object.freeze({ discarded: 'No alternative was looked at.', risks: 'No risk was found.', outside: 'Nothing to keep out.', documents: 'No document to update.', questions: 'No open question.', unknown: 'Nothing that I know of.' }),
  it: Object.freeze({ discarded: 'Nessuna alternativa presa in esame.', risks: 'Nessun rischio trovato.', outside: 'Nulla da tenere fuori.', documents: 'Nessun documento da aggiornare.', questions: 'Nessuna domanda aperta.', unknown: 'Nulla che io sappia.' }),
});
/** The beginning of a proof that is not needed: the reason comes after it. */
export const NO_PROOF = Object.freeze({ en: 'None: ', it: 'Nessuna: ' });

const refused = (reason) => ({ ok: false, reason });
const taken = (text) => ({ ok: true, text });
const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const toLines = (text) => text.replace(/\r\n?/g, '\n');
const tidy = (words) => toLines(words).replace(/^(?:[ \t]*\n)+/, '').trimEnd();

/* ------------------------------------------------------------------ reading */

/** The pieces that a person writes as words: all of them, or in the part of the changes those above the table. Null when some are under it. */
function freeOf({ id, pieces }, language) {
  const table = pieces.findIndex(({ text }) => /^<!-- emberdoor:touches -->/.test(text));
  if (id !== 'changes' || table === -1) return pieces;
  if (table < pieces.length - 1) return null;
  return pieces.slice(0, pieces[table - 1]?.text === touchesTitle(language) ? table - 1 : table);
}

function wordsOf(part, text, language) {
  const free = part.state === 'twice' || part.id === 'proofs' ? null : freeOf(part, language);
  return free && (free.length === 0 ? '' : toLines(text.slice(free[0].from, free.at(-1).to)));
}

function conditionsOf(text, language) {
  const part = partsOf(text, language).find(({ id }) => id === 'proofs');
  if (part?.state === 'twice') return { state: 'in-file', rows: [] };
  const tables = part?.pieces.filter(({ kind }) => kind === 'table') ?? [];
  const known = readAnalysis(text, { language });
  if (tables.length === 0) return { state: known.conditions.length > 0 ? 'in-file' : 'rows', rows: [] };
  const [{ text: source, columns, rows: cells }] = tables;
  const rows = cells.map(([first = '', code = '', product = '']) => ({ ...numberedCell(first), code, product }));
  const isWhole = tables.length === 1 && columns.length === 3 && cells.every((row) => row.length <= 3) && toLines(source).split('\n').length === rows.length + 2;
  const isNumbered = rows.every(({ id }) => id !== null) && new Set(rows.map(({ id }) => id)).size === rows.length;
  // What the reader of the analysis sees has to be the same conditions.
  const isAlike = isSame(known.conditions.map(({ id }) => id), rows.filter(({ what }) => what !== '').map(({ id }) => id));
  return isWhole && isNumbered && isAlike ? { state: 'rows', rows } : { state: 'in-file', rows: [] };
}

const writtenQuestions = (rows) => rows.map(({ ask, answer }) => {
  const [question, said] = [ask, answer].map((words) => words.split('\n').map((line, i) => (i === 0 || line === '' ? line : `  ${line}`)).join('\n'));
  return `- [${said ? 'x' : ' '}] ${question}${said ? `\n\n  ${said}` : ''}`;
}).join('\n');

/** Only questions that are written as the form writes them. Any other text is corrected as words. */
function questionsOf(words, language) {
  if (words === null) return { state: 'text', isNone: false, rows: [] };
  if (words === '' || words === NOTHING_TO_SAY[language].questions) return { state: 'rows', isNone: words !== '', rows: [] };
  const rows = words.split(/\n(?=- \[[ x]\] )/).map((item) => {
    const [ask, ...answer] = item.replace(/^- \[[ x]\] /, '').replace(/^ {2}/gm, '').split('\n\n');
    return { ask, answer: answer.join('\n\n') };
  });
  // A list in a question has questions of its own, which the form would not show.
  const isOurs = writtenQuestions(rows) === words && !rows.some(({ ask, answer }) => /^\s*(?:[-*+]|\d+[.)])\s/m.test(ask) || /^\s*[-*+]\s+\[[ xX]\]/m.test(answer));
  return isOurs ? { state: 'rows', isNone: false, rows } : { state: 'text', isNone: false, rows: [] };
}

export function formOf(text, language) {
  const placed = placedIn(text, language);
  if (!placed) return null;
  const parts = SECTIONS.map(({ id, title }) => {
    const part = placed.find((one) => one.id === id);
    return { id, title: title[language], state: part?.state ?? 'absent', words: part ? wordsOf(part, text, language) : id === 'proofs' ? null : '' };
  });
  const { state, rows = {}, doubts = {} } = touchesForm(text);
  const rowsOrNew = state === 'absent' ? touchesForm(touchesTable()).rows : rows;
  return {
    parts, conditions: conditionsOf(text, language), questions: questionsOf(parts.find(({ id }) => id === 'questions').words, language),
    touches: { state: state === 'absent' ? 'rows' : state, rows: rowsOrNew, doubts },
  };
}

const withoutTitle = (text) => toLines(text).replace(/^# .*\n/, '');
export const isBlank = (text, language) => withoutTitle(text) === withoutTitle(skeletonOf({ language, title: 'x' }));

/* ------------------------------------------------------------------ writing */

const SWALLOWS = ['pre', 'script', 'style', 'textarea', 'details', 'template', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'plaintext', 'select', 'svg', 'math'];
const count = (text, form) => text.match(form)?.length ?? 0;
/** Whether something is opened here that a platform would take to go on after it, with all the parts that come later. The reader of the app shows it as words. */
function hidesRest(words) {
  const seen = words.replace(/^( {0,3})(`{3,}|~{3,})[^]*?^ {0,3}\2[^\n]*$/gm, '').replace(/(`+)[^`][^]*?\1/g, '').replace(/<!--[^]*?-->/g, '');
  return /<!--|<\?|<!\[CDATA\[|<![a-z]/i.test(seen) || SWALLOWS.some((name) => count(seen, new RegExp(`<${name}(?![\\w-])`, 'gi')) > count(seen, new RegExp(`</${name}\\s*>`, 'gi')));
}

/** The text with `own` between two places, and an empty line before and after it. */
function putIn(text, from, to, own) {
  const end = text.includes('\r\n') ? '\r\n' : '\n';
  const after = text.slice(to).replace(/^(?:[ \t]*(?:\r\n|\r|\n))+/, '');
  const all = [text.slice(0, from).trimEnd(), own.replaceAll('\n', end), after].filter((one) => one.trim() !== '').join(end + end);
  return after.trim() === '' ? `${all}${end}` : all;
}

/** The text with a title for the part, before the first of those that come after it. */
function withTitle(text, language, id) {
  const placed = placedIn(text, language);
  if (placed.some((part) => part.id === id)) return text;
  const order = SECTIONS.map((one) => one.id);
  const next = placed.filter((part) => order.indexOf(part.id) > order.indexOf(id)).toSorted((one, other) => order.indexOf(one.id) - order.indexOf(other.id))[0];
  const at = next?.from ?? text.length;
  return putIn(text, at, at, `## ${SECTIONS.find((one) => one.id === id).title[language]}`);
}

/** Whether the parts are the same ones, and only what is in `id` is another one. */
function isOnlyIn(id, before, after, language) {
  const [old, now] = [before, after].map((text) => placedIn(text, language));
  const others = (parts) => parts.filter((part) => part.id !== id).map((part) => [part.id, part.state, part.pieces.map(({ text }) => text)]);
  return now !== null && now.find((part) => part.id === id)?.state !== 'twice' && isSame(others(old), others(now));
}

const partIn = (text, language, id) => placedIn(text, language).find((part) => part.id === id);

function withWords(text, language, id, words) {
  if (!SECTIONS.some((one) => one.id === id) || id === 'proofs') return refused('no-piece');
  const own = tidy(words);
  const before = formOf(text, language);
  if (before.parts.find((part) => part.id === id).words === null) return refused('in-file');
  const base = withTitle(text, language, id);
  const part = partIn(base, language, id);
  const free = freeOf(part, language);
  const next = putIn(base, free[0]?.from ?? part.body, free.at(-1)?.to ?? part.body, own);
  if (!isOnlyIn(id, text, next, language)) return refused('breaks-parts');
  const after = formOf(next, language);
  const isThere = after.parts.find((one) => one.id === id).words === own && isSame(after.conditions, before.conditions) && isSame(after.touches, before.touches);
  return isThere ? taken(next) : refused('breaks-parts');
}

/** How a text is read again from a cell: on one line, and the bar as itself. */
const inCell = (words) => words.replaceAll('emberdoor:touches', 'emberdoor touches').replace(/\s+/g, ' ').trim().replaceAll('\\|', '|');

/** The document with these conditions, in place of the table that is there. */
export function withConditions(text, language, rows) {
  const before = formOf(text, language);
  if (before.conditions.state !== 'rows') return refused('in-file');
  const base = withTitle(text, language, 'proofs');
  const part = partIn(base, language, 'proofs');
  const at = partsOf(base, language).find(({ id }) => id === 'proofs').pieces.findIndex(({ kind }) => kind === 'table');
  const place = at === -1 ? { from: part.to, to: part.to } : part.pieces[at];
  const next = putIn(base, place.from, place.to, conditionsTable(language, rows));
  const meant = rows.map(({ id, what, code, product }) => ({ id, what: inCell(what), code: inCell(code), product: inCell(product) }));
  const after = formOf(next, language);
  const isThere = isOnlyIn('proofs', text, next, language) && isSame(after.conditions, { state: 'rows', rows: meant }) && isSame(after.touches, before.touches);
  return isThere ? taken(next) : refused('breaks-parts');
}

function withCondition(text, language, [which, side], value) {
  const { state, rows } = formOf(text, language).conditions;
  if (state !== 'rows') return refused('in-file');
  if (!rows.some(({ id }) => id === which) || !['what', 'code', 'product'].includes(side)) return refused('no-piece');
  return withConditions(text, language, rows.map((row) => (row.id === which ? { ...row, [side]: value } : row)));
}

function questionsIn(value) {
  try {
    const rows = JSON.parse(value);
    return Array.isArray(rows) && rows.every((row) => typeof row?.ask === 'string' && typeof row.answer === 'string') ? rows : null;
  } catch { return null; }
}

function withQuestions(text, language, value) {
  const given = questionsIn(value);
  if (!given) return refused('no-piece');
  if (formOf(text, language).questions.state !== 'rows') return refused('in-file');
  const inLines = (words) => tidy(words).split('\n').map((line) => line.trim()).join('\n');
  const rows = given.map(({ ask, answer }) => ({ ask: inLines(ask).replace(/\n{2,}/g, '\n'), answer: inLines(answer) })).filter(({ ask, answer }) => ask || answer);
  if (rows.some(({ ask }) => !ask)) return refused('answer-to-nothing');
  const next = withWords(text, language, 'questions', writtenQuestions(rows));
  if (!next.ok) return next;
  return isSame(formOf(next.text, language).questions.rows, rows) ? next : refused('breaks-parts');
}

/** The row of one area with another answer, another place, or other things that it is made with. */
function changedRow(row, side, value) {
  if (side === 'answer') return ['yes', 'no', 'not-known'].includes(value) ? { ...row, answer: value } : 'no-piece';
  if (side === 'where') return value.trim() === '' || isPlace(value) ? { ...row, point: value.trim() || null } : 'no-place';
  if (side !== 'kinds') return 'no-piece';
  const kinds = value.split(',').filter(Boolean);
  return kinds.every(isWholeKind) ? { ...row, kinds } : 'no-piece';
}

function withTouch(text, language, [area, side], value) {
  const { state, rows } = formOf(text, language).touches;
  if (state !== 'rows') return refused('in-file');
  const row = Object.hasOwn(rows, area) ? changedRow(rows[area], side, value) : 'no-piece';
  if (typeof row === 'string') return refused(row);
  // Code that does not change is made with nothing: both together would count as not known.
  const table = touchesTable({ ...rows, [area]: row.answer === 'no' && area === 'code' ? { ...row, kinds: [] } : row });
  const now = touchesForm(text);
  const meant = touchesForm(table).rows;
  const isThere = (next) => isOnlyIn('changes', text, next, language) && isSame(touchesForm(next).rows, meant) && (side !== 'where' || meant[area].point === (row.point && inCell(row.point)));
  if (now.state === 'rows') {
    const next = text.slice(0, now.from) + (text.includes('\r\n') ? table.replaceAll('\n', '\r\n') : table) + text.slice(now.to);
    return isThere(next) ? taken(next) : refused('breaks-parts');
  }
  const base = withTitle(text, language, 'changes');
  const { to } = partIn(base, language, 'changes');
  const next = putIn(base, to, to, `${touchesTitle(language)}\n\n${table}`);
  return isThere(next) ? taken(next) : refused('breaks-parts');
}

/** What the text of the field was before may stay in a document that somebody wrote in another way. What is new may not make it one that nobody can approve. */
const staysApprovable = (text, next, language) => readAnalysis(next, { language }).approvable || !readAnalysis(text, { language }).approvable;

export function withField(text, language, field, value) {
  if (!isClean(value)) return refused('hidden-signs');
  if (hidesRest(field === 'questions' ? (questionsIn(value) ?? []).map(({ ask, answer }) => `${ask}\n\n${answer}`).join('\n\n') : value)) return refused('hides-rest');
  const next = placed(text, language, field, value);
  return next.ok && !staysApprovable(text, next.text, language) ? refused('hides-rest') : next;
}

function placed(text, language, field, value) {
  const [what, ...where] = field.split(':');
  if (what === 'part') return withWords(text, language, where[0], value);
  if (what === 'condition') return withCondition(text, language, where, value);
  if (what === 'touch') return withTouch(text, language, where, value);
  return what === 'questions' ? withQuestions(text, language, value) : refused('no-piece');
}

const numberOf = ({ id }) => Number(id.slice(1));
const EMPTY = Object.freeze({ what: '', code: '', product: '' });

/** More conditions, each with the next number. `earlier` are the texts of all the versions: a number that one of them had is never given again. */
function added(text, language, rows, { earlier, whats }) {
  const all = whats.reduce((now, what) => {
    const id = now && nextCondition([...earlier, text, ...now.map((row) => `| ${row.id}. |`)]);
    return id ? [...now, { ...EMPTY, id, what }] : null;
  }, []);
  if (!all) return refused('no-number-left');
  const next = withConditions(text, language, [...rows, ...all]);
  return next.ok ? { ...next, id: all[0]?.id ?? null } : next;
}

/** `act`: `{ do, which, earlier, base, outside }`. `base` is the version from which the person began, `outside` the conditions of the platform. */
export function withAct(text, language, { do: what, which, earlier = [], base = '', outside = [] }) {
  const { state, rows } = formOf(text, language).conditions;
  if (state !== 'rows') return refused('in-file');
  if (what === 'add-condition') return added(text, language, rows, { earlier, whats: [''] });
  if (what === 'take-conditions') return outside.every(isClean) ? added(text, language, rows, { earlier, whats: outside.map(asWords) }) : refused('hidden-signs');
  const isThere = rows.some(({ id }) => id === which);
  if (what === 'drop-condition' && isThere) return withConditions(text, language, rows.filter(({ id }) => id !== which));
  const old = base && formOf(base, language)?.conditions.rows.find(({ id }) => id === which);
  if (what !== 'restore-condition' || isThere || !old) return refused('no-piece');
  return withConditions(text, language, [...rows, old].toSorted((one, other) => numberOf(one) - numberOf(other)));
}
