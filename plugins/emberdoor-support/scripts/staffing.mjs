#!/usr/bin/env node
// How many people does each interval need? Erlang C (references/staffing-model.md).
//
//   node staffing.mjs --arrivals <export.csv> --model <model.json> [--root <project>] [--json]
//
// arrivals: columns interval, contacts, and optionally scheduled (people rostered).
// model: { intervalMinutes, ahtSeconds, serviceLevel: { share, withinSeconds }, shrinkage, occupancyCap }.
// No input has a default. Exit 0 computed and no interval is short, 1 one is short, 2 could not measure.
import path from 'node:path';
import { parseCsv } from '../lib/csv.mjs';
import { isNumber, isObject, isText, program, readJson, readText } from '../lib/report.mjs';

const BOUNDARY = 'Boundary: Erlang C assumes random arrivals, exponential handling times, identical people and callers who never give up. Check the result against what your queue did.';

/** Probability that an arrival waits, for n people and a load of a erlangs (n > a). */
function waits(n, a) {
  let b = 1; // Erlang B by its recursion, which stays finite for large n
  for (let k = 1; k <= n; k += 1) b = (a * b) / (k + a * b);
  return (n * b) / (n - a * (1 - b));
}

function need(m, contacts) {
  const a = (contacts * m.ahtSeconds) / (m.intervalMinutes * 60);
  if (a === 0) return { load: 0, people: 0, serviceLevel: 1, occupancy: 0, rostered: 0 };
  for (let n = Math.floor(a) + 1; n <= Math.floor(a) + 10_000; n += 1) {
    const level = 1 - waits(n, a) * Math.exp((-(n - a) * m.serviceLevel.withinSeconds) / m.ahtSeconds);
    if (level >= m.serviceLevel.share && a / n <= m.occupancyCap) return { load: a, people: n, serviceLevel: level, occupancy: a / n, rostered: Math.ceil(n / (1 - m.shrinkage) - 1e-9) };
  }
  return null;
}

// "1.000" is a thousand in one country and one in another: it is not read.
const count = (s) => (/^\d+(\.\d+)?$/.test(s) && !/^[1-9]\d{0,2}(\.\d{3})+$/.test(s) ? Number(s) : NaN);

function modelProblems(m) {
  const share = (v) => isNumber(v) && v > 0 && v <= 1;
  const checks = {
    intervalMinutes: isNumber(m?.intervalMinutes) && m.intervalMinutes > 0,
    ahtSeconds: isNumber(m?.ahtSeconds) && m.ahtSeconds > 0,
    'serviceLevel.share (above 0, under 1)': share(m?.serviceLevel?.share) && m.serviceLevel.share < 1,
    'serviceLevel.withinSeconds': isNumber(m?.serviceLevel?.withinSeconds) && m.serviceLevel.withinSeconds >= 0,
    'shrinkage (0 up to under 1)': isNumber(m?.shrinkage) && m.shrinkage >= 0 && m.shrinkage < 1,
    'occupancyCap (above 0, up to 1)': share(m?.occupancyCap),
  };
  return Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => `the model needs ${name}: no value is assumed`);
}

program(import.meta.url, ['arrivals', 'model'], BOUNDARY, (args, out) => {
  if (!isText(args.arrivals) || !isText(args.model)) { out.unmeasured.push('both --arrivals and --model are needed'); return; }
  const got = readJson(path.resolve(args.root, args.model));
  out.unmeasured.push(...(got.error ? [`${args.model} ${got.error}`] : modelProblems(isObject(got.value) ? got.value : {})));
  if (out.unmeasured.length) return;
  const m = got.value;
  const text = readText(path.resolve(args.root, args.arrivals));
  const csv = text.error ? text : parseCsv(text.value);
  if (csv.error) { out.unmeasured.push(`${args.arrivals} ${csv.error}`); return; }
  if (!csv.header.includes('interval') || !csv.header.includes('contacts') || !csv.rows.length) { out.unmeasured.push(`${args.arrivals} needs the columns interval and contacts, and at least one row`); return; }
  out.lines.push(`assumed: interval ${m.intervalMinutes} min, handling ${m.ahtSeconds} s, answer ${m.serviceLevel.share * 100}% within ${m.serviceLevel.withinSeconds} s, shrinkage ${m.shrinkage}, occupancy cap ${m.occupancyCap}`);
  for (const r of csv.rows) {
    const contacts = count(r.contacts);
    const n = contacts >= 0 ? need(m, contacts) : null;
    if (!n) { out.unmeasured.push(`${r.interval}: "contacts" cannot be staffed (${r.contacts || 'empty'})`); continue; }
    out.lines.push(`${r.interval}: ${contacts} contacts, load ${n.load.toFixed(2)}, ${n.people} on the queue (answers ${(n.serviceLevel * 100).toFixed(1)}%, occupancy ${(n.occupancy * 100).toFixed(1)}%), ${n.rostered} to roster`);
    const have = r.scheduled === undefined || r.scheduled === '' ? null : count(r.scheduled);
    if (have !== null && !(have >= 0)) out.unmeasured.push(`${r.interval}: "scheduled" is not a number (${r.scheduled})`);
    else if (have !== null && have < n.rostered) out.findings.push(`${r.interval}: ${have} rostered, ${n.rostered} needed`);
  }
});
