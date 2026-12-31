/** What an engagement teaches, what is copied at its end, and the record of the switch (ROADMAP M112, M114). */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { engagementCommand } from '../lib/engagement-cli.mjs';
import { recordCorrections } from '../lib/corrections.mjs';
import { ADR, cleanUp, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
const PERSON = 'Ada Neri';
const RULES = '.emberdoor/engagement-rules.json';
const LEDGER = '.emberdoor/audit/actions.jsonl';
const SWITCHES = '.emberdoor/engagements/switches.jsonl';
const T0 = Date.now() - 10 * 86_400_000;
const by = ['--by', PERSON];
const git = (root, ...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: root, stdio: 'pipe' });

async function run(root, args, now = new Date()) {
  const lines = [];
  const code = await engagementCommand(args, { root, now, out: (s) => lines.push(s), errOut: (s) => lines.push(s), io: { env: {}, interactive: true, ask: async () => args[1] } });
  return { code, text: lines.join('\n') };
}
function commit(root, files) {
  if (!fs.existsSync(path.join(root, '.git'))) git(root, 'init', '-q');
  for (const [f, text] of Object.entries(files)) { put(root, f, text); git(root, 'add', '-f', '--', f); }
  git(root, 'commit', '-q', '-m', 'x');
}
const action = (more) => `${JSON.stringify({ ts: new Date(T0 + 60_000).toISOString(), agent: 'main', class: 'outward', tool: 'Bash', action: 'git push origin main', outcome: 'ok', ...more })}\n`;
async function accepted({ rules = {}, ledger = '', repository = true, ...fields } = {}) {
  const root = temp('learn-');
  put(root, '.emberdoor/config.json', {});
  put(root, RULES, rules);
  if (repository) commit(root, { 'a.txt': '1' });
  if (ledger !== null) put(root, LEDGER, ledger);
  const request = { title: 'T', request: { text: 'x', decisionOwner: PERSON }, departments: ['emberdoor-core'], ...fields };
  assert.equal((await run(root, ['open', put(root, 'request.json', request)], new Date(T0))).code, 0);
  const r = await run(root, ['accept', 'eng-0001', ...by], new Date(T0 + 1000));
  assert.equal(r.code, 0, r.text);
  return root;
}
const wave = (root, name, file, doc) => put(root, `.emberdoor/blackboard/eng-0001.${name}/${file}.json`, doc);
const decided = (n) => ({ ...ADR, number: n, title: `Decision ${n}`, status: 'accepted', context: 'c', options: [{ name: 'a', pros: [], cons: [] }, { name: 'b', pros: [], cons: [] }] });
const finding = (category) => ({ schema: 'finding.v1', producedBy: 'x', id: 'F-1', severity: 'low', title: 't', summary: 's', failureScenario: 'f', confidence: 'high', category });
const kept = (root) => JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/engagements/eng-0001.closure.json'), 'utf8'));

test('two accepted decisions and a runbook added since the acceptance: two candidates, one runbook captured', async () => {
  const root = await accepted();
  wave(root, 'build', 'a', decided(1));
  wave(root, 'build', 'b', decided(2));
  wave(root, 'build', 'c', { ...decided(3), status: 'proposed' });
  commit(root, { '.emberdoor/runbooks/deploy.md': '---\ntitle: Deploy\ntrigger: git push\n---\nSteps.\n' });
  const r = await run(root, ['learn', 'eng-0001']);
  assert.equal(r.code, 1, r.text);
  assert.match(r.text, /decision: Decision 1 [^]*decision: Decision 2 /);
  assert.doesNotMatch(r.text, /Decision 3/);
  assert.match(r.text, /captured: \.emberdoor\/runbooks\/deploy\.md/);
  assert.match(r.text, /2 candidates; captured since the acceptance: 0 facts, 1 runbook/);
});

test('a correction, an action done twice with no runbook, and a category in two waves are candidates; the others are not', async () => {
  const early = action({ ts: new Date(T0 - 60_000).toISOString(), action: 'npm publish' });
  const root = await accepted({ ledger: early + early, rules: { recurrence: 2 } });
  fs.appendFileSync(path.join(root, LEDGER), action() + action() + action({ action: 'gh release create' }));
  recordCorrections(root, ['Always write the amounts with two decimals.'], new Date(T0 + 60_000));
  recordCorrections(root, ['Never use the old template again.'], new Date(T0 - 60_000));
  wave(root, 'one', 'a', finding('auth')); wave(root, 'two', 'a', finding('Auth')); wave(root, 'two', 'b', finding('style'));
  const r = await run(root, ['learn', 'eng-0001']);
  assert.match(r.text, /correction: Always write the amounts/);
  assert.match(r.text, /repeated action: git push, 2 times/);
  assert.match(r.text, /finding in several waves: auth \(2 waves\)/);
  assert.match(r.text, /^3 candidates/m);
  commit(root, { '.emberdoor/runbooks/ship.md': '---\ntitle: Ship\ntrigger: release, git push\n---\nSteps.\n' });
  assert.doesNotMatch((await run(root, ['learn', 'eng-0001'])).text, /repeated action/);
});

test('with no repository and no ledger, what was captured and repeated is not measured: 2', async () => {
  const r = await run(await accepted({ repository: false, ledger: null }), ['learn', 'eng-0001']);
  assert.equal(r.code, 2);
  assert.match(r.text, /could not measure: .*commit at the acceptance/);
  assert.match(r.text, /could not measure: .*action ledger/);
});

test('what was learned is read from git: with `gate` nothing captured stops the closing, a reason lets it pass, an empty one never', async () => {
  const root = await accepted({ rules: { learn: 'gate' } });
  for (const more of [[], ['--learned', 'fact-0099']]) {
    const r = await run(root, ['close', 'eng-0001', ...by, ...more]);
    assert.equal(r.code, 1, r.text);
    assert.match(r.text, /no committed fact or runbook changed since the acceptance/);
  }
  const loose = await accepted();
  assert.match((await run(loose, ['close', 'eng-0001', ...by, '--nothing-learned', ' '])).text, /needs a reason/);
  assert.equal((await run(root, ['close', 'eng-0001', ...by, '--nothing-learned', 'single config change'])).code, 0);
  assert.equal(kept(root).knowledge.nothingLearned, 'single config change');
  const taught = await accepted({ rules: { learn: 'gate' } });
  commit(taught, { '.emberdoor/memory/facts/fact-0001-x.md': 'x' });
  assert.equal((await run(taught, ['close', 'eng-0001', ...by])).code, 0);
  assert.deepEqual(kept(taught).knowledge.captured, { facts: ['.emberdoor/memory/facts/fact-0001-x.md'], runbooks: [] });
  assert.match((await run(taught, ['causes'])).text, /nothing learned: 0 of 1/);
  const claimed = await accepted();
  assert.equal((await run(claimed, ['close', 'eng-0001', ...by, '--learned', 'a lot'])).code, 0);
  assert.match((await run(claimed, ['causes'])).text, /nothing learned: 1 of 1/, 'a word in place of a fact is not a fact');
});

test('ten closing records of which four hold a reason for nothing: 4 of 10', async () => {
  const root = await accepted();
  await run(root, ['close', 'eng-0001', ...by, '--nothing-learned', 'small']);
  const doc = JSON.parse(fs.readFileSync(path.join(root, '.emberdoor/engagements/eng-0001.json'), 'utf8'));
  for (let i = 2; i <= 10; i += 1) {
    const id = `eng-${String(i).padStart(4, '0')}`;
    put(root, `.emberdoor/engagements/${id}.json`, { ...doc, id });
    put(root, `.emberdoor/engagements/${id}.closure.json`, { ...kept(root), engagement: id, knowledge: i <= 4 ? { captured: { facts: [], runbooks: [] }, nothingLearned: 'small' } : { captured: { facts: ['f'], runbooks: [] } } });
  }
  assert.match((await run(root, ['audit'])).text, /with nothing learned: 4 of 10/);
});

test('copyArtifacts keeps the files themselves, as they were; without it only their fingerprint', async () => {
  for (const [rules, there] of [[{ copyArtifacts: 'on', recurrence: 2 }, true], [{ recurrence: 2 }, false]]) {
    const root = await accepted({ rules });
    const bytes = fs.readFileSync(wave(root, 'build', 'a', decided(1)));
    assert.equal((await run(root, ['close', 'eng-0001', ...by, '--nothing-learned', 'small'])).code, 0);
    const copy = path.join(root, '.emberdoor/engagements/eng-0001/artifacts/eng-0001.build/a.json');
    assert.equal(fs.existsSync(copy), there);
    if (there) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(copy)).digest('hex'), kept(root).artifacts[0].sha256);
    if (there) assert.deepEqual(fs.readFileSync(copy), bytes);
    assert.equal((await run(root, ['causes'])).code, 0, 'the folder of the copies is not read as an engagement');
  }
});

test('the notice switched off is one row of the record of the engagements, and one more when it is on again; the action ledger is not touched', async () => {
  const root = await accepted({ rules: { boundaryNotice: 'off' }, ledger: action() });
  const rows = () => fs.readFileSync(path.join(root, SWITCHES), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(rows().map(({ seen, ...r }) => [Number.isNaN(Date.parse(seen)), r]), [[false, { rule: 'boundaryNotice', value: 'off', from: RULES }]]);
  await run(root, ['hold', 'eng-0001', '--reason', 'wait']);
  assert.equal(rows().length, 1, 'the same state is not written twice');
  put(root, RULES, {});
  await run(root, ['resume', 'eng-0001']);
  assert.deepEqual(rows().map((r) => r.value), ['off', 'on']);
  assert.equal(fs.readFileSync(path.join(root, LEDGER), 'utf8'), action(), 'only hooks write there');
  assert.match((await run(root, ['status', 'eng-0001'])).text, /eng-0001/, 'the record is not read as an engagement');
});

test('a switch never touched leaves no record, a project with no ledger gets none, and a record that cannot be read is said', async () => {
  assert.ok(!fs.existsSync(path.join(await accepted(), SWITCHES)));
  const root = await accepted({ rules: { boundaryNotice: 'off' }, ledger: null });
  assert.ok(fs.existsSync(path.join(root, SWITCHES)));
  assert.ok(!fs.existsSync(path.join(root, LEDGER)));
  put(root, SWITCHES, 'broken\n');
  const said = await run(root, ['hold', 'eng-0001', '--reason', 'wait']);
  assert.match(said.text, /boundaryNotice is off, and switches\.jsonl could not be written \(a line is not JSON\)/);
});
