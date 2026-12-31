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
import { sourceLine } from './uncovered-papers.mjs';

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

/** The entries that empty the accounts at the end of a year, among those of the period: after them a balance says nothing of the year. */
function emptied(row, { journal, periods }) {
  const period = periods.find((p) => same(p.id, row.closedPeriod));
  if (!period) return { unmeasured: `the register accounting-periods has no ${kernel.brief(row.closedPeriod)}, so nobody can say whether the balances of "${kernel.brief(row.line)}" are those before the year was closed` };
  const by = journal.filter((l) => l.kind === 'closing' && l.date >= period.first && l.date <= period.last && row.accounts.some((a) => same(a, l.account)));
  const names = (k) => [...new Set(by.map((l) => kernel.brief(l[k])))].join(', ');
  return by.length ? { unmeasured: `"${kernel.brief(row.line)}" would be the balance left after the closing entry ${names('entry')}, which emptied ${names('account')}: write the balance before it as an amount, with its currency and the document that shows it` } : null;
}

/** The amount of a document. The table is in one currency, so another one, or none, is asked about and never renamed. */
function fromDocument(row, { decimals, currency }) {
  if (row.currency !== currency) return { unmeasured: row.currency ? `the amount of "${kernel.brief(row.line)}" is in ${row.currency} and the books are in ${currency}: nothing was converted. Write the amount in ${currency}, with a document that shows it` : `in which currency is the amount of "${kernel.brief(row.line)}"? (currency, in tax-figures)` };
  const n = units(row.amount, decimals);
  return n === null ? { finding: { at: `figure ${kernel.brief(row.id)}`, rule: 'unreadable-amount', message: `its amount has more than ${decimals} decimals`, why: 'Nothing is rounded or guessed' } } : { shown: amount(n, decimals) };
}

/** Debit is positive: costs and what you own have no sign, sales and what you owe have a minus. */
function fromAccounts(row, { trial, ...books }, decimals) {
  const twice = row.accounts.filter((a, i) => row.accounts.findIndex((b) => same(a, b)) !== i);
  if (twice.length) return { finding: { at: `figure ${kernel.brief(row.id)}`, rule: 'account-named-twice', message: `it names ${twice.map((a) => kernel.brief(a)).join(', ')} more than once`, why: 'A balance is counted once in a figure' } };
  const mine = trial.filter((t) => same(t.period, row.closedPeriod));
  const found = row.accounts.map((a) => ({ a, t: mine.find((t) => same(t.account, a)) }));
  const missing = found.filter((f) => !f.t).map((f) => f.a);
  if (missing.length) return { finding: { at: `figure ${kernel.brief(row.id)}`, rule: 'account-not-there', message: `the trial balance of ${kernel.brief(row.closedPeriod)} has no account ${missing.map((a) => kernel.brief(a)).join(', ')}`, why: why.closed } };
  const after = emptied(row, books);
  if (after) return after;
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

export function figures(root, { 'tax-figures': rows, 'trial-balance': trial, 'tax-rates': rates, journal, 'accounting-periods': periods }, { currency, decimals, on }) {
  const closes = new Map([...new Set(rows.filter((r) => r.accounts?.length).map((r) => r.closedPeriod))].map((p) => [p, closedBalance(root, p, on)]));
  const lines = rows.map((row) => ({ row, ...(row.accounts?.length ? fromAccounts(row, { trial, journal, periods }, decimals) : fromDocument(row, { currency, decimals })), ...(row.needsRate && !row.rate ? { rate: missingRate(row, rates) } : {}) }));
  const all = [...closes.values()];
  return {
    lines, closes: all,
    findings: [...all.flatMap((c) => c.findings ?? []), ...lines.flatMap((l) => [l.finding, l.rate?.finding].filter(Boolean))],
    unmeasured: [...all.flatMap((c) => c.unmeasured), ...lines.flatMap((l) => [l.unmeasured, l.rate?.unmeasured].filter(Boolean))],
  };
}

/** `uncovered`: the countries no tax pack in use covers. Of the sources of their rates the paper says that no professional read them. */
export function figuresPaper(root, { lines, closes }, { period, currency, uncovered = [] }) {
  const register = (id) => path.relative(root, kernel.rowsFile(root, id).file).split(path.sep).join('/');
  const trial = closes[0]?.path ?? null;
  const rated = lines.filter((l) => l.row.rate);
  const source = ({ row }) => ({ id: kernel.paperId('rate', row.id), publisher: row.rateSource.title, url: row.rateSource.url, retrieved: row.rateSource.checkedOn, expires: row.rateSource.expires });
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const questions = lines.filter((l) => l.row.question);
  const unread = uncovered.length ? rated.map(source) : [];
  return {
    id: kernel.paperId('tax-figures', period), producedBy: 'tax-figures', title: `Figures for the tax adviser, ${period}`, period: String(period), reservedAct: ACT,
    text: (mark) => [`# Figures for the tax adviser, ${kernel.cell(period)}`, '', `Amounts in ${currency}. A balance in debit has no sign, one in credit has a minus. No tax was worked out: whether a figure belongs in a return is for the adviser.`, '',
      row(['Country', 'Figure', 'Comes from', 'Amount', RATE]), row(['---', '---', '---', '---:', '---:']),
      ...lines.map((l) => row([l.row.country, kernel.cell(l.row.line), l.row.accounts?.length ? `accounts ${kernel.cell(l.row.accounts.join(', '))}, closed ${kernel.cell(l.row.closedPeriod)}` : kernel.cell(fileOf(l.row.document)),
        `${l.shown} ${l.row.accounts?.length ? mark(trial) : local(fileOf(l.row.document)) ? mark(fileOf(l.row.document)) : ''}`.trim(), l.row.rate ? `${l.row.rate} [src:${kernel.paperId('rate', l.row.id)}]` : NO_RATE])), '',
      ...(questions.length ? ['## Questions', '', ...questions.map((l) => `- ${kernel.cell(l.row.line)}: ${kernel.cell(l.row.question)}`), ''] : []),
      ...(unread.length ? ['## Sources no professional has read', '', `No tax pack in use covers ${uncovered.join(', ')}.`, '', ...unread.map(sourceLine), ''] : [])].join('\n'),
    inputs: [register('tax-figures'), ...(trial ? [trial] : []), ...closes.map((c) => c.paper), ...lines.filter((l) => !l.row.accounts?.length).map((l) => fileOf(l.row.document)).filter(local)],
    sources: rated.map(source),
    computed: lines.filter((l) => l.row.accounts?.length).map((l) => ({ label: l.row.line, figure: l.shown, formula: `debit less credit of the accounts ${l.row.accounts.join(', ')} in the closed trial balance`, input: trial })),
    limitations: ['Only the figures listed in tax-figures are here. Whether one is missing is for the adviser.', 'No tax was worked out.'],
  };
}

/** A column that holds a rate, in the words of the languages people write to an adviser in. */
const IS_RATE = /\brates?\b|%|\bper ?cent|\baliquot|\btaux\b|satz\b|\btipo (?:impositivo|de gravamen)\b/i;
const NO_VALUE = /^(?:[-\u2013\u2014?.\u2026_\s*]*|n\/?a|none|tbc|tbd|todo|unknown|missing)$/i;
const cellsOf = (line) => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
const RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

/** The cells under every heading that speaks of a rate, in every table of the document. */
function rateCells(body) {
  const lines = body.split(/\r?\n/);
  return lines.flatMap((rule, i) => {
    if (i === 0 || !RULE.test(rule) || !rule.includes('-') || !lines[i - 1].includes('|')) return [];
    const head = cellsOf(lines[i - 1]);
    const rated = head.flatMap((h, at) => (IS_RATE.test(h) ? [at] : []));
    const end = lines.findIndex((l, n) => n > i && !l.includes('|'));
    const at = (cells, re) => cells[head.findIndex((h) => re.test(h))];
    return lines.slice(i + 1, end === -1 ? undefined : end).map(cellsOf).flatMap((cells) => rated.map((n) => ({ line: at(cells, /figure|line/i) ?? cells[0], country: at(cells, /country/i) ?? '', rate: cells[n] ?? '' })));
  });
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
  for (const c of rateCells(body).filter((x) => NO_VALUE.test(x.rate))) {
    const m = missingRate(c, rates);
    if (m.finding) findings.push(m.finding); else unmeasured.push(m.unmeasured);
  }
  const { acts } = kernel.loadActs();
  findings.push(...kernel.claimsInFile(body, '.md', acts).map((c) => finding('reserved-claim', `line ${c.line} says "${kernel.brief(c.phrase)}"`, 'Only a professional may say it')));
  return { findings, unmeasured };
}
