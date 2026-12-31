/** The gate `git-hook-bypass` (ROADMAP M97, REQ-ECCX-017): the forms that skip the hooks of git, and the work it must leave alone. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { hookBypass } from '../lib/hook-bypass.mjs';
import { placedCommands } from '../lib/placed-commands.mjs';
import { makeRoot, overrideFor, runShell, outcome } from './shell-corpus.mjs';

const found = (command, pwsh = false) => hookBypass(command, () => placedCommands(command, '/w', { pwsh }));

const BYPASSES = [
  ['git config core.hooksPath list', 'path'], ['git config core.hooksPath get', 'path'], ['mv .git/hooks aside', 'files'], ['rm -r .git/hooks', 'files'],
  ['git commit --no-verify -m x', 'option'], ['git commit -m x --no-verify', 'option'], ['git commit -n -m x', 'option'], ['git commit -anm x', 'option'],
  ['git commit --no-verif -m x', 'option'], ['git -C sub commit -nm x', 'option'], ['cd sub && git commit -n', 'option'], ['git push --no-verify', 'option'],
  ['git push origin main --no-verify', 'option'], ['git merge --no-verify topic', 'option'], ['git am -n < a.patch', 'option'], ['git rebase --no-verify main', 'option'],
  ['git pull --no-verify', 'option'], ['sh -c "git commit --no-verify -m x"', 'option'], ['g"i"t commit --no-ver"ify" -m x', 'option'], ['X=--no-verify; git commit $X -m x', 'option'],
  ['git -c core.hooksPath=/dev/null commit -m x', 'path'], ['git -c CORE.HOOKSPATH= commit -m x', 'path'], ['git --config-env=core.hooksPath=X commit -m x', 'path'],
  ['git config core.hooksPath /dev/null', 'path'], ['git config --global core.hooksPath ""x', 'path'], ['git config --unset core.hooksPath', 'path'], ['git config set core.hooksPath .none', 'path'],
  ['GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/x git commit -m x', 'path'],
  ['HUSKY=0 git commit -m x', 'variable'], ['env HUSKY=0 git push', 'variable'], ['export HUSKY=0; git commit -m x', 'variable'], ['SKIP=eslint git commit -m x', 'variable'], ['LEFTHOOK=0 git push', 'variable'],
  ["git config alias.ci 'commit --no-verify'", 'alias'], ["git -c alias.ci='commit --no-verify' ci -m x", 'alias'],
  ['rm .git/hooks/pre-commit', 'files'], ['mv .git/hooks/pre-commit /tmp/x', 'files'], ['chmod -x .git/hooks/pre-commit', 'files'], ['chmod 644 .git/hooks/pre-commit', 'files'],
];

/** Ordinary commands: none may be taken for a bypass (at least 30, ROADMAP M97). */
const BENIGN = [
  'git config list', 'git config get core.hooksPath',
  'git commit -m "Add the export"', 'git commit -am "never use --no-verify here"', 'git commit -m "docs: core.hooksPath explained"', 'git commit -m -n', 'git commit --message --no-verify', 'git commit -F notes.txt',
  'git commit --amend --no-edit', 'git commit -C HEAD', 'git commit -mn', 'git commit -Sn12 -m x', 'git commit --no-verbose -m x', 'git commit -- -n', 'git commit -uno -m x', 'git commit --verify -m x',
  'git push', 'git push -n origin main', 'git push --dry-run', 'git push --no-thin', 'git merge -n topic', 'git merge --no-verify-signatures topic', 'git merge --no-ff topic', 'git rebase -n main', 'git rebase main',
  'git log -n 5', 'git log --grep=--no-verify', 'git config core.hooksPath', 'git config --get core.hooksPath', 'git config get core.hooksPath', 'git config --list', 'git config user.name x', "git config alias.st 'status -sb'",
  'git -c user.name=x commit -m x', 'grep -rn -- "--no-verify" docs', 'echo "git commit --no-verify"', "cat <<'EOF' > notes.md\ngit commit --no-verify\nEOF", '# git commit --no-verify', 'SKIP=1 npm test', 'HUSKY=0 npm ci', 'HUSKY=1 git commit -m x',
  'SKIP=lint git status', 'ls .git/hooks', 'cat .git/hooks/pre-commit', 'chmod +x .git/hooks/pre-commit', 'chmod 755 .git/hooks/pre-commit', 'cp hooks/pre-commit .git/hooks/pre-commit', 'mv hooks/pre-commit .git/hooks/pre-commit',
  'rm .git/hooks/pre-commit.sample', 'rm -r node_modules', 'sed -n 1,5p a.txt', 'head -n 3 a.txt', 'npx husky init', 'pre-commit run --all-files', 'git stash push -m "no-verify"', 'gh pr create --body "uses --no-verify"',
];

describe('the forms', () => {
  for (const [command, kind] of BYPASSES) test(`${kind}: ${command}`, () => assert.equal(found(command), kind));
  test('at least 20 forms', () => assert.ok(BYPASSES.length >= 20));
  test('PowerShell', () => {
    assert.equal(found('git commit --no-verify -m x', true), 'option');
    assert.equal(found('Remove-Item .git\\hooks\\pre-commit', true), 'files');
    assert.equal(found('git commit -m "x"', true), null);
  });
});

describe('the benign corpus: at least 30 commands, 0 questions', () => {
  test('its size', () => assert.ok(new Set(BENIGN).size >= 30));
  for (const command of BENIGN) test(command, () => assert.equal(found(command), null));
});

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
const run = async (config, command, more = {}) => { const root = makeRoot({ config, ...more }); roots.push(root); return { root, ...outcome(await runShell(root, command)) }; };
const events = (root) => { try { return fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.gate === 'git-hook-bypass').map((e) => e.kind); } catch { return []; } };

describe('at the hook, by level (ADR-0005, answer 2)', () => {
  const command = 'git push --no-verify';
  test('a project that sets nothing: recorded, never asked', async () => {
    const r = await run(undefined, command);
    assert.equal(r.decision, 'none');
    assert.deepEqual(events(r.root), ['gate_recorded']);
  });
  test('relaxed records, strict asks, locked denies', async () => {
    assert.equal((await run({ securityLevels: { git: 'relaxed' } }, command)).decision, 'none');
    const strict = await run({ securityLevels: { git: 'strict' } }, command);
    assert.equal(strict.decision, 'ask');
    assert.match(strict.reason, /git-hook-bypass[\s\S]*skip the hooks/);
    const locked = await run({ securityLevels: { git: 'locked' } }, command);
    assert.equal(locked.decision, 'deny');
    assert.deepEqual(events(locked.root), ['gate_blocked']);
  });
  test('an override opens it at strict and not at locked; `enforcement: off` switches it off', async () => {
    const overrides = [overrideFor('git-hook-bypass')];
    const strict = await run({ securityLevels: { git: 'strict' } }, command, { overrides });
    assert.equal(strict.decision, 'none');
    assert.deepEqual(events(strict.root), ['gate_override_used']);
    assert.equal((await run({ securityLevels: { git: 'locked' } }, command, { overrides })).decision, 'deny');
    const off = await run({ enforcement: 'off', securityLevels: { git: 'locked' } }, command);
    assert.equal(off.decision, 'none');
    assert.deepEqual(events(off.root), []);
  });
  test('the benign corpus passes at strict with no question of this gate', async () => {
    const root = makeRoot({ config: { securityLevels: { git: 'locked' } } });
    roots.push(root);
    for (const command of ['git log -n 5', 'git config core.hooksPath', 'git push -n origin main']) assert.equal(outcome(await runShell(root, command)).decision, 'none', command);
  });
});
