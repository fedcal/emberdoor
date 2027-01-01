/**
 * The Go pack (ROADMAP M47, checks C8 and C9), run through the command a person types and, for single
 * cases, through its script. The govulncheck reports are written here in the shape of its JSON messages:
 * no test needs Go, govulncheck or a network.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { cleanUp, cli, project } from '../../emberdoor-core/test/stack-pack-helpers.mjs';

// The dated tables expire: the pack is judged on a day they are known to hold, not on the day the test runs.
const ON_THE_DAY = { EMBERDOOR_TODAY: '2026-12-31' };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const SCRIPT = path.join(HERE, '..', 'scripts', 'go', 'check.mjs');
const TABLE = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'references', 'go-toolchains.json'), 'utf8'));
const [LINE, LATEST] = Object.entries(TABLE.latest)[0];
after(cleanUp);

const gomod = (...lines) => ({ 'go.mod': `module example.test/a\n\n${lines.join('\n')}\n` });

function pack(files, id) {
  const r = cli(project(files), ['stacks', 'check', 'go', '--json', '--plugins-dir', PLUGINS], ON_THE_DAY);
  const report = JSON.parse(r.out).packs[0];
  return { code: r.code, item: report.items.find((i) => i.id === id), findings: report.findings.filter((f) => f.id.startsWith(`go-${id}-`)) };
}

function script(name, files, today = TABLE.checkedOn) {
  const r = spawnSync(process.execPath, [SCRIPT, name], { cwd: project(files), encoding: 'utf8', env: { ...process.env, EMBERDOOR_TODAY: today } });
  return { code: r.status, ...JSON.parse(r.stdout) };
}

const CONFIG = { config: { protocol_version: 'v1.0.0', scanner_name: 'govulncheck', db_last_modified: '2026-12-20T00:00:00Z', scan_level: 'symbol', scan_mode: 'source' } };
const SBOM = { SBOM: { modules: [{ path: 'example.test/a' }, { path: 'golang.org/x/text', version: 'v0.3.0' }] } };
const finding = (id, fn) => ({ finding: { osv: id, fixed_version: 'v0.3.8', trace: [{ module: 'golang.org/x/text', version: 'v0.3.0', ...(fn ? { function: fn, package: 'golang.org/x/text/language' } : {}) }, ...(fn ? [{ module: 'example.test/a', function: 'main', position: { filename: 'main.go', line: 9 } }] : [])] } });
const report = (...messages) => messages.map((m) => JSON.stringify(m, null, 2)).join('\n');
/** What a run leaves: the report, and the exit code of govulncheck in govulncheck.exit. */
const scanned = (text, exit = '0\n') => ({ ...gomod(`go ${LINE}`), 'govulncheck.json': text, ...(exit === null ? {} : { 'govulncheck.exit': exit }) });

describe('C8: the go line against the dated support table', () => {
  test('a line whose support ended is 1', () => {
    const r = pack(gomod('go 1.22'), 'support');
    assert.deepEqual([r.code === 0, r.item.status, r.findings[0].location.file], [false, 'findings', 'go.mod']);
    assert.match(r.findings[0].title, /support ended/);
  });
  test('a supported line has no finding', () => {
    const r = pack(gomod(`go ${LINE}`), 'support');
    assert.deepEqual([r.item.status, r.findings.length], ['clean', 0]);
  });
  test('a line the table cannot judge is 2', () => {
    const r = pack(gomod('go 9.99'), 'support');
    assert.deepEqual([r.code, r.item.status], [2, 'could-not-measure']);
  });
});

describe('C9: the toolchain line against the newest patch', () => {
  test('behind is 1, with its line', () => {
    const r = script('toolchain', gomod(`go ${LINE}`, `toolchain go${LINE}.0`));
    assert.deepEqual([r.code, r.findings[0].line], [1, 4]);
    assert.match(r.findings[0].text, new RegExp(`behind go${LATEST.replaceAll('.', '\\.')}`));
  });
  test('the newest patch is 0', () => assert.equal(script('toolchain', gomod(`go ${LINE}`, `toolchain go${LATEST}`)).code, 0));
  test('no toolchain line is nothing seen, not a pass', () => {
    const r = script('toolchain', gomod(`go ${LINE}`));
    assert.deepEqual([r.code, r.heuristic], [0, true]);
    assert.equal(pack(gomod(`go ${LINE}`), 'toolchain').item.status, 'review');
  });
  test('an expired table cannot call a toolchain current, and still sees one that is behind', () => {
    assert.equal(script('toolchain', gomod(`toolchain go${LATEST}`), '2099-01-01').code, 2);
    assert.equal(script('toolchain', gomod(`toolchain go${LINE}.0`), '2099-01-01').code, 1);
  });
  test('a line the table does not hold, a development build and a missing go.mod are 2', () => {
    for (const name of ['go1.99.1', 'go1.22.1', 'gotip']) assert.equal(script('toolchain', gomod(`toolchain ${name}`)).code, 2, name);
    assert.equal(script('toolchain', {}).code, 2);
  });
});

describe('govulncheck output', () => {
  const noData = {
    'no report': gomod(`go ${LINE}`),
    'an empty report': scanned(''),
    'a config message alone': scanned(report(CONFIG)),
    'no database date': scanned(report({ config: { protocol_version: 'v1.0.0', scan_level: 'symbol' } }, SBOM)),
    'a module-level scan': scanned(report({ config: { ...CONFIG.config, scan_level: 'module' } }, SBOM)),
    'a report cut short': scanned(report(CONFIG, SBOM).slice(0, -3)),
    'text that is not JSON': scanned('No vulnerabilities found.\n'),
    // govulncheck writes config, SBOM and progress before it fetches the entries: a failure there leaves
    // whole messages and no finding.
    'a run that failed after its first messages': scanned(report(CONFIG, SBOM, { progress: { message: 'Fetching vulnerabilities from the database...' } }), '1\n'),
    'a report with no exit code beside it': scanned(report(CONFIG, SBOM), null),
    'an exit code that is not a number': scanned(report(CONFIG, SBOM), '\n'),
  };
  for (const [name, files] of Object.entries(noData)) {
    test(`${name} exits 2`, () => {
      const r = script('vuln', files);
      assert.equal(r.code, 2, JSON.stringify(r));
      assert.equal(pack(files, 'vuln').item.status, 'could-not-measure');
    });
  }
  test('a reached vulnerability is 1, once, at the line of the project', () => {
    const r = script('vuln', scanned(report(CONFIG, SBOM, finding('GO-1', 'Parse'), finding('GO-1', 'Parse'))));
    assert.deepEqual([r.code, r.findings.length, r.findings[0].file, r.findings[0].line], [1, 1, 'main.go', 9]);
    assert.match(r.findings[0].text, /GO-1.*fixed in v0\.3\.8/);
  });
  test('a failed run still shows what it had reached: 1, and the failed run is named', () => {
    const r = script('vuln', scanned(report(CONFIG, SBOM, finding('GO-1', 'Parse')), '1\n'));
    assert.deepEqual([r.code, r.findings.length, r.unknown.length], [1, 1, 1]);
  });
  test('a module that is required and not reached is review, never clean', () => {
    const files = scanned(report(CONFIG, SBOM, finding('GO-2')));
    assert.equal(script('vuln', files).code, 0);
    assert.equal(pack(files, 'vuln').item.status, 'review');
  });
});

// The JSON form of govulncheck exits 0 whatever it finds: as an audit command it could never fail.
test('the audit command of the pack is one that fails on a reached vulnerability', () => {
  const pack = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'packs', 'go.json'), 'utf8'));
  assert.equal(pack.stack.verify.find((v) => v.kind === 'audit').command, 'govulncheck ./...');
});
