/**
 * Replaying what a real tool printed (ROADMAP M104). fixtures/review-packs/<pack>.json holds small projects, and
 * for each the arguments, exit code and output of the real tool, recorded in a container with no network. A
 * test makes the project again, puts a program of the same name on PATH that prints the recording, and runs the
 * pack through the command a person types. A tool marked `package` is a package of the project: its program is put in
 * node_modules instead. No test needs the tool or a network.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { readOutput } from '../../emberdoor-core/lib/stack-packs/tools.mjs';
import { cli, project, snapshot, tree } from '../../emberdoor-core/test/stack-pack-helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
/** The dated tables expire: a pack is judged on the day of the recording. */
const today = (recording) => ({ EMBERDOOR_TODAY: recording.recordedOn });

/** Windows starts only an .exe from PATH, and a recording is played by a script. There the output alone is read. */
export const NO_STAND_IN = process.platform === 'win32' ? 'a script cannot stand in for a program on Windows' : false;

export const readRecording = (id) => JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'review-packs', `${id}.json`), 'utf8'));
export const readPack = (id) => JSON.parse(fs.readFileSync(path.join(PLUGINS, 'emberdoor-dev', 'packs', `${id}.json`), 'utf8'));

/** The program: it answers only the arguments that were recorded, so a pack that changes them needs a new recording. */
const PLAYER = `#!${process.execPath}
const fs = require('node:fs'); const path = require('node:path');
const here = process.cwd(); const args = process.argv.slice(2);
const runs = JSON.parse(fs.readFileSync(path.join(__dirname, 'runs.json'), 'utf8'));
const same = (said, given) => said === given || (said.includes('{temp}') && new RegExp('^' + said.replace(/[.*+?^$()|[\\]\\\\]/g, '\\\\$&').replace('{temp}', '.*stack-tool-[^/]+') + '$').test(given));
const run = runs.find((r) => r.tool === path.basename(__filename, '.cjs') && r.args.length === args.length && r.args.every((a, i) => same(a.replaceAll('{project}', here), args[i])));
if (!run) { console.error('no recording for: ' + args.join(' ')); process.exit(99); }
process.stdout.write(run.stdout.replaceAll('{project}', here)); process.stderr.write(run.stderr.replaceAll('{project}', here));
process.exitCode = run.code;
`;

function player(recording, name) {
  const bin = tree({ 'runs.json': recording.cases[name].runs });
  for (const { name: tool } of recording.tools.filter((t) => !t.package)) fs.writeFileSync(path.join(bin, tool), PLAYER, { mode: 0o755 });
  return bin;
}

/** The tools that are packages of the project, as an install puts them there. */
function packages(recording, name) {
  return Object.fromEntries(recording.tools.filter((t) => t.package).flatMap(({ name: tool }) => {
    const home = `node_modules/${tool}`;
    return [[`${home}/package.json`, JSON.stringify({ name: tool, bin: { [tool]: `${tool}.cjs` } })], [`${home}/${tool}.cjs`, PLAYER], [`${home}/runs.json`, JSON.stringify(recording.cases[name].runs)]];
  }));
}

/**
 * PATH with git, which the kernel asks for the files of a project, and with nothing else of this machine: a real
 * cargo must not answer in place of the recording. Windows has no links without a right, and Git's own folder there.
 */
function onlyGitAnd(bin) {
  const name = process.platform === 'win32' ? 'git.exe' : 'git';
  const git = (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter).map((d) => path.join(d, name)).find((f) => fs.existsSync(f));
  if (!git) throw new Error('git is not on PATH');
  if (process.platform === 'win32') return [bin, path.dirname(git)].join(path.delimiter);
  fs.symlinkSync(git, path.join(bin, name));
  return bin;
}

function check(id, recording, name, bin, installed = {}) {
  const root = project({ ...recording.cases[name].files, ...installed });
  const before = snapshot(root);
  const found = onlyGitAnd(bin);
  const r = cli(root, ['stacks', 'check', id, '--json', '--plugins-dir', PLUGINS], { ...today(recording), VIRTUAL_ENV: '', DJANGO_SETTINGS_MODULE: '', ...(process.platform === 'win32' ? { Path: found, PATH: found } : { PATH: found }) });
  const report = JSON.parse(r.out).packs[0];
  const findings = report.findings.map((f) => [f.severity, `${f.location?.file}:${f.location?.line}`, f.title.split(': ')[0]]).sort((a, b) => a[1].localeCompare(b[1]));
  return { code: r.code, findings, said: r.err, item: (item) => report.items.find((i) => i.id === item), unchanged: JSON.stringify(before) === JSON.stringify(snapshot(root)) };
}

/** Run pack `id` on the recorded project `name`, with the recorded output of its tools. */
export const replay = (id, name, recording = readRecording(id)) => check(id, recording, name, player(recording, name), packages(recording, name));
/** The same with no such program on PATH or in node_modules. */
export const withoutTools = (id, name, recording = readRecording(id)) => check(id, recording, name, tree());

/** What scripts/<script> answers to `args` in a project with these files: its reasons, or true when it has none. */
export function answerOf(script, args, files, at = '.', env = {}) {
  const r = spawnSync(process.execPath, [path.join(PLUGINS, 'emberdoor-dev', 'scripts', script), ...args], { cwd: path.join(project(files), at), encoding: 'utf8', env: { ...process.env, CARGO_HOME: path.join(os.tmpdir(), 'no-cargo-home'), ...env } });
  const { unknown, findings } = JSON.parse(r.stdout);
  if (r.status !== (unknown.length ? 2 : findings.length ? 1 : 0)) throw new Error(`exit ${r.status} does not match the answer`);
  return unknown.length ? unknown.join('; ') : true;
}

/** What the pack reads in each recorded output, on any platform: [case, messages, looked, stopped]. */
export function readAll(id, tool, recording = readRecording(id)) {
  const { output } = readPack(id).stack.tools.find((t) => t.id === tool);
  return Object.entries(recording.cases).flatMap(([name, c]) => c.runs.map((run) => {
    const streams = [run.stdout, run.stderr].map((text) => readOutput(output, text.replaceAll('{project}', '/home/somebody/project')));
    const read = streams[(output.stream ?? 'stdout') === 'stdout' ? 0 : 1];
    return [name, read.messages.length, streams.some((s) => s.looked > 0), read.stopped !== null];
  }));
}
