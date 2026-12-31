/**
 * The draft statements, the steps of a close and the accounting choices. Node standard library only.
 *
 *   checklistFindings(steps)                       a step done while an earlier one is open
 *   tieFindings(lines, balances, options)          every account on one line, every line equal to its accounts
 *   policyFindings(policies)                       no more of a standard's text than may be quoted
 */

import { formatAmount, parseAmount, size, sum } from './amount.mjs';
import { kernel } from './kernel.mjs';

/** ROADMAP, decision D20: the longest quotation from a standard. */
export const MAX_QUOTED_WORDS = 25;
const QUOTED = /["\u201c\u201e\u00ab]([^"\u201c\u201d\u201e\u00ab\u00bb]+)["\u201d\u00bb]/g;
const code = (v) => kernel.normal(String(v ?? ''));
const words = (text) => String(text ?? '').trim().split(/\s+/).filter(Boolean).length;

export function checklistFindings(steps) {
  const done = steps.filter((s) => s.state === 'done').map((s) => Number(s.step));
  return steps.filter((s) => s.state === 'open' && done.some((n) => n > Number(s.step))).map((s) => ({
    at: `step ${kernel.brief(s.step)}`, rule: 'open-before-a-done-step', message: `"${kernel.brief(s.title)}" is open, and step ${Math.min(...done.filter((n) => n > Number(s.step)))} is done`, why: 'A later step rests on this one. Do it, then look at the later one again',
  }));
}

const balanceOf = (row, decimals) => (row.debit === undefined || row.debit === '' ? -(parseAmount(String(row.credit), decimals) ?? 0n) : parseAmount(String(row.debit), decimals) ?? 0n);

export function tieFindings(lines, trial, { money, tolerance }) {
  const { currency, decimals } = money;
  const balances = new Map(trial.map((r) => [code(r.account), balanceOf(r, decimals)]));
  const placed = lines.flatMap((l) => l.accounts.map(code));
  const loose = [...balances.keys()].filter((a) => !placed.includes(a));
  const twice = [...new Set(placed.filter((a, i) => placed.indexOf(a) !== i))];
  const say = (units) => `${formatAmount(units, decimals)} ${currency}`;
  return [
    ...loose.map((a) => ({ at: `account ${kernel.brief(a)}`, rule: 'on-no-line', message: `its balance is ${say(balances.get(a))}, and no line of the draft holds it`, why: 'The draft leaves something out' })),
    ...twice.map((a) => ({ at: `account ${kernel.brief(a)}`, rule: 'on-two-lines', message: 'more than one line holds it', why: 'Its balance would be counted twice' })),
    ...lines.flatMap((l) => {
      const at = `line ${kernel.brief(l.line)}`;
      const absent = l.accounts.map(code).filter((a) => !balances.has(a));
      const shown = parseAmount(String(l.amount), decimals);
      if (absent.length) return [{ at, rule: 'not-in-trial-balance', message: `${absent.map((a) => kernel.brief(a)).join(', ')} has no balance for the period`, why: 'Write its balance in the trial balance, also when it is 0' }];
      if (shown === null) return [{ at, rule: 'unreadable-amount', message: `${kernel.brief(l.amount)} is not an amount in ${currency} with at most ${decimals} decimals`, why: 'Nothing is rounded here' }];
      const total = sum(l.accounts.map((a) => balances.get(code(a)))) * (l.side === 'credit' ? -1n : 1n);
      return size(total - shown) > tolerance ? [{ at, rule: 'does-not-tie', message: `the draft shows ${say(shown)} and its accounts add up to ${say(total)}`, why: `The difference is ${say(size(total - shown))}, more than you accept` }] : [];
    }),
  ];
}

export function policyFindings(policies) {
  return policies.flatMap((p) => {
    const quotes = [['quotation', p.quotation ?? ''], ...['choice', 'rejected'].flatMap((f) => [...String(p[f] ?? '').matchAll(QUOTED)].map((m) => [f, m[1]]))];
    return quotes.filter(([, text]) => words(text) > MAX_QUOTED_WORDS).map(([field, text]) => ({
      at: `policy ${kernel.brief(p.id)}  ${field}`, rule: 'quoted-too-much', message: `${words(text)} words are quoted, and the limit is ${MAX_QUOTED_WORDS}`, why: 'The text of a standard belongs to its publisher. Point to the paragraph, and say in your own words what you do',
    }));
  });
}
