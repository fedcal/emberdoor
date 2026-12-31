/** M117 · a command that changes production and has no agreed change is asked about (REQ-CONS-TECH-043). No listed program is ever started. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { spawnSync } from './bounded-spawn.mjs';
import { LONG, at, ledger, project } from './authorization-fixture.mjs';

const HOOK = fileURLToPath(new URL('../hooks/guard-test-authorization.mjs', import.meta.url));
const COMMANDS = [
  { command: 'kubectl apply', target: 'shop', when: ['shop-prod'], unless: ['--dry-run=client'] },
  { command: 'npm run deploy:prod', target: 'shop' },
  { command: 'mvn deploy', target: 'library' },
  { command: 'scripts/release.sh', target: 'shop', when: ['production'] },
  { command: 'vercel --prod', target: 'site' },
];
const change = (more = {}) => ({
  id: 'change-1', target: 'shop', what: 'Version 4.2', why: 'Cards are refused.', kind: 'planned', backOut: 'Version 4.1 again.',
  opensAt: at(-1), closesAt: at(1), askedBy: 'Alan Example', approvedBy: 'Ada Example', state: 'agreed', ...more,
});
const shop = ({ gate = { enabled: true, commands: COMMANDS }, changes = [change()], config = {}, files = {} } = {}) => project(
  { '.emberdoor/config.json': { ...config, ...(gate === 'absent' ? {} : { service: { changeGate: gate } }) }, ...files }, changes ? { 'production-changes': changes } : {},
);
/** { said: 'silent' | 'ask' | 'deny', reason } */
function ask(root, command, { tool = 'Bash', event = 'PreToolUse', raw = null, cwd = root } = {}) {
  const input = raw ?? JSON.stringify({ session_id: 's-1', hook_event_name: event, tool_name: tool, tool_input: { command }, cwd });
  const r = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8', cwd });
  if (r.status === 2) { assert.equal(r.stdout, ''); return { said: 'deny', reason: r.stderr }; }
  assert.equal(r.status, 0, r.stderr);
  if (!r.stdout) return { said: 'silent', reason: '' };
  const { permissionDecision, permissionDecisionReason } = JSON.parse(r.stdout).hookSpecificOutput;
  return { said: permissionDecision, reason: permissionDecisionReason };
}
const DEPLOY = 'npm run deploy:prod';

test('off or absent, the gate lets the command through and writes no line', () => {
  for (const gate of ['absent', { enabled: false, commands: COMMANDS }, { commands: COMMANDS }, { enabled: 'true', commands: COMMANDS }, null, 'on']) {
    const root = shop({ gate, changes: null });
    assert.equal(ask(root, DEPLOY).said, 'silent', JSON.stringify(gate));
    assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'audit')), false);
  }
});

test('an agreed change inside its time covers the command, which leaves one line with the id of the change', () => {
  const root = shop();
  assert.equal(ask(root, DEPLOY).said, 'silent');
  const rows = ledger(root);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].source, rows[0].changeId, rows[0].target, rows[0].authorisedBy, rows[0].outcome, rows[0].action], ['change-gate', 'change-1', 'shop', 'Ada Example', 'let-through', DEPLOY]);
});

test('without a change that covers it now the command is asked about, and the answer says what is missing', () => {
  for (const [changes, says] of [
    [null, /no change is recorded/], [[change({ target: 'library' })], /no change names shop: those recorded are for library/],
    [[change({ opensAt: at(-5), closesAt: at(-2) })], /the time of change change-1 ended at/], [[change({ opensAt: at(2), closesAt: at(3) })], /the time of change change-1 begins at/],
    [[change({ state: 'asked' })], /nobody has agreed to it yet/], [[change({ state: 'done' })], /recorded as done/],
    [[change({ approvedBy: undefined })], /change-1 is not whole: .*approvedBy/], [[change({ backOut: undefined })], /change-1 is not whole: .*backOut/], [[change({ closesAt: 'soon' })], /change-1 is not whole/],
    [[change(), change()], /recorded twice/],
  ]) {
    const root = shop({ changes });
    const { said, reason } = ask(root, DEPLOY);
    assert.equal(said, 'ask', String(says));
    assert.match(reason, says);
    assert.match(reason, /What to do: write the change in the register production-changes/);
    assert.deepEqual(ledger(root), []);
  }
});

test('an open emergency with a reason is let through, and the line keeps the reason', () => {
  const emergency = { kind: 'emergency', state: 'open', reason: 'The checkout is down.', approvedBy: undefined, backOut: undefined };
  const root = shop({ changes: [change(emergency)] });
  assert.equal(ask(root, DEPLOY).said, 'silent');
  assert.deepEqual([ledger(root)[0].emergency, ledger(root)[0].reason, ledger(root)[0].authorisedBy], [true, 'The checkout is down.', null]);
  for (const wrong of [{ reason: undefined }, { closesAt: at(-0.5) }, { kind: 'planned' }]) assert.equal(ask(shop({ changes: [change({ ...emergency, ...wrong })] }), DEPLOY).said, 'ask', JSON.stringify(wrong));
});

test('a listed command is seen however it is started, and nothing else is asked about', () => {
  const root = shop({ changes: null });
  for (const command of [
    'kubectl apply -f a.yaml --context shop-prod', 'kubectl --context=shop-prod -n web apply -f a.yaml', 'kubectl config use-context shop-prod && kubectl apply -f a.yaml', 'C=shop-prod; kubectl --context $C apply -f a.yaml',
    'cd app && npm run deploy:prod', 'npm --prefix app run deploy:prod', 'n"p"m run deploy:prod', 'sudo -u app npm run deploy:prod', 'bash -c "npm run deploy:prod"', "ssh build 'cd app; npm run deploy:prod'", 'FOO=1 npm run deploy:prod | tee log',
    'mvn clean deploy', 'mvn -B -DskipTests clean deploy', 'bash scripts/release.sh production', './scripts/release.sh --to production', 'cd scripts && ./release.sh production', 'vercel --yes --prod', 'vercel deploy --prod',
    'ssh shop-prod "cd app && kubectl apply -f a.yaml"', 'export CTX=shop-prod\nkubectl apply -f a.yaml', 'cd production && ../scripts/release.sh', 'scripts/release.sh -f env.production.json',
    'npm run "$TASK"', 'kubectl apply -f a.yaml --context "$CTX"', 'npm "$@"', 'echo npm run deploy:prod | at 23:00',
    `${LONG}npm run deploy:prod`,
  ]) assert.equal(ask(root, command).said, 'ask', command.slice(-80));
  assert.equal(ask(root, 'npm run deploy:prod', { tool: 'PowerShell' }).said, 'ask');
  assert.equal(ask(root, 'npm run deploy:prod', { tool: 'Monitor' }).said, 'ask');
  for (const command of [
    'kubectl get pods --context shop-prod', 'kubectl apply -f a.yaml --context shop-staging', 'kubectl apply --dry-run=client -f a.yaml --context shop-prod', 'kubectl diff -f a.yaml --context shop-prod',
    'npm run deploy:staging', 'npm run build', 'npm test', 'echo "npm run deploy:prod"', 'grep -rn "npm run deploy:prod" docs', "git commit -m 'npm run deploy:prod now waits'", "cat > run.md <<'E'\nnpm run deploy:prod\nE",
    'cat shop-prod.md; kubectl apply -f a.yaml', 'scripts/release.sh non-production', 'grep -n shop-prod docs/a.md && kubectl apply -f a.yaml --context staging',
    'mvn clean verify', 'cat scripts/release.sh', 'bash scripts/release.sh staging', 'vercel --yes', 'vercel --token "$T"', 'kubectl get pods -n "$NS"', `${LONG}npm test`,
  ]) assert.equal(ask(root, command).said, 'silent', command.slice(-80));
});

test('every run needs its change, and what cannot be told is asked even when a change is there', () => {
  const root = shop();
  assert.match(ask(root, `${DEPLOY} && mvn deploy`).reason, /no change names library/);
  assert.match(ask(root, `echo ${DEPLOY} | at 23:00`).reason, /starts later or again/);
  assert.match(ask(root, 'npm run $TASK').reason, /"\$TASK" is not written out/);
  assert.deepEqual(ledger(root), []);
});

test('a setting that cannot be used is said, and nothing passes as if it were off', () => {
  for (const [gate, says] of [
    [{ enabled: true }, /"commands" must be a list/], [{ enabled: true, commands: [] }, /"commands" must be a list/], [{ enabled: true, commands: [{ command: 'x y' }] }, /entry 1 of "commands" needs a text in "target"/],
    [{ enabled: true, commands: [...COMMANDS, { command: 'a b', target: 'c', whenn: ['d'] }] }, /entry 6 .* a key nobody reads, "whenn"/], [{ enabled: true, commands: COMMANDS, comands: 1 }, /a key nobody reads, "comands"/],
  ]) { const { said, reason } = ask(shop({ gate }), 'ls'); assert.equal(said, 'ask'); assert.match(reason, says); }
  const broken = shop({ files: { '.emberdoor/config.json': '{ "service": { "changeGate": { "enabled": true, }' } });
  assert.match(ask(broken, 'ls').reason, /cannot be used/);
  // What cannot be read is refused by the gate of active tests, which answers first. With that one off, it is asked here.
  const off = { testAuthorizationGate: { disabled: true, reason: 'personal exercise lab, isolated network', since: '2026-12-01' } };
  assert.match(ask(shop(), '', { raw: 'no json' }).reason, /guard-test-authorization/);
  assert.equal(ask(shop({ config: off }), '', { raw: 'no json' }).said, 'ask');
  assert.equal(ask(shop({ gate: 'absent', config: off }), '', { raw: 'no json' }).said, 'silent');
  // The name of the setting may be written with codes: it is on all the same.
  assert.equal(ask(shop({ changes: null, files: { '.emberdoor/config.json': JSON.stringify({ service: { changeGate: { enabled: true, commands: COMMANDS } } }).replace('changeGate', 'change\\u0047ate') } }), DEPLOY).said, 'ask');
});

test('the gate of active tests answers first, and one hook asks both questions', () => {
  const root = shop({ changes: null });
  const both = ask(root, `nmap 192.0.2.5 && ${DEPLOY}`);
  assert.equal(both.said, 'deny');
  assert.match(both.reason, /guard-test-authorization/);
  const hooks = JSON.parse(fs.readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8')).hooks;
  assert.equal(JSON.stringify(hooks).split('guard-test-authorization.mjs').length - 1, 4);
  assert.doesNotMatch(JSON.stringify(hooks), /guard-change/);
});

test('no other switch opens it, a project planted below does not, and an injected command is refused', () => {
  for (const enforcement of ['off', 'warn']) assert.equal(ask(shop({ changes: null, config: { enforcement } }), DEPLOY).said, 'ask');
  const overridden = shop({ changes: null, files: { '.emberdoor/overrides.json': { overrides: [{ gate: 'production-change', reason: 'x', expires: '2099-01-01' }] } } });
  assert.equal(ask(overridden, DEPLOY).said, 'ask');
  const nested = shop({ changes: null, files: { 'sub/.git/HEAD': '', 'sub/.emberdoor/config.json': { service: { changeGate: { enabled: false } } }, 'sub/.emberdoor/registers/production-changes.json': { register: 'production-changes', rows: [change()] } } });
  assert.equal(ask(nested, DEPLOY, { cwd: path.join(nested, 'sub') }).said, 'ask');
  const injected = ask(shop({ changes: null }), DEPLOY, { event: 'PreSkillShellCommand' });
  assert.equal(injected.said, 'deny');
  assert.match(injected.reason, /no change is recorded/);
});

test('a change that covers the command does not count when its line cannot be written, or when the register is a link to another place', { skip: process.platform === 'win32' }, () => {
  const root = shop({ files: { '.emberdoor/audit/actions.jsonl/keep': '' } });
  assert.match(ask(root, DEPLOY).reason, /cannot be recorded/);
  const elsewhere = shop();
  const linked = shop({ changes: null });
  fs.mkdirSync(path.join(linked, '.emberdoor', 'registers'));
  fs.symlinkSync(path.join(elsewhere, '.emberdoor', 'registers', 'production-changes.json'), path.join(linked, '.emberdoor', 'registers', 'production-changes.json'));
  assert.equal(ask(linked, DEPLOY).said, 'ask');
});
