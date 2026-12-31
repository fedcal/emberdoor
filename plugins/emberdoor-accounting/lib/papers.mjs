/**
 * What a clean check of the close leaves behind, as the specification of a workpaper. Node standard library only.
 *
 *   closePaper(root, close, period)               the close file: made only when check-close answered 0
 *   closeFile(root, period, { on })               { report, paper }: the last close file, and whether its files changed
 *   statementsPaper(root, draft, close)           the draft statements, tied to the trial balance and to the close file
 *   matchPaper(root, m)                           an account against its statement, with what is left on each side
 */
import fs from 'node:fs';
import path from 'node:path';

import { formatAmount, sum } from './amount.mjs';
import { newReport } from './books.mjs';
import { kernel } from './kernel.mjs';

const ACT = 'review-or-compilation-report';
const LONGEST = 70;
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, LONGEST).replace(/^-|-$/g, '');
const registerFile = (root, id) => path.relative(root, kernel.rowsFile(root, id).file);
const fileOf = (evidence) => (kernel.isObject(evidence) ? evidence.path : evidence);
const local = (list) => list.map(fileOf).filter((v) => typeof v === 'string' && v.trim() && !/^https?:/i.test(v.trim())).map((v) => v.trim());
const row = (...cells) => `| ${cells.map((c) => kernel.cell(c)).join(' | ')} |`;

export function closePaper(root, { books, period }) {
  const { money, rows } = books;
  const mine = (id) => rows[id].filter((r) => kernel.normal(String(r.period)) === kernel.normal(String(period.id)));
  const [trial, compared] = [mine('trial-balance'), mine('account-reconciliations')];
  const inputs = ['trial-balance', 'account-reconciliations', 'journal', 'chart-of-accounts', 'accounting-periods', 'journal-seals'].map((id) => registerFile(root, id));
  return {
    id: `close-${slug(period.id)}`, producedBy: 'check-close', title: `Close file, ${period.id}`, period: String(period.id), reservedAct: ACT,
    text: [`# Close file, ${kernel.cell(period.id)}`, '', `${period.first} to ${period.last}, in ${money.currency}. The journal balances, the trial balance ties to it, and each open account with entries was compared with a statement.`, '',
      '## Trial balance', '', '| Account | Debit | Credit |', '|---|---:|---:|', ...trial.map((r) => row(r.account, r.debit, r.credit)), '',
      '## Accounts compared', '', '| Account | Statement of | Balance there | Explained difference | List |', '|---|---|---:|---:|---|', ...compared.map((r) => row(r.account, r.balanceOn, r.statementBalance, r.openItems, fileOf(r.openItemsList))), '',
      `Last seal of the journal: ${rows['journal-seals'].at(-1)?.sha256 ?? 'none'}`, ''].join('\n'),
    inputs: [...inputs, ...local(compared.flatMap((r) => [r.statement, r.openItemsList]))],
    limitations: ['The figures agree with each other. Whether an entry is right or missing is for the accountant.', 'A statement given as a link was not opened.'],
  };
}

/** The close files of a period, the newest last. A file nobody can read is said, never passed over. */
function closeFiles(root, period) {
  const folder = path.join(kernel.stateBase(root), 'workpapers');
  const base = `close-${slug(period)}`;
  const version = (name) => (name === `${base}.json` ? 1 : Number(new RegExp(`^${base}-(\\d+)\\.json$`).exec(name)?.[1] ?? 0));
  const names = fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => version(n)).sort((a, b) => version(a) - version(b)) : [];
  return names.map((name) => { const file = path.join(folder, name); try { return { file, ...kernel.readWorkpaper(file) }; } catch (e) { return { file, unread: e.message }; } })
    .filter((f) => f.unread || kernel.normal(f.doc.period) === kernel.normal(String(period)));
}

export function closeFile(root, period, { on = kernel.today() } = {}) {
  const last = closeFiles(root, period).at(-1);
  const boundary = 'This says that the files behind the close are the same as on that day. It does not say that the accounts are correct.';
  const answer = (more) => ({ ...newReport(), boundaries: [boundary], ...more });
  if (!last) return { report: answer({ unmeasured: [`no close file for ${kernel.brief(period)}: close the period first (check-close.mjs ${kernel.brief(period)} --workpaper)`] }), paper: null };
  const name = path.relative(root, last.file).split(path.sep).join('/');
  if (last.unread) return { report: answer({ unmeasured: [`${name} ${last.unread}`] }), paper: null };
  const { findings, unmeasured } = last.problems.length ? { findings: last.problems, unmeasured: [] } : kernel.verifyWorkpaper(last.doc, { root, on });
  return {
    paper: name,
    report: answer({ unmeasured: unmeasured.map((u) => `${name}: ${u}`), findings: findings.map((message) => ({ at: name, rule: 'close-file-out-of-date', message, why: 'What rests on this close has to be made again' })), says: [`${name} was prepared on ${last.doc.preparedOn}, and its files have not changed.`] }),
  };
}

export function statementsPaper(root, { period, lines, money }, close) {
  const [sheet, results] = ['balance-sheet', 'profit-and-loss'].map((s) => lines.filter((l) => l.statement === s));
  const part = (title, list) => (list.length ? [`## ${title}`, '', '| Line | Accounts | Amount |', '|---|---|---:|', ...list.map((l) => row(l.line, l.accounts.join(', '), l.amount)), ''] : []);
  return {
    id: `draft-statements-${slug(period)}`, producedBy: 'statements-tie-check', title: `Draft statements for the accountant, ${period}`, period: String(period), reservedAct: ACT,
    text: [`# Draft statements for the accountant, ${kernel.cell(period)}`, '', `Amounts in ${money.currency}. Each line is the sum of the accounts beside it, in the trial balance of the close file.`, '', ...part('Balance sheet', sheet), ...part('Profit and loss', results),
      '## Choices behind these figures', '', 'They are in the register accounting-policies. The layout was given by a person, and no accounting framework was applied by a program.', ''].join('\n'),
    inputs: [close, ...['statement-lines', 'trial-balance', 'chart-of-accounts'].map((id) => registerFile(root, id))],
    limitations: ['A draft. The notes, the tax charge and the closing adjustments of the accountant are not in it.'],
  };
}

export function matchPaper(root, { period, account, statement, money, matched, days, outside, inside }) {
  const say = (u) => formatAmount(u, money.decimals);
  const open = say(sum(inside.map((l) => l.units)) - sum(outside.map((l) => l.units)));
  const maybe = (l, name) => (l.could.length ? `may be ${l.could.map(name).join(' or ')}` : 'nothing found');
  const journal = registerFile(root, 'journal');
  return {
    id: `reconciliation-${slug(period.id)}-${slug(account.id)}`, producedBy: 'match-statement', title: `Account ${account.id} against its statement, ${period.id}`, period: String(period.id),
    text: [`# Account ${kernel.cell(account.id)} against its statement, ${kernel.cell(period.id)}`, '', `${period.first} to ${period.last}, in ${money.currency}. ${matched} lines found each other: the same amount, at most ${days} days apart. What is left is below, and a person has to explain it.`, '',
      `## On the statement, not in the journal: ${outside.length}`, '', ...(outside.length ? ['| Row | Day | Amount | Text | |', '|---:|---|---:|---|---|', ...outside.map((l) => row(l.line, l.date, say(l.units), l.text, maybe(l, (o) => `entry ${o.entry}`))), ''] : []),
      `## In the journal, not on the statement: ${inside.length}`, '', ...(inside.length ? ['| Entry | Day | Amount | Text | |', '|---|---|---:|---|---|', ...inside.map((l) => row(l.entry, l.date, say(l.units), l.text, maybe(l, (o) => `row ${o.line}`))), ''] : []),
      `Journal less statement, over these lines: ${open}`, ''].join('\n'),
    inputs: [statement, journal, ...['chart-of-accounts', 'accounting-periods'].map((id) => registerFile(root, id))],
    computed: [{ label: 'journal less statement, over the lines left', figure: open, formula: 'entries with no bank line, less bank lines with no entry', input: journal }],
    limitations: ['Only the lines dated inside the period were compared. The balance is compared by check-close.', 'The same amount on nearby days is a sign, not a proof, that two lines are the same payment.'],
  };
}
