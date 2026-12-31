#!/usr/bin/env node
/**
 * Before old code is changed: is there one choice with its evidence, and was the old behaviour recorded first?
 *
 *   node check-modernisation.mjs assessment <review.json> --app <folder>
 *   node check-modernisation.mjs baseline <plan.json> --runs <runs.json>
 *
 * assessment: a review.v1 whose `metrics` hold "disposition" (keep, rehost, replatform, refactor, rearchitect, replace or
 * retire) and "alternatives" (a list). Each finding points at a file that is there, or at a command with its output.
 * baseline: a plan.v1 whose first wave holds only tasks with an id that starts with "baseline", and a gate with
 * "testCommand". runs.json, inside the repository:
 * { "baseCommit": "<sha>", "started": ["<task id>"], "runs": [{ "command": "...", "commit": "<sha>", "exitCode": 0 }] }
 * A task of a later wave may start only after that command passed on the commit before the change.
 * Exit 0: in order. 1: the finding is named. 2: could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

import { runGit } from '../lib/safe-git.mjs';

const CHOICES = ['keep', 'rehost', 'replatform', 'refactor', 'rearchitect', 'replace', 'retire'];
const LARGE = ['rearchitect', 'replace'];
const MANIFEST = /^(package\.json|pyproject\.toml|requirements\.txt|setup\.py|go\.mod|Cargo\.toml|pom\.xml|build\.gradle(\.kts)?|Gemfile|composer\.json|mix\.exs|CMakeLists\.txt|Makefile|pubspec\.yaml|Package\.swift|.+\.(csproj|vbproj|fsproj|sln))$/;
const SHA = /^[0-9a-f]{7,64}$/;
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const text = (v) => typeof v === 'string' && v.trim() !== '';
const unread = (s) => { console.error(`could not measure: ${oneLine(s)}`); return 2; };
const answer = (found, clean) => { for (const f of found.length ? found : [clean]) console.log(oneLine(f)); return found.length ? 1 : 0; };

/** Does the evidence point at something? A file inside the application, or a command with what it printed. */
function points(app, e) {
  if (e?.kind === 'command' || e?.kind === 'measurement') return text(e.ref) && text(e.excerpt);
  if (e?.kind !== 'file' || !text(e.ref)) return false;
  const at = path.resolve(app, e.ref.replace(/:\d+(-\d+)?$/, ''));
  return (at === app || at.startsWith(app + path.sep)) && fs.existsSync(at);
}

/** Is there a build file in the folder, or one folder below it? */
function detected(app) {
  const top = fs.readdirSync(app, { withFileTypes: true });
  const below = top.filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules');
  return [...top.map((e) => e.name), ...below.flatMap((e) => fs.readdirSync(path.join(app, e.name)))].some((n) => MANIFEST.test(n));
}

function assessment(file, app) {
  const review = json(file);
  if (review?.schema !== 'review.v1' || !Array.isArray(review.findings)) return unread('the assessment is not a review.v1');
  if (!detected(app)) return unread('stack-not-detected: no build file and no list of dependencies that this script knows');
  const { disposition, alternatives } = review.metrics ?? {};
  const others = new Set((Array.isArray(alternatives) ? alternatives : []).filter((a) => text(a) && a !== disposition));
  const found = [
    ...(CHOICES.includes(disposition) ? [] : [`metrics.disposition must be one of ${CHOICES.join(', ')}`]),
    ...(LARGE.includes(disposition) && others.size < 2 ? [`${disposition} was chosen, and the alternatives considered are ${others.size}: it needs two`] : []),
    ...(review.findings.length ? [] : ['no finding supports the choice']),
    ...review.findings.filter((f) => !(f?.evidence ?? []).some((e) => points(app, e))).map((f) => `the finding ${f?.id} points at no file that is there, and at no command with its output`),
  ];
  return answer(found, `One choice, ${disposition}, and ${review.findings.length} findings that point at something. Whether the choice is right is for a person.`);
}

function onThisHistory(dir, commit) {
  try { return runGit(dir, ['merge-base', commit, 'HEAD']).trim() === runGit(dir, ['rev-parse', `${commit}^{commit}`]).trim(); } catch { return false; }
}

function baseline(file, runsFile) {
  const waves = json(file)?.waves;
  const { baseCommit, started = [], runs } = json(runsFile) ?? {};
  if (!Array.isArray(waves) || !waves.length) return unread('the plan has no wave');
  if (!SHA.test(baseCommit ?? '') || !Array.isArray(runs) || !Array.isArray(started)) return unread('the runs file needs baseCommit, started and runs');
  if (runs.some((r) => !SHA.test(r?.commit ?? ''))) return unread('a run names no commit');
  const dir = path.dirname(path.resolve(runsFile));
  runGit(dir, ['rev-parse', 'HEAD']); // with no repository here nothing below can be answered
  const [first, ...later] = waves;
  const command = first.gate?.testCommand;
  const passing = runs.filter((r) => r.command === command && r.exitCode === 0);
  const strangers = passing.filter((r) => !onThisHistory(dir, r.commit));
  const good = passing.some((r) => (r.commit.startsWith(baseCommit) || baseCommit.startsWith(r.commit)) && !strangers.includes(r));
  const early = good ? [] : later.flatMap((w) => w.tasks ?? []).filter((t) => started.includes(t.id));
  const base = baseCommit.slice(0, 12);
  const found = [
    ...(first.tasks ?? []).filter((t) => !String(t.id).startsWith('baseline')).map((t) => `${t.id} is in the first wave, which only records the old behaviour`),
    ...(text(command) ? [] : ['the gate of the first wave names no testCommand']),
    ...strangers.map((r) => `baseline-not-on-this-history: the run on ${r.commit.slice(0, 12)}`),
    ...early.map((t) => `${t.id} was started, and the baseline has no passing run on ${base}`),
  ];
  return answer(found, good ? `The baseline is recorded as passed on ${base}, before the change. This script did not run it: it read the runs file, which somebody wrote. It says nothing about behaviour that no test of it reaches.` : 'The baseline has not passed yet, and no later task was started.');
}

function main([verb, file, flag, other, ...rest]) {
  const wants = { assessment: '--app', baseline: '--runs' }[verb];
  if (!wants || !file || flag !== wants || !other || rest.length) { console.error('usage: check-modernisation.mjs assessment <review.json> --app <folder> | baseline <plan.json> --runs <runs.json>'); return 2; }
  return verb === 'assessment' ? assessment(file, path.resolve(other)) : baseline(file, other);
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e instanceof SyntaxError ? 'a file is not JSON' : e.syscall && e.path ? `a file cannot be read (${e.code})` : 'git could not answer here'); }
