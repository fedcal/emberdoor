#!/usr/bin/env node
/**
 * Says which tasks of a plan.v2 are too big to hand out, or would collide. It advises: nothing
 * blocks on it. "Concurrent" tasks are two that no dependsOn chain links in either direction.
 *
 *   node size-check.mjs <plan.json>
 *
 * Rules:
 *   R1 files.test has exactly one path, and a run or verify step names it in its command.
 *   R2 every path is a literal relative file path: no *, ?, { }, directory, absolute path or "..".
 *      Square brackets are literal, since routers use them in file names.
 *   R3 create and modify hold at most MAX_FILES files, and there are at most MAX_STEPS steps.
 *   R4 every dependsOn id exists, with no cycle; every consumed interface is produced, with the
 *      same signature, by a task in the dependsOn chain.
 *   R5 two concurrent tasks share no path in create, modify or test.
 *   R6 no step runs a closingChecks command, except in a join task (one that depends on all others).
 * It reads the plan only: it cannot see files a task touches without declaring them, or shared
 * things that are not files. Exit 0 the rules hold, 1 one line per finding, 2 could not tell
 * (never treat 2 as a pass). Node standard library only.
 */
import fs from 'node:fs';
import { samePath } from './lib/same-path.mjs';

// Proposed, not measured: move them to what real plans show.
const MAX_FILES = 5;
const MAX_STEPS = 10;

const unknown = (message) => {
  process.stderr.write(`size-check: could not tell: ${message}\n`);
  process.exit(2);
};
const filled = (v) => typeof v === 'string' && v.trim() !== '';
const list = (v, name) => (Array.isArray(v) ? v : unknown(`${name} is not a list`));
const optional = (v, name) => (v === undefined ? [] : list(v, name));

function readTask(raw) {
  if (!filled(raw?.id)) unknown('a task has no id');
  const paths = (kind) => list(raw.files?.[kind], `task ${raw.id}: files.${kind}`)
    .map((p) => (filled(p) ? p : unknown(`task ${raw.id}: a path in files.${kind} is not text`)));
  return {
    id: raw.id,
    create: paths('create'),
    modify: paths('modify'),
    test: paths('test'),
    steps: list(raw.steps, `task ${raw.id}: steps`),
    dependsOn: optional(raw.dependsOn, `task ${raw.id}: dependsOn`),
    consumes: optional(raw.interfaces?.consumes, `task ${raw.id}: interfaces.consumes`),
    produces: optional(raw.interfaces?.produces, `task ${raw.id}: interfaces.produces`),
  };
}

const isLiteral = (p) => !/[*?{}]/.test(p) && !/^([\\/~]|[A-Za-z]:)/.test(p) && !/(^|[\\/])(\.\.?)?$/.test(p)
  && !p.split(/[\\/]/).includes('..');
const allPaths = (t) => [...t.create, ...t.modify, ...t.test];
const unique = (paths) => paths.filter((p, i) => paths.findIndex((q) => samePath(p, q)) === i);

// Every id a task depends on, directly or not. The visited set makes a cycle end.
function ancestors(task, byId) {
  const seen = new Set();
  const queue = [...task.dependsOn];
  while (queue.length) {
    const id = queue.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(byId.get(id)?.dependsOn ?? []));
  }
  return seen;
}

const names = (command, file) => command.split(/[\s'"=:]+/).some((word) => word !== '' && samePath(word, file));

function ownFindings(task, isJoin, closing) {
  const commands = task.steps.filter((s) => filled(s?.command));
  const proves = commands.filter((s) => ['run', 'verify'].includes(s.kind));
  const files = unique([...task.create, ...task.modify]);
  const found = [];
  if (unique(task.test).length !== 1) found.push(['R1', `${task.test.length} test files, not one`]);
  else if (!proves.some((s) => names(s.command, task.test[0]))) found.push(['R1', `no run or verify step names ${task.test[0]}`]);
  found.push(...allPaths(task).filter((p) => !isLiteral(p)).map((p) => ['R2', `${p} is not a literal relative file path`]));
  if (files.length > MAX_FILES) found.push(['R3', `${files.length} files to create or modify, over ${MAX_FILES}`]);
  if (task.steps.length > MAX_STEPS) found.push(['R3', `${task.steps.length} steps, over ${MAX_STEPS}`]);
  if (!isJoin) {
    found.push(...commands.filter((s) => closing.includes(s.command.trim()))
      .map((s) => ['R6', `runs the closing check "${s.command.trim()}" and is not a join task`]));
  }
  return found;
}

function needFindings(task, before, byId) {
  const made = [...before].filter((id) => id !== task.id).flatMap((id) => byId.get(id)?.produces ?? []);
  return [
    ...task.dependsOn.filter((id) => !byId.has(id)).map((id) => ['R4', `depends on ${id}, which is no task`]),
    ...(before.has(task.id) ? [['R4', 'depends on itself through a cycle']] : []),
    ...task.consumes.filter((c) => !made.some((p) => p?.name === c?.name && p?.signature === c?.signature))
      .map((c) => ['R4', `consumes ${c?.name} (${c?.signature}), which no task it depends on produces`]),
  ];
}

const args = process.argv.slice(2);
if (args.length !== 1 || args[0].startsWith('-')) unknown('usage: size-check.mjs <plan.json>');
let doc;
try {
  doc = JSON.parse(fs.readFileSync(args[0], 'utf8'));
} catch {
  unknown(`${args[0]} is missing or not JSON`);
}
if (doc?.schema !== 'plan.v2') unknown(`${args[0]} is not a plan.v2`);

const tasks = list(doc.tasks, 'tasks').map(readTask);
if (!tasks.length) unknown('the plan has no task');
const byId = new Map(tasks.map((t) => [t.id, t]));
if (byId.size !== tasks.length) unknown('two tasks have the same id');
const closing = optional(doc.closingChecks, 'closingChecks').map((c) => c?.command?.trim()).filter(Boolean);

const before = new Map(tasks.map((t) => [t.id, ancestors(t, byId)]));
const concurrent = tasks.flatMap((a, i) => tasks.slice(i + 1)
  .filter((b) => !before.get(a.id).has(b.id) && !before.get(b.id).has(a.id))
  .map((b) => [a, b]));

// Overlap cannot be computed over a pattern or a directory, so this is not a pass and not a list.
const vague = tasks.flatMap(allPaths).find((p) => !isLiteral(p));
if (vague !== undefined && concurrent.length) unknown(`${vague} cannot be compared, and some tasks are concurrent`);

const isJoin = (t) => tasks.every((other) => other === t || before.get(t.id).has(other.id));
const perTask = tasks.flatMap((t) => [...ownFindings(t, isJoin(t), closing), ...needFindings(t, before.get(t.id), byId)]
  .map(([rule, what]) => `task ${t.id}: ${rule}: ${what}`));
const shared = concurrent.flatMap(([a, b]) => unique(allPaths(b)).filter((p) => allPaths(a).some((q) => samePath(p, q)))
  .map((p) => `task ${b.id}: R5: ${p} is also in task ${a.id}, and no dependency orders them`));

const findings = [...perTask, ...shared];
process.stdout.write(`${findings.length ? findings.join('\n') : 'no finding'}\n`);
process.exitCode = findings.length ? 1 : 0;
