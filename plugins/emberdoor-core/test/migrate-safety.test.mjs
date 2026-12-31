/**
 * What `migrate --apply` may never do: leave a person with more freedom than before, touch what is
 * not ours, move or lose their files, or leave a file half written. Every project and home here is
 * a throwaway folder. NOW and OTHER are explained in names.test.mjs.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { OWN_PLUGINS, PRODUCT_NAMES, envNames, ruleNamed } from '../lib/names.mjs';
import { OWN_AGENTS } from '../lib/own-agents.mjs';
import { currentProduct } from '../lib/plugins.mjs';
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

describe('nothing is allowed that was not', () => {
  const allow = [`Bash(${OTHER} *)`, `Skill(${OTHER}-dev:*)`, `Agent(${OTHER}-dev:spring-engineer)`, TOOL(OTHER)];
  const twins = allow.map((r) => ruleNamed(NOW, r));

  test('no settings file gains an allow rule, whatever else is in it', () => {
    for (const rest of [{}, { deny: [`Bash(${OTHER} uninstall *)`], ask: [TOOL(OTHER)] }, { deny: [`mcp__plugin_${OTHER[0]}*`, 'Bash(rm *)'] }]) {
      const s = setup({ project: { allow, ...rest }, local: { allow }, user: { allow } });
      s.run('--apply');
      for (const k of ['project', 'local', 'user']) assert.deepEqual(s.allowed(k), allow, k);
    }
  });

  test('they are printed ready to paste, the same in the preview and after', () => {
    const s = setup({ project: { allow } });
    const [preview, applied] = [s.run(), s.run('--apply')];
    for (const r of [preview, applied]) {
      assert.equal(r.status, 0, 'nothing here is wrong or left undone');
      assert.match(r.stdout, /Nothing is allowed until you add it yourself/);
      assert.deepEqual(JSON.parse(r.stdout.slice(r.stdout.indexOf('\n{') + 1)), { permissions: { allow: twins } });
      assert.ok(!r.stdout.includes('Nothing to migrate'));
    }
    assert.equal(preview.stdout.split('\n').slice(1).join('\n'), applied.stdout.split('\n').slice(1).join('\n'));
    put(s.files.project, { permissions: { allow: [...allow, ...twins] } });
    assert.match(s.run().stdout, /Nothing to migrate/);
  });
});

describe('what a person has to translate is listed with its file and line, and never edited', () => {
  const FORMER = TOOL(OTHER);
  const cases = {
    'a rule in a folder below': [['packages', 'a', '.claude', 'settings.json'], { permissions: { deny: [FORMER] } }],
    'a rule in a local file below': [['a', '.claude', 'settings.local.json'], { permissions: { ask: [`Bash(${HALF}*)`] } }],
    'the matcher of a hook': [['.claude', 'settings.json'], { hooks: { PreToolUse: [{ matcher: `mcp__plugin_${OTHER}.*`, hooks: [{ type: 'command', command: './no.sh' }] }] } }],
    'the condition of a hook': [['.claude', 'settings.local.json'], { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: './no.sh', if: `Bash(${OTHER} *)` }] }] } }],
    'a hook below': [['a', '.claude', 'settings.json'], { hooks: { PostToolUse: [{ matcher: FORMER, hooks: [] }] } }],
    'an agent': [['.claude', 'agents', 'team', 'mine.md'], `---\nname: mine\ntools: Read, ${FORMER}\n---\n${OTHER}\n`],
    'an agent with a list': [['a', '.claude', 'agents', 'mine.md'], `---\nname: mine\ndisallowedTools:\n  - ${FORMER}\n---\n`],
  };
  for (const [name, [at, data]] of Object.entries(cases)) {
    test(name, () => {
      const s = setup();
      const file = path.join(s.root, ...at);
      put(file, data);
      const before = fs.readFileSync(file, 'utf8');
      const line = before.split('\n').findIndex((l) => l.includes(HALF)) + 1;
      for (const args of [[], ['--apply']]) {
        const r = s.run(...args);
        assert.equal(r.status, 1, r.stdout);
        assert.ok(r.stdout.includes(`${file}:${line}: `), r.stdout);
        assert.match(r.stdout, /something to do by hand/);
      }
      assert.equal(fs.readFileSync(file, 'utf8'), before);
      put(file, before.replaceAll(OTHER, NOW).replaceAll(HALF, NOW.slice(0, 5)));
      assert.equal(s.run().status, 0, `settled: ${s.run().stdout}`);
    });
  }

  test('an agent beside the person\'s own settings', () => {
    const s = setup();
    put(path.join(s.home, '.claude', 'agents', 'mine.md'), `---\ntools: ${FORMER}\n---\n`);
    assert.equal(s.run().status, 1);
  });

  test('the words of an agent, another project below and installed packages are not searched', () => {
    const s = setup();
    put(path.join(s.root, '.claude', 'agents', 'mine.md'), `---\nname: mine\ndescription: uses ${OTHER}\n---\n${FORMER}\n`);
    put(path.join(s.root, 'other', '.git'), 'gitdir: x');
    for (const d of ['other', 'node_modules']) put(path.join(s.root, d, '.claude', 'settings.json'), { permissions: { deny: [FORMER] } });
    assert.equal(s.run().status, 0, s.run().stdout);
  });

  test('a settings file below that cannot be read is named', () => {
    const s = setup();
    const file = path.join(s.root, 'a', '.claude', 'settings.json');
    put(file, '{');
    const r = s.run();
    assert.equal(r.status, 1);
    assert.ok(r.stdout.includes(file));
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
      if (mcp) assert.ok(s.plan().notes.some((n) => n.includes(`mcp__${OTHER}`)), JSON.stringify(mcp));
      assert.deepEqual(s.plan().paste, []);
      s.applyAll();
      assert.deepEqual(read(s.files.project).permissions, { allow, deny: [`mcp__${OTHER}__drop`] });
      assert.equal(renamedRulesMessage(permissionRules([s.files.project]), NOW, { server: false }), null, 'nor does the session start ask for it');
    }
  });

  test('a server of ours has its rules carried over, in the project files alone', () => {
    const rules = [`mcp__${OTHER}__*`, `mcp__${OTHER}`];
    const s = setup({ project: { deny: rules, allow: rules }, user: { allow: rules }, mcp: { [OTHER]: ownServer } });
    const twins = [`mcp__${NOW}__*`, `mcp__${NOW}`];
    assert.deepEqual(s.plan().paste, [{ label: '.claude/settings.json', allow: twins }], 'in another project the same name may be somebody else\'s server');
    s.applyAll();
    assert.deepEqual(read(s.files.project).permissions.deny, [...rules, ...twins]);
  });

  test('names that only begin like ours are never turned into a rule of ours', () => {
    const allow = [
      `mcp__${OTHER}-prod__*`, `mcp__${OTHER}_x__y`, `mcp__plugin_${OTHER}-casting_${OTHER}__x`, `mcp__plugin_${OTHER}-core_${OTHER}x__y`,
      `Skill(${OTHER}-casting)`, `Skill(${OTHER}-casting:x)`, `Skill(${OTHER}-dev-tools:x)`, `Agent(${OTHER}-ops-helper)`,
      `Bash(${OTHER}.sh *)`, `Bash(${OTHER}/run.sh *)`, `Bash(${OTHER}up)`,
    ];
    const s = setup({ project: { allow }, mcp: { [OTHER]: ownServer } });
    assert.deepEqual(s.plan().paste, []);
  });

  test('the closed lists are the plugins and agents we ship', () => {
    const plugins = path.join(CORE, '..');
    const shipped = fs.readdirSync(plugins).filter((d) => d.startsWith(`${NOW}-`) && fs.existsSync(path.join(plugins, d, '.claude-plugin', 'plugin.json')));
    assert.deepEqual([...OWN_PLUGINS].sort(), shipped.map((d) => d.slice(NOW.length + 1)).sort());
    const agents = (d) => { try { return fs.readdirSync(path.join(plugins, d, 'agents')).filter((f) => f.endsWith('.md')); } catch { return []; } };
    const real = Object.fromEntries(shipped.filter((d) => agents(d).length).map((d) => [d.slice(NOW.length + 1), agents(d).map((f) => f.slice(0, -3).replace(new RegExp(`^${NOW}-`), '')).sort()]));
    assert.deepEqual(Object.fromEntries(Object.entries(OWN_AGENTS).map(([k, v]) => [k, [...v].sort()])), real);
  });
});

describe('agent memory is never copied', () => {
  test('the folders of our agents are listed with both names, those of a person are not', () => {
    const s = setup();
    const own = [`${OTHER}-ops-helper`, `${OTHER}-dev-ux-architect-2`, `${OTHER}-casting-ux-architect`, OTHER];
    const ours = [`${OTHER}-dev-ux-architect`, `${OTHER}-core-${OTHER}-orchestrator`];
    const dir = path.join(s.root, '.claude', 'agent-memory');
    for (const n of [...own, ...ours]) put(path.join(dir, n, 'MEMORY.md'), n);
    const r = s.run('--apply');
    assert.equal(r.status, 0, r.stdout);
    for (const n of ours) assert.ok(r.stdout.includes(`${n} is now .claude/agent-memory/${n.replaceAll(OTHER, NOW)}`), r.stdout);
    for (const n of own) assert.ok(!r.stdout.includes(`${n} is now`), n);
    assert.match(r.stdout, /copy each folder/);
    assert.deepEqual(fs.readdirSync(dir).sort(), [...own, ...ours].sort());
  });
});

describe('a server the person refused stays refused', () => {
  const LISTS = {
    disabledMcpjsonServers: [['acme', OTHER], ['acme', OTHER, NOW]],
    deniedMcpServers: [[{ serverName: 'acme' }, { serverName: OTHER }], [{ serverName: 'acme' }, { serverName: OTHER }, { serverName: NOW }]],
  };
  const names = (s) => Object.keys(read(path.join(s.root, '.mcp.json')).mcpServers);
  const start = (files) => {
    const s = setup({ mcp: { [OTHER]: ownServer } });
    for (const [k, v] of Object.entries(files)) put(k in s.files ? s.files[k] : path.join(s.root, k), v);
    return s;
  };

  for (const [key, [before, after]] of Object.entries(LISTS)) {
    for (const where of ['project', 'local', 'user']) {
      test(`${key} in the ${where} file gains the present name, and only then is the server renamed`, () => {
        const s = start({ [where]: { [key]: before, enableAllProjectMcpServers: true } });
        assert.ok(s.run().stdout.includes(`add "${NOW}" to ${key}`));
        const r = s.run('--apply');
        assert.equal(r.status, 0, r.stdout);
        assert.deepEqual(read(s.files[where])[key], after);
        assert.deepEqual(names(s), [NOW]);
        assert.match(s.run().stdout, /Nothing to migrate/);
      });
    }
    test(`${key} in a file that is not written here keeps the former name`, () => {
      const file = path.join('a', '.claude', 'settings.json');
      const s = start({ [file]: { [key]: before } });
      const preview = s.run();
      const r = s.run('--apply');
      for (const x of [preview, r]) {
        assert.equal(x.status, 1);
        assert.ok(x.stdout.includes(`${path.join(s.root, file)}:2: ${key}`), x.stdout);
        assert.match(x.stdout, /keeps the name/);
      }
      assert.deepEqual(names(s), [OTHER]);
      assert.deepEqual(read(path.join(s.root, file))[key], before);
      put(path.join(s.root, file), { [key]: after });
      s.run('--apply');
      assert.deepEqual(names(s), [NOW], 'once the person has added it');
    });
  }

  test('a settings file that cannot be read keeps the former name, and says which', () => {
    for (const where of ['project', 'user', path.join('a', '.claude', 'settings.local.json')]) {
      const s = start({ [where]: '{' });
      const r = s.run('--apply');
      assert.equal(r.status, 1);
      assert.match(r.stdout, /keeps the name .* because .*settings.*\.json is not valid JSON/);
      assert.deepEqual(names(s), [OTHER], where);
    }
  });

  test('a list that refuses it by its command, and one that hides our skill, are for the person', () => {
    const lists = [[{ deniedMcpServers: [{ serverCommand: [ownServer.command, ...ownServer.args] }] }, OTHER], [{ skillOverrides: { [`${OTHER}-init`]: 'off' } }, NOW]];
    for (const [list, server] of lists) {
      const s = start({ user: list });
      const r = s.run('--apply');
      assert.equal(r.status, 1);
      assert.ok(r.stdout.includes(`${s.files.user}:2: ${Object.keys(list)[0]} names`), r.stdout);
      assert.deepEqual(names(s), [server]);
      assert.deepEqual(read(s.files.user), list);
    }
  });

  test('a list that changes between the settings and the server is noticed', () => {
    const s = start({ local: { disabledMcpjsonServers: [OTHER] } });
    const { steps } = s.plan();
    assert.equal(steps.length, 2);
    assert.throws(() => steps[1].apply(), /refuses it/, 'the settings were not written first');
    assert.deepEqual(names(s), [OTHER]);
  });
});

describe('a write cut short leaves the old file whole', () => {
  const many = Array.from({ length: 60 }, (_, i) => `Bash(${OTHER} memory ${i} *)`);
  const beside = (file) => fs.readdirSync(path.dirname(file)).filter((f) => f.startsWith('settings') || f.startsWith('.settings'));

  test('a disk that fills up half way through', { skip: process.platform === 'win32' }, () => {
    const s = setup({ project: { deny: many } });
    const before = fs.readFileSync(s.files.project, 'utf8');
    const { CLAUDECODE, ...rest } = process.env;
    // Coverage off in the child: the limit below would cut its coverage file and spoil the whole report.
    // Empty, not removed: Node passes the variable on to a child when it is missing from `env`.
    const env = { ...rest, NODE_V8_COVERAGE: '', HOME: s.home, ...Object.fromEntries(envNames('PROJECT_DIR').map((n) => [n, s.root])) };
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

  const git = (s, ...args) => spawnSync('git', ['-C', s.root, ...args], { encoding: 'utf8' });
  /** A project under git, with a state folder whose scratch folder git ignores when `ignored`. */
  function repository(ignored) {
    const s = setup({ local: { deny: [`Bash(${OTHER} uninstall *)`] } });
    git(s, 'init', '-q');
    put(path.join(s.root, `.${NOW}`, 'config.json'), {});
    put(path.join(s.root, '.gitignore'), `.claude/settings.local.json\n${ignored ? `.${NOW}/scratch/\n` : ''}`);
    fs.chmodSync(s.files.local, 0o600);
    return s;
  }
  const keptBy = (r) => r.stdout.split('\n').filter((l) => l.includes('before-migrate')).map((l) => l.trim());

  test('the former content is kept where git does not show it, as private as it was', () => {
    for (const ignored of [true, false]) {
      const s = repository(ignored);
      const before = fs.readFileSync(s.files.local, 'utf8');
      const untracked = git(s, 'status', '--porcelain', '-uall').stdout;
      const preview = keptBy(s.run());
      const r = s.run('--apply');
      assert.equal(r.status, 0, r.stdout);
      const kept = keptBy(r);
      assert.deepEqual(kept, preview, 'the preview names the same place');
      assert.equal(kept.length, 1);
      assert.ok(kept[0].startsWith(ignored ? path.join(s.root, `.${NOW}`, 'scratch') : path.join(s.home, '.claude')), kept[0]);
      assert.equal(fs.readFileSync(kept[0], 'utf8'), before);
      if (process.platform !== 'win32') for (const f of [kept[0], s.files.local]) assert.equal(fs.statSync(f).mode & 0o777, 0o600);
      assert.equal(git(s, 'status', '--porcelain', '-uall').stdout, untracked, 'git sees nothing new');
    }
  });

  test('with no such place the file is not changed', () => {
    const s = repository(false);
    fs.mkdirSync(s.home, { recursive: true });
    spawnSync('git', ['-C', s.home, 'init', '-q']);
    const before = fs.readFileSync(s.files.local, 'utf8');
    const r = s.run('--apply');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /not done .*secrets/);
    assert.equal(fs.readFileSync(s.files.local, 'utf8'), before);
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
