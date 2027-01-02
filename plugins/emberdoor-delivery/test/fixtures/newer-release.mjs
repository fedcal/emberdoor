/**
 * A task whose release is live with a result against it, and what a newer release changes for it: a
 * generated table, with real commits, because only git can say whether a release holds a change.
 *
 *   sourceIn(remote, copies)   -> [{ merge, later, ... }]   commits pushed to a bare repository, named by what
 *                         they hold. Stories in one record need one each: a release answers for every task whose merge it holds
 *   newerRows(commits, n) ->[{ id, one, two, title, looks, expected }]   `n` gives the task and the releases names of their own
 *   look(p, root, { release | task, facts })   what `reconcile` answers to one look
 *   newerFacts(...)       the facts of the newer release, 200 minutes after the first one
 *
 * `expected` is the decision in words, and imports nothing of the code that applies it.
 */
import fs from 'node:fs';
import path from 'node:path';

import { reconcile } from '../../lib/reconcile.mjs';
import { git } from './platform.mjs';
import { tempDir } from './project.mjs';
import { at, digestsOf, person, releaseFacts, sha, taskFacts } from './history.mjs';
import { RESULTS, resultOf } from './results-table.mjs';

const LINES = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`);
export const withLines = (changed) => `${LINES.map((l, i) => changed[i + 1] ?? l).join('\n')}\n`;
/** The change of the task: two places of one file, and a new one. */
export const CHANGE = { 5: 'the change', 25: 'the change too' };

/** A clone to write commits in: `write` takes { file: text | null } and gives the commit. */
export function sourceClone(remote) {
  const dir = path.join(tempDir(), 'source');
  git(path.dirname(dir), ['clone', '-q', '-c', 'core.autocrlf=false', remote, dir]);
  const run = (...args) => git(dir, args);
  const write = (files) => {
    for (const [file, text] of Object.entries(files)) {
      const to = path.join(dir, file);
      if (text === null) fs.rmSync(to); else fs.writeFileSync(to, text);
    }
    run('add', '-A');
    run('commit', '-q', '--allow-empty', '-m', 'work');
    return run('rev-parse', 'HEAD');
  };
  return { dir, run, write, on: (name, from) => { run('checkout', '-q', '-B', name, from); } };
}

/** What was built on top of the merge. */
const ON_TOP = ['later', 'repaired', 'reverted', 'inPart'];

/** The same history again with a last commit and a merge of its own: a release that holds one of them holds none of the others. */
function copyOf(run, commits, n) {
  const make = (commit, ...parents) => run('commit-tree', `${commit}^{tree}`, ...parents.flatMap((x) => ['-p', x]), '-m', `copy ${n}`);
  const head = make(commits.head, `${commits.head}^`);
  const merge = make(commits.merge, `${commits.merge}^1`, head);
  return { ...commits, head, merge, ...Object.fromEntries(ON_TOP.map((k) => [k, make(commits[k], merge)])) };
}

export function sourceIn(remote, copies = 0) {
  const { write, run, on } = sourceClone(remote);
  const start = write({ 'order.txt': withLines({}), 'price.txt': 'one\n' });
  on('feature', start);
  const head = write({ 'order.txt': withLines(CHANGE), 'new.txt': 'new\n' });
  on('main', start);
  write({ 'price.txt': 'two\n' });
  run('merge', '-q', '--no-ff', '-m', 'merge', 'feature');
  const merge = run('rev-parse', 'HEAD');
  on('later', merge);
  const later = write({ 'order.txt': withLines({ ...CHANGE, 15: 'other work' }) });
  // This work is on the very line that the change brought.
  on('fix', merge);
  const repaired = write({ 'order.txt': withLines({ ...CHANGE, 5: 'the change, repaired' }) });
  on('reverted', merge);
  run('revert', '--no-edit', '-m', '1', merge);
  const reverted = write({ 'price.txt': 'three\n' });
  on('in-part', merge);
  const inPart = write({ 'order.txt': withLines({ 5: CHANGE[5] }) });
  on('other', start);
  const other = write({ 'price.txt': 'four\n' });
  const commits = { head, merge, later, repaired, reverted, inPart, other, nowhere: sha('nowhere') };
  const more = Array.from({ length: copies }, (_, n) => copyOf(run, commits, n));
  const refs = more.flatMap((c, n) => ON_TOP.map((k) => `${c[k]}:refs/heads/copy-${n}-${k}`));
  run('push', '-q', 'origin', 'main', 'later', 'fix', 'reverted', 'in-part', 'other', 'feature', ...refs);
  return [commits, ...more];
}

const LATER = 200;
const moved = (value) => {
  if (Array.isArray(value)) return value.map(moved);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => {
    if (k === 'at') return [k, new Date(Date.parse(v) + LATER * 60_000).toISOString().replace('.000Z', 'Z')];
    if (k === 'ref') return [k, v.replace(/^(run|approval|deployment)\/(\d+)$/, (_, kind, n) => `${kind}/${Number(n) + 2000}`)];
    if (k === 'digests') return [k, digestsOf('r8')];
    return [k, moved(v)];
  }));
};

/** `edit` writes the times of the first release: they are moved after it. `back`: when production had the first one again. */
export function newerFacts({ id, items = [], commit, edit, back = null }) {
  const facts = moved(releaseFacts(edit));
  const again = back === null ? [] : [{ environment: 'production', digests: digestsOf('r7'), at: at(back + LATER), ref: `run/${3000 + back}` }];
  return { ...facts, id, ref: `release/${id}`, items, commit, previous: digestsOf('r7'), observations: [...facts.observations, ...again] };
}

const production = (minute, more) => resultOf('release', minute, { kind: 'verify', environment: 'production', ...more });
const upTo = (minute) => (f) => { for (const list of ['deployments', 'observations', 'tests', 'decisions']) f[list] = f[list].filter((x) => x.at <= at(minute)); };
const ended = (more) => (f) => { upTo(105)(f); more(f); };
const bad = (what) => ({ from: 'later', live: true, edit: (f) => { f.tests.push(production(200, RESULTS[what])); }, exit: what === 'failed' ? 1 : 2 });

/**
 * What the newer release is. `exit` is the answer because of it. Without one it is no answer, and what
 * stands against the first release decides. `live`: it was live before the last thing that is said of it.
 */
const NEWER = {
  'does not exist': null,
  'holds the change': { from: 'later', exit: 0 },
  'holds it, and is not live yet': { from: 'later', edit: upTo(130) },
  'holds it, and was rejected': { from: 'later', edit: ended((f) => { f.decisions.push({ kind: 'rejected', environment: 'acceptance', enforcement: 'enforced', by: person('1001'), at: at(110), ref: 'approval/110' }); }) },
  'holds it, and was replaced before it was live': { from: 'later', edit: ended((f) => { f.successors.push({ at: at(110), ref: 'release/r-9999' }); }) },
  'holds it, and was rolled back': { from: 'later', edit: (f) => { upTo(151)(f); f.tests.push(production(152, { status: 'fail' })); }, back: 160 },
  'holds it, and failed too': bad('failed'),
  'holds it, and skipped a test': bad('skipped'),
  'holds it, and could not be measured': bad('unmeasured'),
  'holds it, and ran no test': bad('none ran'),
  'holds it, and one of its results is gone': { ...bad('passed'), gone: true },
  'took the change back': { from: 'reverted' },
  'has other work on the lines of the change': { from: 'repaired', exit: 2 },
  'is of another branch': { from: 'other' },
  'holds only a part of it': { from: 'inPart', exit: 2 },
  'was built from a commit that is not there': { from: 'nowhere', exit: 2 },
};

/** What stands against the first release, and the exit code while nothing answers it. */
const FIRST = { 'a test failed': 1, 'a result was deleted': 2 };

/** The task of history.mjs, with its last commit and its merge in the real repository. */
export const taskOf = (commits, edit) => taskFacts((f) => {
  f.changes[0].merged.commit = commits.merge;
  for (const x of [...f.changes[0].heads, ...f.candidates, ...f.tests]) if (x.commit === sha('two')) x.commit = commits.head;
  edit?.(f);
});

function rowOf({ first, newer, before, listed }, commits, n) {
  const [id, one, two] = [`ORD-${5000 + n}`, `r-${500 + 2 * n}`, `r-${501 + 2 * n}`];
  const how = NEWER[newer];
  const old = (edit) => ({ ...releaseFacts(edit), id: one, ref: `release/${one}`, items: [id], commit: commits.merge });
  const seen = old((f) => { f.tests.push(production(200, first === 'a test failed' ? { status: 'fail' } : {})); });
  const facts = { ...taskOf(commits), id };
  const next = (edit) => ({ release: two, facts: newerFacts({ id: two, items: listed ? [id] : [], commit: commits[how.from], edit, back: edit ? how.back : null }) });
  const good = how?.exit === 0;
  return {
    id, one, two, exitOfFirst: FIRST[first],
    title: `${first} in the first release; the newer one ${newer}${listed ? ', and lists the task' : ''}; the task was ${before}`,
    looks: [
      { release: one, facts: old() },
      ...(before === 'delivered' ? [{ task: id, facts }] : []),
      { release: one, facts: seen },
      ...(first === 'a result was deleted' ? [{ release: one, facts: old() }] : []),
      ...(how?.live ? [next()] : []),
      ...(how ? [next(how.edit)] : []),
      ...(how?.gone ? [next()] : []),
      { task: id, facts },
    ],
    expected: {
      exit: how?.exit ?? FIRST[first], state: good || before === 'delivered' ? 'delivered' : 'in_release', success: good,
      // A task that was delivered already keeps that step: the newer release answers for what came after.
      by: before === 'delivered' ? one : good ? two : null,
    },
  };
}

export function newerRows(commits, n = 0) {
  const rows = Object.keys(FIRST).flatMap((first) => Object.keys(NEWER).flatMap((newer) => ['in_release', 'delivered'].map((before) => ({ first, newer, before, listed: false }))));
  // The platform may also list the task among the items of the newer release: that alone proves nothing.
  const listed = Object.keys(NEWER).filter((n) => NEWER[n]).map((newer) => ({ first: 'a test failed', newer, before: 'in_release', listed: true }));
  return [...rows, ...listed].map((row) => rowOf(row, commits, n));
}

/**
 * A second change of the same task, merged after the first release went wrong, and what the newer release
 * was built from. All that the task merged counts: that one change took the other one back on purpose, or
 * that a part of the task is missing, looks the same from outside. Lines of the first change may be written
 * again by the second one, because that one is asked for as well.
 */
export function secondChangeIn(remote, first) {
  const { write, run, on } = sourceClone(remote);
  const merged = (name, start, files) => {
    on(`${name}-change`, start);
    write(files);
    on(name, start);
    run('merge', '-q', '--no-ff', '-m', 'merge', `${name}-change`);
    const merge = run('rev-parse', 'HEAD');
    run('push', '-q', 'origin', name);
    return merge;
  };
  const repair = merged('second-repair', first.merge, { 'order.txt': withLines({ ...CHANGE, 5: 'the change, repaired' }) });
  const other = merged('second-other', first.reverted, { 'other.txt': 'done in another way\n' });
  const again = merged('second-again', first.reverted, { 'order.txt': withLines(CHANGE), 'new.txt': 'new\n', 'other.txt': 'and more\n' });
  const oneBack = merged('second-one-back', first.merge, { 'order.txt': withLines({ 5: 'the change, repaired' }) });
  return {
    'repairs the first': { second: repair, from: repair, answer: 'yes' },
    'brings the first again after a revert': { second: again, from: again, answer: 'yes' },
    'does it in another way after a revert': { second: other, from: other, answer: 'no' },
    'takes one place of the first back': { second: oneBack, from: oneBack, answer: 'unknown' },
    'is not in the newer release': { second: repair, from: first.later, answer: 'no' },
  };
}
export const SECOND = ['repairs the first', 'brings the first again after a revert', 'does it in another way after a revert', 'takes one place of the first back', 'is not in the newer release'];

/** For each of `stories`, a change merged on top of what the newer release was built from. */
export function lateChangesIn(remote, stories) {
  const { run } = sourceClone(remote);
  const made = stories.map(({ later }, n) => {
    run('checkout', '-q', '--detach', later);
    run('commit', '-q', '--allow-empty', '-m', 'aside');
    run('rm', '-q', 'price.txt');
    run('commit', '-q', '-m', `late ${n}`);
    return run('rev-parse', 'HEAD');
  });
  run('push', '-q', 'origin', ...made.map((c, n) => `${c}:refs/heads/late-${n}`));
  return made;
}

/** The same facts, some minutes later. */
export function shifted(value, minutes) {
  if (Array.isArray(value)) return value.map((v) => shifted(v, minutes));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === 'at' ? new Date(Date.parse(v) + minutes * 60_000).toISOString().replace('.000Z', 'Z') : shifted(v, minutes)]));
}

/** One more change of the task, merged at that minute. */
export const withChange = (facts, commit, minute) => ({
  ...facts,
  changes: [...facts.changes, { at: at(210), ref: 'change/400', closed: null, heads: [{ commit: sha(`second-${facts.id}`), at: at(210) }], bases: [{ tree: sha('tree-second'), at: at(210) }], merged: { commit, at: at(minute) } }],
});

export async function look(p, root, { release, task, facts }) {
  if (release && facts) p.state.releases[release] = facts;
  if (task && facts) p.state.tasks[task] = facts;
  return reconcile(p.ctx(root), { release, task });
}
