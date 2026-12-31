/** REQ-GRAPH-029: no network, no write outside the project, no project code run, counts only in the log. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { project, graph } from './helpers.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(PLUGIN, 'scripts', 'graph.mjs');
/** The capabilities that send something, each with its own consent (outward.test.mjs). */
const OUTWARD = path.join(PLUGIN, 'lib', 'outward');
const NETWORK = /(?:from|import|import\(|require\()\s*['"](?:node:)?(?:http2?|https|net|tls|dgram|dns|undici|inspector)(?:\/[a-z]+)?['"]|\bfetch\s*\(|\bWebSocket\b|\bEventSource\b/;

/** An import that runs when the file is loaded, on one line or several; `import('...')` runs when it is asked for. */
const STATIC = /^(?:import|export)\b(?!\s*\()[^'"();]*['"][^'"]*outward\//m;
/** Functions that send and do not ask: the one that calls them did. Their number of sends is held too. */
const HELPERS = ['neo4j', 'falkordb', 'start'];
const SENDS = 'request|connect|spawnSync|spawn|execFileSync|start|send|neo4j|falkordb';
/**
 * A sending function that is named and not called, so that another name could call it: `const r = request`, `{ request: r }`,
 * `[neo4j, …]`; and an import of the two modules that send in any form but plain names in braces.
 */
function renamed(text) {
  const code = text.replace(/^\s*(?:\/\/|\/?\*).*$/gm, '');
  const plain = /^import \{(?![^}]*\bas\b)[^}]*\} from '[^']+';$/gm;
  const rest = code.replace(plain, '');
  return [
    ...[...rest.matchAll(new RegExp(`(?:[=([,:?&|{;>]|\\breturn|\\bawait|\\.\\.\\.)\\s*(${SENDS})\\b(?!\\s*\\()`, 'g'))].map((m) => m[1]),
    ...[...rest.matchAll(/['"](?:[^'"\n]*\/net\.mjs|(?:node:)?child_process)['"]/g)].map((m) => m[0]),
  ];
}
/** Reads each function of a file from top to bottom: a question allows one send after it, and only one. */
function unasked(text) {
  const out = { unasked: [], helpers: {} };
  for (const body of text.replace(/^\s*(?:\/\/|\/?\*).*$/gm, '').split(/^(?=(?:export )?(?:async )?function |(?:export )?const )/m)) {
    const name = /^(?:export )?(?:async )?function (\w+)/.exec(body)?.[1];
    let asked = false;
    let sends = 0;
    for (const [call] of body.replace(/function \w+\(/, '').matchAll(new RegExp(`await authorise\\(|\\baskPerson\\)\\(|\\b(?:${SENDS})\\(`, 'g'))) {
      if (/authorise|askPerson/.test(call)) { asked = true; continue; }
      sends += 1;
      if (!asked && !HELPERS.includes(name)) out.unasked.push(`${name ?? body.slice(0, 40)}: ${call}`);
      asked = false;
    }
    if (sends && HELPERS.includes(name)) out.helpers[name] = sends;
  }
  return out;
}
const sources = () => ['lib', 'scripts', 'mcp'].flatMap((d) => fs.readdirSync(path.join(PLUGIN, d), { recursive: true }).map((f) => path.join(PLUGIN, d, String(f)))).filter((f) => f.endsWith('.mjs'));

test('no source outside lib/outward names a network module or loads that folder before it is asked to', () => {
  const inside = (f) => f.startsWith(OUTWARD + path.sep);
  assert.ok(sources().filter((f) => !inside(f)).length > 10);
  for (const f of sources().filter((x) => !inside(x))) {
    const text = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(text, NETWORK, f);
    assert.doesNotMatch(text, STATIC, f);
  }
  // Who starts a program: the shared reader of git, and the programs of the person, each after a yes.
  const starters = sources().filter((f) => /child_process/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(PLUGIN, f).split(path.sep).join('/'));
  assert.deepEqual(starters.sort(), ['lib/outward/programs.mjs', 'lib/safe-git.mjs']);
  for (const f of starters.filter((x) => !x.includes('outward'))) assert.deepEqual([...new Set([...fs.readFileSync(path.join(PLUGIN, f), 'utf8').matchAll(/findProgram\('([^']+)'/g)].map((m) => m[1]))], ['git'], f);
  for (const bad of ["import { a } from './outward/net.mjs';", "import {\n  a,\n} from './outward/net.mjs';", "export * from '../lib/outward/net.mjs';", "import './outward/net.mjs';"]) assert.match(bad, STATIC);
  assert.doesNotMatch("import a from './a.mjs';\nconst b = () => import('./outward/b.mjs');", STATIC);
  const network = sources().filter((f) => inside(f) && NETWORK.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(network.map((f) => path.basename(f)), ['net.mjs'], 'one file opens every connection');
  const found = sources().filter((f) => inside(f) && !f.endsWith('net.mjs')).map((f) => unasked(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(found.flatMap((x) => x.unasked), [], 'every send has a question of its own just before it');
  assert.deepEqual(Object.assign({}, ...found.map((x) => x.helpers)), { neo4j: 1, falkordb: 1, start: 2 }, 'the functions that send for the one that asked');
  const names = sources().filter((f) => inside(f) && !f.endsWith('net.mjs')).flatMap((f) => renamed(fs.readFileSync(f, 'utf8')).map((n) => `${path.basename(f)}: ${n}`));
  assert.deepEqual(names, ['push.mjs: neo4j', 'push.mjs: neo4j', 'push.mjs: falkordb', 'push.mjs: falkordb', 'push.mjs: send'], 'the table of the two databases, and no other second name for a function that sends');
  for (const bad of ["import http from 'node:http'", "await import('dns/promises')", 'fetch (url)']) assert.match(bad, NETWORK);
});

test('a second send in a file that asks once is noticed, in the same function or another', () => {
  const web = fs.readFileSync(path.join(OUTWARD, 'web.mjs'), 'utf8');
  assert.deepEqual(unasked(web).unasked, []);
  const twice = web.replace(/^( *const res = await request\(url.*)$/m, "$1\n  await request(new URL('/again', url));");
  assert.notEqual(twice, web);
  assert.deepEqual(unasked(twice).unasked, ['add: request(']);
  assert.deepEqual(unasked(`${web}\nexport async function more(url) {\n  return request(url);\n}\n`).unasked, ['more: request(']);
  assert.deepEqual(renamed(web), []);
  for (const other of ['const r = request;\n  await r(url);', 'const { request: r } = net;', 'const all = [request];', 'await [url].map(request);', 'const o = { request };', "const net = await import('./net.mjs');", 'await request.call(null, url);']) {
    const text = web.replace(/^( *const res = await request\(url.*)$/m, (line) => `${line}\n  ${other}`);
    assert.notEqual(text, web);
    assert.equal(renamed(text).length, 1, other);
  }
  for (const other of ["import { request as r } from './net.mjs';", "import * as net from './net.mjs';"]) assert.notEqual(renamed(`${other}\n${web}`).length, 0, other);
});

const flag = ['--permission', '--experimental-permission'].find((f) => process.allowedNodeEnvironmentFlags.has(f));

test('every command runs where Node refuses a write outside the project', { skip: flag ? false : 'this Node has no permission model' }, () => {
  const root = project({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n" });
  const run = (...args) => spawnSync(process.execPath, [flag, '--allow-fs-read=*', `--allow-fs-write=${root}${path.sep}*`, '--allow-child-process', ...args], { encoding: 'utf8', cwd: root });
  const outside = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'outside-')), 'x');
  assert.notEqual(run('-e', `require('fs').writeFileSync(${JSON.stringify(outside)}, 'x')`).status, 0, 'the refusal works');
  for (const args of [['build'], ['build', '--full'], ['build', '--check'], ['status'], ['importers', 'a.mjs'], ['impact', 'a.mjs'], ['stats', '--live']]) {
    // The permission model has no fchmod, which replacing a file needs to keep its mode, so a build here starts from no graph.
    if (args[0] === 'build' && !args.includes('--check')) fs.rmSync(path.join(root, '.emberdoor', 'graph'), { recursive: true, force: true });
    const r = run(SCRIPT, ...args, '--root', root);
    assert.equal(r.status, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
  }
});

test('code and package scripts of the project are read and never run', () => {
  const proof = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'proof-')), 'ran');
  const js = `require('fs').writeFileSync(${JSON.stringify(proof)}, '1');\n`;
  const root = project({ 'index.js': js, 'x.cjs': js, 'setup.py': 'import os\nos.system("touch x")\n', 'package.json': JSON.stringify({ name: 'p', main: 'index.js', scripts: { preinstall: 'node index.js', prepare: 'node index.js' } }) });
  for (const args of [['build'], ['impact', 'index.js'], ['status']]) assert.equal(graph(root, ...args).code, 0);
  assert.equal(fs.existsSync(proof), false);
});

test('the log holds counts and no name, question or path', () => {
  const root = project({ 'a.mjs': '', 'b.mjs': "import './a.mjs';\n" });
  graph(root, 'build');
  graph(root, 'importers', 'a.mjs');
  fs.writeFileSync(path.join(root, 'a.mjs'), 'x\n');
  graph(root, 'importers', 'a.mjs');
  const text = fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8');
  const events = text.trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(events.map(({ ts, ...e }) => { assert.ok(Date.parse(ts)); return e; }), [{ kind: 'graph_build', files: 2, extracted: 2 }, { kind: 'graph_lookup', results: 1 }, { kind: 'graph_stale' }]);
  assert.doesNotMatch(text, /mjs/);
});
