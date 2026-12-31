#!/usr/bin/env node
/**
 * The commands of one TypeScript or JavaScript package, read from its own files, for the agent
 * typescript-engineer. Node standard library only, no network; it runs nothing and writes nothing.
 *
 *   node commands.mjs [--json]     in the directory of the package
 *
 * It names the package manager (the "packageManager" field, "devEngines", or the nearest lockfile), the
 * scripts the package has for types, lint, test and build, the test runner, and how to run one test file.
 * What the files do not say is never filled in with a usual answer: no lockfile is not npm, and how to run one file is told
 * only when the options of the test script can be kept whole (test-file.mjs).
 * A tool is started from the project's own packages only: `npm exec` would otherwise download one that is
 * missing when no person is at the terminal (docs.npmjs.com, npm exec, read 2026-12-25), hence `--no`.
 *
 * EXIT CODES  0 everything asked was found, 2 something could not be told (each is a line "cannot tell").
 */

import fs from 'node:fs';
import path from 'node:path';

import { readJson, readJsonc, upwards } from './project.mjs';
import { RUNNER_NAMES, oneFile, runnersIn } from './test-file.mjs';
import { flat } from '../../lib/printable.mjs';

const LOCKFILES = { 'package-lock.json': 'npm', 'npm-shrinkwrap.json': 'npm', 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'bun.lockb': 'bun' };
/** How each package manager starts a tool the project has installed, and nothing else. */
const LOCAL = { npm: 'npm exec --no --', pnpm: 'pnpm exec', yarn: 'yarn run', bun: 'bun run' };
const SCRIPTS = { typecheck: ['typecheck', 'type-check', 'check-types', 'check:types'], lint: ['lint'], test: ['test'], build: ['build'] };

const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Every folder up to the root of the disk, as Node.js looks for a package. */
const above = (dir) => (path.dirname(dir) === dir ? [dir] : [dir, ...above(path.dirname(dir))]);

function packageManager(dirs) {
  for (const dir of dirs) {
    const doc = readJson(path.join(dir, 'package.json')).doc ?? {};
    const declared = /^(npm|pnpm|yarn|bun)@/.exec(text(doc.packageManager) ?? '')?.[1] ?? [doc.devEngines?.packageManager ?? []].flat().map((m) => m?.name).find((n) => Object.hasOwn(LOCAL, n));
    const locks = Object.keys(LOCKFILES).filter((name) => isFile(path.join(dir, name)));
    const names = new Set([...(declared ? [declared] : []), ...locks.map((l) => LOCKFILES[l])]);
    if (names.size > 1) return { problem: `the package manager: ${[declared && `package.json says ${declared}`, ...locks].filter(Boolean).join(', ')}` };
    if (names.size === 1) return { name: [...names][0], from: declared ? 'package.json' : locks[0] };
  }
  return { problem: 'the package manager: no lockfile and no "packageManager" here or above, up to the top of the repository' };
}

function testRunner(scripts, dependencies) {
  const tests = ['test', ...Object.keys(scripts).filter((k) => k.startsWith('test:')).sort()].filter((k) => text(scripts[k]));
  for (const key of tests) {
    const names = runnersIn(scripts[key]);
    if (names.length === 1) return { name: names[0], from: `script "${key}"`, key, script: text(scripts[key]) };
    if (names.length > 1) return { problem: `the test runner: one script starts ${names.join(' and ')}` };
  }
  if (tests.length) return { problem: 'the test runner: no test script names one this script knows' };
  const installed = RUNNER_NAMES.filter((name) => Object.hasOwn(dependencies, name));
  if (installed.length === 1) return { name: installed[0], from: 'dependencies', script: '' };
  return { problem: `the test runner: ${installed.length ? `${installed.join(' and ')} are installed and there is no test script` : 'no test script and no dependency names one this script knows'}` };
}

/** { version }, null when it is not installed, or { problem }: Yarn may keep packages with no node_modules (Plug'n'Play). */
function typescriptOf(dir, dependencies) {
  const dirs = above(dir);
  const version = dirs.map((d) => text(readJson(path.join(d, 'node_modules', 'typescript', 'package.json')).doc?.version)).find(Boolean) ?? null;
  if (version || !dirs.some((d) => isFile(path.join(d, '.pnp.cjs')))) return { version };
  const range = text(dependencies.typescript);
  return { version, problem: `the installed TypeScript version: Yarn keeps the packages without node_modules here, and package.json ${range ? `asks for ${range}` : 'does not list typescript'}` };
}

/** Types when package.json has no script for them. A file with references checks nothing unless it is built. */
function typesWithoutScript(dir, local) {
  const { doc, missing, problem } = readJsonc(path.join(dir, 'tsconfig.json'));
  if (!doc) return { problem: `how types are checked: ${missing ? 'no script and no tsconfig.json here' : problem}` };
  if (Array.isArray(doc.references) && doc.references.length) return { command: `${local} tsc --build`, note: 'writes build output' };
  return { command: `${local} tsc --noEmit` };
}

function commandsOf(dir) {
  const { doc, missing, problem } = readJson(path.join(dir, 'package.json'));
  if (!doc) return { unknown: [missing ? 'package.json is not here' : problem] };
  const dirs = upwards(dir);
  const scripts = doc.scripts ?? {};
  const dependencies = { ...doc.peerDependencies, ...doc.dependencies, ...doc.devDependencies };
  const angular = Object.hasOwn(dependencies, '@angular/core');
  const { version: typescript, problem: hidden } = typescriptOf(dir, dependencies);
  const manager = packageManager(dirs);
  if (manager.problem) return { angular, typescript, unknown: [manager.problem, ...(hidden ? [hidden] : [])] };

  const local = LOCAL[manager.name];
  const commands = {};
  const unknown = hidden ? [hidden] : [];
  for (const [kind, names] of Object.entries(SCRIPTS)) {
    const name = names.find((n) => text(scripts[n]));
    if (name) commands[kind] = { command: `${manager.name} run ${name}`, script: text(scripts[name]) };
  }
  if (!commands.typecheck) {
    const types = typesWithoutScript(dir, local);
    if (types.problem) unknown.push(types.problem);
    else commands.typecheck = types;
  }
  const runner = testRunner(scripts, dependencies);
  if (runner.problem) unknown.push(runner.problem);
  else {
    const { command, problem: gap } = oneFile(runner.name, runner.script, local);
    const before = `pre${runner.key}`;
    if (gap) unknown.push(`how to run one test file: ${gap}`);
    else commands.testFile = { command, ...(text(scripts[before]) ? { note: `without "${before}", which the ${runner.key} script runs first` } : {}) };
  }
  return { angular, typescript, packageManager: manager, ...(runner.problem ? {} : { testRunner: { name: runner.name, from: runner.from } }), commands, unknown };
}

const LABELS = { typecheck: 'types', lint: 'lint', test: 'all tests', testFile: 'one test file', build: 'build' };

const hiddenIn = (r) => r.unknown.some((u) => u.startsWith('the installed TypeScript version'));

function shown(r) {
  // One line for each answer: a line break inside a script must not start a line of its own.
  const line = (label, value) => `${label.padEnd(16)}${flat(value)}`;
  return [
    ...(r.angular ? [line('Angular', 'yes: this package belongs to angular-engineer')] : []),
    ...(r.packageManager ? [line('package manager', `${r.packageManager.name} (${r.packageManager.from})`)] : []),
    ...(r.typescript || (r.packageManager && !hiddenIn(r)) ? [line('TypeScript', r.typescript ?? 'not installed')] : []),
    ...(r.testRunner ? [line('test runner', `${r.testRunner.name} (${r.testRunner.from})`)] : []),
    ...Object.entries(LABELS).filter(([k]) => r.commands?.[k]).map(([k, label]) => {
      const { command, script, note } = r.commands[k];
      return line(label, `${command}${script ? `    # ${script}` : ''}${note ? `    # ${note}` : ''}`);
    }),
    ...r.unknown.map((u) => line('cannot tell', u)),
  ].join('\n');
}

const args = process.argv.slice(2);
const usage = args.some((a) => a !== '--json');
const answer = usage ? { unknown: ['usage: commands.mjs [--json], in the directory of the package'] } : commandsOf(process.cwd());
console.log(args.includes('--json') ? JSON.stringify(answer, null, 2) : shown(answer));
process.exitCode = answer.unknown.length ? 2 : 0;
