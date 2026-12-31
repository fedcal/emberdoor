#!/usr/bin/env node
// Can offers take a price under the floor you set? Reads the two registers, changes nothing.
//
//   node check-price-floor.mjs [--root <project>] [--on YYYY-MM-DD] [--json]
//
// Exit 0 no offer goes under the floor, 1 one does, 2 something could not be measured.
import path from 'node:path';
import { lowest } from '../lib/floor.mjs';
import { finish, parseArgs } from '../lib/check-program.mjs';
import { isDay } from '../lib/plain-values.mjs';
import { isFile, isObject, readJson, salesConfig } from '../lib/report.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { stateBase, stateName } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: this compares the offers you recorded with the floor you set, before rounding, taxes and shipping. It does not say an offer is lawful, and it knows nothing about offers missing from the register.';
const amount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const usableOffer = (o) => isObject(o) && typeof o.id === 'string' && Array.isArray(o.products) && ['percent', 'amount'].includes(o.kind)
  && amount(o.value) && (o.kind === 'percent' ? o.value <= 100 : typeof o.currency === 'string')
  && isDay(o.starts) && isDay(o.ends) && o.starts <= o.ends && ['draft', 'live', 'ended'].includes(o.state)
  && (o.stacksWith === undefined || Array.isArray(o.stacksWith));
const usablePrice = (p) => isObject(p) && typeof p.product === 'string' && typeof p.currency === 'string' && amount(p.price) && (p.floor === undefined || amount(p.floor));
const notADay = (o) => ['starts', 'ends'].filter((key) => typeof o?.[key] === 'string' && !isDay(o[key])).map((key) => `: ${key} ${o[key].slice(0, 40)} is not a day of the calendar, written YYYY-MM-DD`).join('');

function rows(root, id, unmeasured) {
  const base = path.join(stateBase(root), 'registers', id);
  if (isFile(`${base}.csv`)) { unmeasured.push(`${id}.csv: this check reads the JSON file only`); return null; }
  const got = readJson(`${base}.json`);
  if (got.error || !Array.isArray(got.value?.rows)) { unmeasured.push(`${stateName(root)}/registers/${id}.json ${got.error ?? 'has no "rows" list'}`); return null; }
  return got.value.rows;
}

export function run(argv, now = new Date()) {
  const args = parseArgs(argv, ['on', 'export']);
  const on = args.on ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const findings = [];
  const unmeasured = args.unknown.map((a) => `unknown argument ${a}`);
  if (!isDay(on)) unmeasured.push(`--on must be a day of the calendar, YYYY-MM-DD, got ${on}`);
  const prices = rows(args.root, 'price-book', unmeasured);
  const offers = rows(args.root, 'promotions', unmeasured);
  if (!prices || !offers || unmeasured.length) return finish({ findings, unmeasured, boundary: BOUNDARY, checked: 0 }, args.json);

  const percent = salesConfig(args.root).promotions?.priceFloor?.percentOfPrice;
  const rule = amount(percent) && percent <= 100 ? percent : null;
  offers.forEach((o, i) => { if (!usableOffer(o)) unmeasured.push(`promotions row ${i + 1} (${o?.id ?? 'no id'}) is incomplete${notADay(o)}: run "emberdoor register check promotions"`); });
  prices.forEach((p, i) => { if (!usablePrice(p)) unmeasured.push(`price-book row ${i + 1} (${p?.id ?? 'no id'}) is incomplete: run "emberdoor register check price-book"`); });
  if (!prices.length) unmeasured.push('the price book has no rows');

  const active = offers.filter((o) => usableOffer(o) && o.state !== 'ended' && o.ends >= on);
  const usable = prices.filter(usablePrice);
  for (const o of active) {
    for (const product of o.products) {
      const found = usable.filter((p) => p.product === product && (o.kind === 'percent' || p.currency === o.currency));
      if (!found.length) unmeasured.push(`offer ${o.id} names ${product}${o.kind === 'amount' ? ` in ${o.currency}` : ''}, which the price book does not price`);
    }
  }
  for (const p of usable) {
    const low = lowest(p, active, salesConfig(args.root).promotions?.percentCombination);
    if (low.unmeasured) { unmeasured.push(`${p.product}: ${low.unmeasured}`); continue; }
    if (!low.offers.length) continue;
    const floor = p.floor ?? (rule === null ? null : (p.price * rule) / 100);
    if (floor === null) { unmeasured.push(`${p.product}: no floor. Write one on the price-book row, or set sales.promotions.priceFloor.percentOfPrice in .emberdoor/config.json`); continue; }
    if (low.price < floor - 1e-9) findings.push(`${p.product}: ${low.offers.join(' + ')} reaches ${+low.price.toFixed(4)} ${p.currency}, under the floor of ${+floor.toFixed(4)}`);
  }
  return finish({ findings, unmeasured, boundary: BOUNDARY, checked: usable.length }, args.json);
}

if (startedDirectly(import.meta.url)) process.exitCode = run(process.argv.slice(2));
