#!/usr/bin/env node
/**
 * The commands of one TypeScript or JavaScript package, read from its own files, for the agent
 * typescript-engineer. Node standard library only, no network; it runs nothing and writes nothing.
 *
 *   node commands.mjs [--json]     in the directory of the package
 *
 * It names the package manager (the "packageManager" field, "devEngines", or the nearest lockfile), the
 * scripts the package has for types, lint, test and build, the test runner, and how to run one test file.
 * A tool is started from the project's own packages only: `npm exec` would otherwise download one that is
 * missing when no person is at the terminal (docs.npmjs.com, npm exec, read 2026-12-25), hence `--no`.
 *
 * EXIT CODES  0 everything asked was found, 2 something could not be told (each is a line "cannot tell").
 */

import fs from 'node:fs';
import path from 'node:path';

import { readJson, readJsonc, upwards } from './project.mjs';

const LOCKFILES = { 'package-lock.json': 'npm', 'npm-shrinkwrap.json': 'npm', 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'bun.lockb': 'bun' };
/** How each package manager starts a tool the project has installed, and nothing else. */
const LOCAL = { npm: 'npm exec --no --', pnpm: 'pnpm exec', yarn: 'yarn run', bun: 'bun run' };
const SCRIPTS = { typecheck: ['typecheck', 'type-check', 'check-types', 'check:types'], lint: ['lint'], test: ['test'], build: ['build'] };

const word = (name) => new RegExp(`(?:^|[\\s/])${name}(?=\\s|$)`);
const NODE_TEST = /(?:^|\s)node\s(?:[^&|;]*\s)?--test(?=\s|$)/;
/** `one` is what follows the project's own tool; node and bun are not packages, so they are whole commands. */
const RUNNERS = {
  'node:test': { in: NODE_TEST, whole: (script) => `${nodeOptions(script)} {file}` },
  'bun test': { in: /(?:^|\s)bun test(?=\s|$)/, whole: () => 'bun test ./{file}' },
  vitest: { in: word('vitest'), one: 'vitest run {file}' },
  jest: { in: word('jest'), one: 'jest --runTestsByPath {file}' },
  mocha: { in: word('mocha'), one: 'mocha {file}' },
  ava: { in: word('ava'), one: 'ava {file}' },
};

const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** `node … --test` with its options and without its files: a loader such as `--import x` has to stay. */
function nodeOptions(script) {
  const part = script.split(/&&|\|\||[;|]/).find((s) => NODE_TEST.test(s)) ?? 'node --test';
  const words = part.slice(part.search(/(?:^|\s)node\s/)).trim().match(/"[^"]*"|'[^']*'|\S+/g);
  const takesValue = /^(?:-r|-C|--(?:import|require|loader|experimental-loader|conditions|test-(?!only$|force-exit$|update-snapshots$)[a-z-]+))$/;
  return words.filter((w, i) => i === 0 || w.startsWith('-') || takesValue.test(words[i - 1])).join(' ');
}

function packageManager(dirs) {
  for (const dir of dirs) {
    const doc = readJson(path.join(dir, 'package.json')).doc ?? {};
    const declared = /^(npm|pnpm|yarn|bun)@/.exec(text(doc.packageManager) ?? '')?.[1] ?? [doc.devEngines?.packageManager ?? []].flat().map((m) => m?.name).find((n) => Object.hasOwn(LOCAL, n));
    const locks = Object.keys(LOCKFILES).filter((name) => isFile(path.join(dir, name)));
    const names = new Set([...(declared ? [declared] : []), ...locks.map((l) => LOCKFILES[l])]);
    if (names.size > 1) return { problem: `the package manager: ${[declared && `package.json says ${declared}`, ...locks].filter(Boolean).join(', ')}` };
    if (names.size === 1) return { name: [...names][0], from: declared ? 'package.json' : locks[0] };
  }
  return { name: 'npm', from: 'default: no lockfile and no "packageManager"' };
}

function testRunner(scripts, dependencies) {
  const named = (s) => Object.keys(RUNNERS).filter((name) => RUNNERS[name].in.test(s));
  const tests = [text(scripts.test), ...Object.keys(scripts).filter((k) => k.startsWith('test:')).sort().map((k) => text(scripts[k]))].filter(Boolean);
  for (const script of tests) {
    const names = named(script);
    if (names.length === 1) return { name: names[0], from: 'scripts', script };
    if (names.length > 1) return { problem: `the test runner: one script starts ${names.join(' and ')}` };
  }
  const installed = Object.keys(RUNNERS).filter((name) => Object.hasOwn(dependencies, name));
  if (installed.length === 1) return { name: installed[0], from: 'dependencies', script: '' };
  return { problem: `the test runner: ${installed.length ? `${installed.join(' and ')} are installed and no test script names one` : 'no test script and no dependency names one this script knows'}` };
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
  const typescript = dirs.map((d) => text(readJson(path.join(d, 'node_modules', 'typescript', 'package.json')).doc?.version)).find(Boolean) ?? null;
  const manager = packageManager(dirs);
  if (manager.problem) return { angular, typescript, unknown: [manager.problem] };

  const local = LOCAL[manager.name];
  const commands = {};
  const unknown = [];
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
    const { whole, one } = RUNNERS[runner.name];
    commands.testFile = { command: whole ? whole(runner.script) : `${local} ${one}` };
  }
  return { angular, typescript, packageManager: manager, ...(runner.problem ? {} : { testRunner: { name: runner.name, from: runner.from } }), commands, unknown };
}

const LABELS = { typecheck: 'types', lint: 'lint', test: 'all tests', testFile: 'one test file', build: 'build' };

function shown(r) {
  const line = (label, value) => `${label.padEnd(16)}${value}`;
  return [
    ...(r.angular ? [line('Angular', 'yes: this package belongs to angular-engineer')] : []),
    ...(r.packageManager ? [line('package manager', `${r.packageManager.name} (${r.packageManager.from})`)] : []),
    ...(r.packageManager ? [line('TypeScript', r.typescript ?? 'not installed')] : []),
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
