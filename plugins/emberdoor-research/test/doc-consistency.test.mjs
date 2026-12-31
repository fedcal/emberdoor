/**
 * Contract tests for the docs-site skill's doc-consistency script.
 *
 * Run as a real subprocess against trees written to a temporary directory. Exit 2 (could not
 * measure) is asserted separately from exit 1 (findings): a check that goes green because its
 * input moved is worse than no check.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, '..', 'skills', 'docs-site', 'scripts', 'doc-consistency.mjs');
const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });

/** Writes `files` below <project>/docs and, when given, the project configuration. */
function project(files, config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-doc-consistency-'));
  tmp.push(dir);
  const all = { ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`docs/${k}`, v])) };
  if (config !== undefined) {
    all['.emberdoor/doc-consistency.json'] = typeof config === 'string' ? config : JSON.stringify(config);
  }
  for (const [name, content] of Object.entries(all)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return dir;
}

function run(cwd, ...args) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.error, undefined);
  return { code: r.status, out: r.stdout, err: r.stderr };
}
function runJson(cwd, ...args) {
  const r = run(cwd, 'docs', '--json', ...args);
  return { ...r, json: JSON.parse(r.out) };
}
const of = (json, check) => json.findings.filter((f) => f.check === check);

describe('exit codes', () => {
  test('0: a clean tree, and checks without configuration are reported as skipped', () => {
    const { code, json } = runJson(project({ 'README.md': '# Docs\n\n[a](a.md)\n', 'a.md': '# A\n' }));
    assert.equal(code, 0);
    assert.equal(json.exit, 0);
    assert.equal(json.files, 2);
    assert.equal(json.checks['duplicate-id'].status, 'skipped');
    assert.equal(json.checks['retired-term'].status, 'skipped');
    assert.equal(json.checks['broken-link'].status, 'measured');
  });

  test('1: a finding names the file and the line in the readable output', () => {
    const r = run(project({ 'README.md': '# Docs\n\n[a](gone.md)\n' }), 'docs');
    assert.equal(r.code, 1);
    assert.match(r.out, /README\.md:3\s+\[broken-link\].*gone\.md/);
  });

  test('2: missing directory', () => {
    const r = run(project({ 'README.md': '# D\n' }), 'nope');
    assert.equal(r.code, 2);
    assert.match(r.err, /nope/);
  });

  test('2: a directory with no Markdown', () => {
    assert.equal(run(project({ 'a.txt': 'x' }), 'docs').code, 2);
  });

  test('2: no entry index', () => {
    const r = run(project({ 'a.md': '# A\n' }), 'docs');
    assert.equal(r.code, 2);
    assert.match(r.err + r.out, /index/);
  });

  test('2: the configuration is not JSON, has an unknown key, or a pattern that does not compile', () => {
    const files = { 'README.md': '# D\n' };
    for (const config of ['{', { retiredTerm: [] }, { retiredTerms: [{ pattern: '(', reason: 'x' }] }]) {
      const r = run(project(files, config), 'docs');
      assert.equal(r.code, 2, JSON.stringify(config));
      assert.notEqual(r.err, '');
    }
  });

  test('2: a retired term or an exception without a reason', () => {
    const files = { 'README.md': '# D\n' };
    assert.equal(run(project(files, { retiredTerms: [{ term: 'Foo' }] }), 'docs').code, 2);
    const allow = [{ path: 'old/**' }];
    assert.equal(run(project(files, { retiredTerms: [{ term: 'Foo', reason: 'r', allow }] }), 'docs').code, 2);
  });

  test('2: a configured ID family with no definition wins over findings', () => {
    const idFamilies = [{ prefix: 'R-', files: ['risks.md'], definedBy: 'table-row' }];
    const { code, json } = runJson(project({ 'README.md': '[x](gone.md)\n' }, { idFamilies }));
    assert.equal(code, 2);
    assert.equal(json.unmeasured.length, 1);
    assert.equal(of(json, 'broken-link').length, 1);
  });

  test('2: an unknown flag, and --config naming a missing file', () => {
    const dir = project({ 'README.md': '# D\n' });
    assert.equal(run(dir, 'docs', '--nope').code, 2);
    assert.equal(run(dir, 'docs', '--config', 'gone.json').code, 2);
  });
});

describe('broken-link and broken-anchor', () => {
  const heads = [
    '# Title', '## 3. Funzionalità di prodotto', "## 10. Altre decisioni dell'owner", '## Nomi (glossario ↔ codice)',
    '## Same', '## Same', '## `code` and [link](a.md)', '## ⚠️ Warn', 'Setext', '------', '<a id="custom"></a>',
  ].join('\n');

  test('GitHub-style anchors resolve: accents, apostrophes, symbols, duplicates, code, explicit ids', () => {
    const anchors = ['3-funzionalità-di-prodotto', '3-funzionalit%C3%A0-di-prodotto', '10-altre-decisioni-dellowner',
      'nomi-glossario--codice', 'same', 'same-1', 'code-and-link', '-warn', 'setext', 'custom'];
    const readme = anchors.map((a) => `[x](a.md#${a})`).join('\n');
    const { json } = runJson(project({ 'README.md': readme, 'a.md': heads }));
    assert.deepEqual(json.findings, []);
  });

  test('a missing anchor is reported, in another file and in the same file', () => {
    const { json, code } = runJson(project({ 'README.md': '# D\n[x](a.md#nope)\n[y](#gone)\n', 'a.md': '# A\n' }));
    assert.equal(code, 1);
    assert.deepEqual(of(json, 'broken-anchor').map((f) => f.line), [2, 3]);
  });

  test('links in code, external links and links outside the tree that exist are not findings', () => {
    const readme = '```md\n[x](gone.md)\n```\n`[x](gone.md)`\n[e](https://example.org/x.md) [m](mailto:a@example.org)\n[c](../.emberdoor/doc-consistency.json)\n<!-- [x](gone.md) -->\n';
    const { json } = runJson(project({ 'README.md': readme }, {}));
    assert.deepEqual(json.findings, []);
  });

  test('titles, angle brackets, parentheses, images, encoded names and reference links are read', () => {
    const readme = '[a](a.md "T") [b](<b c.md>) [p](p_(1).md) [e](b%20c.md)\n![i](gone.png)\n[r][ref]\n\n[ref]: gone.md\n';
    const { json } = runJson(project({ 'README.md': readme, 'a.md': '', 'b c.md': '', 'p_(1).md': '' }));
    assert.deepEqual(of(json, 'broken-link').map((f) => f.line), [2, 5]);
  });

  test('a path that differs only in case is broken on every platform', () => {
    const { json } = runJson(project({ 'README.md': '[a](A.md)\n', 'a.md': '# A\n' }));
    assert.equal(of(json, 'broken-link').length, 1);
  });

  test('site-absolute links are counted as not checked, not passed silently', () => {
    const { json } = runJson(project({ 'README.md': '[a](/guide/)\n' }));
    assert.equal(json.notChecked.absoluteLinks, 1);
  });
});

describe('orphan', () => {
  test('reachability is transitive, and a directory link reaches its README', () => {
    const { json } = runJson(project({
      'README.md': '[sub](sub/)\n', 'sub/README.md': '[b](b.md)\n', 'sub/b.md': '# B\n', 'lost.md': '# L\n',
    }));
    assert.deepEqual(of(json, 'orphan').map((f) => f.file), ['lost.md']);
  });

  test('indexes is configurable, exclude drops a path from every check', () => {
    const { json } = runJson(project(
      { 'START.md': '[a](a.md)\n', 'a.md': '', 'notes/x.md': '[x](gone.md)' },
      { indexes: ['START.md'], exclude: ['notes/**'] },
    ));
    assert.deepEqual(json.findings, []);
    assert.equal(json.files, 2);
  });
});

describe('duplicate-id', () => {
  test('the same id in two file names; the heading of the same file is not a second definition', () => {
    const { json } = runJson(project({
      'README.md': '[a](adr/0001-a.md) [b](adr/0001-b.md) [c](adr/0002-c.md)',
      'adr/0001-a.md': '# 0001. A\n', 'adr/0001-b.md': '# 0001. B\n', 'adr/0002-c.md': '',
    }, { idFamilies: [{ name: 'ADR', prefix: 'ADR-', files: ['adr/*.md'], definedBy: 'file-name' }] }));
    const [f, ...rest] = of(json, 'duplicate-id');
    assert.equal(rest.length, 0);
    assert.match(f.message, /ADR-0001/);
    assert.match(f.message, /0001-a\.md/);
  });

  test('table rows and headings define; mentions, code and files outside the family do not', () => {
    const { json } = runJson(project({
      'README.md': '[r](risks.md) [o](old.md) see R-01\n| x | R-01 |\n',
      'risks.md': '| ID | Risk |\n|---|---|\n| R-01 | a |\n| **R-02** | b |\n| [R-02](#x) | c |\n\n<a id="x"></a>\n```\n| R-01 | z |\n```\n',
      'old.md': '| R-01 | old |\n',
    }, { idFamilies: [{ prefix: 'R-', files: ['risks.md'], definedBy: 'table-row' }] }));
    assert.deepEqual(of(json, 'duplicate-id').map((f) => [f.file, f.line]), [['risks.md', 5]]);
  });
});

describe('stale-range', () => {
  const idFamilies = [{ prefix: 'R-', files: ['risks.md'], definedBy: 'heading' }];
  const risks = '## R-01 a\n## R-02 b\n## R-03 c\n';

  test('every written form of a whole-family range that ends early is reported', () => {
    const forms = ['R-01…R-02', 'R-01...02', 'R-01–R-02', '`R-01`…`R-02`', 'R-01 - R-02'];
    const { json } = runJson(project({ 'README.md': `[r](risks.md)\n${forms.join('\n')}\n`, 'risks.md': risks }, { idFamilies }));
    assert.deepEqual(of(json, 'stale-range').map((f) => f.line), [2, 3, 4, 5, 6]);
    assert.match(of(json, 'stale-range')[0].message, /R-03/);
  });

  test('current ranges, sub-ranges and ranges outside an index are not reported', () => {
    const { json } = runJson(project({
      'README.md': '[r](risks.md) [a](a.md)\nR-01…R-03 and R-02…R-03\n', 'a.md': 'R-01…R-02\n', 'risks.md': risks,
    }, { idFamilies }));
    assert.deepEqual(json.findings, []);
  });
});

describe('retired-term', () => {
  const retiredTerms = [{
    term: 'OldDB', reason: 'replaced on 2026-01-01', replacement: 'NewDB',
    allow: [{ path: 'adr/**', reason: 'decision history' }],
  }];

  test('whole words, any case, code included; link targets and allowed paths excluded', () => {
    const { json } = runJson(project({
      'README.md': '[x](adr/olddb.md)\nuse olddb here\nOldDBs are fine\n```sh\nOldDB start\n```\n', 'adr/olddb.md': 'OldDB\n',
    }, { retiredTerms }));
    const found = of(json, 'retired-term');
    assert.deepEqual(found.map((f) => f.line), [2, 5]);
    assert.match(found[0].message, /replaced on 2026-01-01.*NewDB/);
  });

  test('a pattern is a regular expression', () => {
    const { json } = runJson(project({ 'README.md': 'sev:1\nsev:high\n' }, { retiredTerms: [{ pattern: 'sev:[1-4]', reason: 'r' }] }));
    assert.deepEqual(of(json, 'retired-term').map((f) => f.line), [1]);
  });
});

describe('severity', () => {
  test('warning is printed but exits 0; off is not run', () => {
    const files = { 'README.md': '[x](gone.md)\n', 'lost.md': '' };
    const { code, json } = runJson(project(files, { severity: { orphan: 'warning', 'broken-link': 'off' } }));
    assert.equal(code, 0);
    assert.deepEqual(json.findings.map((f) => f.severity), ['warning']);
    assert.equal(json.checks['broken-link'].status, 'off');
  });
});
