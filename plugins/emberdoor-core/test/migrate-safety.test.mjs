/**
 * What `migrate --apply` may never do: leave a person with more freedom than before, touch what is
 * not ours, move or lose their files, or leave a file half written. Every project and home here is
 * a throwaway folder. NOW and OTHER are explained in names.test.mjs.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { OWN_PLUGINS, PRODUCT_NAMES, envNames, ruleNamed } from '../lib/names.mjs';
import { OWN_AGENTS } from '../lib/own-agents.mjs';
import { currentProduct } from '../lib/plugins.mjs';
import { mayTouch } from '../lib/allow-rules.mjs';
import { migrationPlan } from '../lib/migrate.mjs';
import { repointHooks } from '../lib/own-entries.mjs';
import { permissionRules, renamedRulesMessage } from '../lib/renamed-rules.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NOW = currentProduct(CORE);
const OTHER = PRODUCT_NAMES.find((n) => n !== NOW);
const CLI = path.join(CORE, 'bin', `${NOW}.mjs`);
const HALF = OTHER.slice(0, 5);
const TOOL = (n) => `mcp__plugin_${n}-core_${n}__memory_write`;

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const put = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
};
const ownServer = { command: 'node', args: [path.join(path.sep, 'x', 'plugins', `${OTHER}-core`, 'mcp', 'server.mjs')] };
const theirServer = { command: 'npx', args: ['their-server'] };

/** A project and a throwaway home. A string is written as it is, anything else as permissions. */
function setup({ project, local, user, managed, mcp } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'migrate-safety-')));
  dirs.push(base);
  const root = path.join(base, 'p');
  const home = path.join(base, 'home');
  const files = {
    project: path.join(root, '.claude', 'settings.json'), local: path.join(root, '.claude', 'settings.local.json'),
    user: path.join(home, '.claude', 'settings.json'), managed: path.join(base, 'managed', 'managed-settings.json'),
  };
  for (const [k, v] of Object.entries({ project, local, user, managed })) if (v) put(files[k], typeof v === 'string' ? v : { model: 'kept', permissions: v });
  if (mcp) put(path.join(root, '.mcp.json'), { mcpServers: mcp });
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  const plan = () => migrationPlan({ root, userSettings: files.user, managedDirs: [path.dirname(files.managed)] });
  const applyAll = () => { for (const s of plan().steps) s.apply(); };
  const run = (...args) => {
    const { CLAUDECODE, CLAUDE_CONFIG_DIR, CLAUDE_PROJECT_DIR, ...rest } = process.env;
    const env = { ...rest, HOME: home, USERPROFILE: home, ...Object.fromEntries(envNames('PROJECT_DIR').map((n) => [n, root])) };
    return spawnSync(process.execPath, [CLI, 'migrate', ...args], { cwd: root, encoding: 'utf8', env });
  };
  return { root, home, files, plan, applyAll, run, allowed: (k = 'project') => read(files[k]).permissions.allow };
}

describe('no permission goes past a rule that is stricter', () => {
  const CASES = [
    ['Bash', `Bash(${OTHER} *)`, [`Bash(${HALF}*)`, `Bash(${OTHER[0]}*)`, `Bash(${OTHER.slice(0, -1)}? memory *)`, `Bash(*${OTHER} memory*)`, 'Bash(* --force)', 'Bash', `PowerShell(${HALF}*)`]],
    ['Skill', `Skill(${OTHER}-dev:*)`, [`Skill(${HALF}*)`, 'Skill(*:write-adr)', 'Skill']],
    ['Agent', `Agent(${OTHER}-dev:spring-engineer)`, [`Agent(${HALF}*)`, `Task(${HALF}*)`, 'Agent(model:opus)']],
    ['MCP', TOOL(OTHER), [`mcp__plugin_${OTHER[0]}*`, `mcp__plugin_${OTHER}-core_${OTHER[0]}*`, `mcp__*_${OTHER[0]}*__memory_write`, 'mcp__*__memory_write', '*']],
  ];
  for (const [name, allow, rules] of CASES) {
    for (const kind of ['deny', 'ask']) {
      for (const rule of rules) {
        test(`${name}: ${kind} ${rule} keeps ${allow} from being copied, and both are named`, () => {
          for (const where of ['project', 'user', 'managed']) {
            const s = setup(where === 'project' ? { project: { [kind]: [rule], allow: [allow] } } : { project: { allow: [allow] }, [where]: { [kind]: [rule] } });
            const said = s.plan();
            assert.ok(said.notes.some((n) => n.includes(ruleNamed(NOW, allow)) && n.includes(rule)), said.notes.join('\n'));
            s.applyAll();
            assert.deepEqual(s.allowed(), [allow], where);
          }
        });
      }
    }
  }

  test('a rule about something else holds nothing back', () => {
    const allow = [`Bash(${OTHER} *)`, `Skill(${OTHER}-dev:*)`, TOOL(OTHER)];
    const s = setup({ project: { deny: ['Bash(rm *)', 'Bash(sudo:*)', 'Read(.env)', 'WebFetch', 'mcp__github__*', 'Skill(acme:thing)'], ask: ['Bash(git push *)'], allow } });
    s.applyAll();
    assert.deepEqual(s.allowed(), [...allow, ...allow.map((r) => ruleNamed(NOW, r))]);
    assert.deepEqual(s.plan().steps, [], 'and a second run does nothing');
  });

  test('a settings file that cannot be read, or whose rules cannot, holds back every copy', () => {
    const allow = [`Bash(${OTHER} *)`];
    const broken = `{"permissions":{"deny":["Bash(${OTHER} profile *)"],}}`;
    for (const user of [broken, '{"permissions":{"deny":"Bash"}}', '{"permissions":{"ask":[7]}}', '[]']) {
      const s = setup({ project: { allow }, user });
      assert.ok(s.plan().notes.some((n) => n.includes(s.files.user) && n.includes('not carried over')), user);
      s.applyAll();
      assert.deepEqual(s.allowed(), allow, user);
      assert.equal(fs.readFileSync(s.files.user, 'utf8'), user, 'the file is left as it is');
    }
  });

  test('two patterns meet only when one text fits both', () => {
    for (const [a, b] of [['Bash(a*c)', 'Bash(*bc)'], ['Bash(git:*)', 'Bash(git)'], ['Bash(x *)', 'Bash(x)'], ['mcp__s', 'mcp__s__t'], ['*', 'Skill(q)'], ['Bash(A  b)', 'Bash(a b)'], ['mcp__s__t(k:v)', 'mcp__s__*']]) {
      assert.equal(mayTouch(a, b), true, `${a} ${b}`);
      assert.equal(mayTouch(b, a), true, `${b} ${a}`);
    }
    for (const [a, b] of [['Bash(a*)', 'Bash(b*)'], ['Bash(git *)', 'Skill(git *)'], ['mcp__s__t', 'mcp__s__u'], ['Bash(*x)', 'Bash(*y)'], ['mcp__s', 'mcp__st__t']]) assert.equal(mayTouch(a, b), false, `${a} ${b}`);
    assert.equal(mayTouch(`Bash(${'a*'.repeat(4000)}b)`, `Bash(${'a'.repeat(8000)})`), true, 'too long to tell counts as touching');
  });
});

describe('a deny or ask that cannot be translated is said, first, and is not "nothing to do"', () => {
  const RULES = [
    `Bash(npx ${OTHER} *)`, `mcp__*${OTHER}*`, `Bash(* ${OTHER} *)`, `Edit(.${OTHER}/**)`, `Write(.${OTHER}/config.json)`, `Skill(${HALF}*)`, `Bash(${OTHER[0]}*)`,
  ];
  for (const kind of ['deny', 'ask']) {
    for (const rule of RULES) {
      test(`${kind} ${rule}`, () => {
        const s = setup({ project: { [kind]: [rule] } });
        const r = s.run();
        assert.equal(r.status, 1, r.stdout);
        assert.ok(r.stdout.includes(rule), r.stdout);
        assert.ok(!r.stdout.includes('Nothing to migrate'));
        assert.ok(r.stdout.split('\n').findIndex((l) => l.includes(rule)) <= 2, 'before anything else');
        s.applyAll();
        assert.deepEqual(read(s.files.project).permissions[kind], [rule]);
      });
    }
  }

  test('once the person has added the rule under the present name, it is settled', () => {
    for (const rule of RULES.filter((r) => r.includes(OTHER))) {
      const s = setup({ project: { deny: [rule, rule.replaceAll(OTHER, NOW)] } });
      assert.equal(s.run().status, 0, `${rule}\n${s.run().stdout}`);
    }
    assert.equal(setup({ project: { deny: [`Bash(${OTHER[0]}*)`, `Bash(${NOW[0]}*)`] } }).run().status, 0);
  });

  test('a rule on somebody else\'s thing with our name in it is not our business', () => {
    const s = setup({ project: { deny: [`mcp__acme__${OTHER}`, `Bash(${OTHER}ish *)`] } });
    assert.equal(s.run().status, 0, s.run().stdout);
  });
});

describe('only what one of our plugins provides', () => {
  test('a server of the person under our earlier name keeps its rules, and is named', () => {
    const allow = [`mcp__${OTHER}__*`];
    for (const mcp of [{ [OTHER]: theirServer }, undefined, { [OTHER]: theirServer, [NOW]: ownServer }]) {
      const s = setup({ project: { allow, deny: [`mcp__${OTHER}__drop`] }, mcp });
      assert.ok(s.plan().notes.some((n) => n.includes(allow[0])), JSON.stringify(mcp));
      s.applyAll();
      assert.deepEqual(read(s.files.project).permissions, { allow, deny: [`mcp__${OTHER}__drop`] });
      assert.equal(renamedRulesMessage(permissionRules([s.files.project]), NOW, { server: false }), null, 'nor does the session start ask for it');
    }
  });

  test('a server of ours has its rules carried over, in the project files alone', () => {
    const allow = [`mcp__${OTHER}__*`, `mcp__${OTHER}`];
    const s = setup({ project: { allow }, user: { allow }, mcp: { [OTHER]: ownServer } });
    for (const step of s.plan().steps.filter((x) => x.allow)) step.apply();
    assert.deepEqual(s.allowed(), [...allow, `mcp__${NOW}__*`, `mcp__${NOW}`]);
    assert.deepEqual(s.allowed('user'), allow, 'in another project the same name may be somebody else\'s server');
  });

  test('names that only begin like ours are never turned into a rule of ours', () => {
    const allow = [
      `mcp__${OTHER}-prod__*`, `mcp__${OTHER}_x__y`, `mcp__plugin_${OTHER}-casting_${OTHER}__x`, `mcp__plugin_${OTHER}-core_${OTHER}x__y`,
      `Skill(${OTHER}-casting)`, `Skill(${OTHER}-casting:x)`, `Skill(${OTHER}-dev-tools:x)`, `Agent(${OTHER}-ops-helper)`,
      `Bash(${OTHER}.sh *)`, `Bash(${OTHER}/run.sh *)`, `Bash(${OTHER}up)`,
    ];
    const s = setup({ project: { allow }, mcp: { [OTHER]: ownServer } });
    for (const step of s.plan().steps.filter((x) => x.allow)) step.apply();
    assert.deepEqual(s.allowed(), allow);
  });

  test('the closed lists are the plugins and agents we ship', () => {
    const plugins = path.join(CORE, '..');
    const shipped = fs.readdirSync(plugins).filter((d) => d.startsWith(`${NOW}-`) && fs.existsSync(path.join(plugins, d, '.claude-plugin', 'plugin.json')));
    assert.deepEqual([...OWN_PLUGINS].sort(), shipped.map((d) => d.slice(NOW.length + 1)).sort());
    const agents = (d) => { try { return fs.readdirSync(path.join(plugins, d, 'agents')).filter((f) => f.endsWith('.md')); } catch { return []; } };
    const real = Object.fromEntries(shipped.map((d) => [d.slice(NOW.length + 1), agents(d).map((f) => f.slice(0, -3).replace(new RegExp(`^${NOW}-`), '')).sort()]));
    assert.deepEqual(Object.fromEntries(Object.entries(OWN_AGENTS).map(([k, v]) => [k, [...v].sort()])), real);
  });
});

describe('agent memory is copied, never moved', () => {
  const memory = (s, name, ...rest) => path.join(s.root, '.claude', 'agent-memory', name, ...rest);

  test('the original stays whole, and a second run does nothing', () => {
    const s = setup();
    for (const f of [['MEMORY.md'], ['deep', 'x.md']]) put(memory(s, `${OTHER}-dev-ux-architect`, ...f), f.join('/'));
    put(memory(s, `${OTHER}-core-${OTHER}-orchestrator`, 'MEMORY.md'), 'o');
    s.applyAll();
    for (const n of [OTHER, NOW]) {
      assert.equal(fs.readFileSync(memory(s, `${n}-dev-ux-architect`, 'deep', 'x.md'), 'utf8'), 'deep/x.md', n);
      assert.equal(fs.readFileSync(memory(s, `${n}-core-${n}-orchestrator`, 'MEMORY.md'), 'utf8'), 'o', n);
    }
    assert.equal(fs.readdirSync(memory(s, '.')).length, 4, 'nothing temporary is left');
    const again = s.plan();
    assert.deepEqual([again.steps, again.blocked], [[], []]);
  });

  test('the memory of a person\'s own agent is not touched', () => {
    const s = setup();
    const own = [`${OTHER}-ops-helper`, `${OTHER}-dev-ux-architect-2`, `${OTHER}-casting-ux-architect`, OTHER];
    for (const n of own) put(memory(s, n, 'MEMORY.md'), n);
    s.applyAll();
    assert.deepEqual(fs.readdirSync(memory(s, '.')).sort(), [...own].sort());
  });

  test('a folder with a link in it is not copied, and a copy that fails leaves nothing behind', (t) => {
    const s = setup();
    const from = memory(s, `${OTHER}-dev-ux-architect`);
    put(path.join(from, 'MEMORY.md'), 'x');
    const step = s.plan().steps[0];
    try { fs.symlinkSync(s.root, path.join(from, 'way'), 'junction'); } catch { return t.skip('no links here'); }
    assert.throws(() => step.apply(), /link/);
    assert.deepEqual(fs.readdirSync(memory(s, '.')), [`${OTHER}-dev-ux-architect`]);
    assert.deepEqual(s.plan().steps, []);
    assert.ok(s.plan().blocked.some((b) => b.includes('link')));
  });
});

describe('a write cut short leaves the old file whole', () => {
  const many = Array.from({ length: 60 }, (_, i) => `Bash(${OTHER} memory ${i} *)`);
  const beside = (file) => fs.readdirSync(path.dirname(file)).filter((f) => f.startsWith('settings') || f.startsWith('.settings'));

  test('a disk that fills up half way through', { skip: process.platform === 'win32' }, () => {
    const s = setup({ project: { deny: many } });
    const before = fs.readFileSync(s.files.project, 'utf8');
    const { CLAUDECODE, ...rest } = process.env;
    const env = { ...rest, HOME: s.home, ...Object.fromEntries(envNames('PROJECT_DIR').map((n) => [n, s.root])) };
    // Room for a copy of the old file, not for the new one, which is twice as long. A shell counts in
    // blocks of 512 or of 1024 bytes: ask it.
    const probe = path.join(s.home, 'probe');
    fs.mkdirSync(s.home, { recursive: true });
    spawnSync('/bin/sh', ['-c', 'trap "" XFSZ; ulimit -f 1; head -c 2000 /dev/zero > "$0"', probe]);
    const blocks = Math.ceil((before.length * 1.3) / fs.statSync(probe).size);
    const r = spawnSync('/bin/sh', ['-c', `trap '' XFSZ; ulimit -f ${blocks}; exec "$0" "$@"`, process.execPath, CLI, 'migrate', '--apply'], { cwd: s.root, env, encoding: 'utf8' });
    assert.notEqual(r.status, 0, r.stdout);
    assert.equal(fs.readFileSync(s.files.project, 'utf8'), before);
    assert.ok(!beside(s.files.project).some((f) => f.endsWith('.tmp')));
  });

  test('the former content stays beside it, with the same permissions, once per run', { skip: process.platform === 'win32' }, () => {
    const s = setup({ project: { deny: [`Bash(${OTHER} uninstall *)`], allow: [`Skill(${OTHER}-dev:x)`] } });
    fs.chmodSync(s.files.project, 0o600);
    const before = fs.readFileSync(s.files.project, 'utf8');
    assert.equal(s.run('--apply').status, 0);
    const kept = beside(s.files.project).filter((f) => f !== 'settings.json');
    assert.equal(kept.length, 1);
    const backup = path.join(path.dirname(s.files.project), kept[0]);
    assert.equal(fs.readFileSync(backup, 'utf8'), before);
    for (const f of [backup, s.files.project]) assert.equal(fs.statSync(f).mode & 0o777, 0o600);
    assert.ok(read(s.files.project).permissions.allow.includes(`Skill(${NOW}-dev:x)`));
  });

  test('a file somebody changed after the preview is not overwritten', () => {
    const s = setup({ project: { deny: many } });
    const [step] = s.plan().steps;
    const changed = JSON.stringify({ permissions: { deny: ['Bash'] } });
    fs.writeFileSync(s.files.project, changed);
    assert.throws(() => step.apply(), /changed/);
    assert.equal(fs.readFileSync(s.files.project, 'utf8'), changed);
  });

  test('a file with a second name elsewhere is replaced here and unchanged there', () => {
    const s = setup({ project: { deny: many.slice(0, 1) } });
    const outside = path.join(s.home, 'theirs.json');
    fs.mkdirSync(s.home, { recursive: true });
    fs.linkSync(s.files.project, outside);
    const before = fs.readFileSync(outside, 'utf8');
    s.applyAll();
    assert.equal(fs.readFileSync(outside, 'utf8'), before);
    assert.equal(read(s.files.project).permissions.deny.length, 2);
  });
});

describe('two entries for one hook become one only when nothing is lost', () => {
  const at = (n) => path.join(path.sep, n, 'plugins', `${OTHER}-core`, 'hooks', 'guard-bash.mjs');
  const locate = () => path.join(path.sep, 'here', 'hooks', 'guard-bash.mjs');
  const hook = (n, extra = {}) => ({ type: 'command', command: 'node', args: [at(n)], ...extra });
  const join = (...groups) => repointHooks({ PreToolUse: groups.map(([h, g = {}]) => ({ matcher: 'Bash', ...g, hooks: [h] })) }, locate);
  const left = (r) => r.hooks.PreToolUse.flatMap((g) => g.hooks);

  test('the one without a condition wins, whichever comes first, and the preview names the other', () => {
    const limited = hook('a', { if: 'Bash(git *)' });
    for (const pair of [[[limited], [hook('b')]], [[hook('b')], [limited]]]) {
      const r = join(...pair);
      assert.deepEqual(left(r), [{ type: 'command', command: 'node', args: [locate()] }]);
      assert.equal(r.dropped.length, 1);
    }
  });

  test('two that differ in anything else both stay', () => {
    for (const extra of [{ timeout: 5 }, { onFailure: 'block' }, { async: true }]) assert.equal(left(join([hook('a')], [hook('b', extra)])).length, 2, JSON.stringify(extra));
    assert.equal(left(join([hook('a', { if: 'Bash(git *)' })], [hook('b', { if: 'Bash(npm *)' })])).length, 2);
    assert.equal(left(join([hook('a', { if: 'Bash(git *)', timeout: 5 })], [hook('b')])).length, 2);
    assert.equal(left(join([hook('a')], [hook('b'), { matcher: 'PowerShell' }])).length, 2);
  });

  test('two equal ones become one', () => assert.equal(left(join([hook('a', { timeout: 5 })], [hook('b', { timeout: 5 })])).length, 1));
});
