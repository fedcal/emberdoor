#!/usr/bin/env node
/**
 * reconcile-ledger-budget: does the budget report show what the ledger holds?
 *
 *   node reconcile-ledger-budget.mjs [--period YYYY-MM] [--root <dir>] [--on YYYY-MM-DD] [--json]
 *     --workpaper [--by <agent or person>] [--engagement <id>]   keeps the variance report of one month
 *
 * Reads the register budget-lines, and the journal and the chart of accounts of emberdoor-accounting. For
 * each line it adds up the entries of its accounts in the month and compares them with the figure in the
 * report. It also names costs in the ledger that no budget line holds. Spending more than planned is
 * printed, and it is not a finding.
 *
 * EXIT CODES: 0 they agree · 1 findings · 2 could not measure (a register is missing, the ledger has no
 * total for a line, or there is a difference and nobody chose finance.tolerances.ledgerBudget). 2 wins over
 * 1. Writes nothing without --workpaper. Node >= 22, standard library and the kernel.
 */
import { financeConfig } from '../lib/cash-files.mjs';
import { compare, run } from '../lib/ledger-command.mjs';
import { reconcile, varianceRows } from '../lib/ledger-budget.mjs';
import { openLedger } from '../lib/ledger.mjs';
import { toMinor } from '../lib/money.mjs';
import { variancePaper } from '../lib/variance-paper.mjs';

/** The accepted difference in minor units; null when nobody chose one. */
function limitOf(root, money) {
  const cfg = financeConfig(root);
  if (cfg.error) return { unmeasured: [cfg.error] };
  const chosen = cfg.value.tolerances?.ledgerBudget;
  if (chosen === undefined) return { tolerance: null };
  const tolerance = toMinor(chosen, money.decimals);
  return tolerance === null || tolerance < 0 ? { unmeasured: ['finance.tolerances.ledgerBudget is not an amount in the currency of the journal'] } : { tolerance };
}

run({
  usage: 'reconcile-ledger-budget.mjs [--period YYYY-MM] [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['period'],
  papers: true,
  boundary: 'This compares a report with a journal. It does not say that the journal is complete, or that a cost was right.',
  work: ({ root, args, on }) => {
    const books = openLedger(root, ['budget-lines'], on);
    return compare(books, () => {
      const limit = limitOf(root, books.money);
      if (limit.unmeasured) return limit;
      if (args.workpaper && !args.period) return { unmeasured: ['which month is the report about? (--period YYYY-MM)'] };
      return { ...reconcile(books, { period: args.period, tolerance: limit.tolerance }), paper: () => variancePaper(root, books, varianceRows(books, args.period), args.period) };
    });
  },
});
