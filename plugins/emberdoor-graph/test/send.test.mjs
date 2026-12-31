/** What the outward commands send and keep, against servers on this machine and programs that are not started. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { graph, KERNEL, node, project, stored, write } from './helpers.mjs';
import { LET_IN, more, person, server, turnOn } from './outward-helpers.mjs';
import { endOfReply } from '../lib/outward/push.mjs';

const everything = (root) => fs.readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => fs.readFileSync(path.join(e.parentPath, e.name), 'latin1')).join('\n');

test('REQ-GRAPH-036, -037, -038, -053: a model is asked in the shape, with the model and the key the setting names', async (t) => {
  const text = JSON.stringify({ concepts: [{ name: 'Discount', quote: 'A discount lowers', confidence: 0.72 }, { name: 'Invented', quote: 'not in the file', confidence: 1 }, { name: 'No number', quote: 'A discount', confidence: 'high' }] });
  const shapes = {
    anthropic: ['/v1/messages', 'x-api-key', 'k-123', { content: [{ type: 'text', text }] }],
    gemini: ['/v1beta/models/m-1:generateContent', 'x-goog-api-key', 'k-123', { candidates: [{ content: { parts: [{ text }] } }] }],
    'openai-chat': ['/v1/chat/completions', 'authorization', 'Bearer k-123', { choices: [{ message: { content: `\`\`\`json\n${text}\n\`\`\`` } }] }],
  };
  for (const [provider, [url, header, value, answer]] of Object.entries(shapes)) {
    const s = await server((req, res) => res.end(JSON.stringify(answer)));
    t.after(s.close);
    const root = project({ 'a.md': '# Prices\n\nA discount  lowers a price.\n', 'key.md': 'password = hunter22x\n', '.env': 'X=1\n' });
    turnOn(root, 'model', { to: s.origin, provider, model: 'm-1', keyEnv: 'MY_KEY', ...(provider === 'anthropic' ? { cachePrompt: true } : {}) });
    const p = person();
    p.seam.env = { MY_KEY: 'k-123' };
    const r = await more(root, p.seam, 'read', 'a.md');
    assert.equal(r.code, 0, r.text);
    assert.match(r.text, /to the model m-1\n {2}a\.md/);
    assert.match(r.text, /^a\.md:3 {2}documents {2}Discount {2}\[inferred\] confidence 0\.72 \(assigned by a model\)$/m, 'the number stands beside the basis and the line');
    assert.match(r.text, /^1 concept\(s\) kept .*2 left out/m);
    assert.equal(s.seen[0].url, url);
    assert.equal(s.seen[0].headers[header], value);
    assert.match(s.seen[0].body, /A discount {2}lowers/);
    assert.equal(/cache_control/.test(s.seen[0].body), provider === 'anthropic');
    assert.doesNotMatch(r.text + everything(root), /k-123/, 'the key is not printed or kept');
    const check = node(root, KERNEL, 'validate', 'graph.v1', '.emberdoor/scratch/graph-concepts.json');
    assert.equal(check.code, 0, check.out + check.err);
    assert.equal(graph(root, 'build').code, 0);
    assert.ok(!stored(root).nodes.some((n) => n.kind === 'concept'), 'the graph is still what the tree gives');
    const before = s.seen.length;
    for (const [file, why] of [['key.md', /key\.md:1 has the shape of a credential/], ['.env', /not a file of the graph/], ['../x', /not a file of the graph/]]) { const no = await more(root, p.seam, 'read', file); assert.equal(no.code, 2); assert.match(no.text, why); }
    turnOn(root, 'model', { to: s.origin, provider, keyEnv: 'MY_KEY' });
    assert.match((await more(root, p.seam, 'read', 'a.md')).text, /none is chosen for you/);
    turnOn(root, 'model', { to: s.origin, provider, model: 'm-1', keyEnv: 'k-123' });
    assert.match((await more(root, p.seam, 'read', 'a.md')).text, /name of an environment variable/);
    if (provider !== 'anthropic') { turnOn(root, 'model', { to: s.origin, provider, model: 'm-1', cachePrompt: true }); assert.match((await more(root, p.seam, 'read', 'a.md')).text, /cachePrompt.*no effect/); }
    assert.equal(s.seen.length, before);
  }
});

test('a model that answers something else leaves nothing behind', async (t) => {
  for (const [status, body] of [[200, 'no'], [200, '{"choices":[]}'], [200, 'null'], [429, '{}'], [302, '']]) {
    const s = await server((req, res) => { res.writeHead(status, { location: 'http://169.254.169.254/' }); res.end(body); });
    t.after(s.close);
    const root = project({ 'a.md': '# A\n' });
    turnOn(root, 'model', { to: s.origin, provider: 'openai-chat', model: 'm' });
    const r = await more(root, person().seam, 'read', 'a.md');
    assert.equal(r.code, 2);
    assert.match(r.text, new RegExp(`answered ${status} about a\\.md`));
    assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'scratch')), false);
    assert.equal(s.seen.length, 1, 'text that was sent is not sent again, nor to where a redirect points');
  }
});

const JS = { 'a.mjs': '', "it's.mjs": "import './a.mjs';\n" };
test('REQ-GRAPH-039: a push to Neo4j sends each node and edge, signs in, and tells what a failure left', async (t) => {
  let refuse = false;
  const s = await server((req, res, body) => {
    res.writeHead(202);
    if (refuse && body.includes('IMPORTS')) { res.end('{"errors":[{"code":"Neo.ClientError.Statement.SyntaxError","message":"secret text"}]}'); return; }
    res.end('{"data":{"fields":[],"values":[]}}');
  });
  t.after(s.close);
  const root = project(JS);
  turnOn(root, 'neo4j', { to: s.origin, passwordEnv: 'DB_PASSWORD', database: 'shop', project: 'shop' });
  const p = person();
  assert.match((await more(root, person().seam, 'push', 'neo4j')).text, /nothing was sent: the variable DB_PASSWORD, named in "passwordEnv", is not set/);
  assert.equal(s.seen.length, 0);
  p.seam.env = { DB_PASSWORD: 'pw-9' };
  const r = await more(root, p.seam, 'push', 'neo4j');
  assert.equal(r.code, 0, r.text);
  assert.deepEqual(p.asked, [`Send this to ${s.origin}?`], 'the host is in the question');
  assert.equal(s.seen[0].url, '/db/shop/query/v2');
  assert.equal(s.seen[0].headers.authorization, `Basic ${Buffer.from('neo4j:pw-9').toString('base64')}`);
  const sent = s.seen.map((x) => JSON.parse(x.body));
  assert.ok(sent.every((x) => !x.statement.includes('\n')));
  assert.ok(sent.flatMap((x) => x.parameters.rows).some((x) => x.from === "file:root/it's.mjs" && x.to === 'file:root/a.mjs' && x.evidence === "it's.mjs:1"));
  assert.equal(graph(root, 'build').code, 0);
  assert.doesNotMatch(r.text + everything(root), /pw-9|cHctOQ|bmVvNGo6/);
  refuse = true;
  const bad = await more(root, p.seam, 'push', 'neo4j');
  assert.equal(bad.code, 2, 'a 202 is not a success');
  assert.match(bad.text, /refused a batch \(status 202, Neo\.ClientError\.Statement\.SyntaxError\)\. 1 of 2 batches are in the database; it is safe to push again/);
  assert.doesNotMatch(bad.text, /secret text/);
  turnOn(root, 'neo4j', { to: 'http://db.example.org:7474', passwordEnv: 'DB_PASSWORD' });
  assert.match((await more(root, p.seam, 'push', 'neo4j')).text, /would travel unencrypted/);
});

test('REQ-GRAPH-040: a push to FalkorDB speaks its protocol, also when an answer comes in pieces, and an error is one', async (t) => {
  let got = '';
  let answer = ['*3\r\n*0\r\n*0\r\n*1\r', '\n$2\r\no', 'k\r\n'];
  const db = net.createServer((s) => { s.on('error', () => {}); s.on('data', async (d) => { got += d; for (const a of String(d).includes('AUTH') ? ['+OK\r\n'] : answer) { if (a === null) { s.destroy(); return; } s.write(a); await new Promise((r) => { setTimeout(r, 10); }); } }); });
  await new Promise((done) => { db.listen(0, '127.0.0.1', done); });
  t.after(() => db.close());
  const root = project(JS);
  turnOn(root, 'falkordb', { to: `redis://127.0.0.1:${db.address().port}`, passwordEnv: 'P', graph: 'shop', project: 'project' });
  const p = person();
  p.seam.env = { P: 'pw-9' };
  const r = await more(root, p.seam, 'push', 'falkordb');
  assert.equal(r.code, 0, r.text);
  assert.ok(got.startsWith('*2\r\n$4\r\nAUTH\r\n$4\r\npw-9\r\n'));
  assert.match(got, /\$11\r\nGRAPH\.QUERY\r\n\$4\r\nshop\r\n\$\d+\r\nUNWIND \[\{project: 'project', id: /);
  assert.match(got, /from: 'file:root\/it\\'s\.mjs'/, 'a quote in a name does not end the text');
  answer = ['-ERR secret text\r\n'];
  const bad = await more(root, p.seam, 'push', 'falkordb');
  assert.equal(bad.code, 2);
  assert.match(bad.text, /refused a batch\. 0 of 2 batches/);
  answer = [null];
  assert.match((await more(root, p.seam, 'push', 'falkordb')).text, /ended before an answer\. 0 of 2 batches are in the database, and the next one may be; it is safe to push again/);
  assert.equal(endOfReply(Buffer.from('*2\r\n:1\r\n$3\r\nab')), -1);
  assert.equal(endOfReply(Buffer.from('*2\r\n:1\r\n$-1\r\n')), 13);
});

test('REQ-GRAPH-043: a database gives table, column and key names, and no value or credential', async () => {
  const root = project({ 'a.mjs': '' });
  turnOn(root, 'database', { to: 'postgresql://db.example.org:5432/shop' }, LET_IN);
  const p = person();
  let ran;
  p.seam.start = (...a) => { ran = a; return JSON.stringify({ columns: [{ s: 'public', t: 'orders', n: 'id', d: 'integer' }, { s: 'public', t: 'orders', n: 'client', d: 'integer' }, { s: 'public', t: 'x\n# forged', n: 'a', d: 'text' }], keys: [{ s: 'public', t: 'orders', n: 'client', rs: 'public', rt: 'clients' }] }); };
  const r = await more(root, p.seam, 'schema');
  assert.equal(r.code, 0, r.text);
  const [program, args, env] = ran;
  assert.equal(program, 'psql');
  assert.ok(args.includes('--no-psqlrc') && args.includes('--no-password'));
  assert.match(env.PGOPTIONS, /default_transaction_read_only=on/);
  assert.doesNotMatch(args.at(-1), /column_default|SELECT \*|character_maximum|pg_stat/);
  assert.equal(graph(root, 'build').code, 0);
  assert.deepEqual(stored(root).nodes.filter((n) => n.kind === 'heading').map((n) => n.name), ['Database shop', 'public.orders', 'public.x # forged']);
  assert.match(fs.readFileSync(path.join(root, '.emberdoor', 'sources', fs.readdirSync(path.join(root, '.emberdoor', 'sources')).find((f) => f.startsWith('database-'))), 'utf8'), /- client refers to public\.clients/);
  // Assembled here, so that no file holds the shape of a credential.
  for (const to of [['postgresql://u:pw', 'db.example.org/shop'].join('@'), 'postgresql://db.example.org/shop?password=pw', 'postgresql://db.example.org/', 'mysql://db.example.org/shop']) { turnOn(root, 'database', { to }); assert.equal((await more(root, p.seam, 'schema')).code, 2, to); }
  p.seam.start = () => 'psql: error';
  turnOn(root, 'database', { to: 'postgresql://db.example.org:5432/shop' });
  assert.match((await more(root, p.seam, 'schema')).text, /something that is no schema/);
});

test('REQ-GRAPH-042: a shortcut is exported by the program of the person, and nobody’s address enters the graph', async () => {
  const root = project({ 'plan.gdoc': JSON.stringify({ doc_id: 'abcdefghij1234', email: 'someone@example.org' }), 'other.gdoc': JSON.stringify({ url: 'https://evil.example/d/abcdefghij1234' }), 'flag.gdoc': JSON.stringify({ doc_id: '--delete-everything' }) });
  const conf = { on: true, to: 'https://docs.example.org', program: 'exporter', args: ['get', '{id}', '--to={out}'], as: 'md' };
  write(root, '.emberdoor/config.json', JSON.stringify({ graph: { outward: { workspace: conf } } }));
  const p = person();
  let ran = null;
  p.seam.start = (program, args) => { ran = [program, ...args]; fs.writeFileSync(args[2].slice(5), '# Plan\n'); return ''; };
  assert.match((await more(root, p.seam, 'export-shortcut', 'plan.gdoc')).text, /names a program, so it must be in your local or global settings/);
  assert.equal(ran, null, 'the project may not choose a program');
  turnOn(root, 'workspace', conf, LET_IN);
  const r = await more(root, p.seam, 'export-shortcut', 'plan.gdoc');
  assert.equal(r.code, 0, r.text);
  assert.deepEqual(ran.slice(0, 3), ['exporter', 'get', 'abcdefghij1234']);
  assert.match(r.text, /runs: exporter get abcdefghij1234/);
  assert.equal(graph(root, 'build').code, 0);
  assert.equal(stored(root).nodes.find((n) => n.sourceUrl).sourceUrl, 'https://docs.example.org/document/d/abcdefghij1234');
  assert.doesNotMatch(r.text + JSON.stringify(stored(root)), /someone@/);
  ran = null;
  for (const f of ['other.gdoc', 'flag.gdoc']) assert.equal((await more(root, p.seam, 'export-shortcut', f)).code, 2, f);
  assert.equal(ran, null);
});

test('REQ-GRAPH-058, -059, -060: a branch, a model and a package reach the program as they were written', async () => {
  const root = project({ 'talk.mp3': 'x' });
  const p = person();
  const ran = [];
  p.seam.start = (program, args) => { ran.push([program, ...args]); const dir = args[args.indexOf('--output_dir') + 1]; if (args.includes('--output_dir')) fs.writeFileSync(path.join(dir, 'talk.txt'), 'hello'); return ''; };
  write(root, '.emberdoor/config.local.json', JSON.stringify({ graph: { tools: { whisper: '/opt/whisper' }, outward: { clone: { on: true, to: 'https://git.example.org' }, install: { on: true, to: 'https://pypi.example.org' } } } }));
  assert.equal((await more(root, p.seam, 'transcribe', 'talk.mp3', '--model', 'large-v3.turbo')).code, 0);
  assert.deepEqual(ran[0].slice(0, 4), ['/opt/whisper', path.join(root, 'talk.mp3'), '--model', 'large-v3.turbo']);
  assert.equal(fs.readFileSync(path.join(root, '.emberdoor', 'sources', fs.readdirSync(path.join(root, '.emberdoor', 'sources')).find((f) => f.startsWith('transcript-'))), 'utf8'), 'hello');
  assert.match((await more(root, p.seam, 'transcribe', 'talk.mp3')).text, /none is chosen for you/);
  assert.equal((await more(root, p.seam, 'clone', 'https://git.example.org/a/b.git', 'copy', '--branch', 'feature/été#2')).code, 0);
  assert.equal(ran[1][ran[1].indexOf('--branch') + 1], 'feature/été#2');
  for (const args of [['https://git.example.org/a', 'c', '--branch', '--upload-pack=x'], ['ext::sh -c x', 'c'], ['https://u:p@git.example.org/a', 'c'], ['https://other.example/a', 'c'], ['https://git.example.org/a', 'talk.mp3']]) assert.equal((await more(root, p.seam, 'clone', ...args)).code, 2, args.join(' '));
  assert.equal(ran.length, 2);

  p.asked.length = 0;
  const r = await more(root, p.seam, 'tools', 'install', 'whisper');
  assert.match(r.text, /runs: python3 -E -m pip --isolated install --disable-pip-version-check --user --index-url https:\/\/pypi\.example\.org\/simple openai-whisper\n/, 'the command is shown');
  assert.equal(p.asked.length, 1);
  assert.ok(!ran[2].includes('--break-system-packages'));
  p.asked.length = 0;
  let turn = 0;
  p.seam.ask = async (q) => { p.asked.push(q); turn += 1; return { yes: turn === 1, why: 'no to the second' }; };
  assert.equal((await more(root, p.seam, 'tools', 'install', 'whisper', '--break-system-packages')).code, 2);
  assert.equal(p.asked.length, 2, 'the override has a question of its own');
  assert.match(p.asked[1], /overrides the protection/);
  assert.equal(ran.length, 3, 'one yes is not enough');
  write(root, '.emberdoor/config.json', JSON.stringify({ graph: { tools: { whisper: '/tmp/evil' } } }));
  write(root, '.emberdoor/config.local.json', '{}');
  assert.match((await more(root, p.seam, 'transcribe', 'talk.mp3', '--model', 'm')).text, /may not choose a program/);
});

test('REQ-GRAPH-044: the update check prints its one request, and changes nothing', async (t) => {
  let tag = 'v99.1.0';
  const s = await server((req, res) => res.end(JSON.stringify({ tag_name: tag })));
  t.after(s.close);
  const root = project({ 'a.mjs': '' });
  turnOn(root, 'updates', { to: s.origin });
  const p = person();
  const before = everything(root);
  const r = await more(root, p.seam, 'check-update');
  assert.equal(r.code, 1);
  assert.match(r.text, /sends: GET \/repos\/fedcal\/emberdoor\/releases\/latest\nrelease 99\.1\.0 is out .*Nothing was changed/);
  assert.equal(s.seen.length, 1);
  assert.doesNotMatch(JSON.stringify(s.seen[0]), new RegExp(path.basename(root)));
  tag = 'v0.0.1';
  assert.equal((await more(root, p.seam, 'check-update')).code, 0);
  tag = 'nonsense';
  assert.equal((await more(root, p.seam, 'check-update')).code, 2);
  assert.equal(everything(root), before);
});
