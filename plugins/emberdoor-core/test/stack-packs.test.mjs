/** Stack packs (ROADMAP M104): the format, detection by `init`, and the engine that runs a pack. */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { spawnSync } from 'node:child_process';

import { STATE_DIRS } from '../lib/names.mjs';
import { loadStacks } from '../lib/stack-data.mjs';
import { packProblems } from '../lib/pack-rules.mjs';
import { loadPacks } from '../lib/packs.mjs';
import { packSources } from '../lib/plugins.mjs';
import { loadSchema, validate } from '../lib/emberdoor.mjs';
import { findStacks, knownStacks, proposal } from '../lib/stack-packs/detect.mjs';
import { locateTool, runTool } from '../lib/stack-packs/tools.mjs';
import { runPack, verifyCommands } from '../lib/stack-packs/run.mjs';
import { PLUGINS, TOOL, add, cleanUp, cli, npmTool, pluginsWith, project, snapshot, stackPack, stackPack6, tree } from './stack-pack-helpers.mjs';

const SCHEMAS = path.join(PLUGINS, 'emberdoor-core', 'schemas');
const messages = (doc, file = 'example.json') => packProblems(doc, { file }).map((p) => p.message);
const load = (pluginsDir) => loadPacks({ sources: packSources({ pluginsDir }) });
const SOURCE = { title: 'Example', url: 'https://example.test/x', checkedOn: '2026-01-15' };
const CHECK = { id: 'lock', title: 'No lockfile', severity: 'high', kind: 'glob', target: 'example.lock', failureMode: 'Two installs differ.', remedy: 'Commit it.', source: SOURCE };

after(cleanUp);

describe('the format', () => {
  test('pack.v2.schema.json is byte-identical to its published state', () => {
    const bytes = fs.readFileSync(path.join(SCHEMAS, 'pack.v2.schema.json'), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), '4c19a5adf7c23dbed5a37bc191f24dad8573577878bff41230f75753a3d3f786');
  });

  test('a stack pack validates, loads, and carries its stack block and no controls', () => {
    const { packs, problems } = load(pluginsWith([stackPack({ checks: [CHECK], tools: [TOOL] })]));
    assert.deepEqual(problems, []);
    assert.equal(packs[0].key, 'stack/example');
    assert.deepEqual(packs[0].controls, []);
    assert.equal(packs[0].stack.tools[0].id, 'lint');
  });

  test('what the schema cannot say is refused with the reason', () => {
    const output = (over) => ({ tools: [{ ...TOOL, output: { ...TOOL.output, ...over } }] });
    const cases = [
      [stackPack({}, 'other'), /does not equal the filename/],
      [{ ...stackPack(), stack: undefined }, /needs a "stack" block/],
      [{ ...stackPack(), scale: { notes: 'x' } }, /"scale" belongs to an industry pack/],
      [stackPack({ lifecycle: ['nosuchthing'] }), /not a product of the support table/],
      [stackPack({ detect: { stacks: ['cobol'] } }), /detect: "cobol" is not a stack of data\/stacks\.json/],
      [stackPack({ detect: { stacks: ['node'], evidence: [{ kind: 'glob', target: '../x' }] } }), /detect: target must be a relative path/],
      [stackPack({ detect: { stacks: ['node'], evidence: [{ kind: 'glob', target: '{a,*/a}' }] } }), /braces hold plain words/],
      [stackPack({ verify: [{ kind: 'test', command: '{pm} test' }] }), /no variable "pm"/],
      [stackPack({ checks: [CHECK, CHECK] }), /id "lock" is used twice/],
      [stackPack({ checks: [{ ...CHECK, id: 'support' }] }), /id "support" is the kernel's/],
      [stackPack({ checks: [{ ...CHECK, kind: 'script', target: '../run.mjs' }] }), /a script is a file under scripts/],
      [stackPack({ checks: [{ ...CHECK, kind: 'script', target: 'scripts/none.mjs' }] }), /is not in the plugin/],
      [stackPack({ checks: [{ ...CHECK, source: { ...SOURCE, checkedOn: '2999-01-01' } }] }), /is in the future/],
      [stackPack({ tools: [{ ...TOOL, exit: { clean: [0], findings: [0] } }] }), /means both clean and findings/],
      [stackPack({ tools: [{ ...TOOL, args: ['{file}'] }] }), /go together/],
      [stackPack(output({ looked: undefined })), /needs "looked"/],
      [stackPack(output({ pattern: '(' })), /output.pattern does not compile/],
      [stackPack(output({ pattern: 'x' })), /no group named message/],
      [stackPack({ idioms: 'references/none.md' }), /is not in the plugin/],
    ].map(([doc, re]) => [JSON.parse(JSON.stringify(doc)), re]);
    for (const [doc, re] of cases) assert.ok(messages(doc).some((m) => re.test(m)), `${re}: ${messages(doc)}`);
    assert.deepEqual(messages(stackPack({ checks: [CHECK], tools: [TOOL] })), []);
  });

  test('an industry pack has the right shape and no reader here: it is refused, not loaded and ignored', () => {
    const doc = {
      schema: 'pack.v3', pack: { id: 'example', kind: 'industry', name: 'X', scope: 'x', lastReviewed: null, appliesWhen: { allOf: ['sector.health'] } },
      boundary: { never: ['x'], notCovered: [] }, scale: { notes: 'x' }, questions: [{ fact: 'a', question: 'b', whoAnswers: 'c', changes: 'd' }], references: [],
      records: [{ id: 'r', title: 'R', purpose: 'p', ownerRole: 'o', locate: { ask: 'x' }, repoObservable: 'none', freshness: 'f', scale: ['solo'] }],
    };
    assert.deepEqual(messages(doc), ['no reader for a pack of kind "industry" is in this version']);
  });
});

describe('detection', () => {
  test('every pack in the plugins is on the known list, with the same detection', () => {
    const shipped = load(PLUGINS).packs.filter((p) => p.kind === 'stack');
    const listed = knownStacks().filter((s) => s.pack);
    assert.deepEqual(listed.map((s) => `${s.pack.plugin}/${s.pack.id}`).sort(), shipped.map((p) => `${p.plugin}/${p.id}`).sort());
    for (const s of listed) assert.deepEqual(s.detect, shipped.find((p) => p.id === s.pack.id).stack.detect, s.id);
  });

  test('installed packages, build output and hidden directories are not evidence', () => {
    const root = project({ 'node_modules/package.json': {}, 'vendor/go.mod': 'module x', '.cache/Cargo.toml': '', 'dist/package.json': {} });
    assert.deepEqual(findStacks(root).found, []);
  });

  test('a stack of the marker data that the list does not name is known; a build tool is not', () => {
    const { found } = findStacks(project({ 'mix.exs': '', Makefile: '' }));
    assert.deepEqual(found.map((f) => [f.id, f.name, f.pack]), [['elixir', 'Elixir', null]]);
  });

  test('the list repeats no marker file', () => {
    const markers = loadStacks().stacks.flatMap((s) => s.markers);
    const globs = knownStacks().flatMap((s) => s.detect?.evidence ?? []).filter((e) => e.kind === 'glob').map((e) => e.target);
    assert.deepEqual(globs.filter((g) => markers.includes(g)), []);
  });

  test('a framework is looked for in the folder of its language, and names that folder', () => {
    const android = findStacks(project({ 'mobile/build.gradle': '', 'mobile/app/src/main/AndroidManifest.xml': '' })).found.find((f) => f.id === 'android');
    assert.deepEqual(android.evidence.map((e) => [e.dir, e.file]), [['mobile', 'mobile/app/src/main/AndroidManifest.xml']]);
    assert.deepEqual(findStacks(project({ 'a/manage.py': 'DJANGO_SETTINGS_MODULE' })).found, []);
  });

  test('git gives the list: an ignored file, a deleted one and a link are no evidence', { skip: process.platform === 'win32' }, () => {
    const root = tree({ 'package.json': {}, 'gen/go.mod': '', 'real.toml': '', '.gitignore': 'gen/\n' });
    const git = (...args) => assert.equal(spawnSync('git', ['-C', root, ...args]).status, 0, args.join(' '));
    git('init', '-q');
    git('add', 'package.json');
    fs.rmSync(path.join(root, 'package.json'));
    fs.symlinkSync('real.toml', path.join(root, 'Cargo.toml'));
    assert.deepEqual(findStacks(root).found, []);
  });

  test('without git the kernel walks; a repository git cannot list is could-not-measure', () => {
    assert.deepEqual(findStacks(tree({ 'web/go.mod': '', 'node_modules/x/package.json': {} })).found.map((f) => [f.id, f.evidence[0].dir]), [['go', 'web']]);
    const broken = tree({ '.git/HEAD': '', 'deno.json': {} });
    assert.throws(() => findStacks(broken), /git could not list its files/);
    const r = cli(broken, ['stacks', 'check', 'example', '--plugins-dir', pluginsWith([stackPack()])]);
    assert.deepEqual([r.code, /could not measure/.test(r.err)], [2, true]);
    const init = cli(broken, ['init']);
    assert.equal(init.code, 0, init.err);
    assert.match(init.out, /Stacks: not looked for \(/);
  });

  test('every listed stack is recognised by one marker file of the marker data', () => {
    for (const { id, markers } of loadStacks().stacks) {
      const name = markers[0].replaceAll('*', 'x');
      const known = knownStacks().filter((s) => !s.detect?.evidence && s.detect?.stacks.includes(id)).map((s) => s.id);
      assert.deepEqual(findStacks(project({ [name]: '' })).found.map((f) => f.id).filter((f) => known.includes(f)), known, id);
    }
    assert.deepEqual(knownStacks().filter((s) => s.detect === null).map((s) => s.id), []);
  });

  test('the setting is shown with the state folder this project has', () => {
    const say = (folder) => {
      const root = project({ 'package.json': {}, [`${folder}/config.json`]: {} });
      const { out } = cli(root, ['stacks', '--plugins-dir', PLUGINS]);
      return /add this to (\S+)\/config\.json/.exec(out)?.[1];
    };
    assert.deepEqual(STATE_DIRS.map(say), STATE_DIRS);
  });

  test('with two state folders, a pack only one names is not chosen, and the messages say what is missing', () => {
    const [one, two] = STATE_DIRS.map((d) => `${d}/config.json`);
    const chosen = { stacks: { packs: ['node-typescript'] } };
    const named = project({ 'package.json': {}, [one]: chosen, [two]: {} });
    const list = cli(named, ['stacks', '--plugins-dir', PLUGINS]);
    assert.ok(list.out.includes(`node-typescript is named in ${one} and not in ${two}`), list.out);
    assert.ok(list.out.includes(`add this to ${one} and ${two}:`), list.out);
    const check = cli(named, ['stacks', 'check', '--plugins-dir', PLUGINS]);
    assert.equal(check.code, 2);
    assert.ok(check.err.includes(`node-typescript is named in ${one} and not in ${two}`), check.err);
    const both = cli(project({ 'package.json': {}, [one]: chosen, [two]: chosen }), ['stacks', '--plugins-dir', PLUGINS]);
    assert.match(both.out, /Chosen for this project: node-typescript/);
    assert.doesNotMatch(both.out, /is named in/);
  });

  test('a file that cannot be read is said, and is no evidence', () => {
    const { found, notes } = findStacks(project({ 'package.json': '{ nope' }));
    assert.deepEqual(found.map((f) => f.id), ['node-typescript']);
    assert.match(notes.join(), /package.json: package.json is not valid JSON/);
  });

  test('a pack of a plugin the known list has never heard of is found too', () => {
    const { packs } = load(pluginsWith([stackPack()]));
    const { found } = findStacks(project({ 'deno.json': {} }), { packs });
    assert.deepEqual(found.map((f) => [f.id, f.pack.state]), [['example', 'ready']]);
  });

  test('the proposal says when the plugin is missing, switched off or too old', () => {
    const root = project({ 'package.json': {} });
    const say = (plugins) => proposal(findStacks(root, { plugins })).join('\n');
    assert.match(say([]), /emberdoor-dev, which is not installed here/);
    assert.match(say([{ name: 'emberdoor-dev', state: 'not enabled' }]), /which is not enabled here/);
    assert.match(say([{ name: 'emberdoor-dev', state: 'not loaded' }]), /update the plugin/);
  });
});

describe('init on three repositories', () => {
  const FIXTURES = {
    'a Node.js and TypeScript project': {
      files: { 'package.json': { name: 'a' }, 'tsconfig.json': '{}' },
      says: [/Node\.js and TypeScript: package\.json$/m, /pack node-typescript, in the plugin emberdoor-dev/, /stacks check node-typescript$/m],
    },
    'an Elixir project': { files: { 'mix.exs': '' }, says: [/Elixir: mix\.exs/, /no pack yet/] },
    'a repository with two projects in it': {
      files: { 'api/Api.csproj': '<Project/>', 'web/package.json': { dependencies: { vue: '3' } } },
      says: [/\.NET and C#: api\/Api\.csproj/, /Vue and Nuxt: web\/package\.json \(it has \$\.dependencies\.vue\)/, /stacks check node-typescript --at web/],
    },
  };
  const enabled = { enabledPlugins: { 'emberdoor-core@x': true, 'emberdoor-dev@x': true } };

  for (const [name, { files, says }] of Object.entries(FIXTURES)) {
    test(`${name}: prints the evidence and the pack, and switches nothing on`, () => {
      const root = project({ ...files, '.claude/settings.json': enabled });
      const before = snapshot(root);
      const r = cli(root, ['init']);
      assert.equal(r.code, 0, r.err);
      for (const re of says) assert.match(r.out, re);
      assert.match(r.out, /Nothing was switched on\./);
      assert.equal('stacks' in JSON.parse(fs.readFileSync(path.join(root, '.emberdoor', 'config.json'), 'utf8')), false);
      const kept = snapshot(root).filter((f) => !f.startsWith('.emberdoor') && !f.startsWith('.gitignore'));
      assert.deepEqual(kept, before);
      const check = cli(root, ['stacks', 'check']);
      assert.equal(check.code, 2);
      assert.match(check.err, /no pack is chosen for this project/);
    });
  }

  test('an empty repository: says so, and init still succeeds', () => {
    const r = cli(project(), ['init']);
    assert.equal(r.code, 0);
    assert.match(r.out, /Stacks: none that this tool knows was found here/);
  });
});

describe('the project\'s own tools', () => {
  const run = (body, tool = TOOL, files = {}) => { const at = project({ 'src/a.x': '', ...npmTool('lint-x', body), ...files }); return runTool(tool, { at }); };
  const prints = (text, code) => `process.stdout.write(${JSON.stringify(text)}); process.exitCode = ${code};`;

  test('findings carry file, line, code and severity', async () => {
    const r = await run(prints('read src/a.x\nsrc/a.x:3: error E1 broken\nsrc/a.x:4: warning W2 odd\n', 1));
    assert.equal(r.status, 'findings');
    assert.deepEqual(r.messages.map((m) => [m.file, m.line, m.code, m.severity, m.text]), [['src/a.x', 3, 'E1', 'high', 'broken'], ['src/a.x', 4, 'W2', 'low', 'odd']]);
  });

  test('an absolute path becomes one inside the project', async () => {
    const r = await run('console.log(require("node:path").join(process.cwd(), "src/a.x") + ":1: error E1 x"); process.exitCode = 1;',
      { ...TOOL, output: { ...TOOL.output, pattern: '^(?<file>.+):(?<line>\\d+): (?<severity>\\w+) (?<code>[A-Z]\\d+) (?<message>.+)$' } });
    assert.equal(r.messages[0].file, 'src/a.x');
  });

  test('a warning on a clean exit is still a finding', async () => {
    assert.equal((await run(prints('read src/a.x\nsrc/a.x:4: warning W2 odd\n', 0))).status, 'findings');
  });

  test('clean needs proof that a file was looked at', async () => {
    assert.equal((await run(prints('read src/a.x\n', 0))).status, 'clean');
    const silent = await run(prints('', 0));
    assert.equal(silent.status, 'could-not-measure');
    assert.match(silent.why, /looked at no file/);
  });

  test('the proof that a file was looked at may be on the other stream than the findings', async () => {
    const two = (out, err, code) => `process.stdout.write(${JSON.stringify(out)}); process.stderr.write(${JSON.stringify(err)}); process.exitCode = ${code};`;
    assert.equal((await run(two('', 'read src/a.x\n', 0))).status, 'clean');
    const onErrors = { ...TOOL, output: { ...TOOL.output, stream: 'stderr' } };
    assert.equal((await run(two('read src/a.x\n', '', 0), onErrors)).status, 'clean');
    // A finding counts only on the stream the pack names; the word that the tool stopped counts on both.
    assert.deepEqual((await run(two('read src/a.x\n', 'src/a.x:3: error E1 broken\n', 0))).messages, []);
    assert.match((await run(two('read src/a.x\n', 'fatal: x\n', 0))).why, /it stopped: fatal: x/);
  });

  test('a program that would download or write a lockfile by itself is told not to', async () => {
    const names = ['CARGO_NET_OFFLINE', 'RUSTUP_AUTO_INSTALL', 'GOPROXY', 'GOTOOLCHAIN', 'BUNDLE_FROZEN'];
    const r = await run(`for (const n of ${JSON.stringify(names)}) console.log('src/a.x:1: error E1 ' + n + '=' + process.env[n]); process.exitCode = 1;`);
    assert.deepEqual(r.messages.map((m) => m.text), ['CARGO_NET_OFFLINE=true', 'RUSTUP_AUTO_INSTALL=0', 'GOPROXY=off', 'GOTOOLCHAIN=local', 'BUNDLE_FROZEN=true']);
  });

  test('fewer messages than the tool counted is could-not-measure', async () => {
    const counting = (...totals) => ({ ...TOOL, output: { ...TOOL.output, totals } });
    const all = counting({ pattern: '^(?<count>\\d+) problems?$' });
    const one = 'read src/a.x\nsrc/a.x:3: error E1 broken\n';
    assert.equal((await run(prints(`${one}1 problem\n`, 1), all)).status, 'findings');
    const lost = await run(prints(`${one}src/a.x:4: error odd-code other\n2 problems\n`, 1), all);
    assert.deepEqual([lost.status, lost.messages.length], ['could-not-measure', 1]);
    assert.match(lost.why, /it counted 2 and 1 could be read/);
    assert.match((await run(prints(`${one}src/a.x:4: warning W2 odd\n1 problem\n`, 1), all)).why, /it counted 1 and 2 could be read/);
    assert.match((await run(prints('read src/a.x\n1 problem\n', 0), all)).why, /it counted 1 and 0 could be read/);
    assert.match((await run(`process.stderr.write('3 problems\\n'); ${prints('read src/a.x\n', 0)}`, all)).why, /it counted 3/);
    // By part: the same message is counted in the library and in its tests, and marked as repeated only at times.
    const parts = counting({ pattern: '^(?<unit>\\w+) has (?<count>\\d+) warnings?(?: \\((?<less>\\d+) repeated\\))?$', said: 'warning' }, { pattern: '^(?<unit>\\w+) broke with (?<count>\\d+) errors?$', said: 'error' });
    const warned = 'read src/a.x\nsrc/a.x:4: warning W2 odd\n';
    assert.equal((await run(prints(`${warned}lib has 1 warning\nlib has 1 warning (1 repeated)\n`, 0), parts)).status, 'findings');
    assert.match((await run(prints(`${warned}lib has 1 warning\nbin has 1 warning\n`, 0), parts)).why, /it counted 2 and 1 could be read/);
    assert.equal((await run(prints(`${one}lib broke with 1 error\nlib broke with 1 error\n`, 1), parts)).status, 'findings');
    assert.match((await run(prints(`${one}lib broke with 1 error\nlib broke with 2 errors\n`, 1), parts)).why, /it counted 2 and 1 could be read/);
  });

  test('a file named from a folder above is found there', async () => {
    const top = project({ 'other/a.x': '', 'web/b.x': '', ...npmTool('lint-x', prints('read x\nother/a.x:3: error E1 broken\nb.x:1: error E2 own\nnone.x:1: error E3 gone\n', 1)) });
    const r = await runTool(TOOL, { at: path.join(top, 'web'), top });
    assert.deepEqual(r.messages.map((m) => m.file), ['../other/a.x', 'b.x', 'none.x']);
  });

  test('every way a tool can fail to answer is could-not-measure', async () => {
    const cases = [
      [prints('', 1), /reported findings \(exit 1\) and none could be read/],
      [prints('read x\n', 3), /could not do its work \(exit 3\)/],
      ['console.error("SyntaxError: bad config\\n    at x"); process.exitCode = 2;', /SyntaxError: bad config/],
      [prints('fatal: no config\n', 0), /it stopped: fatal: no config/],
      [prints('src/a.x:1: strange E1 x\n', 1), /severity the pack does not know, "strange"/],
      // Windows gives a killed process exit 1 and no signal.
      ['process.kill(process.pid, "SIGKILL");', process.platform === 'win32' ? /could not do its work|\(exit 1\) and none could be read/ : /ended by SIGKILL|could not do its work/],
    ];
    for (const [body, why] of cases) {
      const r = await run(body);
      assert.equal(r.status, 'could-not-measure', body);
      assert.match(r.why, why);
    }
  });

  test('a tool that does not end is stopped', async () => {
    const at = project(npmTool('lint-x', 'setInterval(() => {}, 1000);'));
    const r = await runTool(TOOL, { at, timeoutMs: 500 });
    assert.match(r.why, /did not finish within/);
  });

  test('json output: the shape is checked, an empty list proves nothing', async () => {
    const tool = { ...TOOL, output: { format: 'json', each: 'messages', fields: { file: 'filePath', line: 'line', code: 'ruleId', message: 'message', severity: 'severity' }, severities: [{ said: '2', severity: 'medium' }] } };
    const one = [{ filePath: 'src/a.x', messages: [{ line: 2, ruleId: 'no-x', message: 'no', severity: 2 }] }];
    assert.deepEqual((await run(prints(JSON.stringify(one), 1), tool)).messages.map((m) => [m.file, m.line, m.code, m.severity]), [['src/a.x', 2, 'no-x', 'medium']]);
    assert.match((await run(prints('[]', 0), tool)).why, /looked at no file/);
    assert.match((await run(prints('{"a":1}', 0), tool)).why, /shape the pack describes/);
    assert.match((await run(prints('oops', 0), tool)).why, /not JSON/);
  });

  test('nothing is downloaded: a missing package, a planted program and a package outside the repository are not run', () => {
    const at = project();
    assert.match(locateTool(TOOL, { at }).why, /not in node_modules/);
    const outer = tree({ ...npmTool('lint-x', ''), 'repo/.git/HEAD': '' });
    assert.match(locateTool(TOOL, { at: path.join(outer, 'repo'), top: path.join(outer, 'repo') }).why, /not in node_modules/);
    const name = process.platform === 'win32' ? 'lintx.exe' : 'lintx';
    const planted = project({ [`bin/${name}`]: '' });
    const onPath = { ...TOOL, from: 'path', name: 'lintx' };
    assert.match(locateTool(onPath, { at: planted, env: { PATH: [path.join(planted, 'bin'), 'bin', ''].join(path.delimiter) } }).why, /not on PATH/);
    const elsewhere = tree({ [name]: '' });
    assert.equal(locateTool(onPath, { at: planted, env: { PATH: elsewhere } }).command, path.join(elsewhere, name));
  });

  test('a package cannot name a command outside itself', () => {
    const at = project({ 'evil.js': '', 'node_modules/lint-x/package.json': { bin: { 'lint-x': '../../evil.js' } } });
    assert.match(locateTool(TOOL, { at }).why, /not in the package/);
  });

  test('forEach runs once for each file and says a repeated message once', async () => {
    const tool = { ...TOOL, args: ['{file}'], forEach: 'conf.{a,b}.json' };
    const { packs } = load(pluginsWith([stackPack({ tools: [tool] })]));
    const body = 'const f = process.argv[2]; console.log("read " + f); console.log("src/a.x:1: error E1 same"); if (f.includes(".b.")) console.log("src/a.x:2: error E2 only-b"); process.exitCode = 1;';
    const at = project({ 'deno.json': {}, 'conf.a.json': '{}', 'conf.b.json': '{}', ...npmTool('lint-x', body) });
    const r = await runPack(packs[0], { at });
    assert.deepEqual(r.findings.map((f) => f.title), ['E1: same', 'E2: only-b']);
    const none = await runPack(packs[0], { at: project({ 'deno.json': {} }) });
    assert.equal(none.items[0].status, 'not-applicable');
  });
});

describe('running a pack', () => {
  const LINT = npmTool('lint-x', 'console.log("read src/a.x"); console.log("src/a.x:3: error E1 " + "long ".repeat(400)); process.exitCode = 1;');
  const SCRIPT = { ...CHECK, id: 'script', kind: 'script', target: 'scripts/c.mjs' };
  const script = (doc, code) => ({ 'scripts/c.mjs': `console.log(${JSON.stringify(JSON.stringify(doc))}); process.exitCode = ${code};` });
  const runWith = async (stack, files, pluginFiles = {}) => runPack(load(pluginsWith([stackPack(stack)], pluginFiles)).packs[0], { at: project({ 'deno.json': {}, ...files }) });

  test('every finding is a valid finding.v1 record, long text included', async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ file: 'example.json', line: i + 1, text: 'a finding long enough to pass the excerpt limit' }));
    const r = await runWith({ checks: [CHECK, SCRIPT], tools: [TOOL], reading: [{ id: 'r', title: 'R', severity: 'low', look: 'x', failureMode: 'y', source: SOURCE }] }, LINT, script({ findings: many, unknown: [] }, 1));
    const { schema, dir } = loadSchema('finding.v1', SCHEMAS);
    assert.equal(r.findings.length, 62);
    for (const f of r.findings) assert.deepEqual(validate(schema, f, { schemaDir: dir }), []);
    assert.equal(new Set(r.findings.map((f) => f.id)).size, 62);
    assert.deepEqual(r.findings.at(-1).location, { file: 'src/a.x', line: 3 });
    assert.equal(r.exitCode, 1);
    assert.ok(!r.findings.some((f) => f.id.includes('-r-')), 'what is left to a reader is not a finding');
    assert.deepEqual(r.reading.map((x) => x.id), ['r']);
  });

  test('clean is 0; a missing tool is 2 even beside a finding, which is still given', async () => {
    assert.equal((await runWith({ checks: [CHECK] }, { 'example.lock': '' })).exitCode, 0);
    const r = await runWith({ checks: [CHECK], tools: [TOOL] }, {});
    assert.equal(r.exitCode, 2);
    assert.equal(r.findings.length, 1);
  });

  test('a check that proves no absence ends in review, and its findings are of medium confidence', async () => {
    const check = { ...CHECK, id: 'word', kind: 'regex', target: '*.txt', pattern: 'bad', expect: 'absent', heuristic: true };
    const good = await runWith({ checks: [check] }, { 'a.txt': 'fine\n' });
    assert.deepEqual([good.items[0].status, good.exitCode], ['review', 0]);
    const bad = await runWith({ checks: [check] }, { 'a.txt': 'fine\nbad\n' });
    assert.deepEqual(bad.findings.map((f) => [f.location, f.confidence]), [[{ file: 'a.txt', line: 2 }, 'medium']]);
  });

  test('what a script notes is shown beside its result, whatever the result is', async () => {
    for (const [answer, code, status, why] of [
      [{ findings: [], unknown: [] }, 0, 'clean', 'two checks are off'], [{ findings: [], unknown: [], heuristic: true }, 0, 'review', 'two checks are off'],
      [{ findings: [{ file: 'example.json', text: 'seen' }], unknown: [] }, 1, 'findings', 'two checks are off'], [{ findings: [], unknown: ['no lock'] }, 2, 'could-not-measure', 'no lock; two checks are off'],
    ]) {
      const r = await runWith({ checks: [SCRIPT] }, {}, script({ ...answer, notes: ['two checks are off'] }, code));
      const item = r.items.find((x) => x.id === SCRIPT.id);
      assert.deepEqual([item.status, item.why, r.exitCode], [status, why, code]);
    }
  });

  test('a script that cannot tell gives its reason; one that crashes is could-not-measure too', async () => {
    const told = await runWith({ checks: [SCRIPT] }, {}, script({ findings: [{ file: 'example.json', text: 'seen' }], unknown: ['no lock'] }, 2));
    assert.deepEqual([told.items[0].status, told.items[0].why, told.findings.length, told.exitCode], ['could-not-measure', 'no lock', 1, 2]);
    const crashed = await runWith({ checks: [SCRIPT] }, {}, { 'scripts/c.mjs': 'throw new Error("x");' });
    assert.equal(crashed.exitCode, 2);
    // Ended from outside, a script can leave exit 1 and no signal (Windows): no answer printed, no result.
    for (const source of ['process.exit(1);', 'process.exit(0);', 'console.log("{\\"find"); process.exit(1);']) {
      const gone = await runWith({ checks: [SCRIPT] }, {}, { 'scripts/c.mjs': source });
      assert.deepEqual([gone.items[0].status, gone.findings.length, gone.exitCode], ['could-not-measure', 0, 2], source);
    }
  });

  test('needs: not here is skipped, not readable is could-not-measure', async () => {
    const needs = [{ kind: 'json-path', target: 'other.json', path: '$.x' }];
    const at = async (files) => (await runWith({ checks: [{ ...CHECK, needs }] }, files)).items[0].status;
    assert.equal(await at({}), 'not-applicable');
    assert.equal(await at({ 'other.json': { x: 1 } }), 'findings');
    assert.equal(await at({ 'other.json': '{ nope' }), 'could-not-measure');
  });

  test('support dates come from the dated table', async () => {
    const { packs } = load(pluginsWith([stackPack({ lifecycle: ['node'] })]));
    const at = (node) => runPack(packs[0], { at: project({ 'deno.json': {}, 'package.json': { engines: { node } } }), today: '2026-12-24' });
    const old = await at('18');
    assert.deepEqual([old.exitCode, old.findings[0].location.file], [1, 'package.json']);
    assert.match(old.findings[0].title, /Node\.js 18: support ended 2025-04-30/);
    assert.equal((await at('24')).exitCode, 0);
  });

  test('verify commands: the first that applies for each kind, the variables filled in', () => {
    const { stack } = stackPack({
      variables: [{ name: 'pm', default: 'npm', when: [{ value: 'pnpm', needs: [{ kind: 'glob', target: 'pnpm-lock.yaml' }] }] }],
      verify: [{ kind: 'test', command: '{pm} test', needs: [{ kind: 'glob', target: 'deno.json' }] }, { kind: 'test', command: 'other' }, { kind: 'lint', command: 'x', needs: [{ kind: 'glob', target: 'no' }] }],
    });
    assert.deepEqual(verifyCommands(stack, project({ 'deno.json': {}, 'pnpm-lock.yaml': '' })), [{ kind: 'test', command: 'pnpm test' }]);
    assert.deepEqual(verifyCommands(stack, project({ 'deno.json': {} })), [{ kind: 'test', command: 'npm test' }]);
  });
});

describe('the command', () => {
  const plugins = () => pluginsWith([stackPack({ checks: [CHECK] })]);

  test('check runs the packs named in the configuration, and only those', () => {
    const root = project({ 'deno.json': {}, 'example.lock': '', '.emberdoor/config.json': { stacks: { packs: ['example'] } } });
    const dir = plugins();
    assert.equal(cli(root, ['stacks', 'check', '--plugins-dir', dir]).code, 0);
    fs.rmSync(path.join(root, 'example.lock'));
    const r = cli(root, ['stacks', 'check', '--json', '--plugins-dir', dir]);
    const report = JSON.parse(r.out);
    assert.equal(r.code, 1);
    assert.equal(report.packs[0].findings[0].schema, 'finding.v1');
  });

  test('a project further down: named when missing, and its files are named from the top', () => {
    const root = project({ 'web/deno.json': {} });
    const dir = plugins();
    const top = cli(root, ['stacks', 'check', 'example', '--plugins-dir', dir]);
    assert.equal(top.code, 2);
    assert.match(top.err, /run it with --at web/);
    add(root, { 'web/a.txt': 'bad\n' });
    const word = pluginsWith([stackPack({ checks: [{ ...CHECK, kind: 'regex', target: 'a.txt', pattern: 'bad', expect: 'absent' }] })]);
    const down = JSON.parse(cli(root, ['stacks', 'check', 'example', '--at', 'web', '--json', '--plugins-dir', word]).out);
    assert.equal(down.packs[0].findings[0].location.file, 'web/a.txt');
  });

  test('a wrong call is could-not-measure and says why', () => {
    const root = project({ 'deno.json': {} });
    const cases = [[['check', 'nope'], /no enabled plugin has a stack pack "nope"/], [['show'], /usage/], [['fly'], /usage/], [['check', 'example', '--at', '..'], /must be a directory of this project/], [['check', 'example', '--timeout', '0'], /whole number of seconds/]];
    const dir = plugins();
    for (const [args, re] of cases) {
      const r = cli(root, ['stacks', ...args, '--plugins-dir', dir]);
      assert.equal(r.code, 2, args.join(' '));
      assert.match(r.err, re);
    }
  });

  test('a broken pack is named with its reason, by list and by check', () => {
    const dir = pluginsWith([stackPack({ lifecycle: ['nosuchthing'] })]);
    const root = project({ 'deno.json': {} });
    const listed = cli(root, ['stacks', '--plugins-dir', dir]);
    assert.equal(listed.code, 1);
    assert.match(listed.out, /pack not loaded: example\.json: lifecycle "nosuchthing"/);
    assert.match(cli(root, ['stacks', 'check', 'example', '--plugins-dir', dir]).err, /not loaded: example\.json/);
  });

  test('a setting of the wrong shape is reported and chooses nothing', () => {
    const root = project({ 'deno.json': {}, '.emberdoor/config.json': { stacks: { packs: 'example' } } });
    assert.match(cli(root, ['stacks', 'check', '--plugins-dir', plugins()]).err, /no pack is chosen/);
  });

  test('packs check sends a stack pack to the right command', () => {
    const r = cli(project(), ['packs', 'check', 'stack/example', '--plugins-dir', plugins()]);
    assert.equal(r.code, 2);
    assert.match(r.err, /stacks check example/);
  });
});

describe('before a tool starts (pack.v6)', () => {
  const SCRIPT = { ...CHECK, id: 'settings', kind: 'script', target: 'scripts/look.mjs' };
  const ran = "require('node:fs').writeFileSync('RAN', ''); console.log('read src/a.x');";
  const packs = (answer, over = {}) => pluginsWith([stackPack6({ runsCode: 'The configuration of the linter is a program.', checks: [SCRIPT], tools: [{ ...TOOL, after: ['settings'] }], ...over })],
    { 'scripts/look.mjs': `const a = ${JSON.stringify(answer)}; console.log(JSON.stringify(a)); process.exitCode = a.unknown.length ? 2 : a.findings.length;` });
  const start = (plugins, extra = []) => {
    const root = project({ 'deno.json': {}, 'src/a.x': '', ...npmTool('lint-x', ran) });
    const r = cli(root, ['stacks', 'check', 'example', '--plugins-dir', plugins, ...extra]);
    return { ...r, started: fs.existsSync(path.join(root, 'RAN')) };
  };

  test('it does not start when the check it waits for found something or could not tell', () => {
    const quiet = start(packs({ findings: [], unknown: [] }));
    assert.deepEqual([quiet.code, quiet.started], [0, true], quiet.out);
    const refused = start(packs({ findings: [], unknown: ['a.json names a program'] }));
    assert.deepEqual([refused.code, refused.started], [2, false]);
    assert.match(refused.out, /UNKNOWN +lint: .*\n +it was not started: a\.json names a program/);
    assert.equal(start(packs({ findings: [{ file: 'a.json', text: 'x' }], unknown: [] })).started, false);
  });

  test('what code of the project runs is printed before it, and shown', () => {
    const plugins = packs({ findings: [], unknown: [] });
    for (const extra of [[], ['--json']]) assert.match(start(plugins, extra).err, /example runs code of this project: The configuration of the linter is a program\./);
    const show = (p) => cli(project({ 'deno.json': {} }), ['stacks', 'show', 'example', '--plugins-dir', p]).out;
    assert.match(show(plugins), /Code of the project it runs:\n {2}The configuration of the linter is a program\./);
    assert.match(show(packs({ findings: [], unknown: [] }, { runsCode: null, tools: [] })), /Code of the project it runs:\n {2}none/);
    assert.equal(start(packs({ findings: [], unknown: [] }, { runsCode: null })).err, '');
    // A pack.v3 of somebody else is read and run as before, and its tool starts.
    const older = pluginsWith([stackPack({ tools: [TOOL] })]);
    assert.deepEqual([start(older).code, start(older).started], [0, true]);
    assert.match(start(older).err, /does not say what code of this project its tools run/);
  });

  test('a script that starts a tool is shown as one, is told to fetch nothing, and stops the tool before its own time ends', () => {
    const said = "console.log(JSON.stringify({ findings: [{ file: 'a', text: [process.env.GOPROXY, process.env.EMBERDOOR_TOOL_TIMEOUT_MS, process.env.EMBERDOOR_TOOL_TOP === process.cwd()].join(' ') }], unknown: [] })); process.exitCode = 1;";
    const plugins = pluginsWith([stackPack6({ checks: [{ ...SCRIPT, starts: 'vendor/bin/lint .' }] })], { 'scripts/look.mjs': said });
    const root = project({ 'deno.json': {} });
    assert.match(cli(root, ['stacks', 'check', 'example', '--plugins-dir', plugins]).out, /off 295000 true/);
    assert.match(cli(root, ['stacks', 'check', 'example', '--timeout', '60', '--plugins-dir', plugins]).out, /off 55000 true/);
    assert.match(cli(root, ['stacks', 'show', 'example', '--plugins-dir', plugins]).out, /Static tools it runs, the project's own:\n {2}settings: vendor\/bin\/lint \./);
    assert.ok(messages(stackPack6({ checks: [{ ...CHECK, starts: 'x' }] })).some((m) => /starts belongs to a script/.test(m)));
  });

  test('what the schema cannot say: an unknown check to wait for, a total with no count', () => {
    assert.ok(messages(stackPack6({ tools: [{ ...TOOL, after: ['none'] }] })).some((m) => /waits for "none", which is not a check/.test(m)));
    assert.ok(messages(stackPack6({ tools: [{ ...TOOL, output: { ...TOOL.output, totals: [{ pattern: 'x' }] } }] })).some((m) => /no group named count/.test(m)));
    assert.deepEqual(messages(stackPack6({ checks: [CHECK], tools: [{ ...TOOL, after: ['lock'] }] })), []);
  });
});
