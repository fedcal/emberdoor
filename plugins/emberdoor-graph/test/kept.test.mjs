/** Documents from outside: out of git and out of the graph but for their name, until the person lets them in. The query log. A push. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { graph, KERNEL, node, project, stored, write } from './helpers.mjs';
import { more, person, server, settings, turnOn } from './outward-helpers.mjs';
import { isIgnored, trackedIn } from '../lib/git-keeps.mjs';

const TITLE = 'Dismissal of Carla Verdi';
const git = (root, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' });
const text = (...at) => fs.readFileSync(path.join(...at), 'utf8');
async function withPage(t, options) {
  const s = await server((req, res) => { res.setHeader('content-type', 'text/markdown'); res.end(`# ${TITLE}\nSee a.mjs\n`); });
  t.after(s.close);
  const root = project({ 'a.mjs': '', '.gitignore': '.emberdoor/metrics/\n.emberdoor/config.local.json\n' }, options);
  const on = (extra = {}) => settings(root, 'config.local', { outward: { fetch: { on: true, to: s.origin }, neo4j: { on: true, to: s.origin, project: 'shop' } }, ...extra });
  on();
  return { s, root, on, p: person() };
}

for (const inGit of [true, false]) {
  test(`a document is kept out of ${inGit ? 'git and ' : ''}the graph but for a node with its name and kind${inGit ? '' : ', also with no git'}`, async (t) => {
    const { s, root, p } = await withPage(t, { git: inGit });
    const r = await more(root, p.seam, 'add', `${s.origin}/hr/letter?who=mario.rossi@example.com`);
    assert.equal(r.code, 0, r.text);
    assert.match(r.text, /git does not take it, and the graph holds this name only/);
    assert.match(text(root, '.emberdoor', 'sources', 'addresses.json'), /127\.0\.0\.1:\d+\/hr\/letter/, 'the real name is here only');
    const list = JSON.parse(text(root, '.emberdoor', 'sources', 'sources.json')).sources;
    assert.equal(list.length, 1);
    assert.deepEqual(Object.keys(list[0]), ['file']);
    assert.match(list[0].file, /^web-[0-9a-f]{12}\.md$/);
    if (inGit) { git(root, 'add', '-A'); assert.deepEqual(git(root, 'ls-files', '.emberdoor/sources').trim().split('\n'), ['.emberdoor/sources/.gitignore', '.emberdoor/sources/sources.json']); }
    assert.equal(graph(root, 'build').code, 0);
    assert.doesNotMatch(JSON.stringify(stored(root)), /Carla|mario|\?who|sourceUrl|letter|127[.-]0/);
    const [n, ...others] = stored(root).nodes.filter((x) => /^web-/.test(x.name));
    assert.equal(others.length, 0);
    assert.deepEqual(Object.keys(n).sort(), ['id', 'kind', 'name', 'path']);
    assert.ok(!stored(root).edges.some((e) => e.from === n.id));
    assert.equal(node(root, KERNEL, 'validate', 'graph.v1', '.emberdoor/graph/graph.json').code, 0);
    write(root, 'b.mjs', '');
    assert.equal(graph(root, 'build').code, 0);
    assert.equal(graph(root, 'build', '--check').code, 0, 'the incremental build agrees');
    const o = graph(root, 'outline', n.path);
    assert.equal(o.code, 2, 'a text that was not read is not a text without headings');
    assert.match(o.text, /its text is kept out of the graph/);
    for (const args of [['report'], ['report', '--map'], ['stats', '--groups'], ['export', '--format', 'dot'], ['export', '--format', 'graphml'], ['view']]) {
      const x = graph(root, ...args);
      assert.equal(x.code, 0, `${args.join(' ')}: ${x.text}`);
      assert.doesNotMatch(x.text, /Carla|mario|undefined|NaN/, args.join(' '));
    }
    const page = fs.readdirSync(path.join(root, '.emberdoor', 'graph')).find((f) => f.endsWith('.html'));
    assert.doesNotMatch(text(root, '.emberdoor', 'graph', page), /Carla|mario\.rossi/);
    if (inGit) {
      git(root, 'add', '-A');
      git(root, 'commit', '-qm', 'x');
      const clone = path.join(p.home, 'clone');
      git(root, 'clone', '-q', root, clone);
      assert.equal(graph(clone, 'build', '--check').code, 0, 'a clone, without the document, gives the same graph');
    }
  });
}

test('the text enters the graph only when the person says so in their own settings and removes the ignore file', async (t) => {
  const { s, root, on, p } = await withPage(t, { git: true });
  await more(root, p.seam, 'add', `${s.origin}/one`);
  const ignore = path.join(root, '.emberdoor', 'sources', '.gitignore');
  settings(root, 'config', { sources: 'tracked' });
  fs.rmSync(ignore);
  await more(root, p.seam, 'add', `${s.origin}/two`);
  assert.ok(fs.existsSync(ignore), 'the project cannot say so: the file is written again');
  on({ sources: 'tracked' });
  assert.match((await more(root, p.seam, 'add', `${s.origin}/two`)).text, /delete .*\.gitignore/, 'one of the two steps is not enough');
  fs.rmSync(ignore);
  const r = await more(root, p.seam, 'add', `${s.origin}/three`);
  assert.match(r.text, /git and the graph see it/);
  assert.equal(fs.existsSync(ignore), false);
  assert.equal(graph(root, 'build').code, 0);
  const three = stored(root).nodes.find((n) => n.sourceUrl === `${s.origin}/three`);
  assert.ok(three, 'REQ-GRAPH-034: the node records its address');
  assert.ok(stored(root).nodes.some((n) => n.name === TITLE));
  write(root, '.emberdoor/sources/.gitignore', 'mine\n');
  on();
  const seen = s.seen.length;
  const no = await more(root, p.seam, 'add', `${s.origin}/four`);
  assert.equal(no.code, 2, 'a file of the person is not replaced');
  assert.equal(s.seen.length, seen, 'and that is found before anything is sent');
});

test('the name of a recording is in no file that git takes, nor in the graph or a push; the same source is replaced', async () => {
  const root = project({ 'a.mjs': '', 'hr/Colloquio Carla Verdi malattia.m4a': 'x', '.gitignore': 'hr/\n.emberdoor/config.local.json\n' }, { git: true });
  const p = person();
  p.seam.start = (program, args) => { fs.writeFileSync(path.join(args[args.indexOf('--output_dir') + 1], 'Colloquio Carla Verdi malattia.txt'), 'words'); return ''; };
  settings(root, 'config.local', { tools: { whisper: '/opt/whisper' }, outward: { neo4j: { on: true, to: 'https://db.example.org', project: 'p' } } });
  for (let i = 0; i < 2; i += 1) {
    const r = await more(root, p.seam, 'transcribe', 'hr/Colloquio Carla Verdi malattia.m4a', '--model', 'm');
    assert.equal(r.code, 0, r.text);
    assert.match(r.text, /kept \.emberdoor\/sources\/transcript-[0-9a-f]{12}\.txt/);
  }
  assert.equal(fs.readdirSync(path.join(root, '.emberdoor', 'sources')).filter((f) => f.startsWith('transcript-')).length, 1);
  assert.equal(graph(root, 'build').code, 0);
  git(root, 'add', '-A');
  const taken = git(root, 'ls-files').trim().split('\n');
  for (const f of taken) assert.doesNotMatch(`${f}\n${text(root, f)}`, /carla|verdi|malattia/i, f);
  assert.match(text(root, '.emberdoor', 'sources', 'addresses.json'), /Carla Verdi/);
  assert.doesNotMatch(graph(root, 'cypher').text, /carla/i);
});

test('git is asked first: where it already takes these files, or cannot say, nothing is sent', async (t) => {
  const { s, root, on, p } = await withPage(t, { git: true });
  write(root, '.emberdoor/sources/addresses.json', '{"sources":[]}');
  git(root, 'add', '-f', '.emberdoor/sources/addresses.json');
  const no = await more(root, p.seam, 'add', `${s.origin}/x`);
  assert.equal(no.code, 2);
  assert.match(no.text, /nothing was sent: git already tracks 1 file\(s\) in \.emberdoor\/sources\/.*git rm --cached/);
  on({ sources: 'tracked' });
  assert.equal((await more(root, p.seam, 'add', `${s.origin}/x`)).code, 0, 'the person let them in');
  on();
  git(root, 'rm', '-q', '-r', '-f', '--cached', '.emberdoor/sources');
  assert.equal((await more(root, p.seam, 'add', `${s.origin}/x`)).code, 0);
  const seen = s.seen.length;
  fs.writeFileSync(path.join(root, '.git', 'index'), 'broken');
  const unknown = await more(root, p.seam, 'add', `${s.origin}/x`);
  assert.equal(unknown.code, 2);
  // The local settings are not believed either when git cannot say whose they are, so this one stops earlier.
  assert.throws(() => trackedIn(root, '.emberdoor/sources/'), /nothing was sent: git could not say/);
  assert.equal(isIgnored(root, 'a.mjs'), false);
  assert.equal(s.seen.length, seen);
});

test('a push says what is in it, how to read it first and how to delete it there, and needs a name', async (t) => {
  const { s, root, p } = await withPage(t, { git: true });
  write(root, '.emberdoor/sources/addresses.json', JSON.stringify({ sources: [{ file: 'a.md', url: 'https://x.example/a' }] }));
  write(root, '.emberdoor/sources/a.md', '# A\n');
  write(root, '.emberdoor/sources/database-shop.md', '# Database shop\n\n## public.orders\n');
  const r = await more(root, person(false).seam, 'push', 'neo4j');
  assert.match(r.text, /1 web address\(es\), 1 table name\(s\)/);
  assert.match(r.text, /emberdoor graph cypher --name shop/);
  assert.match(r.text, /MATCH \(n:Emberdoor \{project: 'shop'\}\) DETACH DELETE n/);
  assert.match(r.text, /backups/);
  turnOn(root, 'neo4j', { to: s.origin });
  assert.match((await more(root, p.seam, 'push', 'neo4j')).text, /"project"/);
  assert.equal(s.seen.length, 0);
});

test('the query log holds no free text, no path outside the project and no time of day, and a project cannot turn it on', () => {
  const root = project({ 'a.mjs': '' });
  const log = path.join(root, '.emberdoor', 'metrics', 'graph-queries.jsonl');
  settings(root, 'config', { queryLog: true });
  graph(root, 'importers', 'a.mjs', '--live');
  assert.equal(fs.existsSync(log), false, 'the settings that came with a project do not count');
  settings(root, 'config.local', { queryLog: true });
  for (const [c, n] of [['importers', './a.mjs'], ['find', 'mario.rossi@example.com'], ['importers', 'mario rossi'], ['importers', '../../private/x.mjs']]) graph(root, c, n, '--live');
  const rows = text(log).trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(rows.map((r) => r.names), [['a.mjs'], ['(text)'], ['(text)'], ['(outside the project)']]);
  assert.ok(rows.every((r) => /^\d{4}-\d\d-\d\d$/.test(r.day) && r.ts === undefined));
  settings(root, 'config.local', { queryLog: 'text' });
  graph(root, 'find', 'price token=abc12345x', '--live');
  assert.deepEqual(JSON.parse(text(log).trim().split('\n').at(-1)).names, ['price token=[redacted]']);
});

test('REQ-GRAPH-061: the local settings that `tools find` writes are put in the ignore file with them', async () => {
  const p = person();
  const name = process.platform === 'win32' ? 'psql.exe' : 'psql';
  write(p.home, `bin/${name}`, '');
  fs.chmodSync(path.join(p.home, 'bin', name), 0o755);
  p.seam.env = { PATH: path.join(p.home, 'bin') };
  const root = project({ '.gitignore': 'dist/\n' }, { git: true });
  const r = await more(root, p.seam, 'tools', 'find');
  assert.equal(r.code, 0, r.text);
  assert.equal(text(root, '.gitignore'), 'dist/\n.emberdoor/config.local.json\n');
  await more(root, p.seam, 'tools', 'find');
  assert.equal(text(root, '.gitignore'), 'dist/\n.emberdoor/config.local.json\n');
});
