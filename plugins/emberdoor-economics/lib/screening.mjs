/**
 * The conditions of a call against the facts of a project. Node standard library only.
 *
 *   screen(rules, answers, call)       { findings, unmeasured, notes, rows }: every condition of the call has one answer
 *   screeningPaper(root, rows, call)   the specification of the workpaper
 *
 * There is no overall answer, on purpose: whether a project is eligible is for the funder to say.
 */
import path from 'node:path';

import { kernel } from './kernel-live.mjs';
import { cell } from './paper.mjs';

const same = (v) => String(v ?? '').trim().toLowerCase();
/** A ruling written where a fact belongs. */
const RULING = /\b(?:in)?eligib\w*|\bqualif(?:y|ies|ied)\b|\bammissibil\w*/i;
const NOT_IN_AN_ID = /[^A-Za-z0-9._-]+/g;
const LONGEST = { id: 40, paper: 76, title: 200, period: 60 };

export function screen(rules, answers, call) {
  const calls = [...new Set(rules.map((r) => r.call))];
  const wanted = call ?? calls[0];
  if (!call && calls.length > 1) return { findings: [], unmeasured: [`which call? (--call: ${calls.map((c) => kernel.brief(c)).join(', ')})`], notes: [], rows: [] };
  const conditions = rules.filter((r) => r.kind === 'condition');
  const mine = conditions.filter((r) => same(r.call) === same(wanted));
  if (!mine.length) return { findings: [], unmeasured: [`grant-call-rules holds no condition of ${kernel.brief(wanted)}: copy them from the call first`], notes: [], rows: [] };
  const rows = mine.map((rule) => ({ rule, answer: answers.find((a) => same(a.rule) === same(rule.id)) }));
  const known = new Set(conditions.map((r) => same(r.id)));
  return {
    unmeasured: [],
    findings: [
      ...rows.filter((r) => !r.answer).map((r) => ({ at: `condition ${kernel.brief(r.rule.id)}`, rule: 'no-answer', message: `nobody compared "${kernel.brief(r.rule.name)}" with the project`, why: 'A condition that is passed over is the one that costs the grant. Write undetermined when it is not known' })),
      ...answers.filter((a) => !known.has(same(a.rule))).map((a) => ({ at: `answer ${kernel.brief(a.id)}`, rule: 'no-such-condition', message: `${kernel.brief(a.rule)} is not a condition in grant-call-rules`, why: 'Copy the words of the call first' })),
      ...rows.filter((r) => RULING.test(r.answer?.fact ?? '')).map((r) => ({ at: `answer ${kernel.brief(r.answer.id)}`, rule: 'ruling-not-a-fact', message: 'the fact says who is eligible, and only the funder does', why: 'Write what is true of the project' })),
    ],
    notes: rows.filter((r) => r.answer?.answer === 'undetermined').map((r) => `undetermined  ask: ${kernel.brief(r.answer.question)}`),
    rows,
  };
}

const fileOf = (evidence) => (typeof evidence === 'string' ? evidence : evidence?.path);

/** A page of the web is a source with its days; a file of the project is an input, with its fingerprint. */
function origin({ rule }) {
  const { url, path: file, title, checkedOn, expires } = rule.source;
  return url ? { source: { id: `call-${rule.id}`.replace(NOT_IN_AN_ID, '-').slice(0, LONGEST.id), publisher: title, url, retrieved: checkedOn, expires } } : { file };
}

export function screeningPaper(root, rows, call) {
  const name = call ?? rows[0].rule.call;
  const read = rows.map((r) => ({ ...r, from: origin(r), shown: fileOf(r.answer.document) }));
  const registers = ['grant-call-rules', 'grant-screening'].map((id) => path.relative(root, kernel.rowsFile(root, id).file));
  const open = read.filter((r) => r.answer.answer === 'undetermined');
  const fact = (r, mark) => (r.answer.fact ? `${cell(r.answer.fact)}${r.shown ? ` ${mark(r.shown)}` : ''}` : 'not known');
  const line = (r, mark) => `| ${cell(r.rule.name)} | "${cell(r.rule.words)}" ${r.from.source ? `[src:${r.from.source.id}]` : mark(r.from.file)} | ${fact(r, mark)} | ${r.answer.answer} |`;
  return {
    id: `funding-call-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, LONGEST.paper).replace(/-$/, ''), producedBy: 'screen-call',
    title: `Conditions of ${name} against the project`.slice(0, LONGEST.title), period: name.slice(0, LONGEST.period),
    text: (mark) => [`# Conditions of ${cell(name)} against the project`, '', 'Each row holds the words of the call, a fact of the project and the answer to that one condition. There is no overall answer: the funder gives it.', '',
      '| Condition | Words of the call | Fact of the project | Answer |', '|---|---|---|---|', ...read.map((r) => line(r, mark)), '',
      ...(open.length ? ['## To ask', '', ...open.map((r) => `- ${cell(r.answer.question)}`), ''] : [])].join('\n'),
    inputs: [...registers, ...read.flatMap((r) => [r.from.file, r.shown].filter(Boolean))],
    sources: read.flatMap((r) => r.from.source ?? []),
    limitations: ['Only the conditions copied into grant-call-rules were compared. Whether they are all of them is for the person who read the call.', `${open.length} of ${read.length} conditions have no answer yet.`],
  };
}
