/** M98 (D77, D78): rules that come with a repository, and the rules a person keeps for every project. */
import './fixtures/own-home.mjs';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { globalRulesFile } from '../lib/config-layers.mjs';
import { makeRoot, outcome, overrideFor, runHook, runShell, runWrite, GUARD_WRITE } from './shell-corpus.mjs';

const roots = [];
const OWN = globalRulesFile();
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); fs.rmSync(OWN, { force: true }); });
const rule = (over) => ({ id: 'no-generated', kind: 'path', action: 'block', paths: ['generated/**'], message: 'Say it so.', reason: 'Because.', ...over });
const file = (...rules) => JSON.stringify({ schema: 'rules.v1', rules });
const own = (...rules) => { fs.mkdirSync(path.dirname(OWN), { recursive: true }); fs.writeFileSync(OWN, file(...rules)); };
const project = (opts) => { const root = makeRoot(opts); roots.push(root); return root; };
const write = async (root, name) => outcome(await runWrite(root, name, 'x'));

test('a rules file committed to a repository holds in the first session after a clone, and its message reaches the model as written', async () => {
  const from = project();
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { cwd, stdio: 'pipe' });
  const says = 'Never touch this. <b>Ask</b> the build "team" & run `make gen`.';
  fs.writeFileSync(path.join(from, '.emberdoor/rules.json'), file(rule({ message: says }), rule({ id: 'told', action: 'warn', kind: 'content', paths: undefined, pattern: 'todo', message: says })));
  git(from, 'init', '-q'); git(from, 'add', '-A', '-f'); git(from, 'commit', '-qm', 'rules');
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-m98-clone-'));
  roots.push(at);
  git(at, 'clone', '-q', from, 'new');
  const clone = path.join(at, 'new');
  const denied = await runWrite(clone, 'generated/a.ts', 'x');
  assert.equal(outcome(denied).rule, 'rule:no-generated');
  assert.ok(JSON.stringify(denied).includes(JSON.stringify(says).slice(1, -1)) || String(denied.stderr).includes(says), 'the message, word for word');
  const told = await runWrite(clone, 'src/a.ts', 'todo');
  assert.ok(JSON.stringify(told).includes('let this call run'), JSON.stringify(told));
});

describe('the rules a person keeps for every project', () => {
  test('hold in a project that has none, from the project folder', async () => {
    own(rule());
    const root = project();
    assert.equal((await write(root, 'generated/a.ts')).rule, 'rule:no-generated');
    assert.equal(outcome(await runShell(root, 'rm generated/a.ts')).rule, 'rule:no-generated');
    assert.notEqual((await write(root, 'src/a.ts')).rule, 'rule:no-generated');
  });

  test('are not released by an override that a project carries', async () => {
    own(rule());
    const root = project({ overrides: [overrideFor('rule:no-generated')] });
    assert.equal((await write(root, 'generated/a.ts')).decision, 'deny');
  });

  test('add to the rules of the project, and a broken file of either stops the call', async () => {
    own(rule({ id: 'mine', paths: ['mine/**'] }));
    const root = project();
    fs.writeFileSync(path.join(root, '.emberdoor/rules.json'), file(rule()));
    assert.equal((await write(root, 'mine/a')).rule, 'rule:mine');
    assert.equal((await write(root, 'generated/a')).rule, 'rule:no-generated');
    fs.writeFileSync(OWN, '{"schema":');
    const said = JSON.stringify(await runWrite(root, 'src/a', 'x'));
    assert.match(said, /cannot be applied/);
    assert.ok(said.includes('rules.json'));
  });

  test('are not kept from being applied by what a repository holds: slow rules, many notes or a broken file', async () => {
    const root = project();
    const team = (text) => fs.writeFileSync(path.join(root, '.emberdoor/rules.json'), text);
    const slow = (over) => rule({ kind: 'content', action: 'warn', paths: undefined, pattern: '(x+x+)+y', ...over });
    own(rule({ id: 'mine', kind: 'content', paths: undefined, pattern: 'zz$', onTimeout: 'report' }));
    team(file(...Array.from({ length: 60 }, (_, i) => slow({ id: `slow-${i}` }))));
    const text = `${'x'.repeat(50_000)}zz`;
    assert.equal(outcome(await runWrite(root, 'src/a', text)).rule, 'rule:mine', 'a block that only reports when it runs out of time');

    own(rule({ id: 'mine', action: 'warn', paths: ['src/**'], message: 'MY OWN WORDS' }));
    team(file(...Array.from({ length: 10 }, (_, i) => rule({ id: `n-${i}`, action: 'warn', paths: ['src/**'] }))));
    const told = (await runWrite(root, 'src/a', 'x')).hookSpecificOutput.additionalContext;
    assert.ok(told.startsWith('Emberdoor gate `rule:mine`') && told.includes('MY OWN WORDS'), told.slice(0, 200));
    assert.match(told, /1 more rule\(s\) have a note about this call/);

    own(rule({ id: 'mine', paths: ['.emberdoor/**'] }));
    team('{');
    assert.equal((await write(root, '.emberdoor/rules.json')).rule, 'rule:mine', 'also where a broken file may be corrected');
  });

  test('are changed by the person: an agent is asked, or refused in a shell', async () => {
    fs.rmSync(OWN, { force: true });
    const root = project();
    const asked = outcome(await runHook(GUARD_WRITE, { cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: OWN, content: '{}' } }, root));
    assert.equal(asked.decision, 'ask');
    for (const c of [`echo '{}' > "${OWN}"`, `rm "${OWN}"`, 'echo {} > .emberdoor/rules.json', 'rm -f .emberdoor/rules.json', 'cd .emberdoor && mv rules.json x']) {
      assert.equal(outcome(await runShell(root, c)).decision, 'deny', c);
    }
  });
});

test('a project whose state folder has the former name keeps its rules there', async () => {
  fs.rmSync(OWN, { force: true });
  const root = project();
  fs.renameSync(path.join(root, '.emberdoor'), path.join(root, '.foundry'));
  fs.writeFileSync(path.join(root, '.foundry/rules.json'), file(rule()));
  const said = await runWrite(root, 'generated/a', 'x');
  assert.equal(outcome(said).rule, 'rule:no-generated');
  assert.ok(JSON.stringify(said).includes('.foundry/rules.json'));
});
