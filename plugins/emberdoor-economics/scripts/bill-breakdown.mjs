#!/usr/bin/env node
/**
 * What makes up a cloud bill, and how much of it belongs to nobody. It reads the export you downloaded and calls no provider.
 *
 *   node bill-breakdown.mjs <export.csv> --cost <column> --by <column> [--owner <column>] (--currency <column> | --all-in <code>)
 *                           [--root <dir>]
 *
 * For each currency: the total, the five largest groups with their share of the charges, the credits apart, and the charges
 * with no owner. Two currencies are never added, so the column of the currency has to be named, or the one currency of the
 * whole export. Exit 0: every charge has an owner. 1: some charges have none, with their amount: an empty field, or a word
 * that stands for nobody, such as NULL or untagged. 2: could not measure: no --owner, no currency, an amount that can be
 * read two ways, such as 1.234 where no other amount of the column shows what the point is. It does not say what is waste, nor what a saving would risk.
 */
import path from 'node:path';

import { csvExport, decimal, twoWays } from '../lib/check.mjs';
import { oneLine, runCheck, unread } from '../lib/check-frame.mjs';
import { loadKernel } from '../lib/kernel.mjs';

const USAGE = 'usage: bill-breakdown.mjs <export.csv> --cost <column> --by <column> [--owner <column>] (--currency <column> | --all-in <code>) [--root <dir>]';
const OPTIONS = ['--cost', '--by', '--owner', '--currency', '--all-in', '--root'];
const LARGEST = 5;
/** What an export writes where a tag is not there. */
const NOBODY = /^(?:|null|nil|none|undefined|n\/?a|-+|\?+|unknown|untagged|unallocated|unassigned|not set|not tagged|no tag|\{\s*\}|\[\s*\])$/i;
const isNobody = (owner) => NOBODY.test(owner.trim().replace(/^[("'<]+|[)"'>]+$/g, ''));

function options([file, ...rest]) {
  const out = { file };
  for (let i = 0; i < rest.length; i += 2) {
    if (!OPTIONS.includes(rest[i]) || !rest[i + 1] || rest[i + 1].startsWith('--')) return null;
    out[rest[i].slice(2)] = rest[i + 1];
  }
  return file && !file.startsWith('--') && out.cost && out.by && !(out.currency && out['all-in']) ? out : null;
}

/** Four decimals or more, or a power of ten: where one amount is written so, the point of the whole column is the decimal one. */
const SHOWS_THE_POINT = /^-?\d+\.(?:\d{4,}|\d+e[+-]?\d+)$/i;
const sum = (list) => list.reduce((a, r) => a + r.amount, 0);

/** Prints one currency, and says whether some of its charges have no owner. */
function breakdown(rows, currency, owner) {
  const money = (n) => `${n.toFixed(2)} ${currency}`;
  const charges = rows.filter((r) => r.amount > 0);
  const total = sum(charges);
  const share = (n) => `${((n / total) * 100).toFixed(1)}%`;
  const groups = [...Map.groupBy(charges, (r) => r.group)].map(([name, list]) => ({ name, amount: sum(list) })).sort((a, b) => b.amount - a.amount);
  const top = groups.slice(0, LARGEST);
  console.log(oneLine(`charges ${money(total)} in ${groups.length} group(s); credits ${money(sum(rows.filter((r) => r.amount < 0)))}`));
  top.forEach((g) => console.log(oneLine(`  ${money(g.amount)}  ${share(g.amount)}  ${g.name}`)));
  if (top.length) console.log(`the ${top.length} largest are ${share(sum(top))} of the charges`);
  const loose = owner ? charges.filter((r) => !r.owned) : [];
  if (loose.length) console.log(oneLine(`${money(sum(loose))}, ${share(sum(loose))} of the charges, has no ${owner} (${loose.length} rows)`));
  return loose.length > 0;
}

const kernel = await loadKernel();

runCheck((argv) => {
  const o = options(argv);
  if (!o) return unread(USAGE);
  if (kernel.error) return unread(kernel.error);
  const read = csvExport(kernel, path.resolve(o.root ?? '.'), o.file, [o.cost, o.by, o.owner, o.currency].filter(Boolean));
  if (read.error) return unread(read.error);
  const one = o['all-in'];
  if (!o.currency && !one) {
    const like = Object.keys(read.rows[0]).filter((c) => /currency|valuta/i.test(c));
    return unread(oneLine(`the currency: nothing was added, because an export can hold more than one. Name its column with --currency${like.length ? ` (here: ${like.join(', ')})` : ''}, or say --all-in <code> when you know that there is one only`));
  }
  const pointIsKnown = read.rows.some((r) => SHOWS_THE_POINT.test(r[o.cost].trim()));
  const rows = read.rows.map((r, i) => ({ line: i + 2, amount: !pointIsKnown && twoWays(r[o.cost], read.comma) ? null : decimal(r[o.cost], read.comma), group: r[o.by].trim() || '(empty)', owned: Boolean(o.owner) && !isNobody(r[o.owner]), currency: one ?? r[o.currency].trim() }));
  const bad = rows.filter((r) => r.amount === null);
  if (bad.length) return unread(`${bad.length} amount(s) that are no figure, or can be read two ways: the first is in row ${bad[0].line}`);
  if (!rows.some((r) => r.amount > 0)) return unread('the export has no charge');
  const [blank, known] = [rows.filter((r) => !r.currency), Map.groupBy(rows.filter((r) => r.currency), (r) => r.currency.toUpperCase())];
  const loose = [...known].map(([currency, list]) => breakdown(list, currency, o.owner)).some(Boolean);
  const unseen = [...(blank.length ? [`${blank.length} row(s) with no currency, which are in no total: the first is row ${blank[0].line}`] : []), ...(o.owner ? [] : ['how much belongs to nobody: name the column of the owner with --owner'])];
  if (unseen.length) unread(unseen);
  return loose ? 1 : unseen.length ? 2 : 0;
});
