#!/usr/bin/env node
/**
 * Starts the packaged app and checks the hardening that exists only there. It reads exit codes and
 * files: a Windows program with a window has no reliable output.
 */
import { extractFile, listPackage } from '@electron/asar';
import { FuseState, FuseV1Options, getCurrentFuseWire } from '@electron/fuses';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { outputDirectory, programIn } from './package.mjs';

const BUDGET_MS = 60_000;
const program = programIn(outputDirectory());
const resources = process.platform === 'darwin' ? path.join(path.dirname(program), '..', 'Resources') : path.join(path.dirname(program), 'resources');

function start(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(program, args, { env: { ...process.env, ...env }, stdio: 'ignore' });
    const timer = setTimeout(() => child.kill('SIGKILL'), BUDGET_MS);
    child.on('error', (error) => { clearTimeout(timer); resolve(error.code); });
    child.on('exit', (code) => { clearTimeout(timer); resolve(code); });
  });
}

const problems = [];
const expect = (what, actual, expected) => {
  const good = actual === expected;
  if (!good) problems.push(what);
  console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${good ? '' : `: ${actual}, expected ${expected}`}`);
};

const wire = await getCurrentFuseWire(program);
for (const [name, state] of [
  ['RunAsNode', FuseState.DISABLE], ['EnableNodeOptionsEnvironmentVariable', FuseState.DISABLE], ['EnableNodeCliInspectArguments', FuseState.DISABLE],
  ['GrantFileProtocolExtraPrivileges', FuseState.DISABLE], ['OnlyLoadAppFromAsar', FuseState.ENABLE], ['EnableEmbeddedAsarIntegrityValidation', FuseState.ENABLE],
]) expect(`fuse ${name}`, wire[FuseV1Options[name]], state);

const archive = path.join(resources, 'app.asar');
const extra = listPackage(archive, {}).map((f) => f.replaceAll('\\', '/')).filter((f) => f !== '/package.json' && f !== '/src' && !f.startsWith('/src/'));
expect('only src/ and package.json are inside', extra.join(' '), '');
expect('no runtime dependency inside', JSON.parse(extractFile(archive, 'package.json').toString('utf8')).dependencies, undefined);
for (const file of ['LICENSE', 'LICENSES.chromium.html', 'LICENSE.foundry.txt', 'THIRD-PARTY-NOTICES.md']) expect(`${file} is beside the app`, existsSync(path.join(outputDirectory(), file)), true);

expect('it starts, shows its page and leaves', await start(['--self-check']), 0);
expect('it refuses a debugger port', await start(['--remote-debugging-port=0', '--self-check']), 3);
expect('it refuses the same with one dash', await start(['-remote-debugging-port=0', '--self-check']), 3);
expect('it does not run as plain Node.js', await start(['--self-check'], { ELECTRON_RUN_AS_NODE: '1' }), 0);

if (problems.length > 0) { console.error(`${problems.length} problem(s)`); process.exitCode = 1; }
