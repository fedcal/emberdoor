// scripts/trials/integration-guides.mjs: the exit codes, on small guides. No network, no Claude Code.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'trials', 'integration-guides.mjs');

function trial(guides) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'guides-')), 'integrations.json');
  fs.writeFileSync(file, typeof guides === 'string' ? guides : JSON.stringify({ sources: {}, platforms: guides }));
  return spawnSync(process.execPath, [SCRIPT, '--offline', '--no-claude', '--file', file], { encoding: 'utf8' });
}
const guide = (more = {}) => ({ id: 'x', assets: ['README.md'], ...more });
const command = (where, run) => ({ steps: [{ commands: [{ where, run }] }] });

test('what can be tried and holds is 0, and each step not tried is printed with why', () => {
  const r = trial([guide(command('terminal', 'gh auth login'))]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /not tried: terminal: gh auth login: needs an account/);
});

test('a step that fails is 1', () => {
  for (const [more, said] of [
    [{ assets: ['no/such/file.md'] }, /no\/such\/file\.md: it does not exist/],
    // Written in two pieces: it names no skill, and the asset validator reads this file.
    [command('claude', `/emberdoor-pmo:${'no-such-skill'}`), /no skill emberdoor-pmo:/],
    [command('claude', '/plugin install emberdoor-nothing@emberdoor'), /not in the marketplace/],
  ]) {
    const r = trial([guide(more)]);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, said);
  }
});

test('a guide that says Emberdoor asks first about a tool the gate lets through is 1', () => {
  const says = (tool) => [guide({ can: [{ en: `Emberdoor asks first before ${tool}.`, it: `Emberdoor chiede conferma prima di ${tool}.` }] })];
  const read = trial(says('mcp__github__list_issues'));
  assert.equal(read.status, 1, read.stdout);
  assert.match(read.stdout, /the gate lets it through/);
  assert.equal(trial(says('mcp__github__create_pull_request')).status, 0);
});

test('a guide of which nothing could be tried is 2, and so is a file that cannot be read', () => {
  const none = trial([{ id: 'x', ...command('terminal', 'gh auth login') }]);
  assert.equal(none.status, 2, none.stdout);
  assert.equal(trial('{').status, 2);
  assert.equal(trial([]).status, 2);
});
