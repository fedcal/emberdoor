// ROADMAP M89, REQ-MKT-010: the published inventory covers every script that writes, every script that
// starts a program and every record kept, and the offline run notices a socket.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8').replace(/\r\n/g, '\n');
const inventory = JSON.parse(read('plugins/emberdoor-core/data/records-inventory.json'));
const WRITES = /\b(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|copyFileSync|cpSync|renameSync|writeSync|safeWrite|safeAppend)\(/;

const sources = (dir) => fs.readdirSync(path.join(REPO, dir), { withFileTypes: true }).flatMap((e) => {
  const rel = `${dir}/${e.name}`;
  if (e.isDirectory()) return ['test', 'node_modules'].includes(e.name) ? [] : sources(rel);
  return /\.(mjs|cjs|js)$/.test(e.name) ? [rel] : [];
});
const short = (rel) => rel.replace('plugins/emberdoor-', '');
/** A line that writes a file: comments, imports, definitions and writes to an open stream are not. */
const writes = (rel) => read(rel).split('\n').some((l) => WRITES.test(l)
  && !/^\s*(\*|\/\/|import |export function |function |const \w+ = \/)/.test(l) && !/writeSync\((fd|[12],|process\.std)/.test(l));

describe('the inventory is complete', () => {
  const files = sources('plugins');

  test('every script that writes a file is in the inventory, and nothing listed is gone', () => {
    const listed = [...inventory.records.flatMap((r) => r.writers), ...inventory.temporary, ...inventory.onRequest,
      ...inventory.writeHelpers, ...inventory.maintainerOnly];
    assert.deepEqual(files.filter(writes).map(short).filter((f) => !listed.includes(f)), [], 'writes a file and is not in the inventory');
    assert.deepEqual(listed.filter((f) => !fs.existsSync(path.join(REPO, `plugins/emberdoor-${f}`))), [], 'listed and gone');
  });

  test('every script that can start a program is listed', () => {
    const found = files.filter((f) => /from 'node:child_process'/.test(read(f))).map(short).sort();
    assert.deepEqual(found, Object.keys(inventory.programs).sort());
  });

  test('every script that opens a connection is listed, and named on the pages', () => {
    const opens = /(^|[^.\w])fetch\(|=\s*(globalThis\.)?fetch\b|\bhttps?\.(request|get)\(|from 'node:(http|https|http2|tls|dgram)'|new WebSocket\(/;
    const found = [...files, ...sources('desktop/src')].filter((rel) => read(rel).split('\n')
      .some((l) => !/^\s*(\/\/|\*)|function fetch\(/.test(l) && opens.test(l)));
    assert.deepEqual(found.sort(), [...inventory.network].sort());
    for (const lang of ['en', 'it']) {
      const page = read(`site/src/content/docs/${lang}/start/records.md`);
      for (const rel of inventory.network) assert.ok(page.includes(path.posix.basename(rel)), `${lang}: ${rel}`);
    }
  });

  for (const lang of ['en', 'it']) {
    test(`${lang}: the page names every record and the three network clients`, () => {
      const page = read(`site/src/content/docs/${lang}/start/records.md`);
      for (const r of inventory.records) assert.ok(page.includes(`| \`${r.path}\` | ${r[lang]} |`), r.path);
      for (const client of ['perf-probe.mjs', 'lib/http.mjs', 'jira-read.mjs']) assert.ok(page.includes(client), client);
    });
  }
});

describe('the offline run', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-offline-check-'));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (name, body) => {
    const file = path.join(dir, `${name}.test.mjs`);
    fs.writeFileSync(file, `import { test } from 'node:test';\n${body}\n`);
    return spawnSync(process.execPath, [path.join(HERE, 'offline', 'run.mjs'), file], { encoding: 'utf8' });
  };

  test('passes a suite that opens nothing', () => {
    assert.equal(run('quiet', "test('ok', () => {});").status, 0);
  });

  test('fails a suite that asks for a socket, even when the test swallows the refusal or a child asks', () => {
    const caught = run('caught', "test('x', async () => { await fetch('http://127.0.0.1:1234/').catch(() => {}); });");
    assert.equal(caught.status, 1, caught.stdout);
    assert.match(caught.stderr, /a socket was asked for/);
    const child = run('child', "import { spawnSync } from 'node:child_process';\n"
      + "test('x', () => { spawnSync(process.execPath, ['-e', \"require('net').connect(9, 'example.com')\"]); });");
    assert.equal(child.status, 1, child.stdout);
  });
});
