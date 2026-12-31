/**
 * The cost statement of one period of a funded project. Node standard library only.
 *
 *   periodOf(args)                              { from, to } or { unmeasured }
 *   hoursLimit(root)                            { capacity } or { unmeasured }: the hours one day holds, as the call says
 *   inPeriod(costs, moves, period)              the costs whose journal entry is dated in it, and how many are not
 *   ofOneCall(costs, moves, period, call)      { call, costs } or { unmeasured }: a statement is for one funder
 *   statementPaper(root, books, parts, period)  the specification of the workpaper
 *
 * Names of people stay in the timesheets: the statement shows hours by project. The description of a cost is copied as written.
 */
import path from 'node:path';

import { financeConfig } from './cash-files.mjs';
import { kernel } from './kernel-live.mjs';
import { fromMinor, toMinor } from './money.mjs';
import { cell } from './paper.mjs';

const HOURS = 2;
const REGISTERS = ['grant-call-rules', 'grant-costs', 'grant-timesheets', 'journal', 'chart-of-accounts'];
const trim = (v) => String(v ?? '').trim();
const fileOf = (evidence) => (typeof evidence === 'string' ? evidence : evidence?.path);

export function periodOf({ from, to }) {
  const good = kernel.isDate(from) && kernel.isDate(to) && from <= to;
  return good ? { from, to } : { unmeasured: ['which period does the statement cover? (--from and --to, the first and the last day, as YYYY-MM-DD)'] };
}

export function hoursLimit(root) {
  const cfg = financeConfig(root);
  if (cfg.error) return { unmeasured: [cfg.error] };
  const capacity = toMinor(cfg.value.grants?.dailyCapacityHours, HOURS);
  return capacity === null || capacity <= 0 ? { unmeasured: ['How many hours of work does one day hold at most, by the call or the contract? (set finance.grants.dailyCapacityHours)'] } : { capacity };
}

export function inPeriod(costs, moves, { from, to }) {
  const day = (cost) => moves.find((m) => m.entry === trim(cost.entry))?.date;
  const mine = costs.filter((c) => day(c) >= from && day(c) <= to);
  return { mine, outside: costs.length - mine.length, day };
}

/** A statement goes to one funder: with costs of several calls in the period, somebody has to say which. */
export function ofOneCall(costs, moves, period, call) {
  const calls = [...new Set(inPeriod(costs, moves, period).mine.map((c) => trim(c.call)))];
  const names = calls.map((c) => kernel.brief(c)).join(', ');
  if (!calls.length) return { unmeasured: ['no cost is dated in the period'] };
  if (call !== undefined && !calls.includes(trim(call))) return { unmeasured: [`no cost of ${kernel.brief(call)} is dated in the period: there are costs of ${names}`] };
  if (call === undefined && calls.length > 1) return { unmeasured: [`which call is the statement for? The period has costs of ${names}, and each has a statement of its own (--call <name>)`] };
  const chosen = trim(call ?? calls[0]);
  return { call: chosen, costs: costs.filter((c) => trim(c.call) === chosen) };
}

/** The costs of each category, with the rule of the call that names it. */
const byCategory = (costs, rules, units) => [...Map.groupBy(costs, (c) => JSON.stringify([trim(c.call), trim(c.category).toLowerCase()]))].map(([key, list]) => {
  const [call, category] = JSON.parse(key);
  return { name: trim(list[0].category), total: list.reduce((n, c) => n + units(c), 0), rule: rules.find((r) => r.kind === 'category' && trim(r.name).toLowerCase() === category && trim(r.call) === call) };
});

export function statementPaper(root, { rows, moves, money }, { call, costs, hours }, { from, to }) {
  const say = (n) => fromMinor(n, money.decimals);
  const units = (c) => toMinor(c.amount, money.decimals);
  const { mine, outside, day } = inPeriod(costs, moves, { from, to });
  const inputs = REGISTERS.map((id) => path.relative(root, kernel.rowsFile(root, id).file));
  const totals = byCategory(mine, rows['grant-call-rules'], units);
  const all = say(totals.reduce((n, t) => n + t.total, 0));
  const worked = [...Map.groupBy(hours.filter((h) => !h.absent), (h) => trim(h.project))].map(([project, list]) => ({ project, units: list.reduce((n, h) => n + toMinor(h.hours, HOURS), 0) }));
  return {
    id: kernel.paperId('grant-costs', call, from, to), producedBy: 'cost-statement-check', title: `Costs to claim from ${call}, ${from} to ${to}`, period: `${from} to ${to}`,
    text: [`# Costs to claim from ${cell(call)}, ${from} to ${to}`, '', `Amounts in ${money.currency}. Every line is in the journal and in a category that the call names. Whether it is accepted is for the funder.`, '',
      '| Category | Rule | Claimed | Budget of the agreement |', '|---|---|---:|---:|', ...totals.map((t) => `| ${cell(t.name)} | ${cell(t.rule?.id)} | ${say(t.total)} | ${cell(t.rule?.budget ?? 'not written')} |`), `| Total |  | ${all} |  |`, '',
      '## Every cost', '', '| Cost | Day | Entry | Amount | Document |', '|---|---|---|---:|---|', ...mine.map((c) => `| ${cell(c.description)} | ${day(c)} | ${cell(c.entry)} | ${say(units(c))} | ${cell(fileOf(c.document))} |`), '',
      '## Hours', '', 'Every project of the timesheets in the period, also those of another call.', '', '| Project | Hours |', '|---|---:|', ...worked.map((w) => `| ${cell(w.project)} | ${fromMinor(w.units, HOURS)} |`), ''].join('\n'),
    inputs: [...inputs, ...mine.map((c) => fileOf(c.document))],
    computed: [{ label: 'total of the costs', figure: all, formula: 'the costs whose entry is dated in the period, added up', input: inputs[1] }],
    limitations: ['Hours are shown and not turned into money: the rate of a person is not in the registers.', ...(outside ? [`${outside} cost${outside === 1 ? ' is' : 's are'} dated outside the period and left out.`] : [])],
  };
}
