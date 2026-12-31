#!/usr/bin/env node
/**
 * What makes up a cloud bill, and how much of it belongs to nobody. It reads the export you downloaded and calls no provider.
 *
 *   node bill-breakdown.mjs <export.csv> --cost <column> --by <column> [--owner <column>] [--currency <column>] [--root <dir>]
 *
 * Prints the total, the five largest groups with their share of the charges, and the credits apart. Exit 0: every charge has
 * an owner. 1: some charges have none, with their amount. 2: could not measure: no --owner, an amount that can be read two
 * ways, or two currencies, which are never added. It does not say what is waste, nor what a saving would risk.
 */
import path from 'node:path';

import { csvExport, decimal, twoWays } from '../lib/check.mjs';
import { oneLine, runCheck, unread } from '../lib/check-frame.mjs';
import { loadKernel } from '../lib/kernel.mjs';

const USAGE = 'usage: bill-breakdown.mjs <export.csv> --cost <column> --by <column> [--owner <column>] [--currency <column>] [--root <dir>]';
const OPTIONS = ['--cost', '--by', '--owner', '--currency', '--root'];
const LARGEST = 5;

function options([file, ...rest]) {
  const out = { file };
  for (let i = 0; i < rest.length; i += 2) {
    if (!OPTIONS.includes(rest[i]) || !rest[i + 1] || rest[i + 1].startsWith('--')) return null;
    out[rest[i].slice(2)] = rest[i + 1];
  }
  return file && !file.startsWith('--') && out.cost && out.by ? out : null;
}

const sum = (list) => list.reduce((a, r) => a + r.amount, 0);
const kernel = await loadKernel();

runCheck((argv) => {
  const o = options(argv);
  if (!o) return unread(USAGE);
  if (kernel.error) return unread(kernel.error);
  const read = csvExport(kernel, path.resolve(o.root ?? '.'), o.file, [o.cost, o.by, o.owner, o.currency].filter(Boolean));
  if (read.error) return unread(read.error);
  const rows = read.rows.map((r, i) => ({ line: i + 2, amount: twoWays(r[o.cost], read.comma) ? null : decimal(r[o.cost], read.comma), group: r[o.by].trim() || '(empty)', owned: o.owner ? r[o.owner].trim() !== '' : null, currency: o.currency ? r[o.currency].trim() : '' }));
  const bad = rows.filter((r) => r.amount === null);
  if (bad.length) return unread(`${bad.length} amount(s) that are no figure, or can be read two ways: the first is in row ${bad[0].line}`);
  const currencies = [...new Set(rows.map((r) => r.currency))];
  if (currencies.length > 1) return unread(`${currencies.length} currencies, or rows with none: split the export, because they are never added`);
  const money = (n) => `${n.toFixed(2)}${currencies[0] ? ` ${currencies[0]}` : ''}`;
  const charges = rows.filter((r) => r.amount > 0);
  const total = sum(charges);
  if (!total) return unread('the export has no charge');
  const share = (n) => `${((n / total) * 100).toFixed(1)}%`;
  const groups = [...Map.groupBy(charges, (r) => r.group)].map(([name, list]) => ({ name, amount: sum(list) })).sort((a, b) => b.amount - a.amount);
  const top = groups.slice(0, LARGEST);
  console.log(`charges ${money(total)} in ${groups.length} group(s); credits ${money(sum(rows.filter((r) => r.amount < 0)))}`);
  top.forEach((g) => console.log(oneLine(`  ${money(g.amount)}  ${share(g.amount)}  ${g.name}`)));
  console.log(`the ${top.length} largest are ${share(sum(top))} of the charges`);
  if (!o.owner) return unread('how much belongs to nobody: name the column of the owner with --owner');
  const loose = charges.filter((r) => !r.owned);
  if (loose.length) console.log(`${money(sum(loose))}, ${share(sum(loose))} of the charges, has no ${oneLine(o.owner)} (${loose.length} rows)`);
  return loose.length ? 1 : 0;
});
