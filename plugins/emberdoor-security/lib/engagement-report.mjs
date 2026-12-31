/**
 * The report of a security test: every finding with the command, the time and the system that show it.
 *
 *   readRuns(file)                                       the lines of the gate in actions.jsonl: { runs, unread } or { error }
 *   trail(finding, { runs, permission, rules, kernel })  { command, at, target, from } or { problem }
 *   toFinding(row, trail)                                the same as finding.v1
 *   reportText({ rules, permission, findings, runs })    Markdown
 *
 * For work the gate let through, the command and the time come from its record and never from the finding, so a report cannot
 * say something else than what ran. Work by hand has no such record: it cites a saved proof, and the report says so.
 */
import fs from 'node:fs';

import { findRuns } from './command-runs.mjs';
import { maskAddress } from './program-words.mjs';
import { loadPrograms } from './programs.mjs';
import { covers, parseTarget } from './targets.mjs';

export function readRuns(file) {
  let lines;
  try { lines = fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()); } catch (e) { return e.code === 'ENOENT' ? { runs: [], unread: 0 } : { error: `the record of the runs cannot be read (${e.code})` }; }
  const rows = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } });
  return { runs: rows.filter((r) => r?.source === 'engagement-gate'), unread: rows.filter((r) => r === null).length };
}

const inside = (text, scope, kernel) => {
  const t = parseTarget(text, kernel);
  return !t.unclear && scope.some((s) => { const p = parseTarget(s, kernel); return !p.unclear && covers(p, t, kernel); });
};

/** What a person typed goes into a report too: its secrets do not. */
function shownByHand(command, kernel) {
  const runs = findRuns(String(command), {}, loadPrograms(), kernel);
  return runs.length ? runs.map((r) => r.shown).join('; ') : kernel.shownCommand(String(command).split(/\s+/).map(maskAddress));
}

export function trail(f, { runs, permission, kernel }) {
  if (f.foundBy === 'by-hand') {
    const when = kernel.instant(f.runAt);
    if (!(kernel.instant(permission.validFrom) <= when && when <= kernel.instant(permission.validTo))) return { problem: 'it was found outside the time of the permission' };
    if (!inside(f.target, permission.inScope, kernel)) return { problem: `${f.target} is not in the scope of the permission` };
    return { command: shownByHand(f.command, kernel), at: f.runAt, target: f.target, from: `by hand, shown by ${f.proof.path}` };
  }
  const mine = runs.filter((r) => r.ts === f.runAt && r.engagementId === permission.id && (f.program === undefined || r.program === f.program));
  if (!mine.length) return { problem: `no line of the record says ${f.runAt} under the permission ${permission.id}${f.program ? ` for ${f.program}` : ''}` };
  if (mine.length > 1) return { problem: 'the command started more than one program: write which one in "program"' };
  const [run] = mine;
  const targets = String(run.target ?? '').split(' ').filter(Boolean);
  if (f.target === undefined) return targets.length === 1 ? { command: run.action, at: run.ts, target: targets[0], from: 'record of the gate' } : { problem: `the command names ${targets.length || 'no'} systems: write in "target" on which one it was found` };
  if (!inside(f.target, targets.length ? targets : permission.inScope, kernel)) return { problem: `${f.target} is not ${targets.length ? 'a system of that command' : 'in the scope of the permission'}` };
  return { command: run.action, at: run.ts, target: f.target, from: 'record of the gate' };
}

export const toFinding = (row, t) => ({
  schema: 'finding.v1', producedBy: 'emberdoor-security:write-engagement-rules', id: row.id, severity: row.severity, category: 'security', title: row.title, summary: row.summary, failureScenario: row.failureScenario,
  location: { component: t.target }, ...(row.weakness ? { standard: row.weakness } : {}), remediation: row.remediation, confidence: row.confidence,
  evidence: [{ kind: 'command', ref: `${t.at} on ${t.target} (${t.from})`, excerpt: String(t.command).slice(0, 600) }],
});

const LEVELS = ['critical', 'high', 'medium', 'low', 'info'];
const text = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/[\\`*_[\]<>#|]/g, '\\$&');
const code = (v) => { const t = String(v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' '); const fence = '`'.repeat(Math.max(0, ...(t.match(/`+/g) ?? []).map((m) => m.length)) + 1); return `${fence} ${t} ${fence}`; };

export function reportText({ rules, permission, findings, runs }) {
  const kinds = [...new Set(runs.map((r) => r.category))].map((c) => `${c} ${runs.filter((r) => r.category === c).length}`);
  const sorted = [...findings].sort((a, b) => LEVELS.indexOf(a.row.severity) - LEVELS.indexOf(b.row.severity));
  return [
    `# Security test of ${text(rules.client)}`, '',
    `Rules of engagement: ${text(rules.id)}. Permission: ${text(permission.id)}, signed by ${text(permission.authoriser)} on ${permission.signedOn}, from ${permission.validFrom} until ${permission.validTo}.`, '',
    `In scope: ${rules.inScope.map(text).join(', ')}.`, '', `Not touched, as agreed: ${(rules.outOfScope ?? []).map(text).join(', ') || text(rules.leftAlone)}.`, '',
    `Runs in the record of the gate: ${runs.length}${kinds.length ? ` (${kinds.join(', ')})` : ''}. Work by hand is not counted there.`, '',
    `## Findings: ${sorted.length}`, '',
    ...(sorted.length ? [] : ['Nothing was found by the work above. It does not mean that nothing is wrong.', '']),
    ...sorted.flatMap(({ row, trail: t }) => [
      `### ${text(row.id)}: ${text(row.title)}`, '', `Severity ${row.severity}, confidence ${row.confidence}${row.weakness ? `, ${row.weakness}` : ''}.`, '', text(row.summary), '',
      `What can happen: ${text(row.failureScenario)}`, '', `What to change: ${text(row.remediation)}`, '',
      `- Command: ${code(t.command)}`, `- Time: ${t.at}`, `- System: ${text(t.target)}`, `- From: ${text(t.from)}`, '',
    ]),
  ].join('\n');
}
