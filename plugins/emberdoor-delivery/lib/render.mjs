/**
 * The text form of the report. A pure function of the same object that --json prints, so the two cannot
 * say different things. What to do comes first. Everything that came from outside passes through `clean`.
 */
import { clean } from './text.mjs';

const WIDTH = 18;
const OTHER = { findings: 'There is something to fix.', 'could-not-measure': 'Could not measure everything: this is not a pass.' };

/** What a complete file may claim: about the platform's rules, only what was read. */
function completeLine(r) {
  if (r.mode === 'offline') return 'The file is complete. Nothing was tried.';
  const approvals = r.capabilities.filter((c) => c.id.startsWith('approval:'));
  const enforced = approvals.filter((c) => c.state === 'enforced');
  const rules = !approvals.length ? 'No environment needs an approval, so no rule was read.'
    : enforced.length < approvals.length ? 'Not every approval is enforced by the platform: see below.'
      : 'The platform enforces the approvals it was asked about.';
  return `The file is complete. ${rules} No deployment was tried.`;
}
const verdictLine = (r) => `${OTHER[r.verdict] ?? completeLine(r)} (exit ${r.exitCode})`;

/** One part: its state, who does it, then what is missing and what a person should know. */
function partLines(c) {
  const name = c.label ? `${clean(c.id)} (${clean(c.label)})` : clean(c.id);
  const more = [
    c.missing.length && `missing: ${c.missing.join('; ')}`,
    c.reason && `Not read: ${c.reason.text}`,
    ...c.notes.map((n) => n.text),
    c.needs && `Needs: ${c.needs.text}`,
    c.plan && `Offered by: ${c.plan.offeredBy} (${c.plan.source}, read ${c.plan.readOn})`,
    ...c.accounts.map((a) => `You need ${a.what}: ${a.page}`),
  ].filter(Boolean);
  return [`  ${c.state.padEnd(WIDTH)}${name}  [${clean(c.doneBy.name)}]`, ...more.map((s) => `  ${' '.repeat(WIDTH)}  ${clean(s, 500)}`)];
}

function problemLines(r) {
  if (!r.problems.length) return [];
  const lines = r.problems.map((p) => `  problem           ${p.path ? `${clean(p.path)}: ` : ''}${clean(p.text, 400)}`);
  return ['', ...lines, '', 'Nothing else is checked until the file is valid.'];
}

const section = (title, lines) => (lines.length ? ['', title, ...lines] : []);

/** What this report cannot tell, or what a person has to look at. */
function openLines(r) {
  if (!r.tenant) return [];
  const notBuilt = r.capabilities.filter((c) => c.state === 'not-built').map((c) => c.id);
  return [
    r.mode === 'offline' && 'Offline, an approval is only what the file says: --online asks your platform',
    r.notCheckable.length && `Look at these yourself, no program checked them: ${r.notCheckable.join(', ')}`,
    notBuilt.length && `Not in this version of Emberdoor: ${notBuilt.join(', ')}`,
    r.ignored.length && `In the file, and not used by this version: ${r.ignored.map((k) => clean(k)).join(', ')}`,
  ].filter(Boolean).map((s) => `  - ${s}`);
}

function planLines(r, plans) {
  if (!r.planFacts.length) return [];
  if (!plans) return ['', `The check knows ${r.planFacts.length} facts about what your vendors' plans offer: --plans shows them.`];
  return section('What the plans offer, as the vendors\' pages said on the date shown', r.planFacts.map((f) => `  - ${f.statement} (${f.source}, read ${f.readOn})`));
}

export function renderCheck(r, { plans = false } = {}) {
  const toFix = r.capabilities.filter((c) => c.finding);
  const unread = r.capabilities.filter((c) => c.state === 'could-not-measure' && !c.finding);
  const rest = r.capabilities.filter((c) => !toFix.includes(c) && !unread.includes(c));
  return [
    `Delivery of ${r.tenant ? clean(r.tenant) : '(no valid delivery file)'}: ${r.mode} check of ${r.file}`,
    verdictLine(r),
    ...(r.asked ? [`Asked: ${r.asked.host}, repository ${clean(r.asked.repository)}, with the credential in ${clean(r.asked.variable)}`] : []),
    ...(r.notRead ? [`The code platform told us nothing: ${clean(r.notRead.text, 400)}`] : []),
    ...problemLines(r),
    ...section('To fix', toFix.flatMap(partLines)),
    ...section('Not measured', unread.flatMap(partLines)),
    ...section('Still open', openLines(r)),
    ...section('Everything else', rest.flatMap(partLines)),
    ...section('What costs money, on your accounts', r.costs.map((c) => `  - ${clean(c.what)}: ${c.note.text}${c.page ? ` ${c.page}` : ''}`)),
    ...planLines(r, plans),
    '', verdictLine(r),
  ].join('\n');
}
