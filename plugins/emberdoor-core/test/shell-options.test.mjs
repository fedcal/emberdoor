/**
 * bash takes its long options with one dash as with two, as long as no short option came before. Every reader of `-c` must see the
 * same text in both forms. The commands are texts that the gates judge; the only ones that run print a word.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { longOptions } from '../lib/shell-options.mjs';
import { judgeShellWrites } from '../lib/shell-writes.mjs';
import { placedCommands } from '../lib/placed-commands.mjs';
import { shellTextIn } from '../lib/program-calls.mjs';
import { commandEvents } from '../lib/shell-run.mjs';
import { mayChange } from '../lib/tree-change.mjs';
import { gateTools as kernel } from '../lib/test-authorization.mjs';
import { loadPrograms } from '../lib/test-authorization/programs.mjs';
import { ALWAYS_PROTECTED } from '../lib/write-rules.mjs';
import { runsIn } from './authorization-fixture.mjs';

const HERE = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-options-')));
process.on('exit', () => fs.rmSync(HERE, { recursive: true, force: true }));
const LEADS = ['--rcfile f', '--init-file f', '--norc', '--noprofile', '--noprofile --norc', '--login', '--posix', '--norc --rcfile f', '--restricted', '--noediting'];
const oneDash = (lead) => lead.replaceAll('--', '-');
const programs = loadPrograms();
const policy = { root: HERE, chain: [HERE], cfg: { protectedPaths: [...ALWAYS_PROTECTED, 'kept.txt'], secretScan: false } };

const READERS = {
  'programs of a test': (c) => runsIn(c, {}, programs, kernel).map(({ program, targets, problem }) => ({ program, targets, problem })),
  'files written': (c) => judgeShellWrites(c, { policy, stateRoot: HERE, cwd: HERE }),
  'commands in their folder': (c) => placedCommands(c, HERE).filter((p) => !/^(?:ba)?sh$/.test(p.name)),
  'checks that ran': (c) => commandEvents(c, { cwd: HERE }).map(({ command, ...event }) => event),
};
const INNER = ["nmap 192.0.2.5", 'echo x > kept.txt', 'cd a && rm b', 'npm test'];

test('with one dash or two, the text after -c is read the same', () => {
  const differ = [];
  let told = 0;
  for (const shell of ['bash', '/bin/bash', 'sh']) for (const lead of LEADS) for (const inner of INNER) for (const [name, read] of Object.entries(READERS)) {
    const two = JSON.stringify(read(`${shell} ${lead} -c '${inner}'`));
    const none = JSON.stringify(read('true'));
    told += two === none ? 0 : 1;
    if (JSON.stringify(read(`${shell} ${oneDash(lead)} -c '${inner}'`)) !== two) differ.push(`${name}: ${shell} ${oneDash(lead)} -c '${inner}'`);
  }
  assert.deepEqual(differ, []);
  assert.ok(told > 100, `the readers say something about these commands: ${told}`);
});

test('a program inside such a text is found, and a script behind the option is a script', () => {
  const text = "python3 -c 'import os'";
  assert.deepEqual(shellTextIn(['bash', '-norc', '-c', text]), shellTextIn(['bash', '--norc', '-c', text]));
  assert.equal(shellTextIn(['bash', '-norc', '-c', text]).length, 1);
  const where = { data: {}, places: null, cwd: HERE, expand: (a) => [a] };
  for (const lead of ['norc', 'noprofile', 'login']) assert.equal(mayChange({ name: 'bash', args: [`-${lead}`, 'x.sh'], operands: ['x.sh'] }, where), '', lead);
});

test('only the whole name counts, only before a short option, and only for bash', () => {
  const same = (name, args) => assert.deepEqual(longOptions(name, args), args, args.join(' '));
  assert.deepEqual(longOptions('bash', ['-norc', '-rcfile', '-c', '-x', '-norc', 'a']), ['--norc', '--rcfile', '-c', '-x', '-norc', 'a']);
  for (const args of [['-rcfil', 'f'], ['-rcfile=f'], ['-x', '-norc'], ['a.sh', '-norc'], ['-c', '-norc'], [], ['-l'], ['--', '-norc']]) same('bash', args);
  for (const name of ['zsh', 'ksh', 'dash', 'fish']) same(name, ['-norc', '-c', 'x']);
});

test('everyday commands of a shell stay free', () => {
  const quiet = ["bash -lc 'npm test'", "bash -login -c 'npm run build'", 'bash -norc scripts/build.sh', 'bash -x scripts/build.sh', "bash -euo pipefail -c 'ls | wc -l'", 'bash --noprofile --norc -e ci.sh',
    'bash -noprofile -norc -c "git status"', 'bash -version', 'bash -help', 'sh -c "echo done"', "bash -rcfile ~/.bashrc -c 'nmap --help'", 'bash -rcfile ~/.bashrc'];
  for (const c of quiet) {
    assert.deepEqual(runsIn(c, {}, programs, kernel).filter((r) => r.problem), [], c);
    const found = judgeShellWrites(c, { policy, stateRoot: HERE, cwd: HERE });
    assert.deepEqual(found, judgeShellWrites('ls', { policy, stateRoot: HERE, cwd: HERE }), c);
  }
});

test('the bash of this computer does what the reader says', { skip: process.platform === 'win32' && 'no bash to count on' }, (t) => {
  fs.writeFileSync(path.join(HERE, 'f'), ':\n');
  const ran = (...args) => spawnSync('bash', args, { encoding: 'utf8', cwd: HERE, input: '' });
  if (ran('-c', 'echo told').error) { t.skip('no bash here'); return; }
  for (const lead of ['--rcfile f', '--init-file f', '--norc', '--noprofile --norc', '--login', '--posix']) assert.match(ran(...oneDash(lead).split(' '), '-c', 'echo told').stdout, /told/, lead);
  assert.doesNotMatch(ran('-x', '-norc', '-c', 'echo told').stdout, /told/, 'behind a short option it is a group of letters');
});
