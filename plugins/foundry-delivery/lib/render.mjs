/**
 * The text form of each report. Pure functions of the same object that --json prints, so the two
 * cannot say different things. Everything that came from outside passes through `clean`.
 */
import { clean } from './text.mjs';

const WIDTH = 18;

export function renderCheck(r) {
  const out = [`Delivery of ${r.tenant ? clean(r.tenant) : '(no valid tenant file)'} — ${r.mode} check of ${r.file}`, ''];
  for (const p of r.problems) out.push(`  problem           ${p.path ? `${clean(p.path)}: ` : ''}${clean(p.message, 400)}`);
  if (r.problems.length) out.push('', 'Nothing else is checked until the file is valid.');
  for (const c of r.capabilities) {
    out.push(`  ${c.state.padEnd(WIDTH)}${clean(c.id)}  [${clean(c.doneBy.name)}]${c.finding ? '  <- to fix' : ''}`);
    const line = (s) => out.push(`  ${' '.repeat(WIDTH)}  ${clean(s, 500)}`);
    if (c.missing.length) line(`missing: ${c.missing.join('; ')}`);
    for (const n of c.notes) line(n);
    if (c.plan) line(`Offered by: ${c.plan.offeredBy} (${c.plan.source}, read ${c.plan.readOn})`);
    for (const a of c.accounts) line(`You need ${a.what}: ${a.page}`);
  }
  if (r.costs.length) out.push('', 'What costs money, on your accounts');
  for (const c of r.costs) out.push(`  - ${clean(c.what)}: ${c.limit ? `limit ${c.limit}. ` : ''}${clean(c.note, 500)}${c.page ? ` ${c.page}` : ''}`);
  if (r.planFacts.length) out.push('', 'What the plans offer, as the vendors\' pages said on the date shown');
  for (const f of r.planFacts) out.push(`  - ${f.statement} (${f.source}, read ${f.readOn})`);
  const word = { ready: 'Ready: everything that was asked is configured.', findings: 'There is something to fix.', 'could-not-measure': 'Could not measure everything: this is not a pass.' };
  out.push('', `${word[r.verdict]} (exit ${r.exitCode})`);
  return out.join('\n');
}
