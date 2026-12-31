/**
 * What a checked forecast hands on: a workpaper, and a signal when a week closes below zero. Node standard library only.
 *
 *   cashPaper(doc, r, file)               the specification of the workpaper
 *   cashSignals(r, file)                  signal.v1, one for each department that has to know
 *   signalGaps(root, wave, signals)       { findings, unmeasured }: is each of them on the blackboard of the wave?
 */
import fs from 'node:fs';
import path from 'node:path';

import { asTable } from './cash-table.mjs';
import { kernel } from './kernel-live.mjs';

const SENDER = 'treasury-analyst.signals';
/** Who acts on a week below zero: the one who looks after the company's future, and the one who keeps decisions. */
const OWNERS = [
  { id: 'deals', domain: 'restructuring', owner: 'emberdoor-deals', asksFor: 'Which facts must be ready for a professional before that week?' },
  { id: 'decisions', domain: 'decisions', owner: 'emberdoor-business:decision-steward', asksFor: 'Which decision must be taken before that week, by whom, and by which day?' },
];
const QUESTIONS = [
  'Which duties do the people who run the business have from today, in this country, with the week above?',
  'By which day must somebody act, and under which rule?',
  'Which payments may still be made, and in which order?',
  'Which papers do you need to answer?',
];

export function cashPaper(doc, { figures, signals, about = [] }, file) {
  const [from, to] = [doc.weeks[0].start, doc.weeks.at(-1).end];
  const below = signals.length > 0;
  const questions = below ? ['## Questions for an insolvency professional', '', `The forecast closes below zero in week ${signals[0].week}, ending ${signals[0].ends}. What follows from it is not answered here.`, '', ...QUESTIONS.map((q) => `- ${q}`), ''] : [];
  return {
    id: `cash-forecast-${from}`, producedBy: 'cash-forecast-check', title: `Cash forecast, ${from} to ${to}`, period: `${from} to ${to}`,
    text: [asTable(doc, figures, []), ...questions].join('\n'), inputs: [file, doc.plan.file, doc.bank.file],
    computed: [{ label: `closing balance of the lowest week, week ${figures.lowest.week}`, figure: figures.lowest.closing, formula: 'opening balance, plus receipts, less payments, week by week', input: file }],
    limitations: ['Only the lines of the plan are counted. A receipt or a payment that nobody wrote down is missing here too.', 'It does not say whether the business can pay its debts, or who has to be paid first.', ...(about ?? []).map((n) => `Note: ${n}.`)],
    reservedAct: below ? 'insolvency-appointment' : null,
  };
}

export function cashSignals({ signals, figures }, file) {
  if (!signals.length) return [];
  const [first] = signals;
  return OWNERS.map(({ id, domain, owner, asksFor }) => ({
    schema: 'signal.v1', producedBy: SENDER, id: `negative-week-${first.ends}-${id}`, domain, suggestedOwner: owner,
    claim: `The cash forecast closes at ${first.closing} ${figures.currency} in week ${first.week}, ending ${first.ends}.`,
    basis: 'observed', evidence: [{ kind: 'file', ref: file }], asksFor, urgency: 'blocking', trigger: 'the check of the weekly cash forecast',
  }));
}

function sent(dir) {
  const read = fs.readdirSync(dir).filter((f) => f.endsWith('.signals.json')).map((name) => {
    try { return { list: [JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))].flat() }; } catch { return { unread: name }; }
  });
  return { list: read.flatMap((r) => r.list ?? []), unread: read.flatMap((r) => r.unread ?? []) };
}

export function signalGaps(root, wave, signals) {
  if (!/^[\w-][\w.-]*$/.test(wave)) return { findings: [], unmeasured: [`${kernel.brief(wave)} is not the name of a wave`] };
  if (!signals.length) return { findings: [], unmeasured: [] };
  const dir = path.join(kernel.paths(root).blackboard, wave);
  if (!fs.existsSync(dir)) return { findings: [], unmeasured: [`the wave ${wave} is not on the blackboard`] };
  const { list, unread } = sent(dir);
  const there = (s) => list.some((o) => o?.schema === 'signal.v1' && o.id === s.id && o.suggestedOwner === s.suggestedOwner && !kernel.contractProblems('signal.v1', o).length && !kernel.signalProblems(o).length);
  return {
    findings: signals.filter((s) => !there(s)).map((s) => ({ week: null, message: `the wave ${wave} cannot close: no signal tells ${s.suggestedOwner} about the week below zero (${s.id})` })),
    unmeasured: unread.map((name) => `${wave}/${kernel.brief(name)} cannot be read`),
  };
}
