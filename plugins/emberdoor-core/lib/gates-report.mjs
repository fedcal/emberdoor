/**
 * `emberdoor gates report` (ROADMAP M87): how often each gate blocked, escalated or was overridden,
 * counted from the local metrics log. Node standard library only. Nothing is sent anywhere.
 *
 * A tester pastes this output into a public issue, so the log is read as untrusted input and the
 * output is BUILT from an allow-list, never filtered from the log:
 *
 *   - exactly two fields of an event are ever read: `kind` and `gate`. `ts`, `file`, `tool`,
 *     `reason`, `skill`, `query`, `agent` and anything else an event carries have no path out;
 *   - `kind` must be one of the three gate kinds (EVENT_COLUMNS), or (M100) `gate_warned` or (M97)
 *     `gate_recorded`, counted per gate id, or `gate_decision`, counted per decision (denied, approved, timeout), or
 *     `gate_could_not_measure`, one integer of which no other field is read. Every other event is
 *     skipped and not reported, not even as a count;
 *   - `gate` must match RULE_ID and be a member of BUILT_IN_GATES, the ids the shipped hooks can
 *     record. Any other value, well-formed or not, is counted under OTHER_BUCKET and never echoed;
 *   - a line that is not a JSON object is counted as malformed and never printed.
 *
 * So the output holds fixed labels, built-in gate ids and integers. It holds no date or time, no
 * path, no project, host or user name, in the report, in a could-not-measure line and in the
 * usage line alike. `assertPlain` checks the finished text against that grammar before it is
 * printed, as a second lock on the same door.
 *
 * Exit codes follow the check convention: 0 measured (an existing empty log is a real zero),
 * 1 a usage error, 2 could-not-measure (no log, or a log that cannot be read whole). "I could not
 * look" is never reported as "no gate fired".
 */

import fs from 'node:fs';
import path from 'node:path';
import { paths } from './emberdoor.mjs';
import { PRODUCT_NAMES, idNamed } from './names.mjs';
import { SECRETS } from './secrets.mjs';
import { readLabelFile, renderLabelReport } from './gate-labels.mjs';
import { corpusCommand } from './gate-corpus.mjs';

/** The closed set of event kinds that are reported, and the column each one fills. */
export const EVENT_COLUMNS = Object.freeze({
  gate_blocked: 'blocked',
  gate_escalated: 'escalated',
  gate_override_used: 'overrideUsed',
});
const COLUMNS = Object.freeze(Object.values(EVENT_COLUMNS));
/** M100: a gate that warned and let the call through, and the auto-mode classifier's decision. */
export const WARNED_KIND = 'gate_warned';
export const DECISION_KIND = 'gate_decision';
/** M97: what a security level only records (ADR-0005, DEC-2). */
export const RECORDED_KIND = 'gate_recorded';
/** M95: a gate that crashed or could not read what it needed (lib/stop-gate.mjs): counted, nothing of it read. */
export const COULD_NOT_MEASURE_KIND = 'gate_could_not_measure';
export const REPORTED_KINDS = Object.freeze([...Object.keys(EVENT_COLUMNS), WARNED_KIND, RECORDED_KIND, DECISION_KIND]);
const DECISIONS = Object.freeze(['denied', 'approved', 'timeout']);

/** A gate id: a lowercase slug, with at most one `prefix:` segment (`secret:<id>`). No flags. */
export const RULE_ID = /^[a-z0-9][a-z0-9-]{0,63}(?::[a-z0-9][a-z0-9-]{0,63})?$/;

/** The row that counts every gate event whose id is not a built-in one. */
export const OTHER_BUCKET = 'other';

// The rule ids of hooks/guard-bash.mjs (its RULES table) and the id of its length cap.
const SHELL_GATES = ['chmod-777', 'command-too-long', 'curl-pipe-shell', 'db-drop', 'emberdoor-config-write',
  'git-clean-force', 'git-push-force', 'git-reset-hard-remote', 'history-rewrite', 'rm-recursive-force'];
// The questions of lib/shell-questions.mjs and the note of lib/commit-message.mjs, in hooks/guard-bash.mjs.
const SHELL_QUESTIONS = ['commit-message', 'git-commit-default-branch', 'git-discard-work', 'project-folder-removal'];
// The checks with a level of their own (M97), in hooks/guard-bash.mjs and hooks/guard-read.mjs.
const LEVELLED = ['commit-scan', 'git-hook-bypass', 'secret-path-read', 'worktree-files'];
// guard-write, connector-gate, stop-verify, the fail-closed path, emberdoor-growth's guard-claims,
// and the M95 preflight block shared by the three PreToolUse gates (lib/preflight.mjs).
const FIXED_GATES = ['connector', 'connector-approver', 'second-state-folder', 'emberdoor-config', 'hooks-off', 'growth-claim-substantiation',
  'person-decision', 'protected-path', 'read-before-write', 'record-state', 'runtime-unsupported', 'unreadable-input', 'verify-before-claiming'];

/**
 * The built-in gate registry: every id a shipped hook can record as `gate`. A hook script runs on
 * import, so the ids cannot be imported from it; `test/gates-report.test.mjs` reads the hooks'
 * `recordMetric` call sites and fails when this list and the hooks disagree, in either direction.
 */
export const BUILT_IN_GATES = Object.freeze(
  [...SHELL_GATES, ...SHELL_QUESTIONS, ...LEVELLED, ...FIXED_GATES, ...SECRETS.map((s) => `secret:${s.id}`)].sort(),
);
const BUILT_IN = new Set(BUILT_IN_GATES);

/** Oldest first: the one rolled generation, then the live log (see `recordMetric`). */
const LOG_FILES = Object.freeze(['events.1.jsonl', 'events.jsonl']);
/** `recordMetric` rolls the log at 5 MB; a file far beyond that is not one it wrote. */
export const MAX_LOG_BYTES = 64 * 1024 * 1024;

const REPORT_ID = 'emberdoor-gates-report';
const REPORT_VERSION = 1;
const USAGE = 'usage: emberdoor gates report [--json]';
const HEADER = Object.freeze([
  'Emberdoor gates report',
  'Counts and rule ids only. Nothing is transmitted: this reads the local metrics log and prints here.',
]);
const LEGEND = `${OTHER_BUCKET}: gate events whose id is not a built-in Emberdoor gate id. The id is never printed.`;
// Not the words could-not-measure: on this command they mean the report itself has no numbers.
const CNM_LEGEND = 'gates that could not check: times a stop gate crashed or could not read its input or the transcript. They are not in the table.';
const COLUMN_LABELS = Object.freeze({ blocked: 'blocked', escalated: 'escalated', overrideUsed: 'override-used' });

/** Fixed sentences, one per reason. No reason carries a path, a figure or an error message. */
const CNM_REASONS = Object.freeze({
  'no-log': 'no metrics log was found for this project, so nothing was counted. This is not a zero.',
  'unreadable-log': 'the metrics log exists but could not be read as a regular file, so nothing was counted.',
  'log-too-large': 'the metrics log is larger than this command reads, so nothing was counted.',
  'internal-error': 'the report could not be built, so nothing is printed.',
});

const TEXT_GRAMMAR = /^[A-Za-z0-9 :.,\n-]*$/;
const JSON_GRAMMAR = /^[A-Za-z0-9 :,"{}[\]\n-]*$/;

/* ------------------------------------------------------------ classification */

const MALFORMED = Object.freeze({ type: 'malformed' });
const NOT_A_GATE_EVENT = Object.freeze({ type: 'other' });
const COULD_NOT_MEASURE = Object.freeze({ type: 'could-not-measure' });

function parseJson(line) {
  try { return JSON.parse(line); } catch { return undefined; }
}

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The column a kind fills, or null. `Object.hasOwn` keeps `constructor` and friends out. */
function columnOf(kind) {
  return typeof kind === 'string' && Object.hasOwn(EVENT_COLUMNS, kind) ? EVENT_COLUMNS[kind] : null;
}

/**
 * The built-in gate id, or null for anything else. The value is never coerced to a string. A log
 * written under an earlier product name counts under the id the gate has now.
 */
function ruleOf(gate) {
  if (typeof gate !== 'string' || !RULE_ID.test(gate)) return null;
  return PRODUCT_NAMES.map((name) => idNamed(name, gate)).find((id) => BUILT_IN.has(id)) ?? null;
}

/**
 * Reduce one log line to what the report may know about it. The result holds allow-listed
 * values only: a column name from EVENT_COLUMNS and a built-in gate id, or null.
 */
export function classifyLine(line) {
  const event = parseJson(line);
  if (!isRecord(event)) return MALFORMED;
  if (event.kind === COULD_NOT_MEASURE_KIND) return COULD_NOT_MEASURE;
  if (event.kind === WARNED_KIND) return { type: 'warned', rule: ruleOf(event.gate) };
  if (event.kind === RECORDED_KIND) return { type: 'recorded', rule: ruleOf(event.gate) };
  if (event.kind === DECISION_KIND) return DECISIONS.includes(event.decision) ? { type: 'decision', decision: event.decision } : NOT_A_GATE_EVENT;
  const column = columnOf(event.kind);
  if (!column) return NOT_A_GATE_EVENT;
  return { type: 'gate', column, rule: ruleOf(event.gate) };
}

/* ------------------------------------------------------------------ counting */

const zero = () => ({ blocked: 0, escalated: 0, overrideUsed: 0 });
const bump = (counts, column) => ({ ...counts, [column]: counts[column] + 1 });
const eventsIn = (counts) => COLUMNS.reduce((n, c) => n + counts[c], 0);

/** Counts per built-in gate id of an event that stopped nothing. */
function tally() {
  const by = new Map();
  let other = 0;
  return {
    add: (rule) => { if (rule === null) other += 1; else by.set(rule, (by.get(rule) ?? 0) + 1); },
    result: (column) => {
      const rules = [...by.keys()].sort().map((id) => ({ id, [column]: by.get(id) }));
      return { total: rules.reduce((n, r) => n + r[column], other), rules, other };
    },
  };
}

/** Totals per built-in gate id, the bucket for every other id, and the malformed-line count. */
export function summarise(classified) {
  const byRule = new Map();
  let other = zero();
  let totals = zero();
  let malformedLines = 0;
  let couldNotMeasure = 0;
  const counted = { warned: tally(), recorded: tally() };
  const classifierDecisions = { denied: 0, approved: 0, timeout: 0 };
  for (const c of classified) {
    if (c.type === 'malformed') { malformedLines += 1; continue; }
    if (c.type === 'could-not-measure') { couldNotMeasure += 1; continue; }
    if (c.type === 'decision') { classifierDecisions[c.decision] += 1; continue; }
    if (counted[c.type]) { counted[c.type].add(c.rule); continue; }
    if (c.type !== 'gate') continue;
    totals = bump(totals, c.column);
    if (c.rule === null) other = bump(other, c.column);
    else byRule.set(c.rule, bump(byRule.get(c.rule) ?? zero(), c.column));
  }
  const rules = [...byRule.keys()].sort().map((id) => ({ id, ...byRule.get(id) }));
  return { rules, other, totals, gateEvents: eventsIn(totals), malformedLines, couldNotMeasure, warned: counted.warned.result('warned'), recorded: counted.recorded.result('recorded'), classifierDecisions };
}

/* ------------------------------------------------------------------- reading */

const ABSENT = new Set(['ENOENT', 'ENOTDIR']);

/** One generation: `{ absent }`, `{ reason }` when it cannot be read whole, or `{ text }`. */
function readGeneration(file, maxBytes) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return { reason: 'unreadable-log' };
    if (stat.size > maxBytes) return { reason: 'log-too-large' };
    return { text: fs.readFileSync(file, 'utf8') };
  } catch (e) {
    return ABSENT.has(e?.code) ? { absent: true } : { reason: 'unreadable-log' };
  }
}

const linesOf = (text) => text.replace(/^﻿/, '').split('\n').filter((line) => line.trim() !== '');

/**
 * Every non-blank line of the metrics log, oldest generation first: `{ ok: true, lines }`.
 * `{ ok: false, reason }` when no generation exists or one that exists cannot be read whole:
 * a partial count would be reported as a measurement, so there is none.
 */
export function readGateLog(root, { maxBytes = MAX_LOG_BYTES } = {}) {
  const dir = paths(root).metrics;
  const read = LOG_FILES.map((name) => readGeneration(path.join(dir, name), maxBytes));
  const failed = read.find((g) => g.reason);
  if (failed) return { ok: false, reason: failed.reason };
  const present = read.filter((g) => !g.absent);
  if (!present.length) return { ok: false, reason: 'no-log' };
  return { ok: true, lines: present.flatMap((g) => linesOf(g.text)) };
}

/* ----------------------------------------------------------------- rendering */

/** Refuse to print anything outside the grammar, whatever produced it. */
function assertPlain(text, grammar) {
  if (!grammar.test(text)) throw new Error('output outside the allowed grammar');
  return text;
}

function renderText(summary) {
  const rows = [...summary.rules.map((r) => [r.id, r]), [OTHER_BUCKET, summary.other], ['total', summary.totals]];
  const width = Math.max('rule'.length, ...rows.map(([label]) => label.length)) + 2;
  const cells = (values) => COLUMNS.map((c) => String(values[c]).padStart(COLUMN_LABELS[c].length)).join('  ');
  return [
    ...HEADER,
    '',
    `${'rule'.padEnd(width)}${COLUMNS.map((c) => COLUMN_LABELS[c]).join('  ')}`,
    ...rows.map(([label, counts]) => `${label.padEnd(width)}${cells(counts)}`),
    '',
    `gate events: ${summary.gateEvents}`,
    `warned: ${summary.warned.total}`,
    ...summary.warned.rules.map((r) => `  ${r.id}: ${r.warned}`),
    ...(summary.warned.other ? [`  ${OTHER_BUCKET}: ${summary.warned.other}`] : []),
    `recorded: ${summary.recorded.total}`,
    ...summary.recorded.rules.map((r) => `  ${r.id}: ${r.recorded}`),
    ...(summary.recorded.other ? [`  ${OTHER_BUCKET}: ${summary.recorded.other}`] : []),
    `auto-mode classifier denied: ${summary.classifierDecisions.denied}, approved: ${summary.classifierDecisions.approved}, timeout: ${summary.classifierDecisions.timeout}`,
    `malformed lines: ${summary.malformedLines}`,
    `gates that could not check: ${summary.couldNotMeasure}`,
    LEGEND,
    CNM_LEGEND,
  ].join('\n');
}

const toJson = (body) => JSON.stringify({ report: REPORT_ID, version: REPORT_VERSION, ...body }, null, 2);

function renderMeasured(summary, json) {
  return json
    ? assertPlain(toJson({ status: 'measured', ...summary }), JSON_GRAMMAR)
    : assertPlain(renderText(summary), TEXT_GRAMMAR);
}

function renderCouldNotMeasure(reason, json) {
  return json
    ? assertPlain(toJson({ status: 'could-not-measure', reason }), JSON_GRAMMAR)
    : assertPlain(`could-not-measure: ${CNM_REASONS[reason]}`, TEXT_GRAMMAR);
}

/* ------------------------------------------------------------------- command */

/** `{ json, labels }` for `report [--json]` or `report --labels <file> [--labels <file>]`, else null. */
function parseArgs(args) {
  const [sub, ...rest] = Array.isArray(args) ? args : [];
  if (sub !== 'report') return null;
  const labels = [];
  let json = false;
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--json') json = true;
    else if (rest[i] === '--labels' && typeof rest[i + 1] === 'string' && labels.length < 2) { labels.push(rest[i + 1]); i += 1; }
    else return null;
  }
  if (labels.length && json) return null;
  return { json, labels };
}

/** Label mode reads only the named files; the metrics log is not needed. 2 when a file cannot be read. */
function labelReport(files, out) {
  const sets = [];
  for (const f of files) {
    try { sets.push(readLabelFile(f)); } catch { out('could-not-measure: a label file could not be read as a regular file, so nothing was computed.'); return 2; }
  }
  if (!sets[0].labels.length) { out('could-not-measure: the label file holds no valid label.'); return 2; }
  out(renderLabelReport(sets));
  return 0;
}

function report(opt, { root, out, maxBytes }) {
  if (opt.labels.length) return labelReport(opt.labels, out);
  const log = readGateLog(root, { maxBytes });
  if (!log.ok) { out(renderCouldNotMeasure(log.reason, opt.json)); return 2; }
  out(renderMeasured(summarise(log.lines.map(classifyLine)), opt.json));
  return 0;
}

/**
 * Run `emberdoor gates <args>`; returns the exit code. `out` and `errOut` take one string each.
 * Any failure nobody planned for becomes a fixed could-not-measure line: an error message or a
 * stack names absolute paths, so neither is ever printed.
 */
export function gatesCommand(args, { root, out = console.log, errOut = console.error, maxBytes = MAX_LOG_BYTES } = {}) {
  if (Array.isArray(args) && args[0] === 'corpus') return corpusCommand(args.slice(1), { out, errOut });
  const opt = parseArgs(args);
  if (!opt) { errOut(USAGE); return 1; }
  try {
    return report(opt, { root, out, maxBytes });
  } catch {
    out(renderCouldNotMeasure('internal-error', opt.json));
    return 2;
  }
}
