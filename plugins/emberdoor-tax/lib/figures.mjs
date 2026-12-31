/**
 * The figures an adviser needs, each from a closed trial balance or from a document. Node standard library only.
 *
 *   closedBalance(root, period, on)          { sha256, path, paper } of the trial balance in the newest close file, or why not
 *   figures(root, rows, { money, on })       { findings, unmeasured, lines }: the balances added up, the rates looked for
 *   figuresPaper(root, lines, at)            the specification of the workpaper
 *   paperFindings(root, doc, body, on)       { findings, unmeasured } of a workpaper that is there already
 *
 * No tax is worked out here: a rate stands beside a figure, and nobody multiplies them.
 */
import path from 'node:path';

import { kernel } from './kernel.mjs';

const ACT = 'tax-return-filing';
const TRIAL = /(^|\/)trial-balance\.(json|csv)$/;
const CLOSE = /(^|\/)workpapers\/close-[a-z0-9-]+\.json$/;
const RATE = 'Rate %';
/** What the table says when no rate is asked for: an empty cell always means that one is missing. */
const NO_RATE = 'not asked';
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const fileOf = (evidence) => (kernel.isObject(evidence) ? evidence.path : evidence);
const local = (p) => typeof p === 'string' && !/^https?:/i.test(p.trim());
const why = { closed: 'A figure for a tax return comes from the books as they were closed', rate: 'Copy the rate from the official page, with the day' };

export function closedBalance(root, period, on) {
  const close = kernel.latestWorkpaper(root, kernel.paperId('close', period), String(period));
  if (!close) return { unmeasured: [`no close file for ${kernel.brief(period)}: the period is closed first, in emberdoor-accounting`] };
  if (close.unread) return { unmeasured: [`${close.path} ${close.unread}`] };
  const { findings, unmeasured } = close.problems.length ? { findings: close.problems, unmeasured: [] } : kernel.verifyWorkpaper(close.doc, { root, on });
  const trial = close.doc.inputs?.find((x) => TRIAL.test(x.path));
  return {
    paper: close.path, sha256: trial?.sha256 ?? null, path: trial?.path ?? null, unmeasured: [...unmeasured.map((u) => `${close.path}: ${u}`), ...(trial ? [] : [`${close.path} names no trial balance`])],
    findings: findings.map((message) => ({ at: close.path, rule: 'close-file-out-of-date', message, why: why.closed })),
  };
}

/** "120.5" with 2 decimals -> 12050n; null when it is no amount in that currency. */
function units(text, decimals) {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(text ?? '').trim());
  if (!m || (m[3] ?? '').length > decimals) return null;
  const n = BigInt(m[2] + (m[3] ?? '').padEnd(decimals, '0'));
  return m[1] ? -n : n;
}
function amount(n, decimals) {
  const digits = String(n < 0n ? -n : n).padStart(decimals + 1, '0');
  return `${n < 0n ? '-' : ''}${decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits}`;
}

/** Debit is positive: costs and what you own have no sign, sales and what you owe have a minus. */
function fromAccounts(row, trial, decimals) {
  const mine = trial.filter((t) => same(t.period, row.closedPeriod));
  const found = row.accounts.map((a) => ({ a, t: mine.find((t) => same(t.account, a)) }));
  const missing = found.filter((f) => !f.t).map((f) => f.a);
  if (missing.length) return { finding: { at: `figure ${kernel.brief(row.id)}`, rule: 'account-not-there', message: `the trial balance of ${kernel.brief(row.closedPeriod)} has no account ${missing.map((a) => kernel.brief(a)).join(', ')}`, why: why.closed } };
  const balances = found.map(({ t }) => ['debit', 'credit'].map((k) => (t[k] === undefined || t[k] === '' ? 0n : units(t[k], decimals))));
  if (balances.flat().includes(null)) return { finding: { at: `figure ${kernel.brief(row.id)}`, rule: 'unreadable-amount', message: 'a balance is not an amount in the currency of the books', why: 'Nothing is rounded or guessed' } };
  return { shown: amount(balances.reduce((n, [d, c]) => n + d - c, 0n), decimals) };
}

/** A missing rate: 1 when the project keeps a table that has the country, else nobody can say which rate it is. */
function missingRate({ line, country }, rates) {
  const listed = rates.some((r) => same(r.jurisdiction.split('-')[0], country));
  return listed ? { finding: { at: `figure ${kernel.brief(line)}`, rule: 'rate-missing', message: `it needs a rate, and tax-rates has rows for ${kernel.brief(country)}`, why: why.rate } }
    : { unmeasured: `which rate stands beside "${kernel.brief(line)}"? The rate is empty and tax-rates has none for ${kernel.brief(country)}` };
}

export function figures(root, { 'tax-figures': rows, 'trial-balance': trial, 'tax-rates': rates }, { decimals, on }) {
  const closes = new Map([...new Set(rows.filter((r) => r.accounts?.length).map((r) => r.closedPeriod))].map((p) => [p, closedBalance(root, p, on)]));
  const lines = rows.map((row) => ({ row, ...(row.accounts?.length ? fromAccounts(row, trial, decimals) : { shown: row.amount }), ...(row.needsRate && !row.rate ? { rate: missingRate(row, rates) } : {}) }));
  const all = [...closes.values()];
  return {
    lines, closes: all,
    findings: [...all.flatMap((c) => c.findings ?? []), ...lines.flatMap((l) => [l.finding, l.rate?.finding].filter(Boolean))],
    unmeasured: [...all.flatMap((c) => c.unmeasured), ...lines.flatMap((l) => l.rate?.unmeasured ?? [])],
  };
}

export function figuresPaper(root, { lines, closes }, { period, currency }) {
  const register = (id) => path.relative(root, kernel.rowsFile(root, id).file).split(path.sep).join('/');
  const trial = closes[0]?.path ?? null;
  const rated = lines.filter((l) => l.row.needsRate);
  const source = ({ row }) => ({ id: kernel.paperId('rate', row.id), publisher: row.rateSource.title, url: row.rateSource.url, retrieved: row.rateSource.checkedOn, expires: row.rateSource.expires });
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const questions = lines.filter((l) => l.row.question);
  return {
    id: kernel.paperId('tax-figures', period), producedBy: 'tax-figures', title: `Figures for the tax adviser, ${period}`, period: String(period), reservedAct: ACT,
    text: (mark) => [`# Figures for the tax adviser, ${kernel.cell(period)}`, '', `Amounts in ${currency}. A balance in debit has no sign, one in credit has a minus. No tax was worked out: whether a figure belongs in a return is for the adviser.`, '',
      row(['Country', 'Figure', 'Comes from', 'Amount', RATE]), row(['---', '---', '---', '---:', '---:']),
      ...lines.map((l) => row([l.row.country, kernel.cell(l.row.line), l.row.accounts?.length ? `accounts ${kernel.cell(l.row.accounts.join(', '))}, closed ${kernel.cell(l.row.closedPeriod)}` : kernel.cell(fileOf(l.row.document)),
        `${l.shown} ${l.row.accounts?.length ? mark(trial) : local(fileOf(l.row.document)) ? mark(fileOf(l.row.document)) : ''}`.trim(), l.row.needsRate ? `${l.row.rate} [src:${kernel.paperId('rate', l.row.id)}]` : NO_RATE])), '',
      ...(questions.length ? ['## Questions', '', ...questions.map((l) => `- ${kernel.cell(l.row.line)}: ${kernel.cell(l.row.question)}`), ''] : [])].join('\n'),
    inputs: [register('tax-figures'), ...(trial ? [trial] : []), ...closes.map((c) => c.paper), ...lines.filter((l) => !l.row.accounts?.length).map((l) => fileOf(l.row.document)).filter(local)],
    sources: rated.map(source),
    computed: lines.filter((l) => l.row.accounts?.length).map((l) => ({ label: l.row.line, figure: l.shown, formula: `debit less credit of the accounts ${l.row.accounts.join(', ')} in the closed trial balance`, input: trial })),
    limitations: ['Only the figures listed in tax-figures are here. Whether one is missing is for the adviser.', 'No tax was worked out.'],
  };
}

/** The rows of every table of the document that has a column for the rate. */
function rateCells(body) {
  const out = [];
  let head = null;
  for (const text of body.split(/\r?\n/)) {
    if (!text.trim().startsWith('|')) { head = null; continue; }
    const cells = text.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
    if (!head) head = cells;
    else if (!cells.every((c) => /^:?-+:?$/.test(c)) && head.some((h) => /^(tax )?rate\b/i.test(h))) out.push({ line: cells[head.findIndex((h) => /figure|line/i.test(h))] ?? cells[0], country: cells[head.findIndex((h) => /country/i.test(h))] ?? '', rate: cells[head.findIndex((h) => /^(tax )?rate\b/i.test(h))] ?? '' });
  }
  return out;
}

export function paperFindings(root, doc, { body, rates, on }) {
  const finding = (rule, message, reason) => ({ at: doc.id, rule, message, why: reason });
  const { required } = doc.professionalReview;
  const findings = required && doc.reliance === 'prepared-for-professional-review' ? [] : [finding('no-review-asked', 'it does not ask for the review of a professional', 'A tax workpaper is prepared for somebody who answers for it')];
  const unmeasured = [];
  for (const trial of doc.inputs.filter((x) => TRIAL.test(x.path))) {
    const cited = doc.inputs.filter((x) => CLOSE.test(x.path));
    if (!cited.length) findings.push(finding('no-close-file', `${trial.path} is used and no close file is named`, why.closed));
    for (const c of cited) {
      let period;
      try { period = kernel.readWorkpaper(path.join(root, c.path)).doc.period; } catch (e) { unmeasured.push(`${c.path} ${e.code ? 'cannot be read' : e.message}`); continue; }
      const closed = closedBalance(root, period, on);
      unmeasured.push(...closed.unmeasured);
      findings.push(...(closed.findings ?? []));
      if (closed.sha256 && closed.sha256 !== trial.sha256) findings.push(finding('not-the-closed-balance', `its figures come from another trial balance than the one closed in ${closed.paper}`, why.closed));
    }
  }
  for (const c of rateCells(body).filter((x) => /^(?:|-+|\?+|n\/?a|tbc|tbd|unknown)$/i.test(x.rate))) {
    const m = missingRate(c, rates);
    if (m.finding) findings.push(m.finding); else unmeasured.push(m.unmeasured);
  }
  const { acts } = kernel.loadActs();
  findings.push(...kernel.claimsInFile(body, '.md', acts).map((c) => finding('reserved-claim', `line ${c.line} says "${kernel.brief(c.phrase)}"`, 'Only a professional may say it')));
  return { findings, unmeasured };
}
