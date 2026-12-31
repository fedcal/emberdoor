// ROADMAP M89, REQ-MKT-010: the published inventory covers every script that writes, every script that
// starts a program and every record kept, and the offline run notices a socket.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { codeOf, loads, waysIn } from './connections.mjs';
import { startsIn } from './started.mjs';
import { FILL, rowsFor } from './inventory-rows.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8').replace(/\r\n/g, '\n');
const inventory = JSON.parse(read('plugins/emberdoor-core/data/records-inventory.json'));
const WRITES = /\b(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|copyFileSync|cpSync|renameSync|writeSync|safeWrite|safeAppend)\(/;

const sources = (dir) => fs.readdirSync(path.join(REPO, dir), { withFileTypes: true }).flatMap((e) => {
  const rel = `${dir}/${e.name}`;
  if (e.isDirectory()) return ['test', 'node_modules'].includes(e.name) ? [] : sources(rel);
  return /\.(mjs|cjs|js|jsx|html)$/.test(e.name) ? [rel] : [];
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
    const missing = files.filter(writes).filter((f) => !listed.includes(short(f)));
    assert.deepEqual(missing, [], rowsFor('writers', missing.map((rel) => ({ rel, name: short(rel), text: read(rel), re: WRITES }))));
    assert.deepEqual(listed.filter((f) => !fs.existsSync(path.join(REPO, `plugins/emberdoor-${f}`))), [], 'listed and gone');
  });

  test('every script that can start a program is listed', () => {
    const starting = files.filter((f) => loads(read(f), 'child_process'));
    const missing = starting.filter((f) => !Object.hasOwn(inventory.programs, short(f)));
    assert.deepEqual(missing, [], rowsFor('programs', missing.map((rel) => ({ rel, name: short(rel), text: read(rel) }))));
    assert.deepEqual(starting.map(short).sort(), Object.keys(inventory.programs).sort());
  });

  test('every script that opens a connection is listed with the ways it uses, and named on the pages', () => {
    const all = [...files, ...sources('desktop/src')];
    const found = Object.fromEntries(all.map((rel) => [rel, waysIn(read(rel), inventory.ways, { electron: rel.startsWith('desktop/') })]).filter(([, ways]) => ways.length));
    const listed = { ...inventory.network, ...Object.fromEntries(Object.entries(inventory.noConnection).map(([rel, { ways }]) => [rel, ways])) };
    const missing = Object.entries(found).filter(([rel, ways]) => JSON.stringify(ways) !== JSON.stringify(listed[rel]));
    assert.deepEqual(missing, [], rowsFor('network', missing.map(([rel, ways]) => ({ rel, name: rel, text: read(rel), ways }))));
    assert.deepEqual(found, listed);
    assert.deepEqual(Object.keys(inventory.network).filter((rel) => rel in inventory.noConnection), []);
    for (const { why } of Object.values(inventory.noConnection)) assert.ok(why.length > 20);
    for (const lang of ['en', 'it']) {
      const page = read(`site/src/content/docs/${lang}/start/records.md`);
      for (const rel of Object.keys(inventory.network)) assert.ok(page.includes(path.posix.basename(rel)), `${lang}: ${rel}`);
    }
  });

  test('what is missing is printed as rows to fill in, with the lines to read, and a row left unfilled is refused', () => {
    const text = "import { spawn } from 'node:child_process';\n// writeFileSync(\nfs.writeFileSync(out, text);\nspawn(tool, []);\nawait fetch(url);\n";
    const one = { rel: 'plugins/emberdoor-x/lib/a.mjs', name: 'x/lib/a.mjs', text };
    const written = rowsFor('writers', [{ ...one, re: WRITES }]);
    const row = JSON.parse(written.split('\n').find((l) => l.startsWith('{"path"')).replace(/,$/, ''));
    assert.deepEqual([Object.keys(row), row.writers], [['path', 'writers', 'en', 'it'], ['x/lib/a.mjs']]);
    assert.match(written, /plugins\/emberdoor-x\/lib\/a\.mjs:3 {2}fs\.writeFileSync\(out, text\);/);
    assert.doesNotMatch(written, /a\.mjs:2/);
    assert.match(rowsFor('programs', [one]), /"x\/lib\/a\.mjs": "FILL IN[^"]*",\n.*a\.mjs:4 {2}spawn/s);
    const network = rowsFor('network', [{ ...one, name: one.rel, ways: ['fetch'] }]);
    assert.match(network, /"plugins\/emberdoor-x\/lib\/a\.mjs": \["fetch"\],/);
    assert.match(network, /en\/start\/records\.md: \| `a\.mjs` \| FILL IN.*\n.*it\/start\/records\.md: \| `a\.mjs` \| FILL IN/);
    assert.ok(!JSON.stringify(inventory).includes(FILL));
    for (const lang of ['en', 'it']) assert.ok(!read(`site/src/content/docs/${lang}/start/records.md`).includes(FILL), lang);
  });

  test('a new connection is noticed in every spelling, in the plugins and in the application', () => {
    const plugin = {
      fetch: ["await fetch('https://x');", "await globalThis.fetch(u);", "globalThis['fetch'](u)", 'const { fetch: f } = globalThis;', 'const go = fetch;', 'run({ fetch })', 'const s = `${await fetch(u)}`;', 'global?.fetch(u)', "const r = /['\"]/; fetch(u)"],
      net: ["import net from 'node:net';", "import { connect } from 'net';", 'import * as n from "node:net";', "const { connect } = await import('node:net');", "require('net').connect(9)", "process.getBuiltinModule('net')", "createRequire(import.meta.url)('net')", "const req = createRequire(u); req('node:net')", "export * from 'node:net';", "import { isIP,\n  Socket } from 'node:net';"],
      http: ["import http from 'node:http';", "import { request } from 'http';", "import 'node:http'"],
      https: ["import { get } from 'https';", "require('node:https').get(u)"],
      tls: ["import tls from 'node:tls';", "await import(`node:tls`)"],
      http2: ["import http2 from 'node:http2';"], dgram: ["import dgram from 'dgram';"], 'dns/promises': ["import { resolve } from 'node:dns/promises';"],
      WebSocket: ['new WebSocket(u)', 'new globalThis.WebSocket(u)'], EventSource: ['new EventSource(u)'], sendBeacon: ['navigator.sendBeacon(u)'],
    };
    for (const [way, texts] of Object.entries(plugin)) for (const text of texts) assert.deepEqual(waysIn(text, inventory.ways), [way], text);
    const app = {
      'electron.net': ["import { net } from 'electron';", 'electron.net.request(u)', 'const { app, net } = electron;'],
      'electron.fetch': ['session.defaultSession.fetch(u)', 'own.fetch(u)'], 'electron.autoUpdater': ['autoUpdater.checkForUpdates()'],
      'electron.loadURL': ['window.loadURL(u)'], 'electron.openExternal': ['shell.openExternal(u)'], 'electron.downloadURL': ['contents.downloadURL(u)'],
    };
    for (const [way, texts] of Object.entries(app)) for (const text of texts) assert.ok(waysIn(text, inventory.ways, { electron: true }).includes(way), text);
  });

  test('a word that opens nothing is not taken for a connection', () => {
    for (const text of ["import { isIPv4, isIPv6 } from 'node:net';", '// fetch( the page', '/* new WebSocket(u) */', "const t = 'fetch(u)';", 'const re = /fetch\\(/;', 'downloads.fetch(v)', 'prefetch(u)', 'const t = `use fetch(u)`;', "has('http')"]) {
      assert.deepEqual(waysIn(text, inventory.ways), [], text);
    }
  });

  test('every script of another language that writes or connects is listed', () => {
    const scripts = (dir) => fs.readdirSync(path.join(REPO, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'test' ? [] : scripts(`${dir}/${e.name}`)) : /\.(sh|bash|py|ps1|rb|pl)$/.test(e.name) ? [`${dir}/${e.name}`] : []));
    assert.deepEqual(scripts('plugins').map(short), Object.keys(inventory.otherScripts));
  });

  for (const lang of ['en', 'it']) {
    test(`${lang}: the page names every record and the network clients`, () => {
      const page = read(`site/src/content/docs/${lang}/start/records.md`);
      for (const r of inventory.records) assert.ok(page.includes(`| \`${r.path}\` | ${r[lang]} |`), r.path);
      for (const client of ['perf-probe.mjs', 'lib/http.mjs', 'jira-read.mjs', 'edition-watch.mjs']) assert.ok(page.includes(client), client);
    });
  }
});

describe('what the desktop application keeps', () => {
  const app = JSON.parse(read('plugins/emberdoor-core/data/app-records.json'));
  const own = sources('desktop/src');
  const WRITES_DISK = /\b(?:writeFile|appendFile|createWriteStream|copyFile|cp|rename|mkdir|mkdtemp|symlink)(?:Sync)?\b|\bwriteJson\(|\bcreateRecords\(|\.setPath\(|\blocalStorage\b|\bindexedDB\b|\bsafeStorage\b/;

  test('every file of it that writes is in the inventory', () => {
    const found = own.filter((rel) => WRITES_DISK.test(codeOf(read(rel)))).sort();
    assert.deepEqual(found, [...new Set([...app.records.flatMap((r) => r.writers), ...app.writeHelpers])].sort());
  });

  test('every collection it saves is one of the listed files', () => {
    const names = own.flatMap((rel) => (/createRecords\(/.test(read(rel)) && !rel.endsWith('/records.mjs')
      ? [...read(rel).matchAll(/collection: '([\w-]+)'|\[((?:'[\w-]+'(?:, )?)+)\]\.map\(\(collection\)/g)].flatMap((m) => m[1] ?? [...m[2].matchAll(/'([\w-]+)'/g)].map((x) => x[1])) : []));
    assert.equal(names.length, 5);
    for (const name of names) assert.ok(app.records.some((r) => r.path.includes(`${name}.json`)), name);
  });

  /** What this text starts and the list does not have. */
  const unlisted = (rel, text) => {
    const { loads: own_, names, values, held } = startsIn(text);
    return [...(own_ && !app.starters.includes(rel) ? [`${rel} loads child_process`] : []),
      ...names.filter((n) => !app.programs.some((p) => p.name === n)), ...values.filter((v) => !Object.hasOwn(app.startValues, v)),
      ...held.filter((v) => app.handedOn[rel]?.name !== v)];
  };

  test('every program it starts is in the list, and the list is on both pages', () => {
    assert.deepEqual(own.flatMap((rel) => unlisted(rel, read(rel))), [], 'started and not on the page');
    const seen = new Set(own.flatMap((rel) => startsIn(read(rel)).names));
    for (const name of ['claude', 'gh', 'glab', 'node']) assert.ok(seen.has(name), `${name} is no longer seen: the reader or the app changed`);
    for (const lang of ['en', 'it']) {
      const page = read(`site/src/content/docs/${lang}/start/records.md`);
      for (const p of app.programs) {
        const { name, when, network } = p[lang];
        assert.ok(page.includes(`| ${name.includes(' ') ? name : `\`${name}\``} | ${when} | ${network} |`), `${lang}: ${name}`);
      }
    }
  });

  test('a program that nobody wrote down is noticed, however the app would start it', () => {
    const at = 'desktop/src/computer/run.mjs';
    for (const text of ["const start = await ownProgram('curl', given);", "ownWriter('svn', given)", "await findProgram(['python3'], machine)", "findProgram([machine.platform === 'win32' ? 'hg.exe' : 'hg'], machine)",
      "import { run } from './run.mjs';\nawait run('/usr/bin/curl', []);", "import { runProgram as run } from '../tasks/program.mjs';\nrun(tool.path, [])", "await machine.run(other, ['--version'])",
      "import { spawn } from 'node:child_process';\nspawn('open', [])", "export const CHECKS = { x: { program: 'bb', args: [] } };",
      // The name in a variable, and the starters imported as one object.
      "const tool = 'curl';\nconst start = await ownProgram(tool, given);", 'const name = pick();\nownWriter(name, given)', 'await findProgram(names, machine)', "findProgram([machine.platform === 'win32' ? `${tool}.exe` : tool], machine)",
      "import * as r from './run.mjs';\nawait r.run(tool.path, []);"]) assert.equal(unlisted(at, text).length, 1, text);
    assert.deepEqual(unlisted('desktop/src/web/new.mjs', "import { x } from 'node:child_process';"), ['desktop/src/web/new.mjs loads child_process']);
    for (const text of ["// ownProgram('curl')", "list.find((one) => one.id === 'x')", 'await run([...options], more)', 'export async function ownProgram(name, { env }) {', 'export async function findProgram(names, { files }) {']) assert.deepEqual(unlisted(at, text), [], text);
  });

  test('both pages say that tasks and Jira belong to the version of the application that has them', () => {
    for (const [lang, said] of [['en', /Tasks and Jira come with the version of the application that has them\./], ['it', /Le attività e Jira arrivano con la versione dell'applicazione che le ha\./]]) assert.match(read(`site/src/content/docs/${lang}/start/records.md`), said);
  });

  test('the pages say which files, in which folder, and how to delete them', async () => {
    const { dataDirectory } = await import('../../../desktop/src/computer/update/system.mjs');
    const id = path.basename(dataDirectory('x'));
    for (const lang of ['en', 'it']) {
      const page = read(`site/src/content/docs/${lang}/start/records.md`);
      for (const r of app.records) assert.ok(page.includes(`| \`${r.path}\` | ${r[lang]} |`), `${lang}: ${r.path}`);
      for (const folder of [`~/Library/Application Support/${id}`, `%APPDATA%\\${id}`, `~/.config/${id}`]) assert.ok(page.includes(`\`${folder}\``), `${lang}: ${folder}`);
      assert.match(page, lang === 'en' ? /### To delete them/ : /### Per cancellarli/);
    }
  });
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
