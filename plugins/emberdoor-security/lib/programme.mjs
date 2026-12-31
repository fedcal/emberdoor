/**
 * One order for the open security risks and findings of every department.
 *
 *   openItems(artifacts)                 { items, known, others, unmeasured }: what is open, once each, and how many were read
 *   judgeProgramme(items, rows)          findings: an item nobody planned, a place against the exposure, a row about nothing
 *   planOf(items, rows)                  the same order as a plan.v1, for whoever carries it out
 *   byExposure(items)                    the order the numbers give: risks by exposure, then findings by severity
 *
 * Euros and severities are two scales. Nothing here turns one into the other: where a risk and a finding meet, a person decides.
 */
const LEVELS = ['critical', 'high', 'medium', 'low', 'info'];
export const keyOf = (from, id) => `${from}/${id}`;
/** The agents whose work is security, whatever word they write in "category". */
const AUTHORS = new Set(['appsec-reviewer', 'security-architect', 'supply-chain-guardian', 'identity-engineer', 'alert-triager', 'write-engagement-rules', 'triage-vulnerabilities']);
const authorOf = (a) => String(a.producedBy).split(':').at(-1);
const ofSecurity = (a) => AUTHORS.has(authorOf(a)) || /secur|vulnerab|crypto|authenti|authori[sz]|injection|secret/i.test(`${a.category ?? ''}`) || /\b(CWE-\d+|ASVS|OWASP)\b/.test(a.standard ?? '');
const eur = (n) => `${Math.round(n)} EUR`;

/** Findings stand alone or inside a review. */
const parts = (a) => (a.schema === 'review.v1' && Array.isArray(a.findings) ? a.findings.map((f) => ({ producedBy: a.producedBy, ...f })) : [a]);

export function openItems(artifacts) {
  const [seen, unmeasured] = [new Map(), []];
  let others = 0;
  for (const [file, a] of artifacts.flatMap(([f, doc]) => parts(doc).map((p) => [f, p]))) {
    const risk = a.schema === 'risk.v1';
    if (!risk && a.schema !== 'finding.v1') continue;
    // A serious finding always counts: its category may be missing, or be a word this list does not know.
    if (!(risk ? a.category === 'security' || AUTHORS.has(authorOf(a)) : ['critical', 'high'].includes(a.severity) || ofSecurity(a))) { others += 1; continue; }
    if (typeof a.id !== 'string' || typeof a.producedBy !== 'string') { unmeasured.push(`${file} holds a ${a.schema} with no id or no author`); continue; }
    const key = keyOf(a.producedBy, a.id);
    const same = JSON.stringify(a);
    if (seen.has(key)) { if (seen.get(key).same !== same) unmeasured.push(`${key} stands in ${seen.get(key).file} and in ${file} with different content: say which one counts with --wave`); continue; }
    if (risk && ![a.probability, a.impactEur].every(Number.isFinite)) { unmeasured.push(`${key} has no probability or no impact, so it has no place in the order`); continue; }
    if (!risk && !LEVELS.includes(a.severity)) { unmeasured.push(`${key} has no severity`); continue; }
    seen.set(key, { same, file, key, id: a.id, from: a.producedBy, title: String(a.title ?? ''), owner: a.owner ?? null, open: risk ? a.status !== 'closed' : a.verdict !== 'refuted',
      ...(risk ? { exposure: a.probability * a.impactEur, stated: a.exposureEur } : { severity: a.severity }) });
  }
  return { items: [...seen.values()].map(({ same, ...i }) => i).filter((i) => i.open), known: seen.size, others, unmeasured };
}

export const byExposure = (items) => [...items].sort((a, b) => (a.severity ? 1 : 0) - (b.severity ? 1 : 0)
  || (a.severity ? LEVELS.indexOf(a.severity) - LEVELS.indexOf(b.severity) : b.exposure - a.exposure) || (a.key < b.key ? -1 : 1));

/** Every open risk needs a place. Of the findings, the critical and high ones do. */
const mustPlan = (i) => !i.severity || ['critical', 'high'].includes(i.severity);

export function judgeProgramme(items, rows) {
  const open = rows.filter((r) => r.state === 'open');
  const rowOf = new Map(rows.map((r) => [keyOf(r.from, r.item), r]));
  const known = new Map(items.map((i) => [i.key, i]));
  const out = [];
  for (const i of items.filter(mustPlan)) {
    const row = rowOf.get(i.key);
    if (!row) out.push({ id: i.key, rule: i.severity ? 'unplanned-finding' : 'unplanned-risk', message: `${i.title || i.id} (${i.severity ?? eur(i.exposure)}) has no place in the programme`, why: 'Nobody decided whether it is fixed, made smaller or accepted.' });
    else if (row.state === 'done' && !i.severity) out.push({ id: row.id, rule: 'done-but-open', message: `${i.key} is done here and open in the risk its author wrote`, why: 'One of the two is wrong.' });
    else if (row.state === 'done' && !row.shownBy) out.push({ id: row.id, rule: 'done-but-open', message: `${i.key} is done here and its finding is still on the blackboard`, why: 'A finding has no state of its own: name in shownBy the file that shows it is gone.' });
  }
  for (const i of items) if (i.stated !== undefined && Math.abs(i.stated - i.exposure) > Math.max(1, i.exposure * 0.01)) out.push({ id: i.key, rule: 'exposure-wrong', message: `it states ${eur(i.stated)}, and probability by impact is ${eur(i.exposure)}` });
  for (const r of open) if (!known.has(keyOf(r.from, r.item))) out.push({ id: r.id, rule: 'nothing-open', message: `${keyOf(r.from, r.item)} is not open on the blackboard`, why: 'Close the row, or correct the id.' });
  const placed = open.map((r) => ({ r, i: known.get(keyOf(r.from, r.item)) })).filter(({ i }) => i && !i.severity).sort((a, b) => a.r.rank - b.r.rank);
  placed.forEach(({ r, i }, n) => {
    const after = placed.slice(n + 1).find((o) => o.i.exposure > i.exposure);
    if (after && !r.rankBecause) out.push({ id: r.id, rule: 'order-without-reason', message: `${i.key} (${eur(i.exposure)}) stands before ${after.i.key} (${eur(after.i.exposure)})`, why: 'It may be right: write why in rankBecause.' });
  });
  return out;
}

/** Meant for a programme with nothing to correct: every serious item has a row then. */
export function planOf(items, rows) {
  const rowOf = new Map(rows.filter((r) => r.state === 'open').map((r) => [keyOf(r.from, r.item), r]));
  const placed = items.filter((i) => rowOf.has(i.key)).map((i) => ({ i, r: rowOf.get(i.key) })).sort((a, b) => a.r.rank - b.r.rank);
  if (!placed.length) return undefined;
  const how = (r) => (r.decision === 'accept' ? `accept until ${r.acceptedUntil}, accepted by ${r.acceptedBy}` : `${r.decision} by ${r.dueOn}`);
  const left = items.filter((i) => !rowOf.has(i.key));
  return {
    schema: 'plan.v1', producedBy: 'emberdoor-security:plan-security-programme', goal: 'Every open security risk and every serious finding is fixed, made smaller, or accepted by a person until a day.',
    waves: [{
      id: 'open', tasks: placed.map(({ i, r }) => ({ id: i.key, description: `${r.rank}. ${how(r)}, owner ${r.owner}: ${i.title || i.id}`, agent: i.from })),
      gate: { check: 'security-programme.mjs', exit: 0, items: placed.map(({ i, r }) => ({ id: i.key, rank: r.rank, owner: r.owner, decision: r.decision, until: r.dueOn ?? r.acceptedUntil })) },
    }],
    ...(left.length ? { outOfScope: left.map((i) => `${i.key} (${i.severity ?? 'risk'}): no decision was asked for it`) } : {}),
  };
}
