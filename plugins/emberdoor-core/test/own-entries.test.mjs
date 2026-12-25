/**
 * What a local install wrote into a project when the checkout has moved or the product had its
 * other name: the installer replaces those entries, `migrate` proposes the same, and neither
 * touches an entry that is not ours. NOW and OTHER are explained in names.test.mjs.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { PRODUCT_NAMES, STATE_DIRS } from '../lib/names.mjs';
import { pruneEmptyDirs } from '../lib/install-record.mjs';
import { currentProduct, ownHook, ownServer, repointHooks, repointServers, rewireInstructions, instructionsBlock } from '../lib/own-entries.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(CORE, '..', '..');
const INSTALL = path.join(REPO, 'scripts', 'install.mjs');
const NOW = currentProduct(CORE);
const OTHER = PRODUCT_NAMES.find((n) => n !== NOW);
const CLI = path.join(CORE, 'bin', `${NOW}.mjs`);
const TITLE = (n) => n[0].toUpperCase() + n.slice(1);

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'own-entries-'))); dirs.push(d); return d; };
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const put = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : `${JSON.stringify(data, null, 2)}\n`);
};
const HOME = tmp();
// A person in a terminal, with a throwaway home: nothing of the running session, never the real one.
const env = () => {
  const { CLAUDECODE, CLAUDE_CONFIG_DIR, CLAUDE_PROJECT_DIR, EMBERDOOR_PROJECT_DIR, ...rest } = process.env;
  return { ...rest, HOME, USERPROFILE: HOME };
};

function project() {
  const dir = tmp();
  execFileSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}
const install = (dir, ...more) => spawnSync('node', [INSTALL, '--target', dir, '--mode', 'local', '--plugins', `${NOW}-core`, ...more], { encoding: 'utf8', env: env() });
const migrate = (dir, ...more) => spawnSync('node', [CLI, 'migrate', ...more], { cwd: dir, encoding: 'utf8', env: { ...env(), EMBERDOOR_PROJECT_DIR: dir } });
const settingsFile = (dir) => path.join(dir, '.claude', 'settings.json');
const allHooks = (settings) => Object.entries(settings.hooks || {}).flatMap(([event, groups]) => groups.flatMap((g) => (g.hooks || []).map((h) => ({ event, matcher: g.matcher || '', h }))));
const ids = (settings) => allHooks(settings).map(({ event, matcher, h }) => `${event} ${matcher} ${h.command} ${(h.args || []).join(' ')}`).sort();

/** Rewrite an installed project as if it came from a checkout elsewhere, under the other name. */
function age(dir, checkout = path.join(path.sep, 'old', 'checkout')) {
  const from = path.join(REPO, 'plugins', `${NOW}-`);
  const to = path.join(checkout, 'plugins', `${OTHER}-`);
  const move = (file) => {
    const swap = (v) => (typeof v === 'string' ? v.replaceAll(from, to).replaceAll(JSON.stringify(from).slice(1, -1), JSON.stringify(to).slice(1, -1)) : v);
    const walk = (v) => (Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : swap(v));
    put(file, walk(read(file)));
  };
  move(settingsFile(dir));
  move(path.join(dir, '.mcp.json'));
  const mcp = read(path.join(dir, '.mcp.json'));
  mcp.mcpServers = Object.fromEntries(Object.entries(mcp.mcpServers).map(([k, v]) => [k === NOW ? OTHER : k, v]));
  put(path.join(dir, '.mcp.json'), mcp);
  const record = path.join(dir, '.emberdoor', 'install-state.json');
  move(record);
  const state = read(record);
  state.merged.mcp.servers = [OTHER];
  state.plugins = [`${OTHER}-core`];
  state.files = state.files.map((f) => {
    const rel = f.source.rel.replaceAll(`${NOW}-`, `${OTHER}-`);
    const next = `.claude/${rel}`;
    if (next !== f.path) {
      fs.mkdirSync(path.dirname(path.join(dir, next)), { recursive: true });
      fs.renameSync(path.join(dir, f.path), path.join(dir, next));
      pruneEmptyDirs(path.dirname(path.join(dir, f.path)), path.join(dir, '.claude'));
    }
    return { ...f, path: next, source: { plugin: `${OTHER}-core`, rel } };
  });
  put(record, state);
  const md = path.join(dir, 'CLAUDE.md');
  fs.writeFileSync(md, fs.readFileSync(md, 'utf8').replaceAll(TITLE(NOW), TITLE(OTHER)).replace(`the \`${NOW}\` MCP tool`, `the \`${OTHER}\` MCP tool`));
}

const hook = (file, plugin = `${OTHER}-core`, extra = {}) => ({ type: 'command', command: 'node', args: [path.join(path.sep, 'x', 'plugins', plugin, 'hooks', file)], ...extra });

describe('recognising an entry of ours', () => {
  test('a script in the hooks folder of one of our plugins, under both names', () => {
    for (const n of PRODUCT_NAMES) assert.deepEqual(ownHook(hook('guard-bash.mjs', `${n}-core`)), { plugin: 'core', file: 'guard-bash.mjs' });
    assert.deepEqual(ownHook({ type: 'command', command: 'node', args: [`C:\\w\\plugins\\${OTHER}-core\\hooks\\guard-bash.mjs`] }), { plugin: 'core', file: 'guard-bash.mjs' });
  });

  test('nothing else', () => {
    for (const h of [
      null, {}, { type: 'command', command: './mine.sh' },
      hook('guard-bash.mjs', 'acme-core'),
      { ...hook('guard-bash.mjs'), command: 'bash' },
      { type: 'command', command: 'node', args: ['wrap.mjs', hook('guard-bash.mjs').args[0]] },
      { type: 'command', command: 'node', args: [path.join('plugins', `${OTHER}-core`, 'hooks', 'guard-bash.mjs')] },
      { type: 'prompt', prompt: hook('guard-bash.mjs').args[0] },
    ]) assert.equal(ownHook(h), null, JSON.stringify(h));
    assert.equal(ownServer(OTHER, { command: 'node', args: ['/srv/mine/server.mjs'] }), false);
    assert.equal(ownServer('acme', { command: 'node', args: [path.join(path.sep, 'x', 'plugins', `${OTHER}-core`, 'mcp', 'server.mjs')] }), false);
    assert.equal(ownServer(OTHER, { command: 'node', args: [path.join(path.sep, 'x', 'plugins', `${OTHER}-core`, 'mcp', 'server.mjs')] }), true);
  });
});

describe('pointing entries at this checkout', () => {
  const locate = (plugin, file) => (plugin === 'core' && file !== 'gone.mjs' ? path.join(path.sep, 'here', 'plugins', `${NOW}-core`, 'hooks', file) : null);

  test('changes the path alone: matcher, timeout, order and foreign hooks stay', () => {
    const mine = { type: 'command', command: './mine.sh' };
    const before = { PreToolUse: [{ matcher: 'Bash|X', hooks: [mine, hook('guard-bash.mjs', undefined, { timeout: 99 })] }], Stop: 'odd' };
    const copy = structuredClone(before);
    const r = repointHooks(before, locate);
    assert.deepEqual(before, copy, 'the input is not mutated');
    assert.deepEqual(r.hooks.PreToolUse, [{ matcher: 'Bash|X', hooks: [mine, { ...hook('guard-bash.mjs'), args: [locate('core', 'guard-bash.mjs')], timeout: 99 }] }]);
    assert.equal(r.hooks.Stop, 'odd');
    assert.equal(r.changes.length, 1);
  });

  test('an entry already present under the new path is not doubled, but a second matcher is kept', () => {
    const now = { ...hook('guard-bash.mjs'), args: [locate('core', 'guard-bash.mjs')] };
    const r = repointHooks({ PreToolUse: [{ matcher: 'Bash', hooks: [now] }, { matcher: 'Bash', hooks: [hook('guard-bash.mjs')] }, { matcher: 'PowerShell', hooks: [hook('guard-bash.mjs')] }] }, locate);
    assert.deepEqual(r.hooks.PreToolUse.map((g) => g.matcher), ['Bash', 'PowerShell']);
  });

  test('a script we no longer ship is reported and left', () => {
    const before = { Stop: [{ hooks: [hook('gone.mjs')] }] };
    const r = repointHooks(before, locate);
    assert.deepEqual(r.hooks, before);
    assert.equal(r.stale.length, 1);
  });

  test('a server of ours takes the present name; a stranger with either name is left', () => {
    const own = (n) => ({ command: 'node', args: [path.join(path.sep, 'x', 'plugins', `${n}-core`, 'mcp', 'server.mjs')], env: { MINE: '1' } });
    const fresh = { [NOW]: { command: 'node', args: ['/here/server.mjs'], env: { A: 'b' } } };
    const r = repointServers({ zed: { command: 'z' }, [OTHER]: own(OTHER) }, fresh);
    assert.deepEqual(Object.keys(r.servers).sort(), [NOW, 'zed'].sort());
    assert.deepEqual(r.servers[NOW].env, { MINE: '1', A: 'b' });
    assert.deepEqual(r.renamed, [[OTHER, NOW]]);

    const foreign = { command: 'npx', args: ['their-server'] };
    assert.deepEqual(repointServers({ [OTHER]: foreign }, fresh).servers[OTHER], foreign);
    const clash = repointServers({ [NOW]: foreign }, fresh);
    assert.deepEqual(clash.servers[NOW], foreign);
    assert.deepEqual(clash.conflicts, [NOW]);
  });

  test('the block in CLAUDE.md is replaced when untouched, and left when edited', () => {
    for (const [dir, was] of [STATE_DIRS, [...STATE_DIRS].reverse()]) {
      const text = `# Mine\n\n${instructionsBlock(OTHER, was)}\n\n## After\n\nkept\n`;
      const r = rewireInstructions(text, NOW, dir);
      assert.equal(r.state, 'replaced');
      assert.equal(r.text, `# Mine\n\n${instructionsBlock(NOW, dir)}\n\n## After\n\nkept\n`);
      assert.equal(rewireInstructions(r.text, NOW, dir).state, 'present');
      const edited = text.replace('Project memory index', 'My own note. Project memory index');
      assert.deepEqual(rewireInstructions(edited, NOW, dir), { state: 'edited', text: edited });
      assert.equal(rewireInstructions('# Mine\n', NOW, dir).state, 'absent');
    }
  });
});

describe('installing again after a move and a rename', () => {
  test('ends exactly where a fresh install ends, with nothing doubled', () => {
    const [fresh, moved] = [project(), project()];
    assert.equal(install(fresh).status, 0);
    assert.equal(install(moved).status, 0);
    age(moved);
    assert.ok(ids(read(settingsFile(moved))).every((l) => l.includes(`${OTHER}-core`)), 'the fixture is aged');
    const r = install(moved);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(ids(read(settingsFile(moved))), ids(read(settingsFile(fresh))));
    assert.deepEqual(Object.keys(read(path.join(moved, '.mcp.json')).mcpServers), [NOW]);
    assert.equal(fs.readFileSync(path.join(moved, 'CLAUDE.md'), 'utf8'), fs.readFileSync(path.join(fresh, 'CLAUDE.md'), 'utf8'));
    const state = read(path.join(moved, '.emberdoor', 'install-state.json'));
    assert.deepEqual(state.merged.mcp.servers, [NOW]);
    assert.ok(state.merged.settings.hooks.every((h) => !h.key.includes(`${OTHER}-`)), 'the record follows, so uninstall can still undo it');
    assert.deepEqual(state.plugins, [`${NOW}-core`]);
    const copied = (dir) => fs.readdirSync(path.join(dir, '.claude'), { recursive: true }).map(String).sort();
    assert.deepEqual(copied(moved), copied(fresh), 'no agent or skill is left under the other name');
    assert.ok(copied(moved).some((f) => f.includes(`${NOW}-`)), 'some of them carry the name');
  });

  test('keeps a copy of the other name that the person changed, and says so', () => {
    const dir = project();
    install(dir);
    age(dir);
    const agent = path.join(dir, '.claude', 'agents', `${OTHER}-orchestrator.md`);
    fs.appendFileSync(agent, '\nmine\n');
    const r = install(dir);
    assert.equal(r.status, 0, r.stderr);
    assert.match(fs.readFileSync(agent, 'utf8'), /mine/);
    assert.match(r.stdout, new RegExp(`kept .*${OTHER}-orchestrator`));
  });

  test('registers one entry for each matcher the plugin declares', () => {
    const dir = project();
    install(dir);
    const declared = read(path.join(CORE, 'hooks', 'hooks.json')).hooks;
    const want = Object.entries(declared).flatMap(([e, gs]) => gs.flatMap((g) => g.hooks.map((h) => `${e} ${g.matcher || ''} ${path.basename(h.args[0])}`))).sort();
    const got = allHooks(read(settingsFile(dir))).map(({ event, matcher, h }) => `${event} ${matcher} ${path.basename(h.args[0])}`).sort();
    assert.deepEqual(got, want);
  });

  test('an older entry of ours gains the fields we ship now and keeps the person\'s values', () => {
    const dir = project();
    install(dir);
    const s = read(settingsFile(dir));
    const shell = (x) => x.matcher?.startsWith('Bash') && ownHook(x.hooks[0])?.file === 'guard-bash.mjs';
    const g = s.hooks.PreToolUse.find(shell);
    delete g.hooks[0].onFailure;
    g.hooks[0].timeout = 77;
    put(settingsFile(dir), s);
    install(dir);
    const after2 = read(settingsFile(dir)).hooks.PreToolUse.filter(shell);
    assert.equal(after2.length, 1);
    assert.deepEqual([after2[0].hooks[0].onFailure, after2[0].hooks[0].timeout], ['block', 77]);
  });

  test('a server the project refused stays refused under the present name', () => {
    const dir = project();
    install(dir);
    age(dir);
    put(settingsFile(dir), { ...read(settingsFile(dir)), disabledMcpjsonServers: [OTHER] });
    assert.equal(install(dir).status, 0);
    assert.deepEqual(read(settingsFile(dir)).disabledMcpjsonServers, [OTHER, NOW]);
  });

  test('a refusal the installer does not write keeps the former name, on every run, and says which file', () => {
    const byCommand = (dir) => { const m = read(path.join(dir, '.mcp.json')).mcpServers[OTHER]; return { deniedMcpServers: [{ serverCommand: [m.command, ...m.args] }] }; };
    const own = path.join(HOME, '.claude', 'settings.json');
    const cases = [
      [(dir) => path.join(dir, '.claude', 'settings.local.json'), () => ({ disabledMcpjsonServers: [OTHER] })],
      [(dir) => path.join(dir, '.claude', 'settings.local.json'), () => '{ not json'],
      [(dir) => path.join(dir, 'pkg', '.claude', 'settings.json'), () => ({ disabledMcpjsonServers: [OTHER] })],
      [() => own, () => ({ deniedMcpServers: [{ serverName: OTHER }] })],
      [() => own, byCommand],
    ];
    for (const [place, content] of cases) {
      const dir = project();
      install(dir);
      age(dir);
      const [file, mcp] = [place(dir), path.join(dir, '.mcp.json')];
      put(file, content(dir));
      const before = [file, mcp].map((f) => fs.readFileSync(f, 'utf8'));
      for (const run of [install(dir), install(dir)]) {
        assert.equal(run.status, 1, run.stdout);
        assert.ok(run.stderr.includes(`keeps the name "${OTHER}"`) && run.stderr.includes(path.basename(file)), run.stderr);
      }
      assert.deepEqual([file, mcp].map((f) => fs.readFileSync(f, 'utf8')), before);
      fs.rmSync(own, { force: true });
    }
  });

  const recordOf = (dir) => read(path.join(dir, '.emberdoor', 'install-state.json')).merged.mcp.servers;
  const THEIRS = { command: 'npx', args: ['their-server'] };
  /** Add a server of the person's under the present name, uninstall, and give what .mcp.json holds. */
  function uninstalledWithTheirs(dir) {
    const file = path.join(dir, '.mcp.json');
    const now = fs.existsSync(file) ? read(file).mcpServers : {};
    put(file, { mcpServers: { ...now, [NOW]: THEIRS } });
    put(path.join(dir, '.emberdoor', 'config.json'), { enforcement: 'off' });
    const r = spawnSync('node', [CLI, 'uninstall', '--apply'], { cwd: dir, encoding: 'utf8', env: { ...env(), EMBERDOOR_PROJECT_DIR: dir } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return read(file).mcpServers;
  }

  test('while the name is kept the record holds that name alone, and uninstall leaves a server of the person', () => {
    for (const runs of [1, 2]) {
      const dir = project();
      install(dir);
      age(dir);
      put(path.join(dir, '.claude', 'settings.local.json'), { disabledMcpjsonServers: [OTHER] });
      for (let i = 0; i < runs; i += 1) assert.equal(install(dir).status, 1);
      assert.deepEqual(recordOf(dir), [OTHER]);
      assert.deepEqual(uninstalledWithTheirs(dir), { [NOW]: THEIRS });
    }
  });

  test('a record that already lists both names is corrected, and follows the name once it changes', () => {
    const dir = project();
    install(dir);
    age(dir);
    const file = path.join(dir, '.emberdoor', 'install-state.json');
    const state = read(file);
    put(file, { ...state, merged: { ...state.merged, mcp: { ...state.merged.mcp, servers: [NOW, OTHER, 'another'] } } });
    const local = path.join(dir, '.claude', 'settings.local.json');
    put(local, { disabledMcpjsonServers: [OTHER] });
    install(dir);
    assert.deepEqual(recordOf(dir), [OTHER, 'another']);
    put(local, { disabledMcpjsonServers: [OTHER, NOW] });
    assert.equal(install(dir).status, 0);
    assert.deepEqual(recordOf(dir), ['another', NOW]);
  });

  test('the record never takes a name that belongs to a server of the person, in any mode', () => {
    const start = { local: install, marketplace: (dir) => spawnSync('node', [INSTALL, '--target', dir, '--plugins', `${NOW}-core`], { encoding: 'utf8', env: env() }) };
    for (const [mode, run] of Object.entries(start)) {
      const dir = project();
      install(dir);
      age(dir);
      const file = path.join(dir, '.mcp.json');
      put(file, { mcpServers: { ...read(file).mcpServers, [NOW]: THEIRS } });
      run(dir);
      assert.deepEqual(recordOf(dir), [OTHER], mode);
      assert.deepEqual(uninstalledWithTheirs(dir), { [NOW]: THEIRS }, mode);
    }
  });

  test('migrate does not put a name of the person\'s server in the record either', () => {
    for (const ours of [true, false]) {
      const dir = project();
      install(dir);
      age(dir);
      const file = path.join(dir, '.mcp.json');
      put(file, { mcpServers: { ...(ours ? read(file).mcpServers : {}), [NOW]: THEIRS } });
      migrate(dir, '--apply');
      assert.deepEqual(recordOf(dir), ours ? [OTHER] : []);
      assert.deepEqual(uninstalledWithTheirs(dir), { [NOW]: THEIRS });
    }
  });

  test('a skill set by its former name is named with the line that keeps the setting, and no file of the person changes', () => {
    const [former, present] = [`${OTHER}-init`, `${NOW}-init`];
    const own = path.join(HOME, '.claude', 'settings.json');
    for (const place of [(dir) => path.join(dir, '.claude', 'settings.local.json'), settingsFile, () => own]) {
      const dir = project();
      const file = place(dir);
      put(file, { skillOverrides: { [former]: 'off' } });
      const before = fs.readFileSync(file, 'utf8');
      const r = install(dir);
      assert.equal(r.status, 0, r.stderr);
      assert.ok(r.stdout.includes(file) && r.stdout.includes('no longer applies') && r.stdout.includes(`"${present}": "off"`), r.stdout);
      assert.deepEqual(read(file).skillOverrides, { [former]: 'off' });
      if (file !== settingsFile(dir)) assert.equal(fs.readFileSync(file, 'utf8'), before);
      put(file, { ...read(file), skillOverrides: { [former]: 'off', [present]: 'off' } });
      assert.doesNotMatch(install(dir).stdout, /no longer applies/);
      put(file, { ...read(file), skillOverrides: { [former]: 'on' } });
      assert.doesNotMatch(install(dir).stdout, /no longer applies/);
      fs.rmSync(own, { force: true });
    }
  });

  test('a refusal in a settings file with a byte order mark holds from the first run', () => {
    const dir = project();
    install(dir);
    age(dir);
    const settings = { ...read(settingsFile(dir)), mine: 1, disabledMcpjsonServers: [OTHER] };
    put(settingsFile(dir), `\uFEFF${JSON.stringify(settings)}`);
    assert.equal(install(dir).status, 0);
    const after = read(settingsFile(dir));
    assert.deepEqual([after.mine, after.disabledMcpjsonServers], [1, [OTHER, NOW]]);
    assert.deepEqual(recordOf(dir), [NOW]);
  });

  test('with no entry to rename, a refused server is not added, and one refused by the project stays refused', () => {
    const own = path.join(HOME, '.claude', 'settings.json');
    const [first, again, refused] = [project(), project(), project()];
    install(again);
    fs.rmSync(path.join(again, '.mcp.json'));
    put(own, { disabledMcpjsonServers: [OTHER] });
    for (const dir of [first, first, again]) {
      const r = install(dir);
      assert.equal(r.status, 1, r.stdout);
      assert.ok(r.stderr.includes('our server was not added') && r.stderr.includes(own), r.stderr);
      assert.ok(!fs.existsSync(path.join(dir, '.mcp.json')));
    }
    fs.rmSync(own);
    put(settingsFile(refused), { deniedMcpServers: [{ serverName: OTHER }] });
    assert.equal(install(refused).status, 0);
    assert.deepEqual(read(settingsFile(refused)).deniedMcpServers, [{ serverName: OTHER }, { serverName: NOW }]);
  });

  test('a server of somebody else under our name is left, and the install says so and fails', () => {
    const dir = project();
    const theirs = { command: 'npx', args: ['their-server'] };
    put(path.join(dir, '.mcp.json'), { mcpServers: { [NOW]: theirs } });
    const r = install(dir);
    assert.deepEqual(read(path.join(dir, '.mcp.json')).mcpServers[NOW], theirs);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /not ours/);
  });

  test('marketplace mode does not enable a plugin under both names', () => {
    const dir = project();
    put(settingsFile(dir), { enabledPlugins: { [`${OTHER}-core@emberdoor`]: true, 'x@y': true } });
    const r = spawnSync('node', [INSTALL, '--target', dir, '--plugins', `${NOW}-core`], { encoding: 'utf8', env: env() });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(Object.keys(read(settingsFile(dir)).enabledPlugins).sort(), [`${NOW}-core@emberdoor`, 'x@y'].sort());
  });
});

describe('uninstall understands a record written under the other name', () => {
  test('removes the entries and the files', () => {
    const dir = project();
    install(dir);
    age(dir);
    put(path.join(dir, '.emberdoor', 'config.json'), { enforcement: 'off' });
    const r = spawnSync('node', [CLI, 'uninstall', '--apply'], { cwd: dir, encoding: 'utf8', env: { ...env(), EMBERDOOR_PROJECT_DIR: dir } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.doesNotMatch(r.stdout, /refused|unsafe/);
    assert.equal(fs.existsSync(settingsFile(dir)) && 'hooks' in read(settingsFile(dir)), false);
  });
});

describe('migrate', () => {
  const memory = (dir, name) => path.join(dir, '.claude', 'agent-memory', name);

  function old() {
    const dir = project();
    install(dir);
    age(dir);
    put(path.join(memory(dir, `${OTHER}-dev-spring-engineer`), 'MEMORY.md'), 'mine');
    put(path.join(memory(dir, 'acme-dev-x'), 'MEMORY.md'), 'theirs');
    const s = read(settingsFile(dir));
    s.permissions = { deny: [tool(OTHER), 'Bash(rm *)'], ask: [`Skill(${OTHER}-dev:*)`], allow: [`mcp__${OTHER}__memory_search`] };
    put(settingsFile(dir), s);
    return dir;
  }
  const tool = (n) => `mcp__plugin_${n}-core_${n}__memory_write`;
  const snapshot = (dir) => execFileSync('git', ['-C', dir, 'ls-files', '-co', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean).sort()
    .map((f) => `${f} ${fs.readFileSync(path.join(dir, f), 'utf8')}`).join('\n');

  test('previews by default and writes nothing', () => {
    const dir = old();
    const before = snapshot(dir);
    const r = migrate(dir);
    assert.equal(r.status, 1, 'there is work to do');
    assert.match(r.stdout, /preview/i);
    assert.match(r.stdout, new RegExp(`${OTHER}-dev-spring-engineer.*${NOW}-dev-spring-engineer`));
    assert.equal(snapshot(dir), before);
  });

  test('--apply lists the memory and gives every deny and ask rule its equivalent under the present name', () => {
    const dir = old();
    const r = migrate(dir, '--apply');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(!fs.existsSync(memory(dir, `${NOW}-dev-spring-engineer`)), 'never copied');
    assert.match(r.stdout, new RegExp(`${OTHER}-dev-spring-engineer is now .*${NOW}-dev-spring-engineer`));
    const p = read(settingsFile(dir)).permissions;
    assert.deepEqual(p.deny, [tool(OTHER), 'Bash(rm *)', tool(NOW)], 'the old rule stays');
    assert.deepEqual(p.ask, [`Skill(${OTHER}-dev:*)`, `Skill(${NOW}-dev:*)`]);
    assert.deepEqual(p.allow, [`mcp__${OTHER}__memory_search`], 'an allow rule is printed, never written');
    assert.ok(r.stdout.includes(`"mcp__${NOW}__memory_search"`), r.stdout);
    assert.ok(allHooks(read(settingsFile(dir))).every(({ h }) => fs.existsSync(h.args[0])), 'every hook points at a script that exists');
    assert.deepEqual(Object.keys(read(path.join(dir, '.mcp.json')).mcpServers), [NOW]);
    const s = read(settingsFile(dir));
    put(settingsFile(dir), { ...s, permissions: { ...s.permissions, allow: [...p.allow, `mcp__${NOW}__memory_search`] } });
    const again = migrate(dir);
    assert.equal(again.status, 0, again.stdout);
    assert.doesNotMatch(again.stdout, /would/);
  });

  test('never writes the files that decide whether the gates are on', () => {
    const dir = old();
    const kept = { 'config.json': { enforcement: 'gate' }, 'overrides.json': { overrides: [] }, 'approvals.json': { approvals: [{ tool: tool(OTHER) }] } };
    for (const [f, v] of Object.entries(kept)) put(path.join(dir, '.emberdoor', f), v);
    const r = migrate(dir, '--apply');
    for (const [f, v] of Object.entries(kept)) assert.deepEqual(read(path.join(dir, '.emberdoor', f)), v);
    assert.match(r.stdout, /approvals\.json/);
  });

  test('refuses a link on the way and an unreadable settings file', () => {
    const dir = old();
    const outside = tmp();
    fs.rmSync(path.join(dir, '.claude', 'agent-memory'), { recursive: true });
    put(path.join(outside, `${OTHER}-dev-x`, 'MEMORY.md'), 'outside');
    fs.symlinkSync(outside, path.join(dir, '.claude', 'agent-memory'), 'junction');
    put(settingsFile(dir), '{ broken');
    const r = migrate(dir, '--apply');
    assert.equal(r.status, 1);
    assert.ok(fs.existsSync(path.join(outside, `${OTHER}-dev-x`)));
    assert.equal(fs.readFileSync(settingsFile(dir), 'utf8'), '{ broken');
    assert.match(r.stdout, /settings\.json.*(not valid|cannot)/);
  });

  test('an unknown option is an error', () => assert.equal(migrate(project(), '--force').status, 2));
});
