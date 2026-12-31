/**
 * The text form of the report. A pure function of the same object that --json prints, so the two cannot
 * say different things. In `check`, what to do comes first. Everything that came from outside passes through `clean`.
 */
import { stateWords } from './confirmations.mjs';
import { EXPERIMENTAL } from './experimental.mjs';
import { unprovenLines } from './render-unproven.mjs';
import { WITH_WORDS } from './tenant.mjs';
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

function fileProblems(r) {
  if (!r.problems.length) return [];
  const lines = r.problems.map((p) => `  problem           ${p.path ? `${clean(p.path)}: ` : ''}${clean(p.text, 400)}`);
  return ['', ...lines, '', 'Nothing else is checked until the file is valid.'];
}

const section = (title, lines) => (lines.length ? ['', title, ...lines] : []);

/** What somebody set in a configuration of their own, where it does nothing. */
const layerLines = (r) => (r.ignoredLayers ?? []).map(({ layer, keys }) => (keys
  ? `Ignored in your ${layer} configuration: ${keys.map((k) => clean(k)).join(', ')}. Only the file that the project shares counts`
  : `Your ${layer} configuration could not be read. No delivery key in it would count`));

/** What this report cannot tell, or what a person has to look at. */
function openLines(r) {
  if (!r.tenant) return layerLines(r).map((s) => `  - ${s}`);
  const notBuilt = r.capabilities.filter((c) => c.state === 'not-built').map((c) => c.id);
  return [
    'The cycle itself (the record, promotions, the pipeline) is experimental, was never tried on real platforms, and is off until you turn it on',
    r.mode === 'offline' && 'Offline, an approval is only what the file says: --online asks your platform',
    r.notCheckable.length && `Look at these yourself, no program checked them: ${r.notCheckable.join(', ')}`,
    notBuilt.length && `Not in this version of Emberdoor: ${notBuilt.join(', ')}`,
    ...layerLines(r),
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
    ...fileProblems(r),
    ...section('To fix', toFix.flatMap(partLines)),
    ...section('Not measured', unread.flatMap(partLines)),
    ...section('Still open', openLines(r)),
    ...section('Everything else', rest.flatMap(partLines)),
    ...section('What costs money, on your accounts', r.costs.map((c) => `  - ${clean(c.what)}: ${c.note.text}${c.page ? ` ${c.page}` : ''}`)),
    ...planLines(r, plans),
    '', verdictLine(r),
  ].join('\n');
}

const age = (seconds) => (seconds < 3600 ? `${Math.floor(seconds / 60)} min` : seconds < 172_800 ? `${Math.floor(seconds / 3600)} h` : `${Math.floor(seconds / 86_400)} days`);
const heading = (r, what) => [`${what} of ${r.tenant ? clean(r.tenant) : '(no tenant)'}`, `Record: ${r.record.branch}, last read ${r.record.fetchedAt ? clean(r.record.fetchedAt) : 'never'}`, ''];
const ending = (r, words) => `${words[r.verdict] ?? r.verdict}${r.reason ? `: ${clean(r.reason, 400)}` : ''} (exit ${r.exitCode})`;
const problemLines = (problems, notice = null) => [...(notice ? [`  notice    ${clean(notice, 400)}`] : []), ...problems.map((p) => `  problem   ${clean(p.path)}: ${clean(p.message, 400)}`)];

/** What stood behind the weakest yes of a release: never only "accepted" or "live". */
const BEHIND = {
  enforced: 'enforced: the platform held the job until a person answered',
  stated: 'stated: a person said so, and no platform enforced it',
  manual: 'manual: somebody acted by hand, and no platform asked a person',
};
const NOT_ENOUGH = { 'stated-acceptance': 'this acceptance was only stated, so it does not open production: no platform enforced it' };
const behind = (x) => [...(x.enforcement ? [`      ${BEHIND[x.enforcement]}`] : []), ...(x.cannotPromote ? [`      ${NOT_ENOUGH[x.cannotPromote]}`] : [])];
const nameOf = (account) => (account ? clean(`${account.provider} ${account.accountId}`) : 'nobody known');
/** A word of the person who had the work is never shown as an independent one, and neither is one where nobody can tell. */
const AUTHOR_NOT_KNOWN = 'whether that is the author is not known';
const authorWords = ({ byAuthor, account }, word) => (byAuthor ? `${word} by the author` : account && byAuthor === null && ['accepted', 'approved', 'deployed'].includes(word) ? AUTHOR_NOT_KNOWN : null);
const decisionLine = (d) => `      ${d.decision}${d.environment ? ` in ${clean(d.environment)}` : ''} by ${nameOf(d.account)}, ${d.enforcement}${d.listed === false ? ', not among the approvers of the delivery file' : ''}${authorWords(d, d.decision) ? `, ${authorWords(d, d.decision)}` : ''}`;
const factsLine = (late) => late.map((x) => clean(x)).join(', ');
const againLine = (r) => `      computed again from step ${r.keeps}, because of what arrived late: ${factsLine(r.late)}. ${r.account ? `Asked for in the delivery file, said by ${nameOf(r.account)}, not verified` : 'Written by itself: the platform showed it late, and it only takes back'}`;
const WRONG = {
  failed: 'failed, and no later complete run made up for it',
  unproven: 'skipped a test, ran none or could not be measured, and no later complete run made up for it',
  gone: 'is in the record, and the platform does not give it any more as it was',
};
/** What went wrong in a release that was live with a task, in a few words: `failed verify in production (run/1200)`. */
const STORY = { failed: 'failed', unproven: 'did not prove', gone: 'lost its result of' };
const wentWrong = (p) => `${STORY[p.code]} ${p.test ? clean(p.test) : 'a test'}${p.environment ? ` in ${clean(p.environment)}` : ''} (${clean(p.ref)})`;
/** The way of a task through production, only when there is more to say than its state: a release went wrong, or a newer one delivered. */
function storyLines(production) {
  if (production.length < 2 && !production.some((x) => x.problems.length)) return [];
  const parts = production.map((x) => {
    const name = `release ${clean(x.release)}`;
    const wrong = x.problems.length ? `${wentWrong(x.problems[0])}${x.problems.length > 1 ? ` and ${x.problems.length - 1} more` : ''}` : null;
    if (x.delivered) return `delivered with ${name}${x.confirmed ? ', as a person says' : ''}${wrong ? `, which ${wrong}` : ''}`;
    if (wrong) return `${name} ${wrong}`;
    return `${name} is live${x.confirmed === 'replaced' ? ', and another task took its place there, as a person says' : ` and holds the change${x.confirmed ? ', as a person says' : ''}`}`;
  });
  return [`      in production: ${parts.join('; ')}`];
}
/** Whose word a state rests on. Nobody proved who wrote it, so it is what the file says. */
function confirmedLine({ release, commit, at, reason, statedIn }) {
  const where = statedIn ? `the delivery file of commit ${clean(statedIn).slice(0, 12)}` : 'the delivery file';
  return `      confirmed for release ${clean(release)}, built from commit ${clean(commit ?? 'unknown').slice(0, 12)}${at ? `, said on ${at}` : ', said'} in ${where}, not verified${reason ? `: ${clean(reason, 300)}` : ''}`;
}
const confirmedLines = (x) => (x.confirmed ? [confirmedLine(x.confirmed)] : []);
/** For `status`, which asks no platform. */
const reviewLines = (x) => (x.confirmed ? [`      whether the platform still asks an approver for a yes to these words was not looked at here: emberdoor delivery reconcile --task ${clean(x.id)} does`] : []);
/** The record alone does not say why: git and the platforms have to be asked. */
const notYetLines = (x) => (x.state === 'in_release' && x.production?.length ? [`      live, and not delivered: emberdoor delivery reconcile --task ${clean(x.id)} says what is in the way`] : []);
const MISSING = (m) => `      missing: ${clean(m.change)} is not proven to be in release ${clean(m.release)}, the live one that misses the least. The task is delivered with a release that holds every merged change`;
/** What is in the way of a task, each thing once. */
function wrongLines({ id, problems, missing = [], unproven = null }) {
  const isSaid = (m) => unproven?.release === m.release && unproven.changes.some((c) => c.change === m.change);
  return {
    problems: problems.flatMap((p) => (p.code !== 'unread' ? [badLine(p)] : unproven ? unprovenLines(unproven, id, p.at) : [])),
    missing: missing.filter((m) => !isSaid(m)).map(MISSING),
  };
}
const badLine = (p) => `      problem: ${p.release ? `release ${clean(p.release)}, ` : ''}${clean(p.ref)}${p.test ? ` (${clean(p.test)}${p.environment ? ` in ${clean(p.environment)}` : ''})` : ''} ${WRONG[p.code]}, ${p.at}`;
/** Exit 1 of a run that did all its work: the words say what is red, and not that the command went wrong. */
const redWords = (r) => (r.reason || r.subjects.some((s) => s.outcome !== 'ok') ? 'A test is red' : 'A test is red, and no later complete run made up for it. The command itself worked: everything was read and written');
const askLine = (c) => `      if ${factsLine(c.late.map((l) => `${l.ref} (${l.at})`))} arrived late, a person can ask in the delivery file, with "schema": "${WITH_WORDS}", under reconciliations, to compute the state again from step ${c.keeps.seq} (${c.keeps.state}): late ${factsLine(c.late.map((l) => `${l.ref} at ${l.at}`))}, upTo ${c.upTo}`;
/** Reading a state ends with exit 0 also when it is `rejected`, so the text opens with it: one line for each. */
const rejectedLines = (releases) => releases.filter((x) => x.state === 'rejected')
  .map((x) => `REJECTED: release ${clean(x.id)}, because of ${x.cause.kind} ${clean(x.cause.ref)}`);

/** What two open tasks have in common. The first one that is merged makes the candidate of the other void. */
const overlapLines = ({ overlaps, notCompared }) => [
  ...overlaps.flatMap((o) => [`Both ${o.tasks.map((t) => clean(t)).join(' and ')} change:`, ...o.files.map((f) => `  ${clean(f, 500)}`)]),
  ...(overlaps.length ? ['The first one that is merged sends the other back: it has to be updated, built and tested again', ''] : []),
  ...(notCompared.length ? [`Not compared, because this clone has not their commits: ${notCompared.map((t) => clean(t)).join(', ')}. Fetch, then ask again`, ''] : []),
];

export function renderStatus(r) {
  // Every release ever rejected stays in the record: only the one that was asked for opens the text.
  const asked = r.releases.length === 1 && !r.tasks.length ? r.releases : [];
  const out = [...rejectedLines(asked), EXPERIMENTAL, ...heading(r, 'Recorded state'), ...problemLines(r.problems, r.notice)];
  for (const [title, list] of [['Tasks', r.tasks], ['Releases', r.releases]]) {
    if (!list.length) continue;
    out.push(title);
    for (const x of list) {
      const who = x.assignee ? `, assignee ${x.assignee.provider} ${x.assignee.accountId}${x.assignedBefore ? `, before that ${x.assignedBefore.provider} ${x.assignedBefore.accountId}: what they did not push is not visible to anyone else` : ''}` : '';
      out.push(`  ${clean(x.id)}  ${x.stateLabel ? `${clean(x.stateLabel)} (${clean(stateWords(x.state, x.confirmed))})` : clean(stateWords(x.state, x.confirmed))}${x.enforcement ? `, ${x.enforcement}` : ''}  since ${x.since} (${age(x.ageSeconds)})${who}${x.items ? `, items ${x.items.join(', ') || 'none'}` : ''}`);
      out.push(...behind(x), ...(x.decisions ?? []).map(decisionLine));
      if (x.waitsFor) out.push(`      next: ${x.waitsFor.actor}. Waits for ${x.waitsFor.needs}`);
      if (x.red) out.push(`      a red result is on record: ${clean(x.red)}. The state above is not to be relied on`);
      if (x.unsettled) out.push(`      no longer ready to merge: ${clean(x.unsettled)} began after the checks had passed, and they had not all passed since`);
      out.push(...confirmedLines(x), ...reviewLines(x), ...notYetLines(x), ...storyLines(x.production ?? []), ...x.reconciled.map(againLine));
      out.push(`      because of ${x.cause.kind} ${x.cause.ref}${x.cause.link ? ` ${x.cause.link}` : ''}`);
    }
    out.push('');
  }
  out.push(...overlapLines(r));
  if (!r.tasks.length && !r.releases.length && r.verdict === 'shown') out.push('Nothing is recorded yet.', '');
  out.push(ending(r, { shown: 'This is what the record holds. A step states a fact and does not prove it; reconcile asks the platforms again', findings: r.problems.length ? 'The record has problems: run emberdoor delivery verify-ledger' : 'A red result stands against what is recorded', unknown: 'Not found', 'could-not-measure': 'Could not measure' }));
  return out.join('\n');
}

function whyLine(f) {
  if (f.status === 'missing') return `  ${f.fact.padEnd(32)}missing`;
  const d = f.detail;
  const parts = [f.ref, f.at, d.commit && `commit ${d.commit}`, d.tree && `tree ${d.tree}`, d.environment, d.enforcement, d.account && `${d.account.provider} ${d.account.accountId}`,
    d.enforcement && authorWords(d, d.status),
    f.link ?? 'no link known', f.heldBy === 'record-only' && 'only the record says so'];
  return `  ${f.fact.padEnd(32)}${parts.filter(Boolean).map((x) => clean(x)).join('  ')}`;
}

export function renderWhy(r) {
  const out = [...heading(r, `Why ${r.query}, in the delivery`)];
  for (const s of r.subjects) out.push(`${s.kind} ${clean(s.id)}: ${s.state ?? 'not in the record'}`, ...s.facts.map(whyLine), '');
  if (r.subjects.length) out.push('The record states these facts. To check one, open its link: the platform holds it, unless the line says otherwise.');
  out.push(ending(r, { complete: 'Every fact is recorded', incomplete: `${r.missing} missing`, unknown: 'Not found', findings: 'Not explained', 'could-not-measure': 'Could not measure' }));
  return out.join('\n');
}

export function renderVerify(r) {
  const out = [...heading(r, 'Verification of the record'), ...problemLines(r.problems, r.notice), `  ${r.steps} steps and ${r.results} results read`, ''];
  if (r.proves.length) out.push('This proves:', ...r.proves.map((s) => `  - ${s}`));
  out.push('This does not prove:', ...r.doesNotProve.map((s) => `  - ${s}`), '');
  out.push(ending(r, { intact: 'Intact', findings: 'The record was changed, or holds what is not a step', 'could-not-measure': 'Could not measure' }));
  return out.join('\n');
}

export function renderReconcile(r) {
  const out = [...rejectedLines(r.subjects.filter((s) => s.kind === 'release')), `Reconciliation of ${r.tenant ? clean(r.tenant) : '(no tenant)'}`, '', ...problemLines(r.problems, r.notice)];
  for (const s of r.subjects) {
    out.push(`  ${s.kind} ${clean(s.id)}: ${s.state ? clean(stateWords(s.state, s.confirmed)) : (s.outcome === 'ok' ? 'nothing recorded' : 'no state to show')}  [${s.outcome}]`, ...behind(s), ...(s.decisions ?? []).map(decisionLine));
    for (const a of s.added) out.push(`      ${a.from ?? '(start)'} -> ${a.to}  ${a.at}  ${a.cause.kind} ${clean(a.cause.ref)}`);
    if (s.reason) out.push(`      ${clean(s.reason, 400)}`);
    if (s.unconfirmed.length) out.push(`      the platforms do not give again the recorded steps ${s.unconfirmed.join(', ')}`);
    if (s.canReconcile) out.push(askLine(s.canReconcile));
    const wrong = wrongLines(s);
    // With one release, the lines of the problems say it all.
    out.push(...confirmedLines(s), ...wrong.problems, ...(s.production?.length > 1 ? storyLines(s.production) : []), ...wrong.missing);
    if (s.waitsFor) out.push(`      next: ${s.waitsFor.actor}. Waits for ${s.waitsFor.needs}`);
  }
  out.push('', ending(r, { ok: 'Done', refused: 'Refused', findings: redWords(r), 'could-not-measure': 'Could not measure', unsupported: 'Not supported' }));
  return out.join('\n');
}
