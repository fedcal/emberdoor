#!/usr/bin/env node
/**
 * sourcing-lint — were the offers judged by criteria written before anybody read them?
 *
 *   node sourcing-lint.mjs [--on <YYYY-MM-DD>] [--root <dir>] [--json]
 *
 * It joins the registers `sourcing-events`, `sourcing-criteria`, `quotes` and `quote-scores`, and prints the weighted
 * score of each offer. An offer that lacks a must gets no score.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: a register is missing, or a price
 * can be read two ways (1.500).
 * Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, doubtfulFigures } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { isDay } from '../lib/plain-values.mjs';

const LIMIT = 'The highest score is not the choice: a person chooses. It does not read the offers or say that a price is good.';
const REGISTERS = ['sourcing-events', 'sourcing-criteria', 'quotes', 'quote-scores'];

function checkOffer(check, event, quote, criteria, scores) {
  if (Date.parse(quote.receivedAt) < Date.parse(event.criteriaFixedAt)) check.find('criteria-after-quotes', `${quote.id} arrived ${quote.receivedAt}, before the criteria were fixed on ${event.criteriaFixedAt}`);
  const of = new Map(scores.filter((s) => s.quote === quote.id).map((s) => [s.criterion, s]));
  const value = (c) => (c.kind === 'must' ? of.get(c.id)?.met : of.get(c.id)?.score);
  const open = criteria.filter((c) => value(c) === undefined);
  for (const c of open) check.find('not-scored', `${quote.id} has no ${c.kind === 'must' ? 'answer' : 'score'} on ${c.id}`);
  const lacks = criteria.filter((c) => c.kind === 'must' && value(c) === false);
  if (event.chosen === quote.id) for (const c of lacks) check.find('must-not-met', `${quote.id} was chosen and lacks ${c.id}`);
  if (event.chosen === quote.id && quote.personalData === true && !quote.dataAgreement) check.find('no-dpa-review', `${quote.id} was chosen, will process personal data, and has no agreement: hand it to emberdoor-legal:privacy-engineer, and write the agreement in dataAgreement`);
  const total = criteria.filter((c) => c.kind === 'want').reduce((sum, c) => sum + (value(c) ?? 0) * (c.weightPercent ?? 0), 0) / 100;
  check.fact(`${event.id}  ${quote.id}  ${lacks.length ? `out: lacks ${lacks.map((c) => c.id).join(', ')}` : open.length ? 'not compared: a score is missing' : `${total.toFixed(2)} of 10`}  ${quote.price} ${quote.currency}, ${quote.period}`);
}

function checkEvent(check, event, rows) {
  const criteria = rows['sourcing-criteria'].filter((c) => c.event === event.id);
  const quotes = rows.quotes.filter((q) => q.event === event.id);
  if (!criteria.length) check.find('no-criteria', `${event.id} has no criteria`);
  if (!quotes.length && event.state === 'decided') check.find('no-offer', `${event.id} is decided and has no offer`);
  if (quotes.length === 1 && !event.singleSourceReason) check.find('single-source-unexplained', `${event.id} has one offer, and nothing says why`);
  if (event.chosen && !quotes.some((q) => q.id === event.chosen)) check.find('chosen-elsewhere', `${event.id} chose ${event.chosen}, which is not one of its offers`);
  for (const quote of quotes) checkOffer(check, event, quote, criteria, rows['quote-scores']);
  if (new Set(quotes.map((q) => q.currency)).size > 1) check.fact(`to look at  ${event.id}: the offers are in different currencies, and nothing here converts them`);
}

async function main(argv) {
  const o = args(argv, { values: ['on', 'root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error) { check.unmeasured(o.error); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  if (o.on !== undefined && !isDay(o.on)) { check.unmeasured(`--on ${o.on} is not a day of the calendar, written YYYY-MM-DD`); return done(); }
  const now = o.on ? new Date(`${o.on}T12:00:00`) : new Date();
  const rows = {};
  for (const id of REGISTERS) {
    const r = readRegister(kernel, id, { root, now });
    check.register(id, r);
    rows[id] = r.rows;
  }
  doubtfulFigures(kernel, root, 'quotes', ['price']).forEach(check.unmeasured);
  for (const event of rows['sourcing-events']) if (event.state !== 'dropped') checkEvent(check, event, rows);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
