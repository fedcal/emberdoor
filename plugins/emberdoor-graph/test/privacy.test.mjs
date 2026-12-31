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

const sources = () => ['lib', 'scripts'].flatMap((d) => fs.readdirSync(path.join(PLUGIN, d), { recursive: true }).map((f) => path.join(PLUGIN, d, String(f)))).filter((f) => f.endsWith('.mjs'));

test('no source outside lib/outward names a network module or loads that folder before it is asked to', () => {
  const inside = (f) => f.startsWith(OUTWARD + path.sep);
  assert.ok(sources().filter((f) => !inside(f)).length > 10);
  for (const f of sources().filter((x) => !inside(x))) {
    const text = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(text, NETWORK, f);
    assert.doesNotMatch(text, /^(?:import|export)\b[^\n]*outward\//m, f);
  }
  const network = sources().filter((f) => inside(f) && NETWORK.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(network.map((f) => path.basename(f)), ['net.mjs'], 'one file opens every connection');
  const senders = sources().filter((f) => inside(f) && /\b(?:request|connect|spawnSync)\(/.test(fs.readFileSync(f, 'utf8')) && !f.endsWith('net.mjs'));
  for (const f of senders) assert.match(fs.readFileSync(f, 'utf8'), /await authorise\(/, f);
  for (const bad of ["import http from 'node:http'", "await import('dns/promises')", 'fetch (url)']) assert.match(bad, NETWORK);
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
