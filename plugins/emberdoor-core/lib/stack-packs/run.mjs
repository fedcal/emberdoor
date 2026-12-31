/**
 * Running one stack pack against a project (ROADMAP M104). Node standard library only.
 *
 *   verifyCommands(stack, root)                 [{ kind, command }] for this project, the variables filled in.
 *   runPack(pack, { at, top, timeoutMs, today })  { items, findings, reading, exitCode }.
 *
 * Three sources, one shape. The support dates come from `eol`, the plugin's checks go through the kernel
 * runner (lib/checks.mjs), the project's own static tools through tools.mjs. Each becomes one item with a
 * status, and what it found becomes finding.v1 records. What the pack leaves to a reader is returned as
 * `reading` and is never a finding: nobody has looked yet.
 *
 * STATUS of an item: clean, findings, review (nothing found by a check that cannot prove absence),
 * not-applicable (its "needs" do not hold), could-not-measure.
 * EXIT CODE: 2 when an item could not be measured, else 1 when there is a finding, else 0. 2 wins, as in
 * the other checks: an incomplete answer is not reported as a complete one. Findings are returned either way.
 */

import path from 'node:path';

import { runCheck } from '../checks.mjs';
import { eolCommand } from '../eol-cli.mjs';
import { clean } from '../eol/files.mjs';
import { holds, matching, projectFiles } from './evidence.mjs';
import { NOTHING_FETCHED, TOOL_TIMEOUT_MS, runTool } from './tools.mjs';

export const PRODUCED_BY = 'emberdoor-core/lib/stack-packs/run.mjs';
const UNKNOWN = 'could-not-measure';
const CATEGORY = 'stack';
const TITLE_MAX = 120;
const SUMMARY_MAX = 600;

/** clean() may add an ellipsis past its limit; a contract field may not. */
const fit = (text, max) => clean(text, max - 3);

/* -------------------------------------------------------------- verify */

export function verifyCommands(stack, root, files = projectFiles(root).files) {
  const value = (v) => v.when.find((w) => holds(w.needs, root, files) === 'yes')?.value ?? v.default;
  const values = Object.fromEntries((stack.variables ?? []).map((v) => [v.name, value(v)]));
  const usable = stack.verify.filter((v) => holds(v.needs, root, files) === 'yes');
  return usable.filter((v, i) => usable.findIndex((x) => x.kind === v.kind) === i)
    .map((v) => ({ kind: v.kind, command: v.command.replace(/\{([a-z0-9]+)\}/g, (all, name) => values[name] ?? all) }));
}

/* ------------------------------------------------------------ findings */

/** One finding.v1 record. `n` keeps the ids of one item apart. */
function finding(pack, item, hit, n, { command, base, confidence }) {
  const file = hit.file ? clean(path.isAbsolute(hit.file) ? hit.file : path.posix.normalize(base ? `${base}/${hit.file}` : hit.file), 300) : null;
  const text = hit.text ? `${hit.code ? `${hit.code}: ` : ''}${hit.text}` : item.title;
  return {
    schema: 'finding.v1', producedBy: PRODUCED_BY, id: `${pack.id}-${item.id}-${n + 1}`, severity: hit.severity ?? item.severity,
    category: CATEGORY, title: fit(text, TITLE_MAX), summary: fit(text === item.title ? item.title : `${item.title}. ${text}`, SUMMARY_MAX),
    failureScenario: item.failureMode,
    ...(file ? { location: { file, ...(hit.line ? { line: hit.line } : {}) } } : {}),
    ...(item.remedy ? { remediation: item.remedy } : {}), confidence,
    evidence: [
      { kind: 'command', ref: clean(command, 300) },
      ...(file ? [{ kind: 'file', ref: `${file}${hit.line ? `:${hit.line}` : ''}` }] : []),
      ...(item.source ? [{ kind: 'url', ref: item.source.url, excerpt: `${item.source.title}, read ${item.source.checkedOn}` }] : []),
    ],
  };
}

/* ------------------------------------------------------ the three sources */

const SUPPORT = Object.freeze({
  id: 'support', title: 'A version this project declares is out of support', severity: 'high',
  failureMode: 'A defect found after the end of support gets no fix from the vendor: it stays open in what this project runs.',
  remedy: 'Move to a supported version, or record why the project stays and until when.',
});

function support(pack, { at, today }) {
  const lines = [];
  const errors = [];
  const argv = ['check', '--only', pack.stack.lifecycle.join(','), '--json', ...(today ? ['--on', today] : [])];
  eolCommand(argv, { root: at, out: (t) => lines.push(t), errOut: (t) => errors.push(t) });
  if (errors.length) return { item: SUPPORT, status: UNKNOWN, why: errors.join('; '), hits: [], command: 'eol check' };
  const report = JSON.parse(lines.join('\n'));
  const hits = report.results.filter((r) => ['ended', 'below-minimum'].includes(r.status))
    .flatMap((r) => r.files.map((file) => ({ file, text: `${r.name} ${r.judged}: ${r.detail}` })));
  const unknown = [...report.problems, ...report.results.filter((r) => r.status === UNKNOWN).map((r) => `${r.name}: ${r.detail}`)];
  const why = [...new Set(unknown)].join('; ');
  const quiet = report.heuristic ? 'review' : 'clean';
  return { item: SUPPORT, status: unknown.length ? UNKNOWN : hits.length ? 'findings' : quiet, ...(why ? { why } : {}), hits, command: `eol ${argv.slice(0, 3).join(' ')}` };
}

/** What a check script prints: { findings: [{ file, line?, text }], unknown: [reason], heuristic?, notes?: [text] }. Notes are shown whatever the answer is. */
function printed(stdout) {
  try {
    const doc = JSON.parse(stdout);
    return { findings: Array.isArray(doc?.findings) ? doc.findings : [], unknown: Array.isArray(doc?.unknown) ? doc.unknown.map(String) : [], notes: Array.isArray(doc?.notes) ? doc.notes.map(String) : [] };
  } catch { return { findings: [], unknown: [], notes: [] }; }
}

/** A script has answered when it printed its object: without it, its 0 or 1 is not a result. */
const answered = (stdout) => {
  try { return Array.isArray(JSON.parse(stdout)?.findings); } catch { return false; }
};

/** Where an in-process check found text it did not want: its evidence holds "file:line". */
const placesIn = (result) => result.evidence.filter((e) => e.kind === 'file').map((e) => {
  const m = /^(.*):(\d+)$/.exec(e.ref);
  return { file: m ? m[1] : e.ref, ...(m ? { line: Number(m[2]) } : {}), ...(e.excerpt ? { text: e.excerpt.trim() } : {}) };
});

const STATUS = { pass: 'clean', review: 'review', fail: 'findings', 'could-not-measure': UNKNOWN };

/** A script that starts a tool has the time of a tool, less what it needs to answer: it stops the tool itself. */
const ANSWER_MS = 5_000;

async function check(pack, item, { at, top, timeoutMs }) {
  let stdout = '';
  const { id, title, severity, needs, failureMode, remedy, source, starts, ...spec } = item;
  const limit = timeoutMs ?? (starts ? TOOL_TIMEOUT_MS : null);
  const env = starts ? { ...process.env, ...NOTHING_FETCHED, EMBERDOOR_TOOL_TOP: top, EMBERDOOR_TOOL_TIMEOUT_MS: String(Math.max(1_000, limit - ANSWER_MS)) } : process.env;
  const result = await runCheck({ ...spec, plugin: pack.plugin, checkId: `${pack.id}-${id}` }, {
    pluginDir: pack.pluginRoot, cwd: at, producedBy: PRODUCED_BY, onStdout: (t) => { stdout = t; }, finished: answered, env, ...(limit ? { timeoutMs: limit } : {}),
  });
  const said = item.kind === 'script' ? printed(stdout) : { findings: result.status === 'fail' ? placesIn(result) : [], unknown: [], notes: [] };
  const status = STATUS[result.status];
  const hits = status === 'findings' && !said.findings.length ? [{}] : said.findings;
  const why = [...(status === UNKNOWN ? [said.unknown.join('; ') || result.reasonDetail] : []), ...said.notes].filter(Boolean).join('; ');
  return { item, status, ...(why ? { why } : {}), hits, command: result.evidence.find((e) => e.kind === 'command')?.ref ?? item.target, heuristic: item.heuristic === true };
}

/** Once, or once for each file of `forEach`. The same message from two runs is one message. */
async function tool(pack, item, { at, top, timeoutMs, files }) {
  const targets = item.forEach ? matching(item.forEach, at, files) : [null];
  if (!targets.length) return { item, status: 'not-applicable', why: `nothing here matches ${item.forEach}`, hits: [] };
  const runs = [];
  for (const file of targets) {
    const own = file ? { ...item, args: item.args.map((a) => a.replaceAll('{file}', file)) } : item;
    runs.push({ file, ...await runTool(own, { at, top, ...(timeoutMs ? { timeoutMs } : {}) }) });
  }
  const seen = new Set();
  const hits = runs.flatMap((r) => r.messages).filter((m) => { const key = JSON.stringify(m); return !seen.has(key) && seen.add(key); });
  const why = runs.filter((r) => r.why).map((r) => (r.file ? `${r.file}: ${r.why}` : r.why)).join('; ');
  const status = why ? UNKNOWN : hits.length ? 'findings' : 'clean';
  return { item, status, ...(why ? { why } : {}), hits, command: runs.map((r) => r.command).join(' ; ') };
}

/* ---------------------------------------------------------------- pack */

const wanted = (n) => ({ glob: n.target, regex: `${n.target} with the text it looks for`, 'json-path': `${n.path} in ${n.target}` }[n.kind]);

/** Why a tool is not started: a check it waits for found something or could not tell. Null when it may start. */
function heldBack(item, results) {
  const before = (item.after ?? []).map((id) => results.find((r) => r.item.id === id)).find((r) => !['clean', 'not-applicable'].includes(r?.status));
  if (!before) return null;
  return { item, status: UNKNOWN, why: `it was not started: ${before.why ?? before.item.title}`, hits: [] };
}

function skipped(item, answer) {
  return answer === 'no'
    ? { item, status: 'not-applicable', why: `it needs ${item.needs.map(wanted).join(', or ')}`, hits: [] }
    : { item, status: UNKNOWN, why: `a file that says whether this applies cannot be read: ${item.needs.map((n) => n.target).join(', ')}`, hits: [] };
}

function exitCodeOf(items) {
  if (items.some((i) => i.status === UNKNOWN)) return 2;
  return items.some((i) => i.findings) ? 1 : 0;
}

export async function runPack(pack, { at, top = at, timeoutMs, today } = {}) {
  const { stack } = pack;
  const { files, problems } = projectFiles(at);
  const base = path.relative(top, at).split(path.sep).join('/');
  const results = stack.lifecycle.length ? [support(pack, { at, today })] : [];
  for (const [list, run] of [[stack.checks, check], [stack.tools, tool]]) {
    for (const item of list) {
      const answer = holds(item.needs, at, files);
      results.push(answer === 'yes' ? heldBack(item, results) ?? await run(pack, item, { at, top, timeoutMs, files }) : skipped(item, answer));
    }
  }
  const findings = results.flatMap(({ item, hits, command, heuristic }) => hits
    .map((h, n) => finding(pack, item, h, n, { command, base, confidence: heuristic ? 'medium' : 'high' })));
  const items = results.map(({ item, status, why, hits }) => ({ id: item.id, title: item.title, status, findings: hits.length, ...(why ? { why: clean(why, 500) } : {}) }));
  const unread = problems.map((why, n) => ({ id: `walk-${n + 1}`, title: 'Reading the project', status: UNKNOWN, findings: 0, why }));
  const all = [...unread, ...items];
  return { items: all, findings, reading: stack.reading, exitCode: exitCodeOf(all) };
}
