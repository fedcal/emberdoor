#!/usr/bin/env node
/**
 * tax-figures: does each figure for the adviser come from a closed trial balance or a document, with the rate it needs?
 *
 *   node tax-figures.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json]
 *     --workpaper [--by <agent or person>] [--engagement <id>] [--users self,professional-adviser]
 *
 * Reads the registers tax-figures and trial-balance and, when the project keeps it, tax-rates. Balances are
 * added up here; no tax is. The books must be closed: the close file of emberdoor-accounting is looked for.
 *
 * EXIT CODES: 0 every figure has its origin · 1 findings (an account that is not there or is named twice, a file
 * changed after the close, a rate that the table has and the row does not) · 2 could not measure (no figures, no
 * close file, an empty rate and no table, a balance after the closing entries, an amount in another currency). 2 wins over 1. It writes only with --workpaper, and files nothing.
 * Node >= 22, standard library and the kernel.
 */
import { readRegisters, run } from '../lib/command.mjs';
import { figures, figuresPaper } from '../lib/figures.mjs';
import { kernel } from '../lib/kernel.mjs';
import { uncoveredCountries } from '../lib/uncovered-papers.mjs';

function money(root) {
  const { currency, decimals } = kernel.config(root).accounting ?? {};
  return /^[A-Z]{3}$/.test(currency ?? '') && [0, 2, 3].includes(decimals) ? { currency, decimals } : null;
}

run({
  usage: 'tax-figures.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json] [--workpaper]',
  words: [1, 1],
  papers: true,
  boundary: 'This says where each figure comes from. It does not say how much tax there is, or that a figure belongs in a return.',
  work: ({ root, args, on }) => {
    const [period] = args.rest;
    const { report, rows } = readRegisters(root, ['tax-figures'], ['trial-balance', 'tax-rates', 'journal', 'accounting-periods'], on);
    const mine = rows['tax-figures'].filter((r) => String(r.period) === period);
    const books = money(root);
    const missing = [...(books ? [] : [`which currency are the books in, and with how many decimals? (accounting.currency and accounting.decimals in ${kernel.stateName(root)}/config.json)`]), ...(mine.length || report.unmeasured.length ? [] : [`tax-figures has no figure for ${kernel.brief(period)}`])];
    if (missing.length || report.unmeasured.length || report.findings.length) return { ...report, unmeasured: [...report.unmeasured, ...missing] };
    const found = figures(root, { ...rows, 'tax-figures': mine }, { ...books, on });
    return { ...report, findings: found.findings, unmeasured: found.unmeasured, notes: [`${mine.length} figure${mine.length === 1 ? '' : 's'} for ${kernel.brief(period)}.`], paper: () => figuresPaper(root, found, { period, currency: books.currency, uncovered: uncoveredCountries(root, on).countries }) };
  },
});
