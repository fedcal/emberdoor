#!/usr/bin/env node
/**
 * Are the tasks of a plan.v2 small enough to run side by side? Advice only: nothing is stopped by it.
 *
 *   node size-check.mjs [--max-files <n>] [--max-steps <n>] [--json] <plan.json>
 *
 * It assumes the plan passed its schema (blackboard_write does that). Each finding has the task id and the rule:
 *   one-proof            after its last implement step, a task is not proved by exactly one command
 *   literal-path         a path is a pattern, a folder, a placeholder or leaves the project
 *   too-many-files, too-many-steps   above 6 files or 12 steps: a starting point, not a measured value
 *   missing-order        a task consumes what another produces and does not wait for it, or waits for a task that is not there
 *   shared-file          two tasks that may run at the same time write the same file
 *   closing-check        a command of closingChecks is run by a task that does not wait for all the others
 * A task "waits for" another through dependsOn, directly or not. A path is compared without regard to case, because two
 * names that differ in case are one file on most desktops. Exit 0 no finding, 1 findings, 2 could not tell. Node
 * standard library only.
 */
import fs from 'node:fs';

const fail = (message) => { process.stderr.write(`size-check: could not tell: ${message}\n`); process.exit(2); };
const USAGE = 'usage: size-check.mjs [--max-files <n>] [--max-steps <n>] [--json] <plan.json>';
const list = (v) => (Array.isArray(v) ? v : []);
const squeeze = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');
const plain = (v) => squeeze(v).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, 160);
const PATTERN = /[*?{}<>|]|\[[^\]]*\]$|\.\.\.|…/;

const isLiteral = (p) => typeof p === 'string' && p.trim() === p && p !== '' && !PATTERN.test(p) && !/[\\/]$/.test(p)
  && !/^(?:[\\/~]|[A-Za-z]:)/.test(p) && !p.split(/[\\/]/).some((s) => s === '..' || s === '.') && !/,\s|\s(?:and|or|e|o)\s/.test(p);
const keyOf = (p) => String(p).replace(/\\/g, '/').normalize('NFC').toLowerCase();
const written = (t) => [...list(t.files?.create), ...list(t.files?.modify), ...list(t.files?.test)];

/** Every task each task waits for, directly or not. */
function waits(tasks) {
  const direct = new Map(tasks.map((t) => [t.id, list(t.dependsOn)]));
  const all = (id, seen = new Set()) => { for (const d of direct.get(id) ?? []) if (!seen.has(d)) { seen.add(d); all(d, seen); } return seen; };
  return new Map(tasks.map((t) => [t.id, all(t.id)]));
}

function oneProof(t) {
  const last = t.steps.findLastIndex((s) => s?.kind === 'implement');
  const proofs = new Set(t.steps.slice(last + 1).filter((s) => ['run', 'verify'].includes(s?.kind)).map((s) => squeeze(s.command)).filter(Boolean));
  if (proofs.size === 1) return [];
  return [{ task: t.id, rule: 'one-proof', message: proofs.size ? `${proofs.size} commands prove it (${[...proofs].map((p) => `\`${plain(p)}\``).join(', ')}): it may be more than one task` : 'nothing proves it after its last implement step' }];
}

export function sizeFindings(plan, { maxFiles = 6, maxSteps = 12 } = {}) {
  const { tasks } = plan;
  const before = waits(tasks);
  const out = [];
  const add = (task, rule, message) => out.push({ task, rule, message });
  const together = (a, b) => a !== b && !before.get(a.id).has(b.id) && !before.get(b.id).has(a.id);
  const closing = new Set(list(plan.closingChecks).map((c) => squeeze(c?.command)).filter(Boolean));
  for (const [i, t] of tasks.entries()) {
    out.push(...oneProof(t));
    const files = [...new Set(written(t).map(keyOf))];
    for (const p of written(t)) if (!isLiteral(p)) add(t.id, 'literal-path', `"${plain(p)}" is not the path of one file in the project`);
    if (files.length > maxFiles) add(t.id, 'too-many-files', `${files.length} files, more than ${maxFiles}`);
    if (t.steps.length > maxSteps) add(t.id, 'too-many-steps', `${t.steps.length} steps, more than ${maxSteps}`);
    for (const d of list(t.dependsOn)) if (!before.has(d)) add(t.id, 'missing-order', `it waits for "${plain(d)}", which is not in the plan`);
    for (const use of list(t.interfaces?.consumes)) {
      const makers = tasks.filter((m) => m !== t && list(m.interfaces?.produces).some((p) => p?.name === use?.name));
      if (makers.length && !makers.some((m) => before.get(t.id).has(m.id))) add(t.id, 'missing-order', `it uses ${plain(use.name)}, made by ${makers.map((m) => m.id).join(' or ')}, and does not wait for it`);
    }
    for (const key of files) {
      const others = tasks.filter((o) => together(t, o) && written(o).some((p) => keyOf(p) === key));
      // Said once, by the first task of the plan that writes it.
      if (!others.length || others.some((o) => tasks.indexOf(o) < i)) continue;
      add(t.id, 'shared-file', `"${plain(written(t).find((p) => keyOf(p) === key))}" is also written by ${others.map((o) => plain(o.id)).join(', ')}, which may run at the same time: give it to one task that waits for them`);
    }
    if (!tasks.every((o) => o === t || before.get(t.id).has(o.id))) {
      for (const s of t.steps) if (['run', 'verify'].includes(s?.kind) && closing.has(squeeze(s.command))) { add(t.id, 'closing-check', `\`${plain(s.command)}\` checks the whole plan: leave it to a task that waits for all the others`); break; }
    }
  }
  return out;
}

function main(args) {
  const opts = {};
  let json = false;
  let file = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--json') json = true;
    else if (args[i] === '--max-files' || args[i] === '--max-steps') {
      const n = Number(args[i + 1]);
      if (!Number.isInteger(n) || n < 1) fail(`${args[i]} takes a whole number above 0`);
      opts[args[i] === '--max-files' ? 'maxFiles' : 'maxSteps'] = n;
      i += 1;
    } else if (!args[i].startsWith('-') && file === null) file = args[i];
    else fail(USAGE);
  }
  if (file === null) fail(USAGE);
  let plan;
  try { plan = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { fail(`${file} is missing or not JSON`); }
  if (plan?.schema !== 'plan.v2') fail(`${file} is not a plan.v2`);
  if (!list(plan.tasks).length) fail('the plan has no task');
  if (!plan.tasks.every((t) => typeof t?.id === 'string' && Array.isArray(t.steps))) fail('a task has no id or no steps');
  if (new Set(plan.tasks.map((t) => t.id)).size !== plan.tasks.length) fail('two tasks have the same id');
  const findings = sizeFindings(plan, opts);
  process.stdout.write(json ? `${JSON.stringify({ tasks: plan.tasks.length, findings }, null, 2)}\n`
    : `${[...findings.map((f) => `${f.task}  ${f.rule}  ${f.message}`), `${plan.tasks.length} task(s), ${findings.length} finding(s); advice only`].join('\n')}\n`);
  process.exit(findings.length ? 1 : 0);
}

main(process.argv.slice(2));
