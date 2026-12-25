#!/usr/bin/env node
/**
 * The checks before anything is built for a release: the tag is annotated, on main, agrees with
 * package.json, has notes, and the environment it releases from asks a person first. A dry run goes
 * through the same checks on a tag it makes for itself and never pushes; there, being off main or
 * without a reviewer is a warning, and the job that needs the environment is skipped.
 *
 * `guard.mjs environment` checks the environment only, for the workflow that changes a manifest.
 *
 * Prints release, approval, version, channel, name, slug and file as `key=value`, for GITHUB_OUTPUT.
 * Exit 0: all well. 1: a rule is broken. 2: could not measure.
 */
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP } from '../../src/core/identity.mjs';
import { readSwitches } from '../../src/core/switches.mjs';
import { Broken, checkVersion, PREFIX, readNotes } from './version.mjs';

const HERE = fileURLToPath(new URL('../../', import.meta.url));
const ENVIRONMENT = 'desktop-release';

/**
 * The engine runs a program of Anthropic's, and is not published before Anthropic has said that it may be (ADR-0014,
 * section 7). This file of the app says so: { "allows": true, "answeredOn": "YYYY-MM-DD", "answer": "what was said" }
 * The date is a day that has come, and the answer is at least five words.
 */
export const ANSWER = 'docs/anthropic-answer.json';

/** A day of the calendar, not after today (UTC). */
function pastDay(text) {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null;
  return at !== null && !Number.isNaN(at.getTime()) && at.toISOString().startsWith(text) && at.getTime() <= Date.now();
}
const saysSomething = (text) => typeof text === 'string' && (text.match(/\p{L}{2,}/gu) ?? []).length >= 5;

function answered(root) {
  try {
    const file = path.join(root, ANSWER);
    if (!lstatSync(file).isFile()) return false;
    const { allows, answeredOn, answer } = JSON.parse(readFileSync(file, 'utf8'));
    return allows === true && pastDay(answeredOn) && saysSomething(answer);
  } catch { return false; }
}

/** Null, or why the switches of this checkout cannot be released. Only the committed ones count. */
export function waitsForAnswer(root) {
  const on = readSwitches(JSON.parse(readFileSync(path.join(root, 'src', 'data', 'switches.json'), 'utf8')));
  return on.engine && !answered(root) ? `the switch engine is on, and no file ${ANSWER} names an answer of Anthropic that allows it` : null;
}

function reviewersAsked(run, repository) {
  try {
    return Number(run('gh', ['api', `repos/${repository}/environments/${ENVIRONMENT}`, '--jq', '[.protection_rules[] | select(.type == "required_reviewers")] | length'])) > 0;
  } catch { return false; }
}

/** Only what is on main, or a tag of the app, may use the key: otherwise any branch could bring its own scripts to it. */
const MAY_USE = ['branch main', `tag ${PREFIX}*`];
function onlyOurs(run, repository) {
  const ask = (rest, filter) => String(run('gh', ['api', `repos/${repository}/environments/${ENVIRONMENT}${rest}`, '--jq', filter])).trim();
  try {
    if (ask('', '.deployment_branch_policy.custom_branch_policies') !== 'true') return false;
    return ask('/deployment-branch-policies', '.branch_policies[] | .type + " " + .name').split('\n').sort().join() === MAY_USE.join();
  } catch { return false; }
}

/** What is wrong with the environment, one line each. */
function openIn(run, repository) {
  return [
    ...(reviewersAsked(run, repository) ? [] : [`the environment ${ENVIRONMENT} has no required reviewer`]),
    ...(onlyOurs(run, repository) ? [] : [`the environment ${ENVIRONMENT} is not limited to ${MAY_USE.join(' and ')}`]),
  ];
}

function onMain(run, sha) {
  try { run('git', ['-C', HERE, 'merge-base', '--is-ancestor', sha, 'origin/main']); return true; } catch { return false; }
}

export function guard({ releasing, refName, packaged, sha, repository, run, warn, root = HERE }) {
  const git = (...args) => run('git', ['-C', HERE, ...args]);
  const tag = releasing ? refName : `${PREFIX}${packaged}`;
  // The checkout may hold the tag as a plain commit: fetched again, it is what was pushed.
  if (releasing) git('fetch', '--force', '--tags', 'origin');
  else git('-c', 'user.name=dry-run', '-c', 'user.email=dry-run@example.com', 'tag', '-f', '-a', tag, '-m', 'dry run, never pushed');
  const refuse = (message) => { if (releasing) throw new Broken(message); warn(message); };
  if (!onMain(run, sha)) refuse('the commit is not on main');
  if (String(git('cat-file', '-t', `refs/tags/${tag}`)).trim() !== 'tag') throw new Broken('releases use annotated tags');
  const tags = String(git('tag', '--list', `${PREFIX}*`)).split('\n').filter(Boolean);
  const { version, channel } = checkVersion({ tag, packaged, tags });
  readNotes(version);
  const open = openIn(run, repository);
  open.forEach(refuse);
  // Refused in a dry run too: it uploads the packages it builds.
  const waiting = waitsForAnswer(root);
  if (waiting) throw new Broken(waiting);
  const approval = open.length === 0;
  return { release: releasing, approval, version, channel, name: APP.name, slug: APP.slug, file: APP.file };
}

const run = (program, args) => execFileSync(program, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

export function guardEnvironment({ repository, run }) {
  const [first] = openIn(run, repository);
  if (first) throw new Broken(first);
}

function main(env, what) {
  try {
    if (what === 'environment') { guardEnvironment({ repository: env.GITHUB_REPOSITORY, run }); return 0; }
    const { version: packaged } = JSON.parse(readFileSync(path.join(HERE, 'package.json'), 'utf8'));
    const warn = (message) => console.error(`::warning::dry run: ${message}. A release would stop here.`);
    const said = guard({ releasing: env.RELEASING === 'true', refName: env.GITHUB_REF_NAME, packaged, sha: env.GITHUB_SHA, repository: env.GITHUB_REPOSITORY, run, warn });
    console.log(Object.entries(said).map(([key, value]) => `${key}=${value}`).join('\n'));
    return 0;
  } catch (error) {
    console.error(`::error::${error.message}`);
    return error instanceof Broken ? 1 : 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.env, process.argv[2]);
