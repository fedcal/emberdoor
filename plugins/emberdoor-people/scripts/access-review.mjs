#!/usr/bin/env node
/**
 * access-review — does every account of the export have a decision, an owner and a recent use?
 *
 *   node access-review.mjs --campaign <name> [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It reads the reviews of that campaign in `access-campaigns`, the export each one names, and `access-decisions`.
 * Two periods are yours to choose and have no default: `people.accessInactiveDays` and `people.accessReviewDays`.
 * An export is data somebody saved: this opens no system.
 *
 * EXIT CODES: 0 every account is answered for · 1 one is not · 2 could not measure: a period nobody chose, no
 * such campaign, an export that is missing, cut or without the named columns. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, csvExport, sameName } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { isDay } from '../lib/plain-values.mjs';

const LIMIT = 'It reads the export you saved, not the system: an account missing from the export is not seen.';
const PERIODS = {
  accessInactiveDays: 'After how many days without use must somebody write why an account stays?',
  accessReviewDays: 'How many days may pass between two reviews of one system?',
};
/** The day of 2026-12-20 or of 2026-12-20T10:15:00Z. 20/12/2026 may be read two ways elsewhere, so it is not guessed. */
const day = (s) => { const d = /^(\d{4}-\d{2}-\d{2})(?:[T ]\d{2}:.*)?$/.exec(s)?.[1]; return isDay(d) ? Date.parse(d) / 86_400_000 : null; };

function reviewSystem(check, review, rows, decisions, { today, inactive }) {
  const at = `${review.system}, `;
  const accounts = new Map(rows.map((r) => [r[review.accountColumn].trim(), r]));
  if (accounts.size !== rows.length || accounts.has('')) check.unmeasured(`${review.export}: an account is empty or written twice, so the list is not one row for each account`);
  const decided = new Map(decisions.filter((d) => d.review === review.id).map((d) => [d.account, d]));
  for (const [account, row] of accounts) {
    const d = decided.get(account);
    if (!d) check.find('no-decision', `${at}${account}: nobody decided whether it stays`);
    if (!row[review.ownerColumn].trim()) check.find('no-owner', `${at}${account}: no person answers for it`);
    const used = row[review.lastUsedColumn].trim();
    const when = day(used);
    if (used && when === null) check.unmeasured(`${at}${account}: the last use ${used} is not a day of the calendar, written YYYY-MM-DD`);
    else if (d?.decision === 'keep' && !d.reason && (when === null || today - when > inactive)) check.find('unused-and-kept', `${at}${account}: ${used ? `last used ${used}` : 'never used, or the export does not say'}, and no reason to keep it is written`);
  }
  for (const account of decided.keys()) if (!accounts.has(account)) check.find('not-in-the-export', `${at}${account} has a decision and is not in ${review.export}`);
  check.fact(`${review.system}: ${accounts.size} account(s), ${decided.size} decision(s)${review.controls?.length ? `, evidence for ${[].concat(review.controls).join(', ')}` : ''}`);
}

async function main(argv) {
  const o = args(argv, { values: ['campaign', 'on', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !o.campaign) { check.unmeasured(o.error ?? 'name the review with --campaign'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const today = day(o.on ?? kernel.today(new Date()));
  if (today === null) { check.unmeasured(`--on ${o.on} is not a day of the calendar, written YYYY-MM-DD`); return done(); }
  const chosen = kernel.config(root)?.people ?? {};
  for (const [key, ask] of Object.entries(PERIODS)) if (!(Number.isFinite(chosen[key]) && chosen[key] > 0)) check.unmeasured(`${ask} (set people.${key} in .emberdoor/config.json)`);

  const campaigns = readRegister(kernel, 'access-campaigns', { root });
  const decisions = readRegister(kernel, 'access-decisions', { root });
  check.register('access-campaigns', campaigns);
  // Until the first decision is written there is no such file, and then every account is a finding.
  if (kernel.rowsFile(root, 'access-decisions').file) check.register('access-decisions', decisions);
  const mine = campaigns.rows.filter((r) => sameName(r.campaign) === sameName(o.campaign));
  if (!mine.length) check.unmeasured(`no review is recorded under the name ${o.campaign}`);
  for (const review of mine) {
    const read = csvExport(kernel, root, review.export, [review.accountColumn, review.ownerColumn, review.lastUsedColumn]);
    if (read.error) check.unmeasured(read.error); else reviewSystem(check, review, read.rows, decisions.rows, { today, inactive: chosen.accessInactiveDays });
  }
  for (const system of new Set(campaigns.rows.map((r) => r.system))) {
    const last = Math.max(...campaigns.rows.filter((r) => r.system === system).map((r) => day(r.closesOn) ?? -Infinity));
    if (today - last > chosen.accessReviewDays) check.find('review-overdue', `${system}: the last review closed ${today - last} days ago, more than the ${chosen.accessReviewDays} you allow`);
  }
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
