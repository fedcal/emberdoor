/** M117 · a command that changes production and has no agreed change is asked about (REQ-CONS-TECH-043). No listed program is ever started. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { changesIn, readSetting } from '../lib/change-gate.mjs';
import { startBudget, stopBudget } from '../lib/judge-budget.mjs';
import { gateTools } from '../lib/test-authorization.mjs';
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
function ask(root, command, { tool = 'Bash', event = 'PreToolUse', raw = null, cwd = root, load = [] } = {}) {
  const input = raw ?? JSON.stringify({ session_id: 's-1', hook_event_name: event, tool_name: tool, tool_input: { command }, cwd });
  const r = spawnSync(process.execPath, [...load.flatMap((m) => ['--import', m]), HOOK], { input, encoding: 'utf8', cwd });
  if (r.status === 2) { assert.equal(r.stdout, ''); return { said: 'deny', reason: r.stderr }; }
  assert.equal(r.status, 0, r.stderr);
  if (!r.stdout) return { said: 'silent', reason: '' };
  const { permissionDecision, permissionDecisionReason } = JSON.parse(r.stdout).hookSpecificOutput;
  return { said: permissionDecision, reason: permissionDecisionReason };
}
const DEPLOY = 'npm run deploy:prod';

test('off or absent, the gate lets the command through and writes no line', () => {
  for (const gate of ['absent', { enabled: false, commands: COMMANDS }, { commands: COMMANDS }, { enabled: null, commands: COMMANDS }, null, false]) {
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
    [{ enabled: 'true', commands: COMMANDS }, /"enabled" must be true or false, without quotes/], [{ enabled: 1, commands: COMMANDS }, /"enabled" must be true or false/], ['on', /it must be an object with "enabled" and "commands"/], [true, /it must be an object/], [[], /it must be an object/],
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

/** The text as its numbers, so that no text becomes code. */
const spelled = (text) => `String.fromCharCode(${Array.from({ length: text.length }, (_, i) => text.charCodeAt(i)).join(', ')})`;
/** Loaded into the hook: a method of the language that fails when it meets `mark`, as a defect of the gate would. */
const failsAt = (method, mark) => `data:text/javascript,${encodeURIComponent(`const was = ${method}; ${method} = function (...given) { if (this?.source?.includes(${spelled(mark)}) || String(this) === ${spelled(mark)}) throw new TypeError('the text of the command'); return was.apply(this, given); };`)}`;

test('a failure of the gate never lets the command through, wherever it happens', () => {
  const root = shop();
  // While a command is judged: a person is asked, and where nobody can answer it is refused.
  const judging = [failsAt('String.prototype.indexOf', 'shop-prod')];
  const command = 'kubectl apply --context shop-prod -f web.yaml';
  const asked = ask(root, command, { load: judging });
  assert.equal(asked.said, 'ask');
  assert.match(asked.reason, /the gate failed \(TypeError\), which is a defect of the gate, so it cannot tell whether this changes production/);
  assert.doesNotMatch(asked.reason, /the text of the command/);
  assert.equal(ask(root, command, { load: judging, event: 'PreSkillShellCommand' }).said, 'deny');
  // Before the settings are read, where there is no project to name: it is refused.
  const before = ask(root, DEPLOY, { load: [failsAt('RegExp.prototype.test', 'changeGate')] });
  assert.equal(before.said, 'deny');
  assert.match(before.reason, /the gate failed \(TypeError\), which is a defect of the gate/);
  assert.deepEqual(ledger(root), []);
});

test('each project above the folder is asked, and not only the nearest or the first', () => {
  const inner = { service: { changeGate: { enabled: true, commands: [{ command: 'make ship', target: 'library' }] } } };
  const root = shop({ changes: null, files: { 'sub/.git/HEAD': '', 'sub/.emberdoor/config.json': inner } });
  const cwd = path.join(root, 'sub');
  assert.match(ask(root, 'make ship', { cwd }).reason, /"make ship" on library/);
  assert.match(ask(root, DEPLOY, { cwd }).reason, /"npm run deploy:prod" on shop/);
  assert.equal(ask(root, 'make ship').said, 'silent');
});

test('what a program is given and cannot be read is asked about when the words of a listed command stand beside it', () => {
  const root = shop({ changes: null });
  assert.match(ask(root, 'bash -c "$STEP npm run deploy:prod"').reason, /a part of the command cannot be read here/);
  assert.equal(ask(root, 'bash -c "$STEP npm run build"').said, 'silent');
});

test('a listed program that starts another one is asked about for both', () => {
  const root = shop({ gate: { enabled: true, commands: [{ command: 'ssh shop-web', target: 'web' }, ...COMMANDS] }, changes: [change({ target: 'web' })] });
  assert.equal(ask(root, 'ssh shop-web uptime').said, 'silent');
  assert.match(ask(root, "ssh shop-web 'npm run deploy:prod'").reason, /no change names shop/);
});

test('a comment with an apostrophe hides no listed command in a text that a shell runs', () => {
  const root = shop({ gate: { enabled: true, commands: [{ command: 'terraform apply', target: 'shop' }] }, changes: null });
  for (const command of ["ssh build <<'END'\n# it's the new version\nterraform apply\nEND", 'bash -c "# it\'s the new version\nterraform apply"', String.raw`eval terraform\ apply`]) assert.equal(ask(root, command).said, 'ask', command);
  for (const command of ["ssh build <<'END'\n# terraform apply comes later\nterraform plan\nEND", "bash -c \"cat > notes.md <<'N'\nterraform apply\nN\""]) assert.equal(ask(root, command).said, 'silent', command);
});

test('a branch that is made, and the text of a message, say nothing about where a later run goes', () => {
  const root = shop({ gate: { enabled: true, commands: [{ command: 'git push', target: 'site', when: ['main'] }, { command: 'bin/ship.sh', target: 'site' }] }, changes: null });
  for (const command of [
    'git checkout -b work origin/main && git push -u origin work', 'git switch -c work main && git push -u origin work', 'git switch --create work main; git push origin work', 'git checkout -q -b work main && git push origin work',
    'git commit -m "set main as the default" && git push origin work', "git commit -am 'use main here' && git push origin work", "git commit -F - <<'END'\nset main as the default\nEND\ngit push origin work",
    "git commit -m \"$(cat <<'END'\nset main as the default\n\nexport main\nEND\n)\" && git push origin work", 'gh pr create --title "set main" --body "use main" && git push origin work', 'bash -n bin/ship.sh',
    'git -C . commit -m "switch main" && git push origin work', "git -C app -c user.name=a commit -am 'use main' && git push origin work", 'git commit -m "v$V: switch main" && git push origin work', 'git commit -m "costs 5 $, switch main" && git push origin work',
    "bash <<'END'\ngit commit -m \"now use main\"\ngit push origin work\nEND", "ssh build <<END\ngit switch -c work main\ngit push origin work\nEND",
    'git checkout origin/main -b work && git push -u origin work', 'git switch main -c work && git push origin work', 'git -C app checkout main --create work && git push origin work',
  ]) assert.equal(ask(root, command).said, 'silent', command);
  for (const command of [
    "cat > n.md <<'E'\ngit commit -m 'a\nE\ngit switch main && git push # it's", "cat <<'E'\ngit commit -m \"\nE\ngit switch main && git push\necho \"a\"", 'git commit -m "v${V:-$(git switch main)}" && git push', 'git commit -m "`git switch main`" && git push',
    "bash <<'END'\ngit switch main\ngit push\nEND", 'git checkout -b work $(git switch main) && git push', 'git checkout main -- -b work && git push', 'git checkout work -b main && git push', 'git -C . switch main && git commit -m a && git push', 'git switch main && git checkout -b "$B" && git push origin work', 'git checkout -b work; git checkout main; git push',
    'git checkout main && git push', 'git switch main; git push', 'git checkout -b main && git push', 'git switch -c main origin/work && git push', 'git push origin main', 'git checkout -b work && git push origin work:main', 'git commit -m "a" && git checkout main && git push', 'git p\\ush origin main',
    'git commit -m "a \\"b\\" c"; git switch main && git push', "git commit -F - <<'END'\na\nEND\ngit switch main\ngit push", 'git commit -m "$(git switch main)" && git push', "git commit -F - <<END\n$(git switch main)\nEND\ngit push", "git commit -F - <<'END' && git switch main && git push\na\nEND", '# git commit -F - <<END\ngit switch main\ngit push\nEND', 'echo "git commit -m " ; git switch main; git push; echo " "', 'git commit -m a && ssh main "git push"', 'git -C main checkout -b work && git push', 'bash bin/ship.sh', 'bash bin/ship.sh -n',
  ]) assert.equal(ask(root, command).said, 'ask', command);
});

test('a long command costs little time, whatever it repeats', () => {
  const { commands } = readSetting({ enabled: true, commands: [{ command: 'git push', target: 'site', when: ['main'] }] });
  for (const command of [`git commit <<${'a'.repeat(60_000)}\nb\ngit push`, `${'git checkout main '.repeat(3_500)}\ngit push`, `${"git commit -m 'a' <<E\n".repeat(2_800)}git push`, `git commit -m "${'$ '.repeat(30_000)}\ngit push`,
    ...['-C a ', '-c a=b ', '-C -c ', '--no-pager ', '-p '].flatMap((option) => [30, 10_000].map((n) => `git ${option.repeat(n)}x; git push`))]) {
    const before = process.cpuUsage();
    startBudget(() => { throw new Error('past'); }, { maxMs: Infinity });
    try { changesIn(command, commands, {}, gateTools); } catch (e) { assert.equal(e.message, 'past'); } finally { stopBudget(); }
    const { user, system } = process.cpuUsage(before);
    assert.ok((user + system) / 1000 < 1500, `${command.slice(0, 40)}: ${Math.round((user + system) / 1000)} ms`);
  }
});
