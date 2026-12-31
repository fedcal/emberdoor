#!/usr/bin/env node
/**
 * late-payment-exposure: on which of our debts may interest be running already?
 *
 *   node late-payment-exposure.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register creditors and lists the open debts whose due day has passed, with the days. It points
 * to the EU rule and to the national rate, and works out no interest: the rate, the first day and the law
 * that applies are questions for a professional.
 *
 * EXIT CODES: 0 the list was made, also when a debt is late (that is a fact, not a mistake) · 1 the register
 * has findings · 2 could not measure (no register, or the pointer must be read again). 2 wins over 1.
 * Node >= 22, standard library and the kernel.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readJson } from '../lib/cash-files.mjs';
import { kernel } from '../lib/kernel-live.mjs';
import { run } from '../lib/ledger-command.mjs';
import { daysBetween } from '../lib/money.mjs';

const POINTER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'late-payment.json');

function exposure(all, on, { rule, nationalRate }) {
  const rows = all.filter((r) => kernel.isDate(r.due));
  const noDay = all.length - rows.length;
  const late = rows.filter((r) => r.state === 'open' && r.due < on).sort((a, b) => (a.due < b.due ? -1 : 1));
  const others = rows.filter((r) => ['disputed', 'agreed-later'].includes(r.state) && r.due < on).length;
  return [
    ...late.map((r) => `${kernel.brief(r.id)}: ${r.amount} ${r.currency}, due ${r.due}, ${daysBetween(r.due, on)} days late.`),
    late.length ? `Interest may be running on ${late.length} of these debts: ${rule.statement} ${rule.article}, ${rule.source.url}` : `No open debt ${noDay ? 'with a usable due day' : 'in the list'} is past its due day.`,
    ...(noDay ? [`${noDay} ${noDay === 1 ? 'row has' : 'rows have'} no usable due day, and ${noDay === 1 ? 'was' : 'were'} not compared.`] : []),
    ...(late.length ? [`When it starts: ${rule.startsWhen}`, `No rate is given here. ${nationalRate.ask} Look in: ${nationalRate.whereToLook}`] : []),
    ...(others ? [`${others} more past their day are disputed or have a later date agreed, and are not in the list.`] : []),
  ];
}

run({
  usage: 'late-payment-exposure.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]',
  boundary: 'This is not a claim that interest is due, and not the amount of it. Payments you wait for from customers are not in this list.',
  work: ({ root, on }) => {
    const pointer = readJson(POINTER, 'the pointer to the rule');
    if (pointer.error) return { unmeasured: [pointer.error] };
    if (pointer.value.readAgainBy < on) return { unmeasured: [`the source of the rule had to be read again by ${pointer.value.readAgainBy}: install a newer version of the plugin`] };
    const loaded = kernel.loadDescriptions({ root, pluginsDir: kernel.defaultPluginsDir(), enabled: null });
    const r = kernel.checkRegister('creditors', { root, on, loaded });
    const place = kernel.rowsFile(root, 'creditors');
    const rows = !r.unmeasured.length && place.file ? kernel.readRows(place.file, r.d).rows : null;
    return {
      findings: r.findings.map((f) => ({ at: `creditors  ${f.id ?? '(whole register)'}  ${f.field ?? ''}`.trimEnd(), rule: f.rule, message: f.message, why: f.why })),
      unmeasured: rows || r.unmeasured.length ? r.unmeasured : ['the register creditors could not be read'],
      notes: rows ? exposure(rows, on, pointer.value) : [],
      notices: r.d ? kernel.noticesFor(r.d.regulated) : [],
    };
  },
});
