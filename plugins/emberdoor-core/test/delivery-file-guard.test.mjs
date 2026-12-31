/**
 * REQ-DELIV-008: a write to the tenant file is always asked, at every enforcement level that is on,
 * whatever the project's own protected list says, and no override silences it. The file names the
 * programs a pipeline runs and the people who approve, so it is as sensitive as a workflow file.
 *
 * It is asked and not denied: a person edits it often, and Claude helping with it is the normal case.
 * The switchboard files (config, overrides, approvals) keep their own, stricter rule.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { makeRoot, overrideFor, runShell, runWrite, outcome, metricEvents } from './shell-corpus.mjs';
import { STATE_DIRS } from '../lib/names.mjs';

const FILE = ['.emberdoor', 'delivery.json'].join('/');
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
function root(options) {
  const dir = makeRoot(options);
  roots.push(dir);
  return dir;
}
const ask = (o, what) => {
  assert.equal(o.decision, 'ask', `${what}: ${JSON.stringify(o)}`);
  assert.equal(o.rule, 'protected-path', what);
  assert.match(o.reason, /what a pipeline runs|programs/, what);
};

const SHELL_WRITES = [
  ['bash', `echo '{}' > ${FILE}`],
  ['bash', `printf x >> ./${FILE}`],
  ['bash', `cp other.json ${FILE}`],
  ['bash', `sed -i s/a/b/ ${FILE}`],
  ['bash', `cd .emberdoor && echo x > delivery.json`],
  ['bash', `true && tee ${FILE} < other.json`],
  ['powershell', `Set-Content -Path ${FILE.replace('/', '\\')} -Value x`],
  ['powershell', `'x' | Out-File ${FILE}`],
];

describe('a write to the tenant file is asked', () => {
  for (const enforcement of ['gate', 'warn']) {
    test(`through Write and through the shell, at enforcement ${enforcement}`, async () => {
      const dir = root({ config: { enforcement } });
      ask(outcome(await runWrite(dir, FILE)), 'Write');
      for (const [shell, command] of SHELL_WRITES) ask(outcome(await runShell(dir, command, { shell })), command);
      assert.ok(metricEvents(dir).every((e) => e.kind !== 'gate_blocked'));
    });
  }

  test('a project list that does not name it, or that names something wider, changes nothing', async () => {
    for (const protectedPaths of [[], ['**/*.sql'], ['**/*.json']]) {
      const dir = root({ config: { protectedPaths } });
      ask(outcome(await runWrite(dir, FILE)), `Write with ${JSON.stringify(protectedPaths)}`);
      ask(outcome(await runShell(dir, SHELL_WRITES[0][1])), `shell with ${JSON.stringify(protectedPaths)}`);
    }
  });

  test('a valid protected-path override does not silence it, and still works for another file', async () => {
    const dir = root({ overrides: [overrideFor('protected-path')] });
    ask(outcome(await runWrite(dir, FILE)), 'Write');
    ask(outcome(await runShell(dir, SHELL_WRITES[0][1])), 'shell');
    assert.equal(outcome(await runWrite(dir, '.github/workflows/new.yml')).decision, 'none');
    assert.equal(outcome(await runShell(dir, 'echo x > .github/workflows/new.yml')).decision, 'none');
  });

  test('one command that writes an ordinary protected file first and the tenant file second is asked, override or not', async () => {
    const dir = root({ overrides: [overrideFor('protected-path')] });
    ask(outcome(await runShell(dir, `echo x > .github/workflows/new.yml; echo x > ${FILE}`)), 'two files');
  });

  test('a file that cannot be told, in a command that holds the name of the tenant file, is asked, override or not', async () => {
    const held = [`F=${FILE}; echo x > "$(echo "$F" | cat)"`, `F=.github/workflows/new.yml; G=${FILE}; echo x > "$(echo "$F" "$G" | cut -d' ' -f2)"`,
      `echo x > .github/workflows/new.yml; F=${FILE}; echo x > "$(echo "$F" | cat)"`];
    for (const overrides of [[], [overrideFor('protected-path')]]) {
      const dir = root({ overrides });
      for (const command of held) {
        const o = outcome(await runShell(dir, command));
        assert.deepEqual([o.decision, o.rule], ['ask', 'protected-path'], `${command}: ${JSON.stringify(o)}`);
        assert.ok(o.reason.includes(FILE), o.reason);
        const skill = outcome(await runShell(dir, command, { event: 'PreSkillShellCommand' }));
        assert.equal(skill.decision, 'deny', command);
        assert.doesNotMatch(skill.reason, /overrides\.json/);
      }
    }
    const covered = root({ overrides: [overrideFor('protected-path')] });
    assert.equal(outcome(await runShell(covered, 'F=.github/workflows/new.yml; echo x > "$(echo "$F" | cat)"')).decision, 'none');
  });

  test('a command that was not judged whole is asked, override or not, and is offered none', async () => {
    const deep = (command) => Array.from({ length: 5 }).reduce((inner) => `sh -c ${JSON.stringify(inner)}`, command);
    // About 1.5 s of work: on a busy machine the clock of the gate can end first, and that stops it too.
    const many = Array.from({ length: 1200 }, (_, i) => `X=n${i}.a.b.c.d.e.f; `).join('');
    const commands = [deep(`echo x > ${FILE}`), deep('echo x > docs/a.md'), `${many}F=${FILE}; echo x > "$(echo "$F" | cat)"`];
    for (const overrides of [[], [overrideFor('protected-path')]]) {
      const dir = root({ overrides });
      for (const command of commands) {
        const o = outcome(await runShell(dir, command));
        const late = command.startsWith(many) && o.decision === 'deny' && /too large to judge in the time/.test(o.reason);
        if (!late) assert.deepEqual([o.decision, o.rule], ['ask', 'protected-path'], `${command.slice(0, 60)}: ${JSON.stringify(o)}`);
        assert.doesNotMatch(o.reason, /overrides\.json/);
        const skill = outcome(await runShell(dir, command, { event: 'PreSkillShellCommand' }));
        assert.equal(skill.decision, 'deny', command.slice(0, 60));
        assert.doesNotMatch(skill.reason, /overrides\.json/);
      }
    }
  });

  test('the reason offers no override for this file', async () => {
    const o = outcome(await runShell(root(), SHELL_WRITES[0][1], { event: 'PreSkillShellCommand' }));
    assert.equal(o.decision, 'deny', 'a command a skill injects cannot be asked');
    assert.doesNotMatch(o.reason, /overrides\.json/);
  });

  test('a link that leads to it is the same file', async (t) => {
    const dir = root();
    fs.writeFileSync(path.join(dir, ...FILE.split('/')), '{}');
    try { fs.symlinkSync(path.join(dir, ...FILE.split('/')), path.join(dir, 'link.json')); } catch (err) {
      if (['EPERM', 'EACCES', 'ENOSYS'].includes(err.code)) return t.skip('this account may not make links');
      throw err;
    }
    return ask(outcome(await runWrite(dir, 'link.json')), 'link');
  });
});

describe('what is not a write passes', () => {
  test('reading it, checking it and writing a file with a similar name', async () => {
    const dir = root();
    for (const command of [`cat ${FILE}`, `git diff ${FILE}`, 'emberdoor delivery check --online --json', `grep tenant ${FILE} > out.txt`]) {
      assert.equal(outcome(await runShell(dir, command)).decision, 'none', command);
    }
    for (const file of ['delivery.json', 'docs/delivery.json', '.emberdoor/delivery.json.example']) {
      assert.equal(outcome(await runWrite(dir, file)).decision, 'none', file);
    }
  });

  test('with every gate off nothing is asked', async () => {
    const dir = root({ config: { enforcement: 'off' } });
    assert.equal(outcome(await runWrite(dir, FILE)).decision, 'none');
    assert.equal(outcome(await runShell(dir, SHELL_WRITES[0][1])).decision, 'none');
  });
});

describe('a project that keeps its state folder under an earlier name', () => {
  for (const name of STATE_DIRS) {
    test(`its tenant file in ${name}/ is asked, override or not`, async () => {
      const file = `${name}/delivery.json`;
      const dir = root({ overrides: [overrideFor('protected-path')], config: { protectedPaths: [] } });
      // Its only state folder: beside another one, the write is refused as a second folder.
      if (name !== path.dirname(FILE)) fs.renameSync(path.join(dir, path.dirname(FILE)), path.join(dir, name));
      ask(outcome(await runWrite(dir, file)), `Write ${file}`);
      ask(outcome(await runShell(dir, `echo '{}' > ${file}`)), `shell ${file}`);
    });
  }
});

test('a value that the command may not have given does not hide the file', async () => {
  const dir = root();
  const [head, tail] = [FILE.slice(0, 5), FILE.slice(5)];
  for (const set of ['(b=x)', 'b=x true', 'false && b=x', "'b'=x"]) ask(outcome(await runShell(dir, `a=${head}; c=${tail}; ${set}; cp z "$a$b$c"`)), set);
});
