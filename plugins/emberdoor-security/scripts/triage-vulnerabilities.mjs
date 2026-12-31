#!/usr/bin/env node
/**
 * triage-vulnerabilities: reported vulnerabilities in three groups, reachable, not determined, not reachable,
 * each with its evidence and with what two saved public lists say about exploitation.
 *
 *   node triage-vulnerabilities.mjs [--root <dir>] [--json]
 *
 * Reads .emberdoor/registers/vulnerabilities and vulnerability-snapshots, and the two files the second one names.
 * Offline: it downloads nothing, scans nothing and contacts no machine. It writes nothing.
 *
 * EXIT CODES: 0 every row has an answer with evidence, or a person and a day · 1 findings · 2 could not measure:
 * no rows, or a saved list that is absent, expired, cut or unreadable. 1 wins over 2 and the findings are still printed.
 * --json adds a finding.v1 object for each reachable row still open. Node standard library only.
 */
import path from 'node:path';

import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { printJson, visibleLine } from '../lib/printable.mjs';
import { loadSnapshots } from '../lib/snapshots.mjs';
import { toFinding, triage } from '../lib/vulnerabilities.mjs';

// A finding on one of these fields means that the answer "not reachable" cannot be shown today.
const ANSWER_FIELDS = ['reachabilityEvidence', 'reachabilityCheckedOn', 'notReachableBecause', 'reviewBy'];
const USAGE = 'usage: triage-vulnerabilities.mjs [--root <dir>] [--json]';
const BOUNDARY = 'A clean answer does not say that a machine has no other vulnerability, that the report was complete, or that something not on a list is not exploited. EPSS estimates the probability of exploitation in general, not on your machines. A CVSS score describes a vulnerability and is not a risk rating.';

function parse(argv) {
  const out = { root: '.', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') out.json = true;
    else if (argv[i] === '--root' && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) { i += 1; out.root = argv[i]; } else return { error: `${argv[i]} is not understood. ${USAGE}` };
  }
  return out;
}

const percent = (n) => `${(n * 100).toFixed(n < 0.001 ? 3 : 1)}%`;
const evidence = (e) => (typeof e === 'string' ? e : e?.path ?? (e?.command ? `"${e.command}" on ${e.on}` : 'none'));

function lines({ row, exploitation: x, cvss }) {
  const listed = {
    listed: `on the KEV list since ${x.kevAdded}${x.ransomware ? ', used in ransomware campaigns' : ''}`,
    'not-listed': 'not on the saved KEV list',
    'not-comparable': 'no CVE number, so the lists cannot be asked',
  }[x.kev];
  const score = x.epss ? `EPSS probability ${percent(x.epss.probability)}, percentile ${percent(x.epss.percentile)}` : x.kev === 'not-comparable' ? null : 'no EPSS score, so it stands before those that have one';
  const cvssText = cvss && `${cvss.nomenclature} ${cvss.score}${cvss.version ? ` (version ${cvss.version})` : ''}${cvss.assumed ? ', read as Base because it does not say' : ''}`;
  const exposed = `publicly exposed: ${{ true: 'yes', false: 'no' }[row.publiclyExposed] ?? 'not recorded'}`;
  const factors = row.reachability === 'reachable' ? `${exposed}, automatable: ${row.automatable}, technical impact: ${row.technicalImpact}` : exposed;
  const next = row.state === 'accepted' ? `accepted by ${row.acceptedBy} until ${row.acceptedUntil}` : row.owner ? `${row.owner} by ${row.due}` : null;
  return [
    `  ${row.id}  ${row.vulnerability}  ${row.asset}, ${row.component}${row.severity ? `  severity ${row.severity} (${[].concat(row.severityBecause ?? 'no reason').join(', ')})` : ''}`,
    `      ${[listed, score, cvssText, row.ssvc && `SSVC ${row.ssvc}`].filter(Boolean).join('; ')}`,
    ...(row.reachability === 'not-determined' ? [] : [`      ${row.notReachableBecause ? `${row.notReachableBecause}, ` : ''}evidence: ${evidence(row.reachabilityEvidence)}${row.reviewBy ? `, look again by ${row.reviewBy}` : ''}`]),
    `      ${factors}`,
    ...(next ? [`      next: ${next}`] : []),
  ];
}

function render({ groups, lists, findings, unmeasured, code }) {
  const out = [];
  if (groups) {
    for (const [title, list] of [['CAN BE REACHED', groups.reachable], ['NOBODY KNOWS YET, treat as reachable', groups.undetermined], ['CANNOT BE REACHED, with evidence', groups.unreachable]]) {
      out.push(`${title}: ${list.length}`, ...list.flatMap(lines));
    }
    out.push(`Closed, not shown: ${groups.closed}`);
    out.push(...['kev', 'epss'].map((k) => `${k.toUpperCase()} copy: ${lists[k].file}, dated ${lists[k].date ?? 'nowhere in the file'}, downloaded ${lists[k].downloadedOn}, expires ${lists[k].expires}, and you accept it at most ${lists[k].maxAgeDays} days old`));
    out.push('Order: known to be exploited, publicly exposed, EPSS probability. The CVSS score changes neither the order nor a severity.');
  }
  if (!groups && !unmeasured.length) out.push('No groups: a row holds a value that cannot be read, so nothing was compared. Correct it first.');
  out.push(...findings.map((f) => `${f.id ?? '(whole register)'}  ${f.rule}: ${f.field ? `${f.field} ` : ''}${f.message}${f.why ? `. ${f.why}` : ''}`));
  out.push(...unmeasured.map((u) => `could not measure: ${u}`));
  out.push(['Every reported vulnerability has an answer with evidence, or a person and a day.', `There is something to look at${unmeasured.length ? ', and not everything could be measured' : ''}.`, 'COULD NOT MEASURE: this is not a clean triage.'][code], BOUNDARY);
  // The indentation is ours; visibleLine shortens a run of spaces, because one in the text of others can wrap.
  return out.map((l) => { const own = /^ {0,6}/.exec(l)[0]; return own + visibleLine(l.slice(own.length)); }).join('\n');
}

const MAX_AGE_DAYS = 7;
const SETTINGS = { kev: 'maxKevAgeDays', epss: 'maxEpssAgeDays' };

/** How old each list may be, in days: the user's number, or 7. A number nobody can use is a question, never the default. */
function ageLimits(cfg) {
  const mine = cfg.security?.vulnerabilityLists ?? {};
  const limits = Object.fromEntries(Object.entries(SETTINGS).map(([list, key]) => [list, mine[key] ?? MAX_AGE_DAYS]));
  const problems = Object.entries(SETTINGS).filter(([list]) => !(typeof limits[list] === 'number' && limits[list] >= 0))
    .map(([, key]) => `security.vulnerabilityLists.${key} in .emberdoor/config.json is not a number of days`);
  return { limits, problems };
}

export async function run(argv, { now = new Date(), out = console.log, env = process.env } = {}) {
  const args = parse(argv);
  const stop = (message) => { out(visibleLine(`could not measure: ${message}`)); return 2; };
  if (args.error) return stop(args.error);
  const kernel = await loadKernel({ env });
  if (kernel.error) return stop(kernel.error);
  const root = path.resolve(args.root);
  const [reported, copies] = ['vulnerabilities', 'vulnerability-snapshots'].map((id) => readRegister(kernel, id, { root, now }));
  // A copy with any finding is not compared with: an expired list answers "not listed" about everything new.
  const unmeasured = [
    ...reported.unmeasured.map((u) => `vulnerabilities: ${u}`),
    ...copies.unmeasured.map((u) => `vulnerability-snapshots: ${u}`),
    ...copies.findings.map((f) => `vulnerability-snapshots: ${f.id ?? ''} ${f.rule}: ${f.field ?? ''} ${f.message}`),
  ];
  const { limits, problems } = ageLimits(kernel.config(root));
  unmeasured.push(...problems);
  const wrongShape = reported.findings.some((f) => ['wrong-value', 'missing-field'].includes(f.rule));
  let groups = null;
  let lists = null;
  if (!unmeasured.length && !wrongShape) {
    const wanted = new Set(reported.rows.map((r) => r.vulnerability.toUpperCase()));
    lists = loadSnapshots(copies.rows, { root, wanted, parseCsv: kernel.parseCsv, today: kernel.today(now), limits });
    if (lists.problems.length) unmeasured.push(...lists.problems);
    else groups = triage(reported.rows, lists, new Set(reported.findings.filter((f) => ANSWER_FIELDS.includes(f.field)).map((f) => f.id)));
  }
  const findings = [...reported.findings, ...(groups?.findings ?? [])];
  const code = findings.length ? 1 : unmeasured.length ? 2 : 0;
  if (!args.json) out(render({ groups, lists, findings, unmeasured, code }));
  else {
    const complete = (e) => e.row.state === 'open' && !reported.findings.some((f) => f.id === e.row.id);
    const { findings: _, ...three } = groups ?? {};
    out(printJson({ code, groups: groups && three, findings, unmeasured, findingV1: (groups?.reachable ?? []).filter(complete).map(toFinding), boundary: BOUNDARY }));
  }
  return code;
}

if (startedDirectly(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2)).catch((e) => { console.log(visibleLine(`could not measure: ${e.message}`)); return 2; });
}
