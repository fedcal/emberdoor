/**
 * What the window gets of an analysis that is read (E-13): the document laid out, what it lacks, and who wrote it. It has no address
 * that can be pressed: an analysis is read here, and a link shows where it would lead.
 */
import { markOf, withoutMark } from '../../core/byte-order-mark.mjs';
import { visible } from '../../core/plain.mjs';
import { movedNumbers, readAnalysis } from '../../core/tasks/analysis.mjs';
import { readDocument } from '../../core/tasks/document/read.mjs';
import { formOf } from './forms.mjs';
import { partsOf, writersOf } from './pieces.mjs';

/** What is drawn at once: more of it holds the window for longer than a person waits. */
const HEAVIEST = 12_000;

/** What a version says and lacks. A number that became another condition is a gap like the others: the proofs would be of something else. */
export function judged({ language, versions, text }) {
  const now = readAnalysis(text, { language });
  if (!now.ok) return now;
  const before = versions.map((one) => (one.text === null ? null : readAnalysis(one.text, { language }))).filter((one) => one?.ok).map(({ conditions }) => conditions);
  return { ...now, missing: [...now.missing, ...movedNumbers(before, now.conditions).map((id) => `number-moved:${id}`)] };
}

/** The same gaps for a person: a row that has its number and no words yet is said by its number. */
function saidGaps({ missing }, text, language) {
  const rows = formOf(text, language)?.conditions.rows ?? [];
  return missing.map((gap) => { const row = gap.startsWith('no-number:') && rows[Number(gap.slice(10)) - 1]; return row ? [`no-words:${row.id}`, ...(row.code ? [] : [`code-proof:${row.id}`]), ...(row.product ? [] : [`product-proof:${row.id}`])] : [gap]; }).flat();
}

/** What still lacks before somebody can approve it, for each of the three tabs: a question that is open is one of the text. */
export function gapsOf({ language, versions, text }) {
  const said = judged({ language, versions, text });
  if (!said.ok) return { text: [], conditions: [], questions: [] };
  const all = saidGaps(said, text, language);
  const isOfText = (gap) => /^(?:section|section-twice|left-open|shown-otherwise):/.test(gap) && !gap.endsWith(':proofs');
  return { text: all.filter(isOfText), conditions: all.filter((gap) => !isOfText(gap)), questions: said.open };
}

const node = (one) => (one.type === 'link' && one.kind !== 'heading' ? { ...one, kind: 'refused', differs: false } : one);
const unlinked = (blocks) => blocks.map((block) => ({
  ...block,
  ...(block.children && { children: block.children.map(node) }),
  ...(block.head && { head: block.head.map((cell) => cell.map(node)), rows: block.rows.map((row) => row.map((cell) => cell.map(node))) }),
  ...(block.items && { items: block.items.map((item) => ({ ...item, blocks: unlinked(item.blocks) })) }),
  ...(block.blocks && { blocks: unlinked(block.blocks) }),
}));

export function pageOf(text) {
  if (text === null) return { state: 'refused' };
  if (text.trim() === '') return { state: 'empty' };
  const read = readDocument(text);
  const reason = read.ok ? JSON.stringify(read.blocks).split('"type"').length > HEAVIEST && 'heavy' : read.reason;
  if (reason) return { state: 'plain', reason, hasMark: markOf(text) !== '', text: withoutMark(text).split(/\r\n?|\n/).map(visible).join('\n') };
  const lineOf = (place) => (place === undefined ? null : text.slice(0, place).split(/\r\n?|\n/).length);
  const omitted = read.left.omitted.map(({ from, to, ...piece }) => ({ ...piece, line: lineOf(from) }));
  return { state: 'read', blocks: unlinked(read.blocks), contents: read.contents, left: { ...read.left, omitted }, warning: read.warning ?? null };
}

/** The first words of a part, for the summary, or null when it has none. */
const firstOf = (parts, id) => parts?.find((part) => part.id === id)?.pieces.find(({ kind }) => kind === 'text')?.text ?? null;

/** Who wrote each part, as it is in the last of `versions`. A null name is one that nobody looked for. */
function namesIn(parts, versions, language) {
  const writer = writersOf(versions, language);
  return parts.filter(({ pieces }) => pieces.length > 0).map(({ id, title, pieces }) => ({ id, title, names: [...new Set(pieces.map(({ text }) => writer(id, text)?.by ?? null))] }));
}

const lacksOf = (said, text, language) => {
  if (!said.ok) return { isWhole: false, missing: [], open: [], touches: null };
  const { problem, touches, doubts } = said.touches;
  return { isWhole: true, missing: saidGaps(said, text, language), open: said.open, touches: { problem, count: Object.keys(touches).length, unknown: Object.values(touches).filter(({ answer }) => answer === 'not-known').length, doubts: Object.keys(doubts) } };
};

/** One version of an analysis that was found, by its number, or the last one. */
export function shownOf({ language, path, versions, relation, isMerged, unsent }, wanted) {
  const number = Number.isInteger(wanted) && versions[wanted - 1] ? wanted : versions.length;
  const upTo = versions.slice(0, number);
  const { text } = upTo.at(-1);
  const parts = text === null ? null : partsOf(text, language);
  return {
    state: 'found', language, file: path, number, last: versions.length, relation, isMerged, unsent: unsent?.length ?? null,
    versions: versions.map((one) => ({ number: one.number, by: one.by, at: one.at, commit: one.commit.slice(0, 8) })),
    page: pageOf(text), ...lacksOf(text === null ? { ok: false } : judged({ language, versions: upTo.slice(0, -1), text }), text, language),
    brief: { outcome: firstOf(parts, 'outcome'), estimate: firstOf(parts, 'estimate'), unknown: firstOf(parts, 'unknown') },
    writers: parts ? namesIn(parts, upTo, language) : [],
  };
}
