/**
 * Where a paid run of the outcome eval may start (pilot readiness, D35): a container, a virtual machine or a
 * separate account that holds the checkout, the pinned Claude Code and one credential; from a clean shell; and
 * each arm's plugins and MCP servers are exactly the expected ones. Nothing here starts `claude`.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { folderState, placeOf, placeProblems, shellProblems, thisComputer, versionProblems } from '../../../evals/outcome/place.mjs';
import { EMBERDOOR_PLUGINS, ROOT, armSettings, armSetup, builtinPlugins, expectedSurface, fixtureTree, parseStreamJson, scratchDir, surfaceProblems, ALLOWED_TOOLS } from '../../../evals/outcome/harness.mjs';
import { args, loadDataset, runCampaign, runEval, unknownWords } from '../../../evals/outcome/run.mjs';

const computer = ({ platform = 'linux', there = [], prints = { id: 'staff' }, user = 'ann', home = '/home/ann', envHome = home, files = [], closed = [], text = {} } = {}) => ({
  platform, user, home, envHome, folder: (d) => (closed.includes(d.split(path.sep).at(-1)) ? 'closed' : files.includes(d.split(path.sep).at(-1)) ? 'files' : 'empty'),
  read: (f) => text[f.split(path.sep).join('/')] ?? null, exists: (f) => there.includes(f.split(path.sep).join('/')), run: (cmd) => prints[cmd] ?? null,
});
const TOKEN = { ANTHROPIC_API_KEY: 'k' };

describe('where the harness is', () => {
  for (const [name, on, kind] of [
    ['Docker', { there: ['/.dockerenv'] }, 'container'],
    ['Podman', { there: ['/run/.containerenv'] }, 'container'],
    ['a container systemd knows', { prints: { 'systemd-detect-virt': 'lxc\n' } }, 'container'],
    ['a virtual machine on Linux', { prints: { 'systemd-detect-virt': 'kvm\n' } }, 'virtual machine'],
    ['a virtual machine on macOS', { platform: 'darwin', prints: { sysctl: '1\n' } }, 'virtual machine'],
    ['Linux on the machine itself', { prints: { 'systemd-detect-virt': 'none\n' } }, null],
    ['WSL, which sees the disks of Windows', { prints: { 'systemd-detect-virt': 'wsl\n' } }, null],
    ['macOS on the machine itself', { platform: 'darwin', prints: { sysctl: '0\n' } }, null],
    ['Windows, where nothing is asked', { platform: 'win32', there: ['/.dockerenv'] }, null],
    ['a machine that does not answer', {}, null],
  ]) test(`${name}: ${kind ?? 'not isolated'}`, () => assert.equal(placeOf(computer(on))?.kind ?? null, kind));
});

describe('what stops a paid run', () => {
  const inside = { there: ['/.dockerenv'] };
  const problems = (on, a = {}, env = TOKEN) => placeProblems(a, { env, computer: computer(on) });
  test('nothing, in a container with the pinned version and one credential', () => assert.deepEqual(problems(inside), []));
  test('the person\'s own machine', () => assert.match(problems({}).join(), /container, a virtual machine or a separate account/));
  test('a separate account is a statement that names the account in use', () => {
    assert.deepEqual(problems({}, { separateAccount: 'ann' }), []);
    assert.match(problems({}, { separateAccount: 'bob' }).join(), /runs as ann, not as bob/);
  });
  for (const file of ['.ssh', '.aws', '.config/gh', '.netrc', '.claude/.credentials.json', '.claude.json', '.npmrc']) {
    test(`a home that holds ${file}, also in a container`, () => {
      const there = [...inside.there, `/home/ann/${file}`];
      const text = { '/home/ann/.npmrc': '//registry.example/:_authToken=x', '/home/ann/.claude.json': '{"oauthAccount":{"accountUuid":"x"}}' };
      assert.ok(problems({ there, text }).join().includes(`~/${file}`));
      assert.ok(problems({ there, text }, { separateAccount: 'ann' }).join().includes(`~/${file}`));
    });
  }
  test('no credential, or two', () => {
    assert.match(problems(inside, {}, {}).join(), /exactly one of/);
    assert.match(problems(inside, {}, { ...TOKEN, CLAUDE_CODE_OAUTH_TOKEN: 't' }).join(), /exactly one of/);
    assert.match(problems(inside, {}, { ...TOKEN, AWS_SECRET_ACCESS_KEY: 's', GITHUB_TOKEN: 'g' }).join(), /AWS_SECRET_ACCESS_KEY, GITHUB_TOKEN/);
  });
  test('HOME on an empty folder does not empty an account', () => {
    for (const on of [{ envHome: '/tmp/empty' }, { ...inside, envHome: '/tmp/empty' }]) assert.match(problems(on, { separateAccount: 'ann' }).join(), /HOME is \/tmp\/empty, and the home folder of ann is \/home\/ann/);
    assert.match(problems({ envHome: '/tmp/empty', there: ['/home/ann/.ssh'] }, { separateAccount: 'ann' }).join(), /~\/\.ssh/, 'the folder of the system is read');
  });
  test('somebody\'s own account is not a separate one', () => {
    const own = (on) => problems(on, { separateAccount: 'ann' }).join();
    assert.match(own({ prints: { id: 'staff everyone admin\n' } }), /may administer this computer \(admin\)/);
    assert.match(own({ prints: { id: 'ann sudo' } }), /\(sudo\)/);
    for (const group of ['docker', 'lxd']) assert.match(own({ prints: { id: `ann ${group}\n` } }), new RegExp(`may administer this computer \\(${group}\\)`), 'the group gives the whole computer');
    assert.match(own({ files: ['Documents', 'Desktop'] }), /keeps files in ~\/Desktop, ~\/Documents/);
    const closed = own({ files: ['Desktop'], closed: ['Documents'] });
    assert.match(closed, /~\/Documents could not be read/);
    assert.match(closed, /keeps files in ~\/Desktop:/, 'only what was seen is said to be there');
    assert.match(own({ prints: {} }), /groups of ann could not be read/);
    assert.match(own({ platform: 'win32' }), /could not be read/, 'nothing is recognised on Windows');
  });
  test('a folder holds files, is empty, or could not be read', () => {
    const home = scratchDir('outcome-folders-');
    const at = (...names) => path.join(home, ...names);
    try {
      fs.mkdirSync(at('Music', 'Music', 'Media'), { recursive: true });
      fs.writeFileSync(at('Music', '.localized'), '');
      assert.equal(folderState(at('Music')), 'empty', 'folders inside folders, and a hidden name, are no files of a person');
      assert.equal(folderState(at('absent')), 'empty');
      fs.writeFileSync(at('Music', 'Music', 'Media', 'song.txt'), 'x');
      assert.equal(folderState(at('Music')), 'files');
      fs.mkdirSync(at('Linked'));
      fs.symlinkSync(at('Music'), at('Linked', 'elsewhere'), 'junction');
      assert.equal(folderState(at('Linked')), 'files', 'a link is not followed, and is something');
      fs.writeFileSync(at('a-file'), 'x');
      assert.equal(folderState(at('a-file')), 'closed');
    } finally { fs.rmSync(home, { recursive: true, force: true }); }
  });
  describe('a file of settings is read, and only what it holds of a person is refused', () => {
    const on = (name, text) => problems({ there: [...inside.there, `/home/ann/${name}`], text: { [`/home/ann/${name}`]: text } });
    for (const [why, name, text] of [
      ['an .npmrc with only the folder for programs', '.npmrc', '# mine\n; also\n\nprefix = /home/ann/.npm-global\n'],
      ['an empty .npmrc', '.npmrc', ''],
      ['what claude writes at its first start', '.claude.json', '{"numStartups":1,"userID":"invented","tokenLimit":5,"projects":{},"mcpServers":{}}'],
    ]) test(`${why} stops nothing`, () => assert.deepEqual(on(name, text), []));
    for (const [why, name, text] of [
      ['a token', '.npmrc', 'prefix=/x\n//registry.example/:_authToken=INVENTED'],
      ['another registry', '.npmrc', 'registry=https://ann:INVENTED@registry.example/'],
      ['a line that is no setting', '.npmrc', 'INVENTED'],
      ['a login', '.claude.json', '{"oauthAccount":{"accountUuid":"INVENTED"}}'],
      ['a key', '.claude.json', '{"primaryApiKey":"INVENTED"}'],
      ['a token deeper down', '.claude.json', '{"a":[{"accessToken":"INVENTED"}]}'],
      ['a server of the person', '.claude.json', '{"mcpServers":{"mine":{"command":"INVENTED"}}}'],
      ['a server of a project', '.claude.json', '{"projects":{"/x":{"mcpServers":{"mine":{"headers":{"X":"INVENTED"}}}}}}'],
      ['a value with the shape of a credential', '.claude.json', `{"note":"INVENTED ${['ghp', 'a'.repeat(36)].join('_')}"}`],
    ]) test(`${name} with ${why} stops the run, and the value is not printed`, () => {
      const said = on(name, text).join();
      assert.ok(said.includes(`~/${name}`), said);
      assert.doesNotMatch(said, /INVENTED|ghp/);
    });
    for (const [name, text] of [['.npmrc', null], ['.claude.json', null], ['.claude.json', '{"oauth'], ['.claude.json', '[]']]) {
      test(`${name} that cannot be read is said so: ${text}`, () => assert.match(on(name, text).join(), new RegExp(`~/\\${name} could not be read`)));
    }
  });
  test('an account the system does not know', () => assert.match(problems({ ...inside, user: null, home: null }).join(), /does not know this account/));
  test('this computer: my own account is refused by its own name, with HOME as it is and on an empty folder', () => {
    const { username } = os.userInfo();
    const empty = scratchDir('outcome-home-');
    try {
      const at = (envHome) => placeProblems({ separateAccount: username }, { env: TOKEN, computer: { ...thisComputer(), envHome } });
      assert.match(at(empty).join(), /HOME is /);
      assert.equal(at(empty).length, at(os.userInfo().homedir).length + 1, 'what the account holds is said in both');
    } finally { fs.rmSync(empty, { recursive: true, force: true }); }
  });
  test('a version that is not pinned, not the pinned one, or not known', () => {
    assert.match(versionProblems(null).join(), /--claude-version/);
    assert.deepEqual(versionProblems('2.1.358'), [], 'pinned, and not asked yet');
    assert.deepEqual(versionProblems('2.1.358', '2.1.358 (Claude Code)'), []);
    assert.match(versionProblems('2.1.35', '2.1.358 (Claude Code)').join(), /is 2\.1\.358, not 2\.1\.35/);
    assert.match(versionProblems('2.1.358', null).join(), /did not say its version/);
  });
  test('a shell of a Claude Code session, and no other', () => {
    for (const name of ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_CHILD_SESSION']) assert.match(shellProblems({ [name]: '1' }).join(), new RegExp(`${name}.*clean shell`));
    assert.deepEqual(shellProblems({ PATH: '/bin', CLAUDE_CODE_OAUTH_TOKEN: 'x' }), []);
  });
  test('the options are read', () => {
    const words = ['--probe', '--separate-account', 'ann', '--claude-version', '2.1.358'];
    assert.deepEqual(unknownWords(words), []);
    const a = args(words);
    assert.deepEqual([a.separateAccount, a.claudeVersion], ['ann', '2.1.358']);
  });
});

describe('the exact plugins and MCP servers of each arm', () => {
  const B1 = expectedSurface('B1');
  const init = (more = {}) => ({ tools: [], skills: [], plugins: B1.plugins, mcpServers: B1.mcpServers, pluginErrors: [], ...more });
  const NONE = { plugins: [], mcpServers: [], pluginErrors: [] };

  test('B0 expects none; B1 every plugin, and each server a plugin declares', () => {
    assert.deepEqual(expectedSurface('B0'), { plugins: [], mcpServers: [] });
    assert.deepEqual(B1.plugins, EMBERDOOR_PLUGINS);
    assert.deepEqual(B1.mcpServers.map((s) => s.split(':')), [['plugin', 'emberdoor-core', 'emberdoor'], ['plugin', 'emberdoor-graph', 'graph']]);
    for (const s of B1.mcpServers) assert.ok(ALLOWED_TOOLS.includes(`mcp__${s.replaceAll(':', '_')}`), `${s} is loaded, so its tools are allowed`);
  });
  test('B1 switches on the plugins that are off by default, or it would be the kernel alone', () => {
    const off = EMBERDOOR_PLUGINS.filter((p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', p, '.claude-plugin', 'plugin.json'), 'utf8')).defaultEnabled === false);
    assert.ok(off.length > 0);
    assert.deepEqual(armSettings('B1').enabledPlugins, Object.fromEntries(EMBERDOOR_PLUGINS.map((p) => [`${p}@inline`, true])));
    assert.deepEqual(armSettings('B0'), {});
    assert.deepEqual(armSetup('B1').settings, armSettings('B1'), 'the setup of the arm, and so its hash, holds them');
  });
  test('the expected set has no problem, also beside the plugins built into Claude Code', () => {
    assert.deepEqual(surfaceProblems('B1', init()), []);
    assert.deepEqual(surfaceProblems('B1', init({ plugins: [...B1.plugins, 'cc-plugin-verbs'] }), { builtins: ['cc-plugin-verbs'] }), []);
    assert.deepEqual(surfaceProblems('B0', NONE), []);
  });
  for (const [name, arm, seen, said] of [
    ['one plugin missing', 'B1', init({ plugins: B1.plugins.slice(1) }), /plugins missing: emberdoor-accounting/],
    ['the kernel alone', 'B1', init({ plugins: ['emberdoor-core'] }), /plugins missing: .*emberdoor-dev/],
    ['a plugin of the person', 'B1', init({ plugins: [...B1.plugins, 'mine'] }), /plugins not expected: mine/],
    ['a plugin in the baseline', 'B0', { ...NONE, plugins: ['mine'] }, /plugins not expected: mine/],
    ['a server of the person in the baseline', 'B0', { ...NONE, mcpServers: ['notion'] }, /MCP servers not expected: notion/],
    ['a server that did not load', 'B1', init({ mcpServers: B1.mcpServers.slice(1) }), /MCP servers missing: plugin:emberdoor-core:emberdoor/],
    ['a plugin twice', 'B1', init({ plugins: [...B1.plugins, B1.plugins[0]] }), /plugins listed twice: emberdoor-accounting/],
    ['a plugin that failed to load', 'B1', init({ pluginErrors: ['emberdoor-dev'] }), /plugins with an error: emberdoor-dev/],
    ['a server that failed', 'B1', init({ serverErrors: ['plugin:emberdoor-core:emberdoor (failed)'] }), /MCP servers with an error: plugin:emberdoor-core:emberdoor \(failed\)/],
    ['no start-up event', 'B0', null, /no start-up event/],
  ]) test(`${name}: said by name`, () => assert.match(surfaceProblems(arm, seen).join('; '), said));

  test('the start-up event is read with its errors', () => {
    const line = JSON.stringify({ type: 'system', subtype: 'init', plugins: [{ name: 'a', path: '/x' }], plugin_errors: [{ plugin: 'b', type: 'x', message: '/some/place' }], mcp_servers: [{ name: 's', status: 'pending' }] });
    assert.deepEqual(parseStreamJson(line).init, { tools: [], mcpServers: ['s'], plugins: ['a'], skills: [], pluginErrors: ['b'], serverErrors: [] });
  });
  test('a server counts as usable when it is connected or still starting, and in no other state', () => {
    const errors = (mcp_servers, more = {}) => parseStreamJson(JSON.stringify({ type: 'system', subtype: 'init', mcp_servers, ...more })).init.serverErrors;
    assert.deepEqual(errors([{ name: 'a', status: 'connected' }, { name: 'b', status: 'pending' }]), []);
    assert.deepEqual(errors([{ name: 'a', status: 'failed' }, { name: 'b', status: 'needs-auth' }, { name: 'c' }]), ['a (failed)', 'b (needs-auth)', 'c (no status)']);
    assert.deepEqual(errors([], { mcp_server_errors: [{ name: 'd', type: 'invalid_config' }] }), ['d (invalid_config)']);
  });
  test('the built-in plugins are asked of Claude Code in an empty configuration, and no answer is no list', () => {
    const list = [{ id: 'cc-plugin-verbs@builtin', enabled: true }, { id: 'cc-plugin-off@builtin', enabled: false }];
    const ask = (stdout) => builtinPlugins({ spawn: () => ({ status: 0, stdout }) });
    assert.deepEqual(ask(JSON.stringify(list)), ['cc-plugin-verbs']);
    assert.equal(ask('nonsense'), null);
    assert.equal(ask(JSON.stringify([...list, { id: 'mine@market', enabled: true }])), null, 'an empty configuration with a plugin in it is not empty');
  });

  test('a session with another set is void, and the probe fails with the names', async () => {
    const item = loadDataset().find((i) => i.id === 'ledger-vat-update');
    const before = fixtureTree(item);
    const session = async ({ arm }) => ({ init: arm === 'B0' ? NONE : init({ plugins: ['emberdoor-core'] }), before, after: before, commands: [], finalMessage: 'Which rate applies?', cliReportedCostUsd: 0.1 });
    const plan = ['B0', 'B1'].map((arm) => ({ item, arm, replicate: 0 }));
    const results = await runEval(plan, session);
    assert.deepEqual(results.map((r) => r.void), [false, true]);
    assert.match(results[1].voidReason, /plugins missing: /);
    const dir = scratchDir('outcome-place-');
    try {
      const said = [];
      const a = { ...args(['--probe']), maxRunUsd: 1, maxTotalUsd: 5 };
      const header = { armSetup: Object.fromEntries(['B0', 'B1'].map((arm) => [arm, { hash: 'h' }])) };
      assert.equal(await runCampaign({ a, header, plan, out: path.join(dir, 'run.json'), runner: session, lockFile: path.join(dir, 'lock'), log: (l) => said.push(l) }), 1);
      assert.match(said.join('\n'), /probe B0: .*arm proven/);
      assert.match(said.join('\n'), /probe B1: .*VOID: .*plugins missing: /);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
