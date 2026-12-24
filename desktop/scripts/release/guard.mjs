#!/usr/bin/env node
/**
 * The checks before anything is built for a release: the tag is annotated, on main, agrees with
 * package.json, has notes, and the environment it releases from asks a person first. A dry run goes
 * through the same checks on a tag it makes for itself and never pushes; there, being off main or
 * without a reviewer is a warning, and the job that needs the environment is skipped.
 *
 * Prints release, approval, version, channel, name, slug and file as `key=value`, for GITHUB_OUTPUT.
 * Exit 0: all well. 1: a rule is broken. 2: could not measure.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP } from '../../src/core/identity.mjs';
import { Broken, checkVersion, PREFIX, readNotes } from './version.mjs';

const HERE = fileURLToPath(new URL('../../', import.meta.url));
const ENVIRONMENT = 'desktop-release';

function reviewersAsked(run, repository) {
  try {
    return Number(run('gh', ['api', `repos/${repository}/environments/${ENVIRONMENT}`, '--jq', '[.protection_rules[] | select(.type == "required_reviewers")] | length'])) > 0;
  } catch { return false; }
}

function onMain(run, sha) {
  try { run('git', ['-C', HERE, 'merge-base', '--is-ancestor', sha, 'origin/main']); return true; } catch { return false; }
}

export function guard({ releasing, refName, packaged, sha, repository, run, warn }) {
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
  const approval = reviewersAsked(run, repository);
  if (!approval) refuse(`the environment ${ENVIRONMENT} has no required reviewer`);
  return { release: releasing, approval, version, channel, name: APP.name, slug: APP.slug, file: APP.file };
}

const run = (program, args) => execFileSync(program, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

function main(env) {
  try {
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

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.env);
