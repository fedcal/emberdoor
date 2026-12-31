#!/usr/bin/env node
/**
 * review-due — find work that was parked with a promise and never came back.
 *
 *   node review-due.mjs [--root <dir>] [--on <YYYY-MM-DD>] [--json] [--fail-undated]
 *                       [--pending-days <n>] [--check-locks]
 *
 * In the fleet this was designed from, 41 of 46 parked threads carried no review date at all,
 * and of the five that did, one was ever closed. A parked item with no driver is an archive
 * pretending to be a queue. This script is the driver: it reads what was promised and says what
 * is late.
 *
 * WHAT IT SCANS, under --root (default: the current directory):
 *   .emberdoor/blackboard/**\/*.json   artifacts whose top-level `status` is `blocked`, `partial`,
 *                                    `awaiting-reply` or `in-progress` (the last two are handoff.v2
 *                                    statuses). Promised date: `reviewBy` (handoff.v2), `reviewOn`,
 *                                    `review_on`, `reviewDate`, `dueOn`, `due` or `expires`, at the
 *                                    top level or inside `meta`. Without a date:
 *                                      - `awaiting-reply` is UNDATED (the sender handed the baton on
 *                                        and promised nothing: 74 of 128 real handoffs were in this
 *                                        state and 7 of 128 carried a date, so this is the common case);
 *                                      - `blocked` and `partial` are UNDATED;
 *                                      - `in-progress` is skipped: running work is not a parked item
 *                                        until it names a date and the date passes.
 *                                    handoff.v1 artifacts (no `to`, no `reviewBy`) read as before.
 *   docs/adr/**\/*.md                a `reviewOn:` / `expires:` line in the first 60 lines.
 *   .emberdoor/memory/facts/*.md       the same. Facts superseded by another fact, and ADRs whose
 *                                    status is superseded, rejected, deprecated or closed, are
 *                                    not parked and are skipped.
 *   .emberdoor/audit/actions.jsonl     rows whose `outcome` is `pending` and that no later row
 *                                    `supersedes`. A row carries no promise, so it is overdue
 *                                    once it is older than --pending-days (default 1). THAT
 *                                    DEFAULT IS AN ASSUMPTION, not a measurement; a row may
 *                                    carry its own `reviewOn`, which then wins.
 *
 *   .emberdoor/registers/              rows of `objectives`, `assumptions`, `processes`, `strategy-cases`,
 *                                    `scenarios`, `market-entries` and `portfolio`
 *                                    that still wait for their day (lib/swept.mjs says which field).
 *   .emberdoor/deliberations/*.json    a decision whose `decision.reviewOn` has no `actualOutcome` yet.
 *
 * --check-locks answers another question, over docs/adr only: did somebody replace a decision before its
 * `lockedUntil:` day, with no `releaseReason:` and no `triggerFired:`? 0 no, 1 yes, 2 no decisions to read.
 *
 * For each item it prints what, who parked it, the date promised and the days overdue. An item
 * is overdue when its date is strictly before --on: a review due today is not yet late.
 * Parked blackboard artifacts with no usable date are listed separately as UNDATED. They are not
 * overdue (no date can be missed) and so do not change the exit code unless --fail-undated is
 * given, because failing every project that has an old blocked artifact would get the script
 * switched off.
 *
 * EXIT CODES:
 *   0  nothing is overdue
 *   1  something is overdue (or, with --fail-undated, undated)
 *   2  could not measure: --root missing or not a directory, none of the scanned locations
 *      exists, a file that exists cannot be read, or the arguments are unusable. When 2 and 1
 *      both apply it is 1, and what could not be measured is still printed.
 *   --on makes the clock injectable, which is how the test pins the boundary without waiting.
 *
 * Absence of a source is not evidence of compliance: a project with no `.emberdoor/`, no
 * `docs/adr/` and no ledger yields 2, not 0.
 *
 * Node >= 22, standard library only.
 */

import fs from 'node:fs';
import path from 'node:path';
import { stateBase } from '../hooks/state-folders.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { printJson, visibleLine } from '../lib/printable.mjs';
import { lockProblems } from '../lib/locks.mjs';
import { sweptFiles, sweptItems } from '../lib/swept.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const BLACKBOARD_DATE_KEYS = ['reviewBy', 'reviewOn', 'review_on', 'reviewDate', 'dueOn', 'due', 'expires'];
const TEXT_DATE_KEYS = ['reviewOn', 'review_on', 'expires'];
const PARKED = new Set(['blocked', 'partial', 'awaiting-reply', 'in-progress']);
const CLOSED_ADR = new Set(['superseded', 'rejected', 'deprecated', 'closed', 'withdrawn']);
const HEAD_LINES = 60;
const MAX_DEPTH = 12;
const MAX_WHAT = 160;
const DEFAULT_PENDING_DAYS = 1;

const USAGE = 'usage: node review-due.mjs [--root <dir>] [--on <YYYY-MM-DD>] [--json] [--fail-undated] [--pending-days <n>] [--check-locks]\n'
  + 'exit 0 nothing overdue | 1 something overdue | 2 could not measure\n';

/* ---------------------------------------------------------------- dates */

/** Milliseconds at UTC midnight for a real calendar date, or null (2026-02-30 is not a date). */
function dayNumber(s) {
  if (typeof s !== 'string' || !DATE.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  if (Number.isNaN(t)) return null;
  return new Date(t).toISOString().slice(0, 10) === s ? Math.round(t / DAY_MS) : null;
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

/* ----------------------------------------------------------------- argv */

function parseArgs(argv) {
  const o = { root: process.cwd(), on: null, json: false, failUndated: false, checkLocks: false, pendingDays: DEFAULT_PENDING_DAYS, help: false, errors: [] };
  const value = (i, flag) => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) { o.errors.push(`${flag} needs a value`); return null; }
    return v;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') o.json = true;
    else if (a === '--check-locks') o.checkLocks = true;
    else if (a === '--fail-undated') o.failUndated = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--root') { const v = value(i, a); if (v !== null) { o.root = v; i += 1; } }
    else if (a === '--on') { const v = value(i, a); if (v !== null) { o.on = v; i += 1; } }
    else if (a === '--pending-days') {
      const v = value(i, a);
      if (v !== null) {
        i += 1;
        if (!/^\d+$/.test(v)) o.errors.push('--pending-days must be a whole number of days');
        else o.pendingDays = Number(v);
      }
    } else o.errors.push(`unknown argument ${a}`);
  }
  if (o.on !== null && dayNumber(o.on) === null) o.errors.push(`--on must be a real date as YYYY-MM-DD, got "${o.on}"`);
  return o;
}

/* ------------------------------------------------------------- file walk */

function walk(dir, ext, depth, out, problems) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (err) {
    problems.push({ path: dir, reason: `cannot read directory (${err.code || 'error'})` });
    return;
  }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && depth < MAX_DEPTH) walk(full, ext, depth + 1, out, problems);
    else if (e.isFile() && e.name.endsWith(ext)) out.push(full);
  }
}

function readText(file, problems) {
  try { return fs.readFileSync(file, 'utf8'); } catch (err) {
    problems.push({ path: file, reason: `cannot read file (${err.code || 'error'})` });
    return null;
  }
}

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const clip = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, MAX_WHAT);
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const rel = (root, f) => path.relative(root, f).split(path.sep).join('/');

/* --------------------------------------------------------------- readers */

function scanBlackboard(root, items, problems) {
  const dir = path.join(stateBase(root), 'blackboard');
  const files = [];
  walk(dir, '.json', 0, files, problems);
  for (const file of files) {
    const text = readText(file, problems);
    if (text === null) continue;
    let doc;
    try { doc = JSON.parse(text); } catch { continue; } // not an artifact: nothing was promised in it
    if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !PARKED.has(String(doc.status))) continue;
    const meta = doc.meta && typeof doc.meta === 'object' ? doc.meta : {};
    let promised = null;
    let bad = null;
    for (const key of BLACKBOARD_DATE_KEYS) {
      const v = str(doc[key]) || str(meta[key]);
      if (!v) continue;
      if (dayNumber(v) !== null) { promised = v; break; }
      bad = bad || `${key} "${v}" is not a YYYY-MM-DD date`;
    }
    if (doc.status === 'in-progress' && !promised && !bad) continue; // running work with no promise: not parked
    const to = Array.isArray(doc.to) ? doc.to.filter((x) => typeof x === 'string' && x) : [];
    items.push({
      source: 'blackboard',
      file: rel(root, file),
      what: clip(str(doc.title) || str(doc.requestedAction) || str(doc.summary) || str(doc.blocker) || str(doc.reason) || str(doc.description) || `${doc.status} artifact`),
      by: str(doc.agent) || str(doc.producedBy) || path.basename(file, '.json'),
      ...(to.length ? { awaitedFrom: to } : {}),
      status: String(doc.status),
      promised,
      problem: promised ? null : (bad || `${doc.status} with no review date`),
    });
  }
}

/** `key: value` lines in the head of a markdown file, frontmatter or not. */
function headFields(text) {
  const fields = {};
  const lines = text.split(/\r?\n/).slice(0, HEAD_LINES);
  for (const line of lines) {
    const m = /^\s*(?:[-*]\s+)?\**([A-Za-z_][\w-]*)\**\s*:\**\s*(.+?)\s*$/.exec(line);
    if (m && !(m[1] in fields)) fields[m[1]] = m[2].replace(/^(["'`])(.*)\1$/, '$2').replace(/\*+$/, '').trim();
  }
  const heading = lines.find((l) => /^#\s+/.test(l));
  return { fields, heading: heading ? heading.replace(/^#\s+/, '') : null };
}

function scanMarkdown(root, dir, source, recursive, items, problems) {
  const files = [];
  if (recursive) walk(dir, '.md', 0, files, problems);
  else {
    const all = [];
    walk(dir, '.md', MAX_DEPTH, all, problems); // depth cap above: top level only
    files.push(...all);
  }
  const docs = [];
  for (const file of files) {
    const text = readText(file, problems);
    if (text !== null) docs.push({ file, ...headFields(text) });
  }
  const superseded = new Set();
  if (source === 'fact') for (const d of docs) if (d.fields.supersedes && d.fields.supersedes !== 'null') superseded.add(d.fields.supersedes);
  for (const d of docs) {
    const f = d.fields;
    if (source === 'adr' && CLOSED_ADR.has(String(f.status || '').toLowerCase().replace(/[^a-z]/g, ''))) continue;
    if (source === 'fact' && superseded.has(f.id)) continue;
    const key = TEXT_DATE_KEYS.find((k) => f[k] && f[k] !== 'null' && f[k] !== '~');
    if (!key) continue; // no promise written down: a decision with no review date is not parked
    items.push({
      source,
      file: rel(root, d.file),
      what: clip(f.title || d.heading || path.basename(d.file, '.md')),
      by: f.owner || f.deciders || f.reviewer || f.author || null,
      status: f.status || null,
      promised: dayNumber(f[key]) !== null ? f[key] : null,
      problem: dayNumber(f[key]) !== null ? null : `${key} "${f[key]}" is not a YYYY-MM-DD date`,
    });
  }
}

function scanLedger(root, items, problems, ctx) {
  const file = path.join(stateBase(root), 'audit', 'actions.jsonl');
  const text = readText(file, problems);
  if (text === null) return;
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (r && typeof r === 'object' && !Array.isArray(r)) rows.push(r); else ctx.skippedLines += 1;
    } catch { ctx.skippedLines += 1; }
  }
  const closed = new Set();
  for (const r of rows) if (r.supersedes && typeof r.supersedes === 'object') closed.add(`${r.supersedes.ts}|${r.supersedes.agent}`);
  for (const r of rows) {
    if (r.outcome !== 'pending' || closed.has(`${r.ts}|${r.agent}`)) continue;
    const since = typeof r.ts === 'string' ? r.ts.slice(0, 10) : null;
    const own = str(r.reviewOn);
    items.push({
      source: 'ledger',
      file: rel(root, file),
      what: clip(`${r.class || 'action'}: ${r.action || r.tool || '(no action recorded)'}`),
      by: str(r.agent) || 'unknown',
      status: 'pending',
      promised: own && dayNumber(own) !== null ? own : null,
      since: since && dayNumber(since) !== null ? since : null,
      problem: null,
    });
  }
}

/* ------------------------------------------------------------------ run */

export function reviewDue(root, on, { pendingDays = DEFAULT_PENDING_DAYS } = {}) {
  const problems = [];
  const items = [];
  const ctx = { skippedLines: 0 };
  const state = stateBase(root);
  const bb = path.join(state, 'blackboard');
  const adr = path.join(root, 'docs', 'adr');
  const facts = path.join(state, 'memory', 'facts');
  const ledger = path.join(state, 'audit', 'actions.jsonl');
  const present = { blackboard: isDir(bb), adr: isDir(adr), facts: isDir(facts), ledger: isFile(ledger) };

  if (present.blackboard) scanBlackboard(root, items, problems);
  if (present.adr) scanMarkdown(root, adr, 'adr', true, items, problems);
  if (present.facts) scanMarkdown(root, facts, 'fact', false, items, problems);
  if (present.ledger) scanLedger(root, items, problems, ctx);
  const sweptPlaces = sweptFiles(state).length > 0 || isDir(path.join(state, 'deliberations'));
  for (const it of sweptItems(state, problems)) {
    const real = dayNumber(it.promised) !== null;
    items.push({ ...it, file: rel(root, it.file), what: clip(it.what), promised: real ? it.promised : null, problem: real ? null : `"${clip(it.promised)}" is not a YYYY-MM-DD date` });
  }
  if (!Object.values(present).some(Boolean) && !sweptPlaces) {
    problems.push({ path: root, reason: `none of ${[bb, adr, facts].map((p) => rel(root, p)).join(', ')} or ${rel(root, ledger)} exists: nothing to measure` });
  }

  const onDay = dayNumber(on);
  const overdue = [];
  const undated = [];
  for (const it of items) {
    if (it.source === 'ledger' && !it.promised) {
      const since = it.since ? dayNumber(it.since) : null;
      if (since === null) { undated.push({ ...it, problem: 'pending row with no usable ts' }); continue; }
      const age = onDay - since;
      if (age > pendingDays) overdue.push({ ...it, promised: it.since, daysOverdue: age - pendingDays, basis: `pending for ${age}d, limit ${pendingDays}d (assumed)` });
      continue;
    }
    const due = it.promised ? dayNumber(it.promised) : null;
    if (due === null) { if (it.source === 'blackboard' || it.problem) undated.push(it); continue; }
    if (due < onDay) overdue.push({ ...it, daysOverdue: onDay - due });
  }
  overdue.sort((a, b) => b.daysOverdue - a.daysOverdue || a.file.localeCompare(b.file));
  return { root, on, present, overdue, undated, unmeasured: problems, skippedLedgerLines: ctx.skippedLines, scanned: items.length };
}

/** Were locked decisions replaced early without a reason on record? */
function checkLocks(root, on, json) {
  const dir = path.join(root, 'docs', 'adr');
  const problems = [];
  const files = [];
  if (isDir(dir)) walk(dir, '.md', 0, files, problems);
  const docs = files.map((file) => ({ file, text: readText(file, problems) })).filter((d) => d.text !== null)
    .map((d) => ({ file: rel(root, d.file), ...headFields(d.text) }));
  const r = lockProblems(docs, on, dayNumber);
  if (!docs.length) problems.push({ path: rel(root, dir), reason: 'no decision to read' });
  const unmeasured = [...problems, ...r.unmeasured];
  const exit = r.found.length ? 1 : unmeasured.length ? 2 : 0;
  if (json) process.stdout.write(`${printJson({ ...r, unmeasured, exit })}\n`);
  else {
    const lines = [...r.found.map((f) => `REOPENED EARLY  ${f.file} replaces ${f.supersedes}, locked until ${f.lockedUntil}: ${f.problem}`),
      ...unmeasured.map((u) => `could-not-measure: ${u.path}: ${u.reason}`)].map((l) => visibleLine(l));
    process.stdout.write(`${[...lines, `review-due: ${r.decisions} decision(s) read, ${r.locked} locked, ${r.found.length} reopened early -> exit ${exit}`].join('\n')}\n`);
  }
  return exit;
}

function render(r, failUndated) {
  const out = [`review-due: root=${visibleLine(r.root)} on=${visibleLine(r.on)}`];
  if (r.overdue.length) out.push(`OVERDUE (${r.overdue.length})`);
  for (const i of r.overdue) {
    out.push(`  [${i.source}] ${visibleLine(i.file)}`);
    out.push(`    what: ${visibleLine(i.what)}`);
    out.push(`    by: ${visibleLine(i.by || '(unassigned)')}${i.awaitedFrom ? `   awaiting: ${visibleLine(i.awaitedFrom.join(', '))}` : ''}   promised: ${visibleLine(i.promised)}   overdue: ${i.daysOverdue} day${i.daysOverdue === 1 ? '' : 's'}${i.basis ? `   (${visibleLine(i.basis)})` : ''}`);
  }
  if (r.undated.length) out.push(`UNDATED (${r.undated.length}) - parked with no usable review date${failUndated ? '' : '; reported, not counted as overdue'}`);
  for (const i of r.undated) out.push(visibleLine(`  [${i.source}] ${i.file}  by: ${i.by || '(unassigned)'}  ${i.problem}  - ${i.what}`));
  for (const u of r.unmeasured) out.push(visibleLine(`could-not-measure: ${u.path}: ${u.reason}`));
  if (r.skippedLedgerLines) out.push(`note: ${r.skippedLedgerLines} ledger line(s) were not valid JSON objects and were skipped`);
  return out.join('\n');
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { process.stdout.write(USAGE); return 0; }
  if (o.errors.length) { process.stderr.write(`review-due: ${visibleLine(o.errors.join('; '))}\n${USAGE}`); return 2; }
  const root = path.resolve(o.root);
  if (!isDir(root)) { process.stderr.write(`review-due: --root ${visibleLine(root)} is not a directory; nothing was measured\n`); return 2; }
  if (o.checkLocks) return checkLocks(root, o.on || todayUtc(), o.json);
  const r = reviewDue(root, o.on || todayUtc(), { pendingDays: o.pendingDays });
  const late = r.overdue.length > 0 || (o.failUndated && r.undated.length > 0);
  const exit = late ? 1 : (r.unmeasured.length ? 2 : 0);
  if (o.json) process.stdout.write(`${printJson({ ...r, counts: { overdue: r.overdue.length, undated: r.undated.length, unmeasured: r.unmeasured.length }, exit })}\n`);
  else {
    process.stdout.write(`${render(r, o.failUndated)}\n`);
    process.stdout.write(`review-due: ${r.overdue.length} overdue, ${r.undated.length} undated, ${r.unmeasured.length} unmeasured -> ${exit === 0 ? 'nothing is overdue' : exit === 1 ? 'something is overdue' : 'COULD NOT MEASURE - this is not a pass'}\n`);
  }
  return exit;
}

if (startedDirectly(import.meta.url)) {
  try {
    process.exitCode = main();
  } catch (err) {
    process.stderr.write(`review-due: unexpected failure, nothing was measured: ${visibleLine(err && err.message)}\n`);
    process.exitCode = 2;
  }
}
