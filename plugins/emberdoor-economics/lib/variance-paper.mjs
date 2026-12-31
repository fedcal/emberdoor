/**
 * The variance report of one month: actual against budget, line by line, from the ledger. Node standard library only.
 *
 *   variancePaper(root, books, rows, period)   the specification of the workpaper
 *
 * It gives no reason for a difference: nobody can read one in a figure. The person writes it.
 */
import path from 'node:path';

import { kernel } from './kernel-live.mjs';
import { fromMinor } from './money.mjs';
import { cell } from './paper.mjs';

const REGISTERS = ['budget-lines', 'journal', 'chart-of-accounts'];

export function variancePaper(root, { money }, rows, period) {
  const say = (n) => fromMinor(n, money.decimals);
  const inputs = REGISTERS.map((id) => path.relative(root, kernel.rowsFile(root, id).file));
  const total = (kind, field) => rows.filter((r) => r.kind === kind).reduce((n, r) => n + r[field], 0);
  const kinds = ['income', 'expense'].filter((k) => rows.some((r) => r.kind === k));
  const sums = kinds.map((k) => ({ line: `Total ${k}`, kind: k, planned: total(k, 'planned'), ledger: total(k, 'ledger'), off: total(k, 'off') }));
  const row = (r) => `| ${cell(r.line)} | ${r.kind} | ${say(r.planned)} | ${say(r.ledger)} | ${say(r.off)} |`;
  return {
    id: `variance-${period}`, producedBy: 'reconcile-ledger-budget', title: `Actual against budget, ${period}`, period,
    text: [`# Actual against budget, ${period}`, '', `Amounts in ${money.currency}. The last column is the ledger less the plan.`, '',
      '| Line | Kind | Planned | Ledger | Difference |', '|---|---|---:|---:|---:|', ...rows.map(row), ...sums.map(row), '',
      'The reason for a difference is not in the figures. Whoever knows it writes it here.', ''].join('\n'),
    inputs,
    computed: sums.map((s) => ({ label: s.line, figure: say(s.ledger), formula: 'entries of the month on the accounts of these lines; opening and closing entries left out', input: inputs[1] })),
    limitations: ['Only what is in the journal is counted. A cost that nobody booked is missing.', 'The budget is the one written in the register, with the document it names.'],
  };
}
