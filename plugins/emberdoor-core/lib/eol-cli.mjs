/**
 * `emberdoor eol`: is a version still supported, and until when? (ROADMAP M44)
 *
 *   emberdoor eol check [--root <dir>]          every declaration found under the project (default: the project root)
 *   emberdoor eol query <product> <version>     one version or range, reading no project
 *   emberdoor eol list                          the products it knows, their source and the day it was read
 *
 *   --only <a,b>          only these products; one that nothing declares is then "could not measure"
 *   --exclude <dir,dir>   leave these directories out, as paths relative to the project
 *   --on <YYYY-MM-DD>     the day to judge for (default: today, UTC)
 *   --soon <days>         when "ends soon" starts (default: soonDays in the table, 180)
 *   --snapshot <file>     another table (default: data/stack-lifecycle.json)
 *   --json                one JSON object
 *
 * The dates come from data/stack-lifecycle.json, never from the network and never from this code.
 *
 * EXIT CODES
 *   0  every version it read is supported. "Ends soon" is still supported: it is printed, and counted in
 *      the last line. What the check saw and does not judge is listed as NOT JUDGED and changes no code.
 *   1  at least one version is out of support, or below a minimum a store enforces.
 *   2  something could not be measured: no declaration, one that cannot be read or resolved, a version the
 *      table does not cover, a table that is missing, invalid or past its expiry. 1 wins over 2, as in the
 *      other Emberdoor checks: an incomplete answer is not reported as a complete one. Findings are printed
 *      either way; --only narrows the question.
 *
 * LIMITS
 *   A declaration is what a file says, not what is installed or deployed. A range is judged by the lowest
 *   version it admits; a Dart or Flutter constraint is called ended only when everything it admits has.
 *   A value found by pattern in a Gradle script or a Podfile makes a clean result a review (`heuristic`),
 *   not a pass. Lock files, installed packages, build output and hidden directories are not read. A parent
 *   POM, an MSBuild property, a CI variable or an image named by a variable is not resolved.
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { DEFAULT_SNAPSHOT, isDay, judge, loadLifecycle, needsMinor } from './eol/lifecycle.mjs';
import { admits, lowestOf, parsePin } from './eol/ranges.mjs';
import { clean, findFiles, readText } from './eol/files.mjs';
import { MICRONAUT_UNDATED, expectations, mentions, notedFile, readerFor } from './eol/readers.mjs';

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
    const { version, spans, problem } = lowestOf(d.range, d.grammar);
    if (problem) return { problem };
    const exact = /^[=v\d.]+$/.test(d.range.trim()) && version.length === 3;
    return exact ? { version, spans } : { version, spans, why: `${version.join('.')} is the lowest version it admits` };
  }
  const version = parsePin(d.pin);
  if (!version) return { problem: 'this names no version it can read' };
  if (product && typeof version !== 'string' && version.length === 1 && needsMinor(product)) return { problem: 'it names only a major version, which moves from one release line to the next' };
  return { version, ...(d.label?.includes(',') ? { why: d.label } : {}) };
}

/** A line inside the constraint that has not ended, so the constraint alone does not say the project is out of support. */
function stillAdmitted(d, spans, data, opts) {
  if (!d.constraint || !spans) return null;
  const lines = data.products[d.product].lines ?? [];
  return lines.filter((l) => l.state === 'supported' && /^\d/.test(l.line)).map((l) => l.line.split('.').map(Number))
    .find((l) => admits(spans, l) && judge(data, d.product, l, opts).status !== 'ended') ?? null;
}

function verdictOf(d, data, opts) {
  const product = own(data.products, d.product) ? data.products[d.product] : null;
  const { version, spans, why, problem } = versionOf(d, product);
  const base = { product: d.product, name: product?.name ?? d.product, declared: clean(d.declared ?? ''), ...(d.heuristic ? { heuristic: true } : {}) };
  if (problem) return { ...base, judged: null, status: UNKNOWN, line: null, end: null, detail: clean(problem, 300) };
  const judged = typeof version === 'string' ? version : version.join('.');
  const verdict = judge(data, d.product, version, opts);
  const alive = verdict.status === 'ended' ? stillAdmitted(d, spans, data, opts) : null;
  const open = alive ? { status: UNKNOWN, detail: `${judged} is no longer supported, but the constraint also admits ${alive.join('.')}, which is; the file does not say which one is in use` } : {};
  return { ...base, judged, ...(why ? { why } : {}), ...verdict, ...open };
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

/** What every file declares, and what was seen in it and is not judged. */
function declarationsIn(files) {
  const all = files.flatMap(({ rel, full }) => {
    const name = path.basename(full);
    const reader = readerFor(name);
    const file = clean(rel, 200);
    if (!reader) return [{ note: notedFile(name, rel), file }];
    const { text, problem } = readText(full);
    const found = problem ? [{ product: reader.product, problem: `the file ${problem}` }] : [...reader.read(text), ...mentions(name, text)];
    return found.map((d) => ({ ...d, file }));
  });
  return { found: all.filter((d) => !d.note), notes: all.filter((d) => d.note) };
}

const groupedNotes = (notes) => [...new Set(notes.map((n) => clean(n.note)))]
  .map((what) => ({ what, files: [...new Set(notes.filter((n) => clean(n.note) === what).map((n) => n.file))] }));

/** A project that has a package.json and declares no Node version anywhere has a gap, not a clean result. */
function undeclared(files, declared) {
  return expectations.flatMap(([re, product, instead]) => {
    const file = files.find((f) => re.test(path.basename(f.full)));
    if (!file || [product, ...instead].some((id) => declared.has(id))) return [];
    return [{ product, file: clean(file.rel, 200), problem: `${clean(file.rel)} is there, and the project declares no version for it` }];
  });
}

function checkProject(root, data, { only, exclude, ...opts }) {
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) return { results: [], notJudged: [], problems: ['the project directory does not exist'] };
  const { files, links, problems } = findFiles(root, (name, rel) => readerFor(name) !== null || notedFile(name, rel) !== null, { exclude });
  const { found, notes } = declarationsIn(files);
  const linked = links.map((l) => ({ note: 'directories behind a symbolic link, which is not followed', file: clean(l, 200) }));
  const all = [...found, ...undeclared(files, new Set(found.map((d) => d.product)))];
  const wanted = only ? all.filter((d) => only.includes(d.product)) : all;
  const silent = (only ?? []).filter((id) => !wanted.some((d) => d.product === id)).map((product) => ({ product, problem: own(data.products, product) ? 'nothing in the project declares it' : 'the table does not know this product' }));
  const results = grouped([...wanted, ...silent].map((d) => ({ file: d.file, ...verdictOf(d, data, opts) })));
  const none = results.length === 0 ? ['there is no file that declares a version it can read'] : [];
  // A question about Java is also asked of a Micronaut project, which must hear what was not judged.
  const kept = !only ? [...notes, ...linked] : only.includes('java') ? notes.filter((n) => n.note === MICRONAUT_UNDATED) : [];
  return { results, notJudged: groupedNotes(kept), problems: [...problems.map((p) => clean(p, 300)), ...none] };
}

function checkQuery(product, text, data, opts) {
  const isRange = !/^\s*[vV]?\d[\w.+-]*\s*$/.test(text) && !/^[A-Z][a-z]/.test(text);
  const d = isRange ? { product, declared: text, range: text, grammar: product === 'python' ? 'pep440' : 'npm' } : { product, declared: text, pin: text };
  return { results: [{ ...verdictOf(d, data, opts), files: [] }], notJudged: [], problems: [] };
}

function exitCodeOf({ results, problems }) {
  if (results.some((r) => FINDING.has(r.status))) return 1;
  return problems.length || results.some((r) => r.status === UNKNOWN) ? 2 : 0;
}

/* --------------------------------------------------------------- output */

const ORDER = ['ended', 'below-minimum', UNKNOWN, 'ends-soon', 'supported'];

const inFiles = (files) => `${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${files.length - 5} more` : ''}`;

function lastLine({ results, notJudged, problems, exitCode, heuristic, soonDays }) {
  const micronaut = notJudged.some((n) => n.what === MICRONAUT_UNDATED);
  const partial = problems.length || results.some((r) => r.status === UNKNOWN);
  const verdict = {
    0: `${heuristic ? 'nothing this check read is out of support, but a value was found by pattern in a script: have a person confirm it' : `every version this check ${micronaut ? 'judged' : 'read'} is supported`}${micronaut ? '; Micronaut was not judged' : ''}`,
    1: `at least one version is out of support${partial ? ', and not everything could be measured' : ''}`, 2: 'could not measure everything; see UNKNOWN above',
  }[exitCode];
  const soon = results.filter((r) => r.status === 'ends-soon');
  if (!soon.length) return `Result: ${verdict}.`;
  return `Result: ${verdict}; ${soon.length} ${soon.length === 1 ? 'ends' : 'end'} within ${soonDays} days, the first on ${soon.map((r) => r.end).sort()[0]}.`;
}

function asText(report) {
  const lines = [`Support of declared versions on ${report.on} ("ends soon" means within ${report.soonDays} days)`, ''];
  for (const r of [...report.results].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))) {
    lines.push(`  ${LABEL[r.status].padEnd(10)}  ${r.name}${r.judged ? ` ${r.judged}` : ''}: ${r.detail}`);
    const declared = [r.declared && `declared as ${r.declared}`, r.why].filter(Boolean).join('; ');
    if (declared) lines.push(`              ${declared}`);
    if (r.files.length) lines.push(`              in ${inFiles(r.files)}`);
    if (r.paidEnd) lines.push(`              paid support until ${r.paidEnd}`);
    if (r.note) lines.push(`              ${r.note}`);
    if (r.source) lines.push(`              "supported" here: ${r.means}`, `              ${r.source}, read ${r.retrieved}`);
  }
  lines.push(...report.problems.map((p) => `  UNKNOWN     ${p}`), ...report.notJudged.map((n) => `  NOT JUDGED  ${n.what}: ${inFiles(n.files)}`), '', lastLine(report));
  return lines.join('\n');
}

function asList(data, json) {
  const rows = Object.entries(data.products).map(([id, p]) => ({ product: id, name: p.name, source: p.source, retrieved: p.retrieved, expires: p.expires }));
  return json ? JSON.stringify({ products: rows }, null, 2) : rows.map((r) => `${r.product.padEnd(20)} ${r.name.padEnd(24)} read ${r.retrieved}, valid until ${r.expires}  ${r.source}`).join('\n');
}

/* -------------------------------------------------------------- command */

const USAGE = 'usage: emberdoor eol check [--root <dir>] | query <product> <version> | list   [--only a,b] [--exclude dir,dir] [--on YYYY-MM-DD] [--soon days] [--json]';
const ARGUMENTS = { check: 0, query: 2, list: 0 };
const names = (v) => v?.split(',').map((x) => x.trim().replace(/\/+$/, '')).filter(Boolean);

function options(argv) {
  const [sub, ...rest] = argv;
  if (!own(ARGUMENTS, sub ?? '')) throw new Error(USAGE);
  const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: {
    root: { type: 'string' }, snapshot: { type: 'string', default: DEFAULT_SNAPSHOT }, on: { type: 'string' }, soon: { type: 'string' },
    only: { type: 'string' }, exclude: { type: 'string' }, json: { type: 'boolean' },
  } });
  const today = values.on ?? (process.env.EMBERDOOR_TODAY || new Date().toISOString().slice(0, 10));
  if (!isDay(today)) throw new Error('--on must be a day, YYYY-MM-DD');
  if (values.soon !== undefined && !/^\d{1,4}$/.test(values.soon)) throw new Error('--soon must be a whole number of days');
  if (positionals.length !== ARGUMENTS[sub]) throw new Error(USAGE);
  return { ...values, sub, positionals, today, only: names(values.only), exclude: names(values.exclude) };
}

function answer(argv, root) {
  const o = options(argv);
  const table = loadLifecycle(o.snapshot);
  if (!table.ok) throw new Error(table.reason);
  const { data } = table;
  if (o.sub === 'list') return { exitCode: 0, text: asList(data, o.json) };
  const soonDays = o.soon === undefined ? data.soonDays : Number(o.soon);
  const opts = { today: o.today, soonDays, only: o.only, exclude: o.exclude };
  const found = o.sub === 'query' ? checkQuery(...o.positionals, data, opts) : checkProject(path.resolve(o.root ?? root), data, opts);
  const exitCode = exitCodeOf(found);
  const report = { tool: 'emberdoor eol', on: o.today, soonDays, heuristic: found.results.some((r) => r.heuristic === true), exitCode, ...found };
  return { exitCode, text: o.json ? JSON.stringify(report, null, 2) : asText(report) };
}

/** Run the subcommand; returns the exit code. `out` and `errOut` take one string each. */
export function eolCommand(argv, { root, out = console.log, errOut = console.error } = {}) {
  try {
    const { exitCode, text } = answer(argv, root);
    out(text);
    return exitCode;
  } catch (e) {
    errOut(`could not measure: ${clean(e.message, 300)}`);
    return 2;
  }
}
