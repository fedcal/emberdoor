/** The rule for every capability that sends: off, turned on by a person for one destination, shown, asked, refusable, lockable (D32). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { KERNEL, OWN, PLUGINS, project, write } from './helpers.mjs';
import { more, person, server, settings, turnOn } from './outward-helpers.mjs';
import { CAPABILITIES, ONE_PERSON } from '../lib/outward/consent.mjs';
import { LOCAL_ONLY, MORE } from '../lib/more.mjs';

const PLUGIN = path.join(PLUGINS, 'emberdoor-graph');
const DB = JSON.stringify({ columns: [{ s: 'public', t: 'orders', n: 'id', d: 'integer' }], keys: [] });
const RESP = '*3\r\n*0\r\n*0\r\n*1\r\n$2\r\nok\r\n';
const MODEL = JSON.stringify({ choices: [{ message: { content: JSON.stringify({ concepts: [{ name: 'Price', quote: 'A price', confidence: 0.7 }] }) } }] });

/** How each is used in a test: its setting, its command, what counts as "it was sent". */
async function bench(id, t) {
  const root = project({ 'a.md': '# A\nA price is a number.\n', 'doc.gdoc': JSON.stringify({ doc_id: 'abcdefghij1234', email: 'someone@example.org' }) });
  const started = [];
  const start = (program, args, env) => { started.push([program, ...args]); if (args.includes('--dbname')) return DB; const out = args.find((a) => a.endsWith('document.txt')); if (out) fs.writeFileSync(out, 'text'); return ''; };
  const web = await server((req, res) => {
    if (req.url.includes('/query/v2')) { res.writeHead(202); res.end('{"data":{"fields":[],"values":[]}}'); return; }
    if (req.url.includes('chat/completions')) { res.end(MODEL); return; }
    if (req.url.includes('/releases/latest')) { res.end('{"tag_name":"v99.0.0"}'); return; }
    res.setHeader('content-type', 'text/plain'); res.end('hello');
  });
  t.after(web.close);
  const lines = [];
  const redis = net.createServer((s) => { s.on('error', () => {}); s.on('data', (d) => { lines.push(String(d)); s.write(RESP); }); });
  await new Promise((done) => { redis.listen(0, '127.0.0.1', done); });
  t.after(() => redis.close());
  const at = {
    fetch: [{ to: web.origin }, 'add', `${web.origin}/x`],
    model: [{ to: web.origin, provider: 'openai-chat', model: 'm' }, 'read', 'a.md'],
    neo4j: [{ to: web.origin, project: 'p' }, 'push', 'neo4j'],
    falkordb: [{ to: `redis://127.0.0.1:${redis.address().port}`, project: 'p' }, 'push', 'falkordb'],
    workspace: [{ to: 'https://docs.example.org', program: 'exporter', args: ['{id}', '{out}'] }, 'export-shortcut', 'doc.gdoc'],
    database: [{ to: 'postgresql://db.example.org:5432/shop' }, 'schema'],
    updates: [{ to: web.origin }, 'check-update'],
    clone: [{ to: 'https://git.example.org' }, 'clone', 'https://git.example.org/a/b.git', 'copy', '--branch', 'dev/x'],
    install: [{ to: 'https://pypi.example.org' }, 'tools', 'install', 'whisper'],
  }[id];
  return { root, start, conf: at[0], command: at.slice(1), sent: () => web.seen.length + lines.length + started.length, started, host: at[0].to };
}

const run = (b, p) => more(b.root, { ...p.seam, start: b.start }, ...b.command);

for (const [id, about] of Object.entries(CAPABILITIES)) {
  test(`${id}: off, shown, asked, refused and locked`, async (t) => {
    const b = await bench(id, t);
    const off = person();
    const r = await run(b, off);
    assert.equal(r.code, 2);
    assert.match(r.text, id === 'install' ? /install is off/ : new RegExp(`${id} is off\\. It sends ${about.sends.slice(0, 20)}`));
    assert.deepEqual([b.sent(), off.asked.length], [0, 0], 'off: nothing sent and nobody asked');

    turnOn(b.root, id, b.conf);
    const no = person(false);
    const refused = await run(b, no);
    assert.equal(refused.code, 2, refused.text);
    const [first, second] = refused.text.split('\n');
    assert.equal(first, `destination: ${b.host}`);
    assert.match(second, /^sends: \S/);
    assert.match(refused.text, /nothing was sent: the test said no/);
    assert.deepEqual([b.sent(), no.asked.length], [0, 1], 'refused: nothing sent');

    for (const locks of [{ 'graph.outward': 'locked' }, { [`Graph.Outward.${id}`]: 'locked' }, { graph: { min: 1 } }, 'yes']) {
      settings(b.root, 'config', {}, { locks });
      const p = person();
      write(p.home, '.config/emberdoor/config.json', JSON.stringify({ graph: { outward: { [id]: { on: true, ...b.conf } } } }));
      const locked = await run(b, p);
      assert.equal(locked.code, 2);
      assert.match(locked.text, /is locked off by the team settings/);
      assert.deepEqual([b.sent(), p.asked.length], [0, 0], `locked with ${JSON.stringify(locks)}`);
    }
    settings(b.root, 'config', {});

    const yes = person();
    const ok = await run(b, yes);
    assert.equal(ok.code, id === 'updates' ? 1 : 0, ok.text);
    assert.ok(b.sent() > 0);
    const again = await run(id === 'clone' ? { ...b, command: [...b.command.slice(0, 2), 'copy2'] } : b, yes);
    assert.match(again.text, new RegExp(`^destination: ${b.host.replace(/[.?]/g, '\\$&')}\n`), 'the destination is shown at each send');
    assert.equal(yes.asked.length, about.ask === 'once' ? 1 : 2);

    // Another destination is another question, and the answer of one person is not another's.
    if (about.ask === 'once') { const other = person(false); const before = b.sent(); assert.equal((await run(b, other)).code, 2); assert.equal(b.sent(), before); }
  });
}

test('with nobody at a terminal the answer is no', async (t) => {
  const b = await bench('fetch', t);
  turnOn(b.root, 'fetch', b.conf);
  const { ask: _ask, ...seam } = person().seam;
  const r = await more(b.root, seam, ...b.command);
  assert.equal(r.code, 2);
  assert.match(r.text, /nobody could be asked: run it yourself in a terminal/);
  assert.equal(b.sent(), 0);
});

test('neither command line fills the seam: a local address stays refused and the question stays unanswered', async (t) => {
  const b = await bench('fetch', t);
  turnOn(b.root, 'fetch', b.conf);
  for (const [script, ...before] of [[OWN], [KERNEL, 'graph']]) {
    const env = { ...process.env, HOME: person().home, EMBERDOOR_PROJECT_DIR: b.root, seam: '{"isPublic":true}', ask: 'yes' };
    const r = spawnSync(process.execPath, [script, ...before, ...b.command, '--root', b.root], { cwd: b.root, env, encoding: 'utf8', input: 'yes\n' });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /nobody could be asked/);
    assert.notEqual(spawnSync(process.execPath, [script, ...before, ...b.command, '--root', b.root, '--seam', 'x'], { cwd: b.root, env, encoding: 'utf8' }).status, 0);
  }
  assert.equal(b.sent(), 0);
});

test('a setting counts only when a person can have written it, and names one destination', async (t) => {
  const b = await bench('fetch', t);
  const on = { outward: { fetch: { on: true, ...b.conf } } };
  const code = async (p = person()) => (await run(b, p)).text;
  settings(b.root, 'config', on);
  assert.match(await code(person(false)), /nothing was sent/, 'the team file turns it on, and the person is still asked');
  settings(b.root, 'config.local', { outward: { fetch: false } });
  assert.match(await code(), /fetch is off/, 'local wins over team');
  settings(b.root, 'config.local', { outward: { fetch: { on: 'true', ...b.conf } } });
  assert.match(await code(), /fetch is off/, 'only true is on');
  settings(b.root, 'config.local', { outward: { fetch: { on: true } } });
  assert.match(await code(), /names no destination/);
  settings(b.root, 'config.local', { outward: { fetch: { on: true, to: 'https://user:pw@x.example' } } });
  assert.match(await code(), /no user name, password/);
  write(b.root, '.emberdoor/config.local.json', '{ broken');
  assert.match(await code(), /not valid JSON, so what it turns off is unknown/);
  fs.rmSync(path.join(b.root, '.emberdoor', 'config.local.json'));
  const managed = person();
  write(managed.home, 'managed.json', JSON.stringify({ graph: { outward: { fetch: false } } }));
  managed.seam.managedFile = path.join(managed.home, 'managed.json');
  assert.match(await code(managed), /fetch is off/, 'the managed file is above all');
  assert.equal(b.sent(), 0);
});

test('a local file that git tracks came with the project and is not read; a global file inside the project neither', async (t) => {
  const b = await bench('fetch', t);
  turnOn(b.root, 'fetch', b.conf);
  const git = (...args) => assert.equal(spawnSync('git', args, { cwd: b.root }).status, 0, args.join(' '));
  git('init', '-q');
  assert.doesNotMatch((await run(b, person(false))).text, /fetch is off/);
  git('add', '-f', '.emberdoor/config.local.json');
  assert.match((await run(b, person())).text, /fetch is off/);
  git('rm', '-q', '--cached', '.emberdoor/config.local.json');
  fs.rmSync(path.join(b.root, '.emberdoor', 'config.local.json'));
  write(b.root, 'cfg/emberdoor/config.json', JSON.stringify({ graph: { outward: { fetch: { on: true, ...b.conf } } } }));
  const p = person();
  p.seam.env = { XDG_CONFIG_HOME: path.join(b.root, 'cfg'), APPDATA: path.join(b.root, 'cfg') };
  assert.match((await run(b, p)).text, /fetch is off/);
  assert.equal(b.sent(), 0);
});

test('REQ-GRAPH-039, -042, -043: the connector rules of the kernel hold, with two people where the scale asks', async (t) => {
  for (const id of Object.keys(CAPABILITIES).filter((k) => CAPABILITIES[k].tool)) {
    const b = await bench(id, t);
    turnOn(b.root, id, b.conf);
    for (const scale of ['enterprise', 'nonsense']) {
      settings(b.root, 'config', {}, { scale });
      const r = await run(b, person());
      assert.equal(r.code, 2);
      assert.match(r.text, /two people/, id);
    }
    assert.equal(b.sent(), 0);
    write(b.root, '.emberdoor/approvals.json', JSON.stringify({ approvals: [{ tool: CAPABILITIES[id].tool, preparer: 'a', approver: 'b', expires: '2999-01-01' }] }));
    settings(b.root, 'config', {}, { scale: 'enterprise' });
    const p = person();
    assert.equal((await run(b, p)).code, 0, id);
    assert.equal(p.asked.length, 1, 'an approval does not replace the question');
    assert.match((await run(b, person(false))).text, /connector rules: (?:outward|irreversible)/, id);
  }
});

test('the copies of the kernel’s connector table and rules are the same, and so are the scales', () => {
  for (const [own, kernel] of [['lib/outward-tools.mjs', 'lib/outward-tools.mjs'], ['data/outward-tools.json', 'data/outward-tools.json']]) {
    assert.equal(fs.readFileSync(path.join(PLUGIN, own), 'utf8'), fs.readFileSync(path.join(PLUGINS, 'emberdoor-core', kernel), 'utf8'), own);
  }
  const { values } = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'emberdoor-core', 'profiles', 'scales.json'), 'utf8')).dimensions.tier2Actions;
  assert.deepEqual(Object.keys(values).filter((k) => values[k].distinctApprover === false).sort(), ONE_PERSON.filter(Boolean).sort());
});

const flag = process.allowedNodeEnvironmentFlags.has('--permission') && spawnSync(process.execPath, ['--permission', '-e', "require('net').connect(9).on('error', (e) => process.exit(e.code === 'ERR_ACCESS_DENIED' ? 7 : 0))"]).status === 7;

test('REQ-GRAPH-037: with keys in the environment and no setting, every command runs where Node refuses a connection', { skip: flag ? false : 'this Node cannot refuse the network' }, async (t) => {
  const s = await server((req, res) => res.end());
  t.after(s.close);
  const root = project({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n", 'a.md': '# A\n', 'two/x.mjs': '', 'doc.gdoc': '{"doc_id":"abcdefghij1234"}', 'talk.mp3': 'x' });
  const keys = Object.fromEntries(['ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENAI_API_KEY', 'GITHUB_TOKEN', 'NEO4J_PASSWORD', 'PGPASSWORD'].map((k) => [k, 'key-for-a-test']));
  const env = { ...process.env, ...keys, HOME: person().home, USERPROFILE: person().home, OPENAI_BASE_URL: s.origin, ANTHROPIC_BASE_URL: s.origin, NEO4J_URI: s.origin, HTTPS_PROXY: s.origin };
  delete env.XDG_CONFIG_HOME;
  const go = (...args) => spawnSync(process.execPath, ['--permission', '--allow-fs-read=*', '--allow-fs-write=*', '--allow-child-process', OWN, args[0], '--root', root, ...args.slice(1)], { cwd: root, env, encoding: 'utf8' });
  const off = [['add', 'https://x.example/'], ['check-update'], ['read', 'a.md'], ['push', 'neo4j'], ['push', 'falkordb'], ['schema'], ['export-shortcut', 'doc.gdoc'], ['clone', 'https://x.example/a', 'copy'], ['tools', 'install', 'whisper'], ['transcribe', 'talk.mp3']];
  for (const args of off) {
    const r = go(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stdout, / is off/, args.join(' '));
  }
  const pass = [['build'], ['status'], ['importers', 'a.mjs'], ['imports', 'b.mjs'], ['impact', 'a.mjs'], ['path', 'b.mjs', 'a.mjs'], ['neighbours', 'a.mjs'], ['show', 'a.mjs'], ['outline', 'a.md'], ['find', 'a.mjs'], ['stats', '--html', '--confidence'], ['stats', '--groups'], ['report'], ['report', '--map'], ['export', '--format', 'dot'], ['view'], ['help'],
    ['cypher'], ['vault', 'notes'], ['together', '.', 'two'], ['save', '--question', 'q', '--answer', 'x', '--file', 'a.mjs'], ['save', '--question', 'q2', '--answer', 'x', '--file', 'a.mjs'], ['lessons'], ['revoke'], ['hook-check'], ['merge-files', '.emberdoor/graph/graph.json', '.emberdoor/graph/graph.json', '.emberdoor/graph/graph.json']];
  for (const args of pass) { const r = go(...args); assert.equal(r.status, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`); }
  // These two show a change and wait for a person: with none, nothing is written.
  const git = (...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', ...args], { cwd: root });
  git('init', '-q');
  for (const m of ['one', 'two']) git('commit', '-q', '--allow-empty', '-m', m);
  assert.match(go('review-scope', 'HEAD~1..HEAD').stdout, /no changed file/);
  for (const args of [['instructions'], ['merge-driver']]) { const r = go(...args); assert.equal(r.status, 2, args[0]); assert.match(r.stdout, /nothing was written: nobody could be asked/); }
  assert.match(go('tools', 'find').stdout, /git: /);
  assert.deepEqual(new Set([...off, ...pass, ['instructions'], ['merge-driver'], ['tools']].map((a) => a[0]).filter((c) => Object.hasOwn(MORE, c))), new Set(Object.keys(MORE)), 'every command was run');
  assert.ok(LOCAL_ONLY.every((c) => Object.hasOwn(MORE, c)));
  assert.equal(s.seen.length, 0);
});

const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'site', 'src', 'content', 'docs');
test('both pages list every capability with what it sends, in both languages, and say that none was tried', { skip: fs.existsSync(DOCS) ? false : 'not a source checkout' }, () => {
  const words = {
    en: [/othing leaves the machine unless you turned on a named capability that sends, listed here/, /None[^.]* was tried on the real service/],
    it: [/ulla lascia la macchina, a meno che tu non abbia acceso una funzione con un nome che invia, elencata qui/, /Nessuna è stata provata sul servizio reale/],
  };
  for (const loc of ['en', 'it']) {
    const said = ['plugins', 'start'].map((dir) => {
      const text = fs.readFileSync(path.join(DOCS, loc, dir, dir === 'start' ? 'limits.md' : 'graph.md'), 'utf8');
      for (const w of words[loc]) assert.match(text, w, `${loc}/${dir}`);
      return Object.entries(CAPABILITIES).map(([id, c]) => {
        const row = text.split(/\r?\n/).find((l) => l.startsWith(`| \`${id}\` | \`${c.command}\` | `));
        assert.ok(row, `${loc}/${dir} does not list ${id}`);
        return row.split(' | ')[2].replace(/ \|$/, '');
      });
    });
    assert.deepEqual(said[0], said[1], loc);
    if (loc === 'en') assert.deepEqual(said[0], Object.values(CAPABILITIES).map((c) => c.sends));
  }
});

test('every link to a heading of the two graph pages finds it', { skip: fs.existsSync(DOCS) ? false : 'not a source checkout' }, () => {
  // As the site makes them: lower case, no punctuation, a dash for each space.
  const anchor = (h) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
  for (const loc of ['en', 'it']) {
    const pages = { graph: path.join(DOCS, loc, 'plugins', 'graph.md'), limits: path.join(DOCS, loc, 'start', 'limits.md') };
    const texts = Object.fromEntries(Object.entries(pages).map(([k, f]) => [k, fs.readFileSync(f, 'utf8')]));
    const heads = Object.fromEntries(Object.entries(texts).map(([k, t]) => [k, [...t.matchAll(/^#{2,4} (.+?)\r?$/gm)].map((m) => { assert.doesNotMatch(m[1], /\{#/, 'the site knows no such mark'); return anchor(m[1]); })]));
    for (const [, id] of texts.graph.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(heads.graph.includes(id), `${loc}: #${id}`);
    for (const [, id] of texts.limits.matchAll(new RegExp(`\\]\\(/${loc}/plugins/graph/#([^)]+)\\)`, 'g'))) assert.ok(heads.graph.includes(id), `${loc} limits: #${id}`);
    for (const [, id] of texts.limits.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(heads.limits.includes(id), `${loc} limits: #${id}`);
  }
});
