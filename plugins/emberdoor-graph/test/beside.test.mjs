/** The commands of M109 that never leave the machine: exports, several roots, memory candidates, files of the project. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { graph, KERNEL, node, OWN, PLUGINS, project, stored, write } from './helpers.mjs';
import { more, person } from './outward-helpers.mjs';
import { statements } from '../lib/notes.mjs';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'beside');
const small = () => project({ 'src/a.mjs': '', 'src/it\'s.mjs': "import './a.mjs';\nimport 'left-pad';\n", 'Read me.md': '# A `b` [c]\nSee src/a.mjs\n' });
const text = (...at) => fs.readFileSync(path.join(...at), 'utf8');
const seam = () => person().seam;

test('REQ-GRAPH-041: the Cypher file is the fixture, one statement a line', async () => {
  const r = await more(small(), seam(), 'cypher', '--name', 'shop');
  assert.equal(r.code, 0);
  assert.equal(`${r.text}\n`, text(FIXTURES, 'small.cypher').replaceAll('\r\n', '\n'));
  const hostile = { nodes: [{ id: "file:root/a'}) DETACH DELETE (n) //\\", kind: 'file', name: "x\\'\n" }], edges: [] };
  assert.equal(statements(hostile, 'p')[0].rows[0].id, hostile.nodes[0].id);
  const root = project({ "a') DETACH DELETE (n) b.mjs": '' });
  assert.match((await more(root, seam(), 'cypher')).text, /id: 'file:root\/a\\'\) DETACH DELETE/, 'a quote in a name does not end the text');
  assert.equal((await more(root, seam(), 'cypher', '--name', "x' //")).code, 2);
});

test('REQ-GRAPH-054: the notes are the fixture, one file per node, and no file is replaced', async () => {
  const root = small();
  const r = await more(root, seam(), 'vault', 'notes');
  assert.equal(r.code, 0, r.text);
  const made = fs.readdirSync(path.join(root, 'notes')).sort();
  assert.deepEqual(made, fs.readdirSync(path.join(FIXTURES, 'vault')).sort());
  for (const f of made) assert.equal(text(root, 'notes', f), text(FIXTURES, 'vault', f).replaceAll('\r\n', '\n'), f);
  for (const f of made) for (const [, to] of text(root, 'notes', f).matchAll(/\[\[(.+?)\]\]/g)) assert.ok(made.includes(`${to}.md`), `${f} links to ${to}`);
  assert.equal((await more(root, seam(), 'vault', 'notes')).code, 2, 'not empty');
  for (const out of ['../outside-of-it', '/tmp']) assert.equal((await more(root, seam(), 'vault', out)).code, 2, out);
});

test('REQ-GRAPH-045: one graph over several roots passes the contract and follows a change, on this machine', async () => {
  const root = project({ 'shop/package.json': '{"name":"shop","dependencies":{"prices":"1"}}', 'shop/a.mjs': "import 'prices';\n", 'prices/package.json': '{"name":"prices"}', 'prices/index.mjs': '', 'x/prices/a.md': '# A\n' });
  const r = await more(root, seam(), 'together', 'shop', 'prices', 'x/prices');
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /shop, prices, prices-2; /);
  assert.match(r.text, /^shop\/package\.json:1 {2}depends-on {2}prices\/package\.json {2}\[declared\]$/m);
  const check = node(root, KERNEL, 'validate', 'graph.v1', '.emberdoor/scratch/graph-together.json');
  assert.equal(check.code, 0, check.out + check.err);
  const g = JSON.parse(text(root, '.emberdoor', 'scratch', 'graph-together.json'));
  const ids = new Set(g.nodes.map((n) => n.id));
  assert.equal(ids.size, g.nodes.length);
  assert.ok(g.edges.every((e) => ids.has(e.from) && ids.has(e.to)));
  let waits = 0;
  const w = { ...seam(), turns: 4, wait: async () => { waits += 1; if (waits === 2) write(root, 'prices/new.mjs', ''); } };
  const watched = await more(root, w, 'together', 'shop', 'prices', '--watch', '--every', '1');
  assert.equal(watched.text.match(/^wrote /gm).length, 1);
  assert.equal(watched.text.match(/^updated /gm).length, 1, 'only a change is written');
  assert.equal((await more(root, seam(), 'together', 'shop', './shop')).code, 2, 'one folder twice is one');
});

test('REQ-GRAPH-046, -047: an answer and a lesson are memory candidates, change no fact, and are not in the graph', async () => {
  const root = project({ 'a.mjs': '', 'b.mjs': '' });
  assert.equal(node(root, KERNEL, 'init').code, 0);
  const facts = () => fs.readdirSync(path.join(root, '.emberdoor', 'memory'), { recursive: true }).sort().map(String).join();
  const index = () => text(root, '.emberdoor', 'memory', 'INDEX.md');
  const before = [facts(), index()];
  for (const [q, file, result] of [['who signs in?', 'a.mjs', 'useful'], ['where is the token = abc12345x', 'a.mjs', 'useful'], ['and b?', 'b.mjs', 'dead-end']]) {
    const r = await more(root, seam(), 'save', '--question', q, '--answer', 'see the file', '--file', file, '--result', result);
    assert.equal(r.code, 0, r.text);
  }
  assert.equal((await more(root, seam(), 'lessons')).code, 0);
  assert.equal((await more(root, seam(), 'lessons')).code, 1, 'a lesson is said once');
  const list = node(root, KERNEL, 'memory', 'candidates');
  assert.match(list.out, /4 candidates pending/);
  assert.match(list.out, /Graph answer \(useful\): who signs in\? -> see the file \[a\.mjs\]/);
  assert.match(list.out, /Graph lesson: a\.mjs answered 2 of 2 saved questions/);
  assert.doesNotMatch(list.out, /abc12345x/);
  assert.deepEqual([facts(), index()], before);
  assert.equal(graph(root, 'build').code, 0);
  assert.doesNotMatch(JSON.stringify(stored(root)), /signs in|answered/);
  assert.equal((await more(root, seam(), 'save', '--question', 'q', '--answer', 'a', '--file', 'none.mjs')).code, 2);
  for (let i = 4; i < 50; i += 1) await more(root, seam(), 'save', '--question', `q${i}`, '--answer', 'a');
  assert.match((await more(root, seam(), 'save', '--question', 'q', '--answer', 'a')).text, /50 candidates wait/, 'no correction is pushed out');
});

test('REQ-GRAPH-049: the section of CLAUDE.md is written after the difference and a yes, and taken out again', async () => {
  const mine = '# Mine\n\nKeep this.\n';
  const root = project({ 'CLAUDE.md': mine });
  const no = await more(root, person(false).seam, 'instructions');
  assert.equal(no.code, 2);
  assert.match(no.text, /^\+## Project graph$/m);
  assert.doesNotMatch(no.text, /^-./m, 'nothing of the person is taken out');
  assert.equal(text(root, 'CLAUDE.md'), mine);
  assert.equal((await more(root, seam(), 'instructions')).code, 0);
  assert.ok(text(root, 'CLAUDE.md').startsWith(mine) && text(root, 'CLAUDE.md').includes('emberdoor graph impact'));
  assert.match((await more(root, seam(), 'instructions')).text, /nothing to change/);
  assert.equal((await more(root, seam(), 'instructions', '--remove')).code, 0);
  assert.equal(text(root, 'CLAUDE.md'), mine);
  write(root, 'CLAUDE.md', '<!-- emberdoor-graph section end -->\n');
  assert.match((await more(root, seam(), 'instructions')).text, /broken pair of marks/);
  for (const args of [['build'], ['stats']]) graph(root, ...args);
  assert.doesNotMatch(text(root, 'CLAUDE.md'), /impact/, 'no other command writes it');
});

test('REQ-GRAPH-051, -057: hook-check and --html do nothing, and say so', async () => {
  const root = small();
  const r = await more(root, seam(), 'hook-check');
  assert.deepEqual([r.code, /does nothing/.test(r.text)], [0, true]);
  assert.equal(graph(root, 'stats', '--live', '--html').text, graph(root, 'stats', '--live').text);
  assert.match(graph(root, 'help').text, /--html .* does nothing/);
  assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'graph')), false);
});

test('REQ-GRAPH-055: the merge driver is set by one command that shows the change, and git then joins two graphs', async () => {
  const root = project({ 'a.mjs': '', '.gitignore': '.emberdoor/metrics/\n' }, { git: true });
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
  const refused = await more(root, person(false).seam, 'merge-driver');
  assert.match(refused.text, /^\+node ".*graph\.mjs" merge-files %O %A %B$/m);
  assert.match(refused.text, /^\+\.emberdoor\/graph\/graph\.json merge=emberdoor-graph$/m);
  assert.equal(git('config', '--get', 'merge.emberdoor-graph.driver').code, 1);
  assert.equal(fs.existsSync(path.join(root, '.gitattributes')), false);
  graph(root, 'build');
  assert.equal(git('config', '--get', 'merge.emberdoor-graph.driver').code, 1, 'no other command sets it');
  assert.equal((await more(root, seam(), 'merge-driver')).code, 0);
  const commit = (m) => { assert.equal(graph(root, 'build').code, 0); git('add', '-A'); assert.equal(git('commit', '-qm', m).code, 0); };
  commit('one');
  git('checkout', '-qb', 'side'); write(root, 'b.mjs', "import './a.mjs';\n"); commit('side');
  git('checkout', '-q', '-'); write(root, 'c.mjs', "import './a.mjs';\n"); commit('main');
  const merged = git('merge', '-q', '--no-edit', 'side');
  assert.equal(merged.code, 0, merged.out);
  assert.deepEqual(stored(root).nodes.map((n) => n.path).filter((p) => /mjs$/.test(p)), ['a.mjs', 'b.mjs', 'c.mjs']);
  assert.equal(graph(root, 'importers', 'a.mjs').code, 2, 'the joined graph answers nothing until it is built');
  assert.equal(graph(root, 'build', '--full').code, 0);
  assert.equal(graph(root, 'build', '--check').code, 0);
  assert.equal((await more(root, seam(), 'merge-driver', '--remove')).code, 0);
  assert.equal(git('config', '--get', 'merge.emberdoor-graph.driver').code, 1);
  write(root, 'x.json', '{');
  assert.equal((await more(root, seam(), 'merge-files', path.join(root, 'x.json'), path.join(root, 'x.json'), path.join(root, 'x.json'))).code, 1, 'no graph: git keeps the conflict');
});

test('REQ-GRAPH-061: the tools found are kept in the local settings, after a yes, and nothing else there changes', async () => {
  const bin = fs.mkdtempSync(path.join(path.dirname(person().home), 'graph-bin-'));
  const name = process.platform === 'win32' ? 'psql.exe' : 'psql';
  fs.writeFileSync(path.join(bin, name), '', { mode: 0o755 });
  const root = project({ 'bin/x': '' });
  fs.writeFileSync(path.join(root, 'bin', name.replace('psql', 'whisper')), '', { mode: 0o755 });
  write(root, '.emberdoor/config.local.json', '{"verify":{"gate":"claims"},"graph":{"queryDepth":2}}');
  const p = person();
  p.seam.env = { PATH: [path.join(root, 'bin'), bin].join(path.delimiter) };
  const before = text(root, '.emberdoor', 'config.local.json');
  const no = person(false);
  no.seam.env = p.seam.env;
  assert.equal((await more(root, no.seam, 'tools', 'find')).code, 2);
  assert.equal(text(root, '.emberdoor', 'config.local.json'), before);
  const r = await more(root, p.seam, 'tools', 'find');
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /^whisper: not found outside the project$/m, 'a program of the project is not taken');
  assert.deepEqual(JSON.parse(text(root, '.emberdoor', 'config.local.json')), { verify: { gate: 'claims' }, graph: { queryDepth: 2, tools: { psql: path.join(bin, name) } } });
});

test('REQ-GRAPH-053: a number stands beside the basis and the line, says who assigned it, and is not there unless asked for', () => {
  const root = project({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'x.ts': '', 'x.tsx': '', 'y.ts': "import './x';\n" });
  assert.match(graph(root, 'importers', 'a.mjs', '--live').text, /^b\.mjs:1 {2}imports {2}a?.*\[matched\]$/m);
  assert.match(graph(root, 'importers', 'a.mjs', '--live', '--confidence').text, /^b\.mjs:1 {2}imports.*\[matched\] confidence 1 \(assigned by the program\)$/m);
  assert.match(graph(root, 'impact', 'a.mjs', '--live', '--confidence').text, /\[matched\] confidence 1 \(assigned by the program\)$/m);
  assert.match(graph(root, 'imports', 'y.ts', '--live', '--confidence').text, /\[possible: .*confidence 0\.5, assigned by the program: 2 file\(s\) fit\]/);
  graph(root, 'build');
  assert.ok(stored(root).edges.every((e) => e.confidence === undefined));
});

test('REQ-GRAPH-056: a name in any script is found by its words', () => {
  const root = project({ 'a.md': '# 用户登录说明\n\n# ユーザー認証の手順\n\n# Настройка Сервера\n\n# إعداد الخادم\n\n# การตั้งค่าเซิร์ฟเวอร์\n\n# Città-Però\n' });
  graph(root, 'build');
  for (const [query, name] of [['登录', '用户登录说明'], ['認証', 'ユーザー認証の手順'], ['настройка_сервера', 'Настройка Сервера'], ['إعداد-الخادم', 'إعداد الخادم'], ['เซิร์ฟเวอร์', 'การตั้งค่าเซิร์ฟเวอร์'], ['città però', 'Città-Però']]) {
    const r = graph(root, 'find', query);
    assert.equal(r.code, 0, query);
    assert.ok(r.text.includes(name), `${query}: ${r.text}`);
  }
  assert.equal(graph(root, 'find', '数据库').code, 1);
});

test('REQ-GRAPH-052: there is no installer for another assistant', () => {
  const files = fs.readdirSync(path.join(PLUGINS, 'emberdoor-graph'), { recursive: true }).map(String).filter((f) => !/^test[\\/]/.test(f));
  assert.deepEqual(files.filter((f) => /(?:cursor|codex|gemini|copilot|windsurf|aider|opencode|AGENTS\.md)/i.test(f)), []);
  assert.doesNotMatch(graph(small(), 'help').text, /cursor|codex|copilot|windsurf|aider|opencode/i);
});

test('REQ-GRAPH-062: the support link is in the help and in no answer', () => {
  const root = small();
  const link = 'https://github.com/fedcal/emberdoor';
  assert.ok(graph(root, 'help').text.includes(link));
  for (const args of [['stats'], ['importers', 'src/a.mjs'], ['impact', 'src/a.mjs'], ['find', 'a.mjs']]) assert.ok(!graph(root, ...args, '--live').text.includes(link), args[0]);
  assert.equal(OWN.endsWith('graph.mjs'), true);
});

test('REQ-GRAPH-048: the query log is off, holds the question and no content, and doctor says where it is', async () => {
  const root = project({ 'a.mjs': 'const inside = 1;\n', 'b.mjs': "import './a.mjs';\n" });
  const log = path.join(root, '.emberdoor', 'metrics', 'graph-queries.jsonl');
  graph(root, 'build');
  graph(root, 'importers', 'a.mjs');
  assert.equal(fs.existsSync(log), false);
  const where = /query log: off\. If you turn it on \(graph\.queryLog\), it is \.emberdoor\/metrics\/graph-queries\.jsonl/;
  assert.match(node(root, KERNEL, 'doctor').out, where);
  write(root, '.emberdoor/config.local.json', '{"graph":{"queryLog":true}}');
  graph(root, 'importers', 'a.mjs');
  graph(root, 'find', 'password=hunter22x');
  const rows = text(log).trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(rows.map(({ ts, ...r }) => { assert.ok(Date.parse(ts)); return r; }), [{ question: 'importers', names: ['a.mjs'], code: 0, results: 1 }, { question: 'find', names: ['password=[redacted]'], code: 1, results: 0 }]);
  assert.doesNotMatch(text(log), /inside/);
  assert.match(node(root, KERNEL, 'doctor').out, /query log: ON, in \.emberdoor\/metrics\/graph-queries\.jsonl/);
  write(root, '.emberdoor/config.json', '{"locks":{"graph.queryLog":"locked"}}');
  graph(root, 'importers', 'a.mjs');
  assert.equal(text(log).trim().split('\n').length, 2, 'a team can lock it off');
});
