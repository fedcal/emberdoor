#!/usr/bin/env node
// Recurring revenue, a forecast by category, and how far past forecasts were from what happened.
//
//   node forecast.mjs --deals <deals.csv> --history <forecasts.csv> --subscriptions <subs.csv> [--backtest]
//
// deals: deal, stage, amount, currency, closeDate. forecasts: period, category, amount, currency (as recorded
// at the time). subscriptions: period, account, amount, currency. Periods are YYYY-MM, one row for each
// period and category. The backtest compares one category, the one declared, with what was won. Config
// sales.forecast: { "categories": [], "stageToCategory": {}, "wonCategory", "backtestCategory",
// "minClosedPeriods", "window",
// "metrics": { "mrr": "<id>", ... } } where each id is a row of the metric registry.
import { amount, csv, isDay, isText, program, registry } from '../lib/inputs.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: the error is that of your own recorded forecasts against your own export. No industry benchmark is used, and a past error does not bound the next one.';
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const METRICS = ['mrr', 'new', 'expansion', 'contraction', 'churned'];
const round = (n) => +n.toFixed(2);
const sum = (rows) => rows.reduce((s, r) => s + amount(r.amount), 0);

function movements(subs) {
  const periods = [...new Set(subs.map((s) => s.period))].sort();
  const of = (p) => subs.filter((s) => s.period === p).reduce((m, s) => m.set(s.account, (m.get(s.account) ?? 0) + amount(s.amount)), new Map());
  const paying = (p) => new Map([...of(p)].filter(([, v]) => v !== 0));
  return periods.map((period, i) => {
    const now = paying(period);
    const before = i ? paying(periods[i - 1]) : null;
    const m = { period, mrr: 0, new: 0, expansion: 0, contraction: 0, churned: 0 };
    for (const v of now.values()) m.mrr += v;
    if (!before) return { period, mrr: m.mrr };
    for (const [a, v] of now) {
      const was = before.get(a) ?? 0;
      if (!was) m.new += v;
      else m[v > was ? 'expansion' : 'contraction'] += Math.abs(v - was);
    }
    for (const [a, v] of before) if (!now.has(a)) m.churned += v;
    return m;
  });
}

program(import.meta.url, ['deals', 'history', 'subscriptions', 'on', '--backtest'], BOUNDARY, (args, out, config) => {
  const deals = csv(args, out, 'deals', ['deal', 'stage', 'amount', 'currency', 'closeDate']);
  const history = csv(args, out, 'history', ['period', 'category', 'amount', 'currency']);
  const subs = csv(args, out, 'subscriptions', ['period', 'account', 'amount', 'currency']);
  const f = config.forecast ?? {};
  if (!Array.isArray(f.categories) || !f.categories.length || !f.stageToCategory || !isText(f.wonCategory) || !(f.minClosedPeriods >= 1) || !(f.window >= 1)) {
    out.unmeasured.push('set sales.forecast.categories, .stageToCategory, .wonCategory, .minClosedPeriods and .window in config.json');
  }
  if (f.categories?.length && !f.categories.includes(f.backtestCategory)) out.unmeasured.push('set sales.forecast.backtestCategory to the one category your past forecasts are judged on');
  if (args.on !== undefined && !isDay(args.on)) out.unmeasured.push(`--on takes a day written YYYY-MM-DD, not "${args.on}"`);
  if (!deals || !history || !subs || out.unmeasured.length) return;
  for (const [name, rows, id] of [['deals', deals, 'deal'], ['history', history, 'category'], ['subscriptions', subs, 'account']]) {
    for (const r of rows) {
      if (!/^[A-Z]{3}$/.test(r.currency)) out.findings.push(`${name} ${r[id]}: no currency code`);
      if (amount(r.amount) === null) out.unmeasured.push(`${name} ${r[id]}: the amount "${r.amount}" is not a number written one way only (1234.50)`);
    }
  }
  for (const r of [...history, ...subs]) if (!MONTH.test(r.period)) out.unmeasured.push(`"${r.period}" is not a period written YYYY-MM`);
  for (const d of deals) {
    if (d.closeDate ? !isDay(d.closeDate) : f.stageToCategory[d.stage] === f.wonCategory) out.unmeasured.push(`${d.deal}: the close date "${d.closeDate}" is not a day written YYYY-MM-DD`);
  }
  if (args.backtest === undefined) for (const d of deals) {
    if (!d.closeDate && f.stageToCategory[d.stage] !== f.wonCategory) out.unmeasured.push(`${d.deal}: ${d.amount} ${d.currency} has no close date, so it is in no forecast`);
  }
  const recorded = new Set();
  for (const h of history) {
    if (!f.categories.includes(h.category)) out.unmeasured.push(`history ${h.period}: "${h.category}" is not one of sales.forecast.categories`);
    const key = `${h.period} ${h.category}`;
    if (recorded.has(key)) out.findings.push(`history ${key}: recorded twice`);
    recorded.add(key);
  }
  if (out.findings.length || out.unmeasured.length) return;
  const currencies = new Set([...deals, ...history, ...subs].map((r) => r.currency));
  if (currencies.size > 1) { out.unmeasured.push(`more than one currency (${[...currencies].join(', ')}): no rate is assumed`); return; }
  const known = registry(stateBase(args.root));
  for (const m of METRICS) if (!known.has(f.metrics?.[m])) out.unmeasured.push(`sales.forecast.metrics.${m} must name a row of the metric registry`);
  const current = (args.on ?? new Date().toISOString()).slice(0, 7);
  const won = (p) => deals.filter((d) => f.stageToCategory[d.stage] === f.wonCategory && d.closeDate.startsWith(p));
  const past = [...new Set(history.map((h) => h.period))].filter((p) => p < current).sort().slice(-f.window);
  const closed = past.filter((p) => recorded.has(`${p} ${f.backtestCategory}`));
  for (const p of past) if (!closed.includes(p)) out.unmeasured.push(`${p}: no "${f.backtestCategory}" forecast was recorded`);
  if (closed.length < f.minClosedPeriods) out.unmeasured.push(`${closed.length} closed period(s) with a recorded forecast, ${f.minClosedPeriods} are needed: no forecast is given`);
  for (const d of deals) if (!(f.categories.includes(f.stageToCategory[d.stage]))) out.unmeasured.push(`${d.deal}: the stage "${d.stage}" maps to no category`);
  if (out.unmeasured.length) return;
  out.lines.push('recurring revenue');
  for (const m of movements(subs)) out.lines.push(`  ${METRICS.filter((k) => m[k] !== undefined).map((k) => `${f.metrics[k]} ${round(m[k])}`).join(', ')} (${m.period})`);
  out.lines.push(`backtest: the "${f.backtestCategory}" forecast against what was won`);
  out.backtest = closed.map((period) => {
    const forecast = sum(history.filter((h) => h.period === period && h.category === f.backtestCategory));
    const actual = sum(won(period));
    return { period, forecast, actual, error: actual ? round(((forecast - actual) / actual) * 100) : null };
  });
  for (const b of out.backtest) out.lines.push(`  ${b.period}: forecast ${round(b.forecast)}, actual ${round(b.actual)}, error ${b.error === null ? 'not defined (nothing was won)' : `${b.error}%`}`);
  if (args.backtest === undefined) {
    out.lines.push('forecast by category, deals closing from this month on');
    for (const c of f.categories) out.lines.push(`  ${c}: ${round(sum(deals.filter((d) => f.stageToCategory[d.stage] === c && d.closeDate.slice(0, 7) >= current)))}`);
  }
  out.checked = deals.length;
});
