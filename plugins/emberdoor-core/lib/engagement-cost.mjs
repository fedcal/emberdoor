/**
 * What a piece of work used (ROADMAP M114, REQ-CONS-ORG-024). Node standard library only. It writes one small file: which
 * engagement is at work, so that the kernel can stamp its id on what it records.
 *
 *   engagementOf(event)          the engagement a record names: by the label of its wave, else by its stamp, else null
 *   usageOf(root, id)            its usage records; a session measured by two sources is counted once, from the exported one
 *                                when that one names an engagement
 *   costOf(root, doc, agents)    by department, agent and model, each with its basis and its price
 *   setActive(root, id)          the engagement at work; null: none
 *
 * A record that names no engagement belongs to none: nothing is guessed from the time. A price that is not in the price file
 * is `<<UNPRICED>>`, and so is every sum that holds one. Zero in that file means "not filled in", never "free".
 */

import fs from 'node:fs';
import path from 'node:path';

import { config, paths } from './emberdoor.mjs';
import { ENGAGEMENT_ID } from './engagement.mjs';
import { departmentOf } from './engagement-intake.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { DAY_MS, instant, isFilled, isObject } from './register-values.mjs';
import { safeWrite } from './safe-write.mjs';
import { readEvents } from './usage.mjs';

export const UNPRICED = '<<UNPRICED>>';
/** Each count of a record, and the price it is multiplied by (ai-spend-report, references/pricing.md). */
const PRICE_OF = { input: 'inputPerMTok', output: 'outputPerMTok', cacheCreation: 'cacheWritePerMTok', cacheRead: 'cacheReadPerMTok' };
const COUNTS = Object.keys(PRICE_OF);
const STALE_DAYS = 90;

export const activeFile = (root) => path.join(paths(root).metrics, 'active-engagement');
export const activeEngagement = (root) => (entry(activeFile(root)) ? readText(activeFile(root)).trim() || null : null);
export const setActive = (root, id) => { if (activeEngagement(root) !== id) safeWrite(root, activeFile(root), id ? `${id}\n` : ''); };

export function engagementOf(event) {
  const label = /^(eng-[0-9]{4,})\./.exec(String(event.wave ?? ''))?.[1];
  return label ?? (ENGAGEMENT_ID.test(event.engagement ?? '') ? event.engagement : null);
}

export function usageOf(root, id, events = readEvents(root)) {
  const usage = events.filter((e) => e.kind === 'usage');
  const exported = new Set(usage.filter((e) => e.source === 'otel' && engagementOf(e)).map((e) => e.session));
  return usage.filter((e) => engagementOf(e) === id && (e.source !== 'transcript' || !exported.has(e.session)));
}

export const tokensOf = (rows) => rows.reduce((n, e) => n + COUNTS.reduce((m, k) => m + (e[k] ?? 0), 0), 0);
/** The rows by a name, with the largest first. */
export function groupsOf(rows, name) {
  return [...Map.groupBy(rows, name)].map(([id, its]) => ({ id, rows: its, tokens: tokensOf(its) })).sort((a, b) => b.tokens - a.tokens || a.id.localeCompare(b.id));
}
export const departmentName = (agents) => (e) => (e.agent ? departmentOf(e.agent, agents) : null) ?? 'the main session or an unknown agent';

/** The price file, from the three places where `ai-spend-report` looks for it. */
function prices(root, unmeasured) {
  const own = config(root).economics?.pricingPath;
  const file = [path.join(paths(root).base, 'economics', 'pricing.json'), path.join(root, 'pricing.json'), ...(isFilled(own) ? [path.resolve(root, own)] : [])].find((f) => entry(f));
  if (!file) return null;
  try {
    const doc = JSON.parse(readText(file).replace(/^\uFEFF/, ''));
    if (isObject(doc?.models)) return doc;
    throw new Error('it has no "models"');
  } catch (e) { unmeasured.push(`pricing.json cannot be read (${e instanceof SyntaxError ? 'not JSON' : why(e)})`); return null; }
}

/** The money of one record, or null when a price it needs is not there. */
function moneyOf(event, models) {
  const own = Object.hasOwn(models, event.model ?? '') ? models[event.model] : {};
  const parts = COUNTS.filter((k) => event[k] > 0).map((k) => (own[PRICE_OF[k]] > 0 ? (event[k] * own[PRICE_OF[k]]) / 1e6 : null));
  return parts.includes(null) ? null : parts.reduce((a, b) => a + b, 0);
}

function gap(doc, events) {
  const accepted = doc.history?.find((h) => h.to === 'accepted')?.at;
  const first = events.map((e) => e.ts).filter((t) => Number.isFinite(instant(t))).sort((a, b) => instant(a) - instant(b))[0];
  if (!accepted || !first || instant(first) <= instant(accepted)) return null;
  return { accepted, first, minutes: Math.round((instant(first) - instant(accepted)) / 60_000) };
}

export function costOf(root, doc, { agents, now = new Date() }) {
  const unmeasured = [];
  const events = readEvents(root);
  const rows = usageOf(root, doc.id, events);
  const returns = events.filter((e) => e.kind === 'subagent_return' && engagementOf(e) === doc.id);
  if (!rows.length) unmeasured.push(`no usage record names ${doc.id}: what it used is not known`);
  const file = prices(root, unmeasured);
  const models = file?.models ?? {};
  const row = (id, its) => {
    const money = its.map((e) => moneyOf(e, models));
    const counts = Object.fromEntries(COUNTS.map((k) => [k, its.reduce((n, e) => n + (e[k] ?? 0), 0)]));
    return { id, ...counts, tokens: tokensOf(its), basis: 'measured', money: money.includes(null) ? UNPRICED : Number(money.reduce((a, b) => a + b, 0).toFixed(6)) };
  };
  const split = (name) => groupsOf(rows, name).map((g) => row(g.id, g.rows));
  const byModel = split((e) => e.model ?? 'no model named');
  const age = (now - instant(file?.asOf)) / DAY_MS;
  return {
    id: doc.id, records: rows.length, total: rows.length ? row('total', rows) : null,
    byDepartment: split(departmentName(agents)), byAgent: split((e) => e.agent ?? 'no agent named'), byModel,
    returned: returns.length ? { tokens: returns.reduce((n, e) => n + (e.tokens ?? 0), 0), records: returns.length, basis: 'estimated' } : null,
    currency: file ? file.currency ?? null : null, pricesAsOf: file ? file.asOf ?? null : null, pricesStale: file ? !(age <= STALE_DAYS) : null,
    unpriced: byModel.filter((r) => r.money === UNPRICED).map((r) => r.id),
    partial: gap(doc, [...rows, ...returns]), unmeasured,
  };
}

/** What a person reads: each figure with its basis. */
export function costLines(c) {
  const line = (what, r) => `${what}: ${r.tokens} tokens [${r.basis}], ${r.money === UNPRICED ? UNPRICED : `${r.money} ${c.currency ?? '(no currency named)'}`}`;
  return [
    ...(c.total ? [line(`${c.id} in all`, c.total)] : []),
    ...[['department', c.byDepartment], ['agent', c.byAgent], ['model', c.byModel]].flatMap(([what, rows]) => rows.map((r) => line(`  ${what} ${r.id}`, r))),
    ...(c.returned ? [`  what agents sent back: ${c.returned.tokens} tokens [estimated], from ${c.returned.records} returns; it is not added to the figures above`] : []),
    ...(c.partial ? [`partial: the first record is ${c.partial.minutes} minutes after the acceptance, and what was used before it is not here`] : []),
    ...(c.pricesStale ? [`the prices were read on ${c.pricesAsOf ?? 'a day that is not said'}, more than ${STALE_DAYS} days ago or not known: read them again`] : []),
  ];
}
