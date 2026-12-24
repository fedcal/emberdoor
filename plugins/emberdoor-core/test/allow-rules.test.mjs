/**
 * Permissions already given stay the same after a rename: `migrate --apply`, run by a person, adds
 * one equal rule per allow rule of ours. It never widens one, never lets a copy go past a deny or
 * ask rule, and never writes a file that is not the person's. NOW and OTHER: see names.test.mjs.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PRODUCT_NAMES, STATE_DIRS, envNames } from '../lib/names.mjs';
import { currentProduct } from '../lib/plugins.mjs';
import { migrationPlan } from '../lib/migrate.mjs';
import { matchRenamedRule, permissionRules } from '../lib/renamed-rules.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = currentProduct(CORE);
const OTHER = PRODUCT_NAMES.find((n) => n !== NOW);
const CLI = path.join(CORE, 'bin', `${NOW}.mjs`);

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

/** A project and a throwaway home, with the given settings. */
function setup({ project, local, user, managed } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'allow-rules-')));
  dirs.push(base);
  const files = {
    project: path.join(base, 'p', '.claude', 'settings.json'), local: path.join(base, 'p', '.claude', 'settings.local.json'),
    user: path.join(base, 'home', '.claude', 'settings.json'), managed: path.join(base, 'managed', 'managed-settings.json'),
  };
  for (const [k, permissions] of Object.entries({ project, local, user, managed })) {
    if (!permissions) continue;
    fs.mkdirSync(path.dirname(files[k]), { recursive: true });
    fs.writeFileSync(files[k], JSON.stringify({ model: 'kept', permissions }));
  }
  fs.mkdirSync(path.join(base, 'p', '.git'), { recursive: true });
  // The project declares our server, as a local install writes it: rules on its name are about us.
  fs.writeFileSync(path.join(base, 'p', '.mcp.json'), fs.readFileSync(path.join(CORE, '.mcp.json'), 'utf8').replaceAll('${CLAUDE_PLUGIN_ROOT}', JSON.stringify(path.resolve(CORE)).slice(1, -1)));
  const root = path.join(base, 'p');
  const plan = () => migrationPlan({ root, userSettings: files.user, managedDirs: [path.dirname(files.managed)] });
  return { root, files, plan, home: path.join(base, 'home'), applyAll: () => { for (const s of plan().steps) s.apply(); } };
}

const RULES = (n) => [
  `mcp__plugin_${n}-core_${n}__memory_write`, `mcp__plugin_${n}-core_${n}__*`, `mcp__${n}`, `mcp__${n}__runbook_get`,
  `Skill(${n}-dev:write-adr)`, `Skill(${n}-dev:*)`, `Agent(${n}-dev:spring-engineer)`, `Bash(${n} doctor)`, `Bash(${n}:*)`, `Bash(${n} *)`,
];

// A server a project declares is known by that project alone, so its rules are not copied in the person's own file.
const copied = (level) => RULES(NOW).filter((r) => level !== 'user' || !r.startsWith(`mcp__${NOW}`));

describe('the copies', () => {
  test('one rule for one rule, in the same file and list, with the wildcards it had', () => {
    for (const level of ['project', 'local', 'user']) {
      const s = setup({ [level]: { allow: ['Read', ...RULES(OTHER)], additionalDirectories: ['/x'] } });
      s.applyAll();
      const data = read(s.files[level]);
      assert.deepEqual(data.permissions.allow, ['Read', ...RULES(OTHER), ...copied(level)], level);
      assert.deepEqual([data.model, data.permissions.additionalDirectories], ['kept', ['/x']]);
      const stars = (list) => list.join('').split('*').length - 1;
      assert.equal(stars(data.permissions.allow), stars(RULES(OTHER)) + stars(copied(level)));
      for (const other of ['project', 'local', 'user'].filter((l) => l !== level)) assert.equal(fs.existsSync(s.files[other]), false, `${other} was not created`);
      assert.deepEqual(s.plan().steps, [], 'a second run adds nothing');
    }
  });

  test('rules of others, paths and patterns are never turned into a rule of ours', () => {
    const allow = ['Bash(npm test)', `Bash(node /src/${OTHER}/bin/x.mjs *)`, `Edit(${STATE_DIRS[PRODUCT_NAMES.indexOf(OTHER)]}/**)`, `mcp__${OTHER}ish__x`, `mcp__acme__${OTHER}`, `Skill(acme:${OTHER}x)`];
    const s = setup({ project: { allow } });
    s.applyAll();
    assert.deepEqual(read(s.files.project).permissions.allow, allow);
    assert.ok(s.plan().notes.some((n) => n.includes('left as it is') && n.includes(allow[1])), 'the person is told');
  });

  test('managed settings are reported and never written', () => {
    const s = setup({ managed: { allow: RULES(OTHER) } });
    const before = fs.readFileSync(s.files.managed, 'utf8');
    assert.deepEqual(s.plan().steps, []);
    assert.equal(fs.readFileSync(s.files.managed, 'utf8'), before);
    for (const r of RULES(NOW)) assert.ok(s.plan().notes.some((n) => n.startsWith(s.files.managed) && n.endsWith(r)), r);
  });

  test('a settings file that is a link is not written', () => {
    const s = setup({ user: { allow: [RULES(OTHER)[0]] } });
    const real = path.join(path.dirname(s.home), 'dotfiles.json');
    fs.renameSync(s.files.user, real);
    fs.symlinkSync(real, s.files.user);
    const before = fs.readFileSync(real, 'utf8');
    assert.deepEqual(s.plan().steps, []);
    assert.ok(s.plan().blocked.some((b) => b.includes('symlink')));
    assert.equal(fs.readFileSync(real, 'utf8'), before);
  });
});

describe('a deny or ask rule under the former name still wins', () => {
  const [exact, all] = [0, 1].map((i) => RULES(OTHER)[i]);

  test('its equivalent is written before the copied allow, in whichever file it is', () => {
    const s = setup({ project: { deny: [exact] }, user: { ask: [`Skill(${OTHER}-dev:*)`], allow: [all, `Skill(${OTHER}-dev:x)`] } });
    const lines = s.plan().steps.flatMap((x) => x.lines);
    const at = (kind) => lines.map((l) => l.includes(`add ${kind} rule`));
    assert.ok(at('allow').indexOf(true) > Math.max(at('deny').lastIndexOf(true), at('ask').lastIndexOf(true)));
    s.applyAll();
    assert.ok(read(s.files.project).permissions.deny.includes(RULES(NOW)[0]));
    assert.ok(read(s.files.user).permissions.ask.includes(`Skill(${NOW}-dev:*)`));
    assert.ok(read(s.files.user).permissions.allow.includes(RULES(NOW)[1]));
  });

  test('the connector gate applies the old deny to a tool the copied allow covers', () => {
    const s = setup({ managed: { deny: [exact] }, user: { allow: [all] } });
    const rules = permissionRules([s.files.managed]);
    assert.equal(matchRenamedRule(RULES(NOW)[0], {}, rules).decision, 'deny');
  });

  test('no copy of its kind is made while the rule has no equivalent', () => {
    for (const rule of [exact, `mcp__*${OTHER}*`]) {
      const s = setup({ managed: { deny: [rule] }, user: { allow: [all, `Skill(${OTHER}-dev:x)`] } });
      s.applyAll();
      assert.deepEqual(read(s.files.user).permissions.allow, [all, `Skill(${OTHER}-dev:x)`, `Skill(${NOW}-dev:x)`], rule);
      assert.ok(s.plan().notes.some((n) => n.includes('not carried over') && n.includes(rule)));
    }
    const shell = setup({ project: { deny: [`Bash(*${OTHER} uninstall*)`], allow: [`PowerShell(${OTHER} *)`] } });
    shell.applyAll();
    assert.deepEqual(read(shell.files.project).permissions.allow, [`PowerShell(${OTHER} *)`]);
  });

  test('a deny rule that appears, or fails to be written, after the plan stops the copy', () => {
    const s = setup({ project: { deny: [exact] }, user: { allow: [all] } });
    const copy = s.plan().steps.find((x) => x.allow);
    assert.throws(() => copy.apply(), /no equivalent/);
    assert.deepEqual(read(s.files.user).permissions.allow, [all]);
  });
});

describe('who may add them', () => {
  const run = (s, args, extra = {}) => {
    const { CLAUDECODE, CLAUDE_CONFIG_DIR, CLAUDE_PROJECT_DIR, ...rest } = process.env;
    const env = { ...rest, HOME: s.home, USERPROFILE: s.home, ...Object.fromEntries(envNames('PROJECT_DIR').map((n) => [n, s.root])), ...extra };
    return spawnSync('node', [CLI, 'migrate', ...args], { cwd: s.root, encoding: 'utf8', env });
  };

  test('the preview names each one and writes nothing', () => {
    const s = setup({ user: { allow: RULES(OTHER) } });
    const before = fs.readFileSync(s.files.user, 'utf8');
    const r = run(s, []);
    for (const rule of copied('user')) assert.ok(r.stdout.includes(`add allow rule ${rule}\n`), rule);
    assert.equal(fs.readFileSync(s.files.user, 'utf8'), before);
  });

  test('--apply writes them for a person, and not inside a Claude Code session', () => {
    const s = setup({ user: { deny: [RULES(OTHER)[0]], allow: [RULES(OTHER)[4]] } });
    const inside = run(s, ['--apply'], { CLAUDECODE: '1' });
    assert.equal(inside.status, 1);
    assert.match(inside.stdout, /not done .*your own terminal/);
    assert.deepEqual(read(s.files.user).permissions, { deny: [RULES(OTHER)[0], RULES(NOW)[0]], allow: [RULES(OTHER)[4]] }, 'the stricter rule is added, the permission is not');
    assert.equal(run(s, ['--apply']).status, 0);
    assert.deepEqual(read(s.files.user).permissions.allow, [RULES(OTHER)[4], RULES(NOW)[4]]);
  });
});
