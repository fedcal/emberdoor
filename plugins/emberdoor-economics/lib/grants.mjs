/**
 * The costs and hours of a funded project against the rules of its call. Node standard library only.
 *
 *   ruleFindings(rules)                         a rule with no day to read it again, a category in doubt
 *   timesheetFindings(rows, { capacity })       more hours than a day holds, work on a day off
 *   costFindings(costs, rules, books)           category, budget, and the ledger behind each line
 *
 * No rule of any programme is here. Each is a row somebody copied from the call.
 */

import { kernel } from './kernel-live.mjs';
import { fromMinor, toMinor } from './money.mjs';

const HOUR_DECIMALS = 2;
const same = (v) => String(v ?? '').trim().toLowerCase();
const group = (rows, key) => [...Map.groupBy(rows, key).entries()];

export function ruleFindings(rules) {
  return rules.filter((r) => r.source && !r.source.expires).map((r) => ({ at: `rule ${kernel.brief(r.id)}`, rule: 'no-day-to-read-again', message: 'the source has no expires', why: 'Calls are corrected while they are open. Choose the day somebody reads the page again' }));
}

export const openQuestions = (rules) => rules.filter((r) => r.eligible === 'unclear').map((r) => `Ask the funder in writing: ${kernel.brief(r.name)} is unclear in ${kernel.brief(r.call)}.`);

export function timesheetFindings(rows, { capacity }) {
  const units = (r) => toMinor(r.hours, HOUR_DECIMALS) ?? 0;
  const show = (n) => String(n / 10 ** HOUR_DECIMALS);
  return group(rows, (r) => JSON.stringify([same(r.person), r.day])).flatMap(([, mine]) => {
    const at = `${mine.map((r) => kernel.brief(r.id)).join(', ')}  ${mine[0].day}`;
    const worked = mine.filter((r) => !r.absent).reduce((n, r) => n + units(r), 0);
    return [
      ...(worked > capacity ? [{ at, rule: 'more-than-a-day', message: `${show(worked)} hours, and the limit you chose is ${show(capacity)}`, why: 'An auditor adds up every project of the day' }] : []),
      ...(worked && mine.some((r) => r.absent) ? [{ at, rule: 'work-on-a-day-off', message: `${show(worked)} hours of work on a day marked as absent`, why: 'One of the two rows is wrong' }] : []),
    ];
  });
}

function oneCost(cost, categories, { moves, money }) {
  const at = `cost ${kernel.brief(cost.id)}`;
  const rule = categories.get(JSON.stringify([same(cost.call), same(cost.category)]));
  const unread = toMinor(cost.amount, money.decimals) === null ? [{ at, rule: 'unreadable-amount', message: `${kernel.brief(cost.amount)} has more decimals than ${money.currency}`, why: 'Nothing is rounded here' }] : [];
  const booked = moves.some((m) => m.entry === String(cost.entry).trim()) ? [] : [{ at, rule: 'entry-not-in-journal', message: `entry ${kernel.brief(cost.entry)} is not in the journal`, why: 'A cost that is not in the books cannot be shown to an auditor' }];
  const fits = !rule ? [{ at, rule: 'category-not-in-the-call', message: `${kernel.brief(cost.category)} is in no rule of ${kernel.brief(cost.call)}`, why: 'Copy what the call says about it, or take the cost out' }]
    : rule.eligible === 'no' ? [{ at, rule: 'not-eligible', message: `the call does not pay for ${kernel.brief(cost.category)} (rule ${kernel.brief(rule.id)})`, why: `Its words: ${kernel.brief(rule.words)}` }] : [];
  return { findings: [...unread, ...booked, ...fits], unmeasured: rule?.eligible === 'unclear' ? [`${at}: the call is unclear about ${kernel.brief(cost.category)}. What did the funder answer?`] : [] };
}

/** An entry can be claimed in parts, and never for more than the cost it holds. */
function overBooked(costs, { moves, chart, money }) {
  return group(costs, (c) => String(c.entry).trim()).flatMap(([entry, mine]) => {
    if (!moves.some((m) => m.entry === entry)) return [];
    const claimed = mine.reduce((n, c) => n + (toMinor(c.amount, money.decimals) ?? 0), 0);
    const held = moves.filter((m) => m.entry === entry && !['income', 'liability', 'equity'].includes(chart.get(m.account)) && m.units > 0).reduce((n, m) => n + m.units, 0);
    return claimed > held ? [{ at: `entry ${kernel.brief(entry)}`, rule: 'more-than-booked', message: `${fromMinor(claimed, money.decimals)} ${money.currency} claimed in ${mine.length === 1 ? 'one line' : `${mine.length} lines`}, and the entry holds ${fromMinor(held, money.decimals)}`, why: 'The same cost may be claimed twice' }] : [];
  });
}

function overBudget(costs, categories, { money }) {
  const each = group(costs, (c) => JSON.stringify([same(c.call), same(c.category)])).flatMap(([key, mine]) => {
    const rule = categories.get(key);
    const budget = rule?.budget === undefined ? null : toMinor(rule.budget, money.decimals);
    const total = mine.reduce((n, c) => n + (toMinor(c.amount, money.decimals) ?? 0), 0);
    if (rule?.budget !== undefined && budget === null) return [{ finding: { at: `category ${kernel.brief(rule.name)}`, rule: 'unreadable-amount', message: `its budget ${kernel.brief(rule.budget)} has more decimals than ${money.currency}`, why: 'Nothing is rounded or guessed here' } }];
    if (!rule || budget === null || total <= budget) return [];
    const over = `${kernel.brief(rule.name)}: ${fromMinor(total, money.decimals)} ${money.currency} claimed, ${fromMinor(budget, money.decimals)} in the agreement`;
    return [rule.amendment ? { note: `${over}. An amendment is recorded.` } : { finding: { at: `category ${kernel.brief(rule.name)}`, rule: 'over-the-budget', message: over, why: 'Ask the funder for an amendment before you claim it, and record it' } }];
  });
  return { findings: each.flatMap((e) => e.finding ?? []), notes: each.flatMap((e) => e.note ?? []) };
}

export function costFindings(costs, rules, books) {
  const categories = new Map(rules.filter((r) => r.kind === 'category').map((r) => [JSON.stringify([same(r.call), same(r.name)]), r]));
  const each = costs.map((c) => oneCost(c, categories, books));
  const budget = overBudget(costs, categories, books);
  return { findings: [...each.flatMap((e) => e.findings), ...overBooked(costs, books), ...budget.findings], unmeasured: each.flatMap((e) => e.unmeasured), notes: budget.notes };
}
