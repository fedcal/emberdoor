#!/usr/bin/env node
/**
 * eol-check: is each version this project declares still supported, and until when? (ROADMAP M44)
 *
 *   node eol-check.mjs [--root <project>]            check every declaration found under the project
 *   node eol-check.mjs --query <product> <version>   ask about one version or range, reading no project
 *   node eol-check.mjs --list                        the products it knows, their source and reading date
 *
 *   --only <a,b>          only these products; one that nothing declares is then "could not measure"
 *   --exclude <dir,dir>   leave these directories out, as paths relative to the project
 *   --on <YYYY-MM-DD>     the day to judge for (default: today, UTC)
 *   --soon <days>         when "ends soon" starts (default: soonDays in the table, 180)
 *   --snapshot <file>     another table (default: references/stack-lifecycle.json)
 *   --json                one JSON object on stdout
 *
 * The dates come from references/stack-lifecycle.json, never from the network and never from this code.
 *
 * EXIT CODES
 *   0  every declaration was judged and is supported. "Ends soon" is still supported: it is printed.
 *   1  at least one version is out of support, or below a minimum a store enforces.
 *   2  something could not be measured: no declaration, one that cannot be read or resolved, a version the
 *      table does not cover, a table that is missing, invalid or past its expiry. 2 wins over 1, as in the
 *      other Foundry checks: an incomplete answer is not reported as a complete one. Findings are printed
 *      either way; --only narrows the question.
 *
 * LIMITS
 *   A declaration is what a file says, not what is installed or deployed. A range is judged by the lowest
 *   version it admits. A value found by pattern in a Gradle script or a Podfile makes a clean result a
 *   review (`heuristic`), not a pass. Installed packages, build output and hidden directories are not read.
 *   A parent POM, an MSBuild property, a CI variable or an image named by a variable is not resolved.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { DEFAULT_SNAPSHOT, isDay, judge, loadLifecycle, needsMinor } from './lib/lifecycle.mjs';
import { lowestOf, parsePin } from './lib/eol-ranges.mjs';
import { clean, findFiles, readText } from './lib/eol-files.mjs';
import { expectations, readerFor } from './lib/eol-readers.mjs';

const UNKNOWN = 'could-not-measure';
const FINDING = new Set(['ended', 'below-minimum']);
const LABEL = { supported: 'SUPPORTED', 'ends-soon': 'ENDS SOON', ended: 'ENDED', 'below-minimum': 'TOO OLD', [UNKNOWN]: 'UNKNOWN' };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** The version a declaration stands for: { version, why? } or { problem }. */
function versionOf(d, product) {
  if (d.problem) return { problem: d.problem };
  if (d.codename) {
    const line = product?.lines?.find((l) => l.codename?.toLowerCase() === d.codename.toLowerCase());
    return line ? { version: [Number(line.line)], why: `${line.codename} is version ${line.line}` } : { problem: 'the table knows no line with this name' };
  }
  if (d.range !== undefined) {
    const { version, problem } = lowestOf(d.range, d.grammar);
    if (problem) return { problem };
    const exact = /^[=v\d.]+$/.test(d.range.trim()) && version.length === 3;
    return exact ? { version } : { version, why: `${version.join('.')} is the lowest version it admits` };
  }
  const version = parsePin(d.pin);
  if (!version) return { problem: 'this names no version it can read' };
  if (product && typeof version !== 'string' && version.length === 1 && needsMinor(product)) return { problem: 'it names only a major version, which moves from one release line to the next' };
  return { version, ...(d.label?.includes(',') ? { why: d.label } : {}) };
}

function verdictOf(d, data, opts) {
  const product = own(data.products, d.product) ? data.products[d.product] : null;
  const { version, why, problem } = versionOf(d, product);
  const base = { product: d.product, name: product?.name ?? d.product, declared: clean(d.declared ?? ''), ...(d.heuristic ? { heuristic: true } : {}) };
  if (problem) return { ...base, judged: null, status: UNKNOWN, line: null, end: null, detail: clean(problem, 300) };
  const judged = typeof version === 'string' ? version : version.join('.');
  return { ...base, judged, ...(why ? { why } : {}), ...judge(data, d.product, version, opts) };
}

/** One row per distinct declaration, with every file that makes it. */
function grouped(rows) {
  const out = new Map();
  for (const { file, ...row } of rows) {
    const key = JSON.stringify([row.product, row.declared, row.judged, row.detail]);
    const seen = out.get(key);
    if (!seen) out.set(key, { ...row, files: file ? [file] : [] });
    else if (file && !seen.files.includes(file)) out.set(key, { ...seen, files: [...seen.files, file] });
  }
  return [...out.values()];
}

function declarationsIn(files) {
  return files.flatMap(({ rel, full }) => {
    const { product, read } = readerFor(path.basename(full));
    const { text, problem } = readText(full);
    const found = problem ? [{ product, problem: `the file ${problem}` }] : read(text);
    return found.map((d) => ({ ...d, file: clean(rel, 200) }));
  });
}

/** A project that has a package.json and declares no Node version anywhere has a gap, not a clean result. */
function undeclared(files, declared) {
  return expectations.flatMap(([re, product, instead]) => {
    const file = files.find((f) => re.test(path.basename(f.full)));
    if (!file || [product, ...instead].some((id) => declared.has(id))) return [];
    return [{ product, file: clean(file.rel, 200), problem: `${clean(file.rel)} is there, and the project declares no version for it` }];
  });
}

function checkProject(root, data, { only, exclude, ...opts }) {
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) return { results: [], problems: ['the project directory does not exist'] };
  const { files, problems } = findFiles(root, (name) => readerFor(name) !== null, { exclude });
  const found = declarationsIn(files);
  const all = [...found, ...undeclared(files, new Set(found.map((d) => d.product)))];
  const wanted = only ? all.filter((d) => only.includes(d.product)) : all;
  const silent = (only ?? []).filter((id) => !wanted.some((d) => d.product === id)).map((product) => ({ product, problem: own(data.products, product) ? 'nothing in the project declares it' : 'the table does not know this product' }));
  const results = grouped([...wanted, ...silent].map((d) => ({ file: d.file, ...verdictOf(d, data, opts) })));
  const none = results.length === 0 ? ['there is no file that declares a version it can read'] : [];
  return { results, problems: [...problems.map((p) => clean(p, 300)), ...none] };
}

function checkQuery(product, text, data, opts) {
  const isRange = !/^\s*[vV]?\d[\w.+-]*\s*$/.test(text) && !/^[A-Z][a-z]/.test(text);
  const d = isRange ? { product, declared: text, range: text, grammar: product === 'python' ? 'pep440' : 'npm' } : { product, declared: text, pin: text };
  return { results: [{ ...verdictOf(d, data, opts), files: [] }], problems: [] };
}

function exitCodeOf({ results, problems }) {
  if (problems.length || results.some((r) => r.status === UNKNOWN)) return 2;
  return results.some((r) => FINDING.has(r.status)) ? 1 : 0;
}

/* --------------------------------------------------------------- output */

const ORDER = ['ended', 'below-minimum', UNKNOWN, 'ends-soon', 'supported'];

function printText({ results, problems, on, soonDays, exitCode, heuristic }) {
  const lines = [`Support of declared versions on ${on} ("ends soon" means within ${soonDays} days)`, ''];
  for (const r of [...results].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))) {
    lines.push(`  ${LABEL[r.status].padEnd(9)}  ${r.name}${r.judged ? ` ${r.judged}` : ''}: ${r.detail}`);
    const declared = [r.declared && `declared as ${r.declared}`, r.why].filter(Boolean).join('; ');
    if (declared) lines.push(`             ${declared}`);
    if (r.files.length) lines.push(`             in ${r.files.slice(0, 5).join(', ')}${r.files.length > 5 ? ` and ${r.files.length - 5} more` : ''}`);
    if (r.paidEnd) lines.push(`             paid support until ${r.paidEnd}`);
    if (r.note) lines.push(`             ${r.note}`);
    if (r.source) lines.push(`             "supported" here: ${r.means}`, `             ${r.source}, read ${r.retrieved}`);
  }
  lines.push(...problems.map((p) => `  UNKNOWN    ${p}`), '');
  const verdict = { 0: heuristic ? 'nothing out of support, but a value was found by pattern in a script: have a person confirm it' : 'every declared version is supported', 1: 'at least one version is out of support', 2: 'could not measure everything; see UNKNOWN above' };
  lines.push(`Result: ${verdict[exitCode]}.`);
  process.stdout.write(`${lines.join('\n')}\n`);
}

function printList(data) {
  for (const [id, p] of Object.entries(data.products)) process.stdout.write(`${id.padEnd(20)} ${p.name.padEnd(24)} read ${p.retrieved}, valid until ${p.expires}  ${p.source}\n`);
}

/* ----------------------------------------------------------------- main */

const names = (v) => v?.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);

function options(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    root: { type: 'string', default: '.' }, snapshot: { type: 'string', default: DEFAULT_SNAPSHOT }, on: { type: 'string' }, soon: { type: 'string' },
    only: { type: 'string' }, exclude: { type: 'string' }, query: { type: 'boolean' }, list: { type: 'boolean' }, json: { type: 'boolean' },
  } });
  const today = values.on ?? new Date().toISOString().slice(0, 10);
  if (!isDay(today)) throw new Error('--on must be a day, YYYY-MM-DD');
  if (values.soon !== undefined && !/^\d{1,4}$/.test(values.soon)) throw new Error('--soon must be a whole number of days');
  if (positionals.length !== (values.query ? 2 : 0)) throw new Error(values.query ? '--query needs a product and a version' : 'unexpected argument; the project goes in --root');
  return { ...values, positionals, today, only: names(values.only), exclude: names(values.exclude) };
}

function main(argv) {
  const o = options(argv);
  const table = loadLifecycle(o.snapshot);
  if (!table.ok) throw new Error(table.reason);
  const { data } = table;
  if (o.list) { printList(data); return 0; }
  const soonDays = o.soon === undefined ? data.soonDays : Number(o.soon);
  const opts = { today: o.today, soonDays, only: o.only, exclude: o.exclude };
  const answer = o.query ? checkQuery(...o.positionals, data, opts) : checkProject(path.resolve(o.root), data, opts);
  const exitCode = exitCodeOf(answer);
  const report = { tool: 'eol-check', on: o.today, soonDays, heuristic: answer.results.some((r) => r.heuristic === true), exitCode, ...answer };
  if (o.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else printText(report);
  return exitCode;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (e) {
  process.stderr.write(`could not measure: ${clean(e.message, 300)}\n`);
  process.exitCode = 2;
}
