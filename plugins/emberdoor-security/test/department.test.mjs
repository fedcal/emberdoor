/** Nothing in this plugin runs an offensive program outside the signed permission: the gate decides, whatever else is recorded (ROADMAP M116). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { findRuns } from '../../emberdoor-core/lib/test-authorization/command-runs.mjs';
import { gateTools } from '../../emberdoor-core/lib/test-authorization.mjs';
import { loadPrograms } from '../../emberdoor-core/lib/test-authorization/programs.mjs';
import { authorizedProject, gate, ledger, planned } from '../../emberdoor-core/test/authorization-fixture.mjs';

const PLUGIN = fileURLToPath(new URL('..', import.meta.url));
const under = (dir, ends) => fs.readdirSync(path.join(PLUGIN, dir), { withFileTypes: true, recursive: true })
  .filter((e) => e.isFile() && ends.test(e.name)).map((e) => path.join(e.parentPath ?? e.path, e.name));
const examples = Object.fromEntries(under('registers', /\.json$/).map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))).map((d) => [d.id, d.example]));

test('with every register of the department filled in, a testing program is still refused without a permission', () => {
  const root = authorizedProject({ permissions: null, tests: null });
  fs.mkdirSync(path.join(root, '.emberdoor/registers'), { recursive: true });
  for (const [id, rows] of Object.entries(examples)) if (!['test-authorisations', 'security-tests'].includes(id)) fs.writeFileSync(path.join(root, '.emberdoor/registers', `${id}.json`), JSON.stringify({ register: id, rows }));
  const hurried = { hunts: 'nmap 192.0.2.5', purple: 'sudo nmap -sV 192.0.2.5', exercise: 'sh -c "nikto -h http://192.0.2.5/"' };
  for (const command of Object.values(hurried)) assert.ok(gate(root, command).denied, command);
  assert.deepEqual(ledger(root), []);
});

test('the same commands pass only once the permission covers them, and each leaves its line', () => {
  const root = authorizedProject({ tests: [planned()] });
  assert.ok(!gate(root, 'nmap 192.0.2.5').denied);
  assert.ok(gate(root, 'nikto -h http://192.0.2.5/').denied);
  assert.equal(ledger(root).length, 1);
});

test('no skill, agent or script of this plugin starts such a program, another process or a connection', async () => {
  const programs = loadPrograms();
  for (const file of [...under('skills', /\.md$/), ...under('agents', /\.md$/)]) {
    const text = fs.readFileSync(file, 'utf8');
    const commands = [...text.matchAll(/```(?:bash|sh|powershell)\n([\s\S]*?)```/g)].map((m) => m[1]).concat([...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]));
    for (const c of commands) assert.deepEqual(findRuns(c, {}, programs, gateTools), [], `${file}: ${c}`);
  }
  for (const file of [...under('scripts', /\.mjs$/), ...under('lib', /\.mjs$/)]) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /from 'node:(child_process|net|http|https|http2|tls|dgram|dns|dns\/promises|worker_threads)'|\bfetch\(|new WebSocket/, file);
  }
});
