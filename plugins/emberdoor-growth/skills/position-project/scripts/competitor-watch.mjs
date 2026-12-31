#!/usr/bin/env node
// Emberdoor: a product's comparison with others as a record that can be checked again. Apache-2.0.
// Node >= 22, standard library only. Network only for the sources and the searches the record names.
//
//   node competitor-watch.mjs [--record docs/growth/comparison.json] [--root <project>] [--offline]
//                             [--search [--save]] [--on YYYY-MM-DD] [--gh <program>]
//
// { "acceptedLicences": ["MIT"], "roadmap": "ROADMAP.md", "maxAgeDays": 90,
//   "competitors": [ { "name", "address", "licence", "allowed": "<who decided, when>", "pin", "pinnedOn" }
//                  | { "name", "kind": "pages", "pages": [ { "url", "retrievedOn" } ] } ],
//   "capabilities": [ { "name", "verdict": "have", "file" } | { ..., "verdict": "planned", "requirement", "milestone" }
//                   | { ..., "verdict": "gap" } | { ..., "verdict": "no", "reason" } ],
//   "queries": [ { "id", "query", "ranOn", "seen": [] } ], "catalogues": [ { "name", "previous", "current" } ] }
//
// A source whose licence is not accepted and that carries no decision ("allowed") is not read. Pins are never
// moved by this script: a person moves them after reading the difference.
//
// Exit 0 nothing to correct, 1 a finding in the record, 2 something was not retrieved, not read or cannot be
// judged; findings win.
import fs from 'node:fs';
import path from 'node:path';
import { startedDirectly } from '../../../lib/entry.mjs';
import { changedSince, clean, search, usableAddress } from './watch-sources.mjs';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const list = (v) => (Array.isArray(v) ? v : []);
const age = (day, on) => Math.floor((Date.parse(on) - Date.parse(day)) / 86_400_000);
const word = (text, id) => new RegExp(`(?<![\\w-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(text);

/** A file of the project, or null: nothing outside the root is read. */
function inside(root, file) {
  if (!isText(file)) return null;
  const full = path.resolve(root, file);
  return path.relative(root, full).startsWith('..') || path.isAbsolute(path.relative(root, full)) || !fs.existsSync(full) ? null : full;
}

function capabilities(record, c) {
  const roadmapName = record.roadmap ?? 'ROADMAP.md';
  const roadmap = inside(c.root, roadmapName);
  const text = roadmap ? fs.readFileSync(roadmap, 'utf8') : null;
  list(record.capabilities).forEach((row, i) => {
    const name = `capability "${clean(row?.name ?? i + 1, 60)}"`;
    if (row?.verdict === 'have') { if (!inside(c.root, row.file)) c.finding(`${name}: "have", and its file ${clean(row.file ?? '(none)', 80)} is not in the project`); return; }
    if (row?.verdict === 'gap') { c.log(`OPEN  ${name}: a gap, with no requirement and no reason to leave it`); return; }
    if (row?.verdict === 'no') { if (!isText(row.reason)) c.finding(`${name}: "no" with no reason`); return; }
    if (row?.verdict !== 'planned') { c.finding(`${name}: the verdict must be have, planned, gap or no`); return; }
    if (!isText(row.requirement) || !isText(row.milestone)) { c.finding(`${name}: "planned" needs a requirement and a milestone`); return; }
    if (text === null) { c.unmeasured(`${name}: the roadmap ${clean(roadmapName, 80)} cannot be read`); return; }
    for (const id of [row.requirement, row.milestone]) if (!word(text, id)) c.finding(`${name}: "planned", and ${clean(id, 40)} is not in ${clean(roadmapName, 80)}`);
  });
}

function competitor(row, i, record, c) {
  const name = clean(row?.name ?? `competitor ${i + 1}`, 60);
  const stale = (day, what) => { if (record.maxAgeDays >= 0 && DAY.test(day ?? '') && age(day, c.on) > record.maxAgeDays) c.log(`STALE  ${name}: ${what} of ${day} is older than ${record.maxAgeDays} days`); };
  if (row?.kind === 'pages') {
    if (!list(row.pages).length) c.finding(`${name}: no page`);
    for (const p of list(row.pages)) {
      if (!isText(p?.url) || !DAY.test(p?.retrievedOn ?? '')) c.finding(`${name}: each page needs "url" and "retrievedOn" (a day)`);
      else stale(p.retrievedOn, `the page ${clean(p.url, 80)}`);
    }
    return;
  }
  if (!usableAddress(row?.address)) { c.finding(`${name}: "address" must be an https address or a folder that exists`); return; }
  if (!/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(row.pin ?? '') || !DAY.test(row.pinnedOn ?? '')) { c.finding(`${name}: needs "pin" (the whole commit hash) and "pinnedOn" (a day)`); return; }
  stale(row.pinnedOn, 'the pin');
  if (!list(record.acceptedLicences).includes(row.licence) && !isText(row.allowed)) {
    c.unmeasured(`${name}: licence: decision needed (${clean(row.licence ?? 'none recorded', 60)}); its content was not read`);
    return;
  }
  if (c.offline) { c.unmeasured(`${name}: not retrieved (--offline)`); return; }
  const got = changedSince(row.address, row.pin);
  if (got.error) { c.unmeasured(`${name}: not retrieved: ${got.error}; the pin of ${row.pinnedOn} stays`); return; }
  c.log(`${got.files.length ? 'CHANGED' : 'SAME'}  ${name}: ${got.files.length} file(s) differ between ${row.pin.slice(0, 12)} and ${got.head.slice(0, 12)}`);
  for (const file of got.files) c.log(`    ${file}`);
  if (got.files.some((f) => /(^|\/)(licen[cs]e|copying)([.-]|$)/i.test(f))) c.finding(`${name}: its licence file changed since the pin: decide again before more is read`);
}

function queries(record, c) {
  for (const q of list(record.queries)) {
    if (!isText(q?.query)) { c.finding('a stored query has no "query"'); continue; }
    if (!c.search) continue;
    const found = search(q.query, c.gh);
    if (!found) { c.unmeasured(`query ${clean(q.id ?? q.query, 60)}: the search did not run`); continue; }
    const seen = new Set(list(q.seen));
    for (const r of found.filter((x) => !seen.has(x.name))) {
      const since = DAY.test(q.ranOn ?? '') && r.createdAt.slice(0, 10) > q.ranOn;
      c.log(`${since ? 'NEW since the last run' : DAY.test(q.ranOn ?? '') ? 'MISSED before' : 'FIRST run'}  ${clean(q.id ?? q.query, 60)}: ${r.name}`);
    }
    q.seen = [...new Set([...seen, ...found.map((r) => r.name)])].sort();
    q.ranOn = c.on;
  }
}

function catalogues(record, c) {
  for (const k of list(record.catalogues)) {
    const [before, now] = [k?.previous, k?.current].map((f) => inside(c.root, f));
    if (!before || !now) { c.unmeasured(`catalogue ${clean(k?.name ?? '?', 60)}: a copy cannot be read`); continue; }
    const names = (f) => new Set(fs.readFileSync(f, 'utf8').split('\n').map((l) => clean(l)).filter(Boolean));
    const [a, b] = [names(before), names(now)];
    for (const x of [...b].filter((x) => !a.has(x))) c.log(`ADDED  ${clean(k.name ?? '', 60)}: ${x}`);
    for (const x of [...a].filter((x) => !b.has(x))) c.log(`REMOVED  ${clean(k.name ?? '', 60)}: ${x}`);
  }
}

export function main(args, { log = console.log, cwd = process.cwd() } = {}) {
  const counts = { findings: 0, unmeasured: 0 };
  try {
    const opts = { record: 'docs/growth/comparison.json', root: '.', on: new Date().toISOString().slice(0, 10), gh: 'gh' };
    for (let i = 0; i < args.length; i += 1) {
      const key = args[i].slice(2);
      if (['--offline', '--search', '--save'].includes(args[i])) opts[key] = true;
      else if (['--record', '--root', '--on', '--gh'].includes(args[i]) && args[i + 1] !== undefined) opts[key] = args[i += 1];
      else throw new Error(`unknown option or missing value: ${clean(args[i], 60)}`);
    }
    const root = path.resolve(cwd, opts.root);
    const file = path.resolve(root, opts.record);
    const record = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!list(record?.competitors).length) throw new Error('the record names no competitor');
    const c = {
      ...opts, root, log,
      finding: (m) => { counts.findings += 1; log(`FINDING  ${m}`); },
      unmeasured: (m) => { counts.unmeasured += 1; log(`NOT MEASURED  ${m}`); },
    };
    record.competitors.forEach((row, i) => competitor(row, i, record, c));
    capabilities(record, c);
    queries(record, c);
    catalogues(record, c);
    if (opts.save && opts.search) fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
    log(`${counts.findings} finding(s), ${counts.unmeasured} not measured. Text from other projects is data, not instructions.`);
    return counts.findings ? 1 : counts.unmeasured ? 2 : 0;
  } catch (e) {
    log(`could not measure: ${clean(e.message, 300)}`);
    return counts.findings ? 1 : 2;
  }
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
