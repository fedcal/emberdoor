/** What the work on code leaves (F01 to F08), and the leavers of F21: the wrong record must not count, and an absent one must show. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { checkFlows, company, flow, flowRecords, pluginsWithout, pull, release, row, rows } from './flow-project.mjs';
import { register } from './ims-project.mjs';
import { PLUGIN, folder, read } from './search.mjs';

const RECORDS = flowRecords();
const CHECKS = ['unit-tests', 'codeql', 'dependency-audit', 'secret-scan'];
const at = (id) => `docs/checks/${id}.json`;
/** The build with one check under another name, or with other values. null takes it away. */
const build = (id, name, more = {}) => ({ [at(id)]: null, ...(name ? { [at(name)]: JSON.stringify({ ...JSON.parse(RECORDS[at(id)]), checkId: name, ...more }) } : {}) });
const settings = (buildChecks) => ({ '.emberdoor/config.json': JSON.stringify({ ...JSON.parse(RECORDS['.emberdoor/config.json']), standards: { buildChecks } }) });
const files = (re) => Object.fromEntries(Object.keys(RECORDS).filter((f) => re.test(f)).map((f) => [f, null]));
const old = (text) => text.replaceAll('2026-', '2024-');
const reviews = (...all) => ({ '.emberdoor/exports/pull-requests.json': JSON.stringify([pull(7, { reviews: all.map(([login, state, hour]) => ({ author: { login }, state, submittedAt: `2026-12-02T0${hour}:00:00Z` })) })]) });

/* ------------------------------------------------------------------ F04 */

test('F04: a check whose name only sounds like the missing one is a question, never the result', () => {
  for (const [real, other] of [['codeql', 'disaster-recovery'], ['dependency-audit', 'accessibility-audit'], ['unit-tests', 'contrast-tests'], ['secret-scan', 'secretary-rota']]) {
    const r = flow('F04', build(real, other));
    assert.deepEqual([r.state, r.exit], ['undetermined', 0], `${other}: ${r.text}`);
    assert.match(r.text, new RegExp(`${other}.*standards\\.buildChecks`), other);
  }
});

test('F04: only the exact name of a tool or of an action counts, and every other name is a question', () => {
  const cases = [
    ['unit-tests', ['vitest', 'pytest', 'test', 'e2e-tests'], ['functional-test-plan', 'web-e2e-tests', 'unit-test-policy']],
    ['codeql', ['bandit', 'semgrep', 'sast'], ['code-style-scan', 'qr-code-scan', 'codeql-config-lint']],
    ['dependency-audit', ['trivy', 'osv-scanner', 'npm-audit'], ['dependency-licence-audit', 'osv-schema-lint', 'vulnerable-dependencies']],
    ['secret-scan', ['trufflehog', 'gitleaks'], ['secret-rotation-check', 'secrets', 'gitleaks-version']],
  ];
  for (const [real, known, others] of cases) {
    for (const name of known) assert.equal(flow('F04', build(real, name)).state, 'evidence-complete', name);
    for (const name of others) {
      const r = flow('F04', build(real, name));
      assert.equal(r.state, 'undetermined', name);
      assert.ok(r.text.includes(name), r.text);
    }
  }
});

test('F04: the project names its own checks, and an empty list says that there is none', () => {
  assert.equal(flow('F04', { ...build('codeql', 'house-rules'), ...settings({ weakCode: ['house-rules'] }) }).state, 'evidence-complete');
  const none = flow('F04', { ...build('codeql', 'house-rules'), ...settings({ weakCode: [] }) });
  assert.deepEqual([none.exit, none.state], [1, 'gap']);
  for (const wrong of [{ weakCode: 'house-rules' }, { weakcode: ['house-rules'] }, []]) assert.equal(flow('F04', settings(wrong)).exit, 2, JSON.stringify(wrong));
});

test('F04: one missing check, an old one and an invalid one are gaps; a failed one is a question', () => {
  for (const id of CHECKS) assert.deepEqual([flow('F04', build(id)).state, flow('F04', build(id)).exit], ['gap', 1], id);
  assert.equal(flow('F04', { [at('codeql')]: old(RECORDS[at('codeql')]) }).state, 'gap', 'two years ago');
  assert.match(flow('F04', { [at('codeql')]: RECORDS[at('codeql')].replace('"exitCode":0,', '') }).text, /not a valid check-result\.v1/);
  const failed = flow('F04', build('codeql', 'codeql', { status: 'fail', exitCode: 1 }));
  assert.equal(failed.state, 'undetermined', failed.text);
  assert.match(failed.text, /The last result of a search for weak code, of 2026-12-01, is a failure/);
});

/* ------------------------------------------------------------------ the others */

test('the table: a trace that nobody wrote a function for is found', () => {
  const rowsOf = read(path.join(PLUGIN, 'data', 'flows.json')).rows;
  const table = path.join(folder({ 'f.json': JSON.stringify({ rows: [{ ...rowsOf.find((r) => r.id === 'F04'), records: [{ trace: 'gone' }] }] }) }, { git: false }), 'f.json');
  const r = checkFlows(company(), '--flows', table, '--flow', 'F04');
  assert.notEqual(r.status, 0, r.stdout);
  assert.match(r.stdout, /^table The table of flows: gap\n\s+F04: the trace gone does not exist/m);
});

test('F01: with no requirement of quality at all, which one matters is a question', () => {
  const file = 'docs/quality/fast.json';
  const r = flow('F01', { [file]: RECORDS[file].replace('non-functional', 'functional') });
  assert.equal(r.state, 'undetermined', r.text);
  assert.match(r.text, /how well the system must work/);
});

test('F01: requirements written in another form are a question, and none at all is a gap', () => {
  const file = 'docs/quality/fast.json';
  for (const other of ['docs/requirements/shop.md', 'REQUIREMENTS.md', 'features/pay.feature']) {
    const r = flow('F01', { [file]: null, [other]: 'The shop answers in 300 ms.\n' });
    assert.equal(r.state, 'undetermined', `${other}: ${r.text}`);
    assert.ok(r.text.includes(other), r.text);
  }
  assert.equal(flow('F01', { [file]: null }).state, 'gap');
});

test('F33: a statement holds for a year at most, whatever it says about itself', () => {
  const [now] = JSON.parse(RECORDS['.emberdoor/ims/attestations.json']).rows;
  const said = (on, validUntil) => flow('F33', { '.emberdoor/ims/attestations.json': register('attestations', [{ ...now, about: 'F33', on, validUntil }]) });
  const old = said('2023-01-10', '2040-01-10');
  assert.deepEqual([old.exit, old.state], [1, 'gap'], old.text);
  assert.match(old.text, /said on 2023-01-10, more than a year ago/);
  assert.equal(said('2026-01-02', '2040-01-10').state, 'attested');
  assert.equal(said('2025-12-31', '2027-01-10').state, 'attested', 'the last day');
  assert.equal(said('2025-12-30', '2027-01-10').state, 'gap');
});

test('F02: a decision with no date is a gap, only old ones are "nothing happened", and docs/decisions counts', () => {
  const file = 'docs/adr/0001-one-database.md';
  const undated = flow('F02', { [file]: RECORDS[file].replace(/- \*\*Date.*\n/, '') });
  assert.deepEqual([undated.exit, undated.state], [1, 'gap']);
  assert.match(undated.text, /0001-one-database\.md has no date/);
  const all = Object.keys(RECORDS).filter((f) => f.startsWith('docs/adr/'));
  assert.equal(flow('F02', Object.fromEntries(all.map((f) => [f, old(RECORDS[f])]))).state, 'no-occurrence');
  assert.equal(flow('F02', Object.fromEntries(all.flatMap((f) => [[f, null], [f.replace('docs/adr', 'docs/decisions'), RECORDS[f]]]))).state, 'evidence-complete');
  assert.equal(flow('F02', files(/^docs\/adr\//)).state, 'gap');
});

test('F03: no rule on the forge is a gap, and so is an approval that was taken back or came from a program', () => {
  for (const f of ['.github/CODEOWNERS', '.github/rulesets/ruleset-main.json']) assert.deepEqual([flow('F03', { [f]: null }).exit, flow('F03', { [f]: null }).state], [1, 'gap'], f);
  assert.equal(flow('F03', reviews(['bruno', 'APPROVED', 7], ['bruno', 'CHANGES_REQUESTED', 8])).state, 'gap');
  assert.equal(flow('F03', reviews(['bruno', 'CHANGES_REQUESTED', 7], ['bruno', 'APPROVED', 8])).state, 'evidence-complete');
  assert.equal(flow('F03', reviews(['bruno', 'APPROVED', 7], ['bruno', 'COMMENTED', 8])).state, 'evidence-complete');
  for (const bot of ['helper[bot]', 'app/renovate', 'dependabot', 'github-actions']) assert.equal(flow('F03', reviews([bot, 'APPROVED', 7])).state, 'gap', bot);
  assert.equal(flow('F03', reviews(['talbot', 'APPROVED', 7])).state, 'evidence-complete', 'a person');
});

test('F05: a file that only sounds like a list of parts or a proof of origin is neither', () => {
  const of = (...names) => flow('F05', { '.emberdoor/exports/releases.json': JSON.stringify([release({ assets: names.map((name) => ({ name })) })]) }).text;
  for (const name of ['spdx-licences.txt', 'no-sbom.json', 'sbom-missing.json']) assert.match(of(name, 'app.intoto.jsonl'), /without a software bill of materials/, name);
  for (const name of ['no-provenance.txt', 'no-provenance.json']) assert.match(of('app.cdx.json', name), /where it was built/, name);
  for (const name of ['bill-of-materials.json', 'app-sbom-linux.json', 'app.spdx', 'bom.xml', 'app.spdx.json']) assert.doesNotMatch(of(name, 'app.intoto.jsonl'), /bill of materials/, name);
  for (const name of ['app.sigstore.json', 'provenance.json', 'multiple.intoto.jsonl']) assert.doesNotMatch(of('app.cdx.json', name), /where it was built/, name);
});

test('F06: a plan with no way back is a gap', () => {
  const file = 'docs/plans/site.json';
  const r = flow('F06', { [file]: JSON.stringify({ ...JSON.parse(RECORDS[file]), rollback: undefined }) });
  assert.deepEqual([r.exit, r.state], [1, 'gap']);
  assert.match(r.text, /no plan says how to go back/);
});

test('F07: no notice and no corrective action are gaps, an open incident is a question, an old one did not happen now', () => {
  const none = flow('F07', { '.emberdoor/registers/incident-notices.json': JSON.stringify({ ...JSON.parse(RECORDS['.emberdoor/registers/incident-notices.json']), rows: [row('incident-notices', { incident: 'another' })] }) });
  assert.match(none.text, /nobody wrote whether a law asks to report it/);
  const running = flow('F07', rows('incidents', row('incidents', { state: 'open', closedAt: undefined, closedBy: undefined, review: undefined })));
  assert.match(running.text, /is still open\. When it is closed, what was learnt/);
  const [now] = JSON.parse(RECORDS['.emberdoor/registers/incidents.json']).rows;
  const before = { ...now, id: 'inc-0', ...Object.fromEntries(Object.entries(now).filter(([, v]) => /^2026-/.test(v)).map(([k, v]) => [k, old(v)])) };
  const both = flow('F07', rows('incidents', now, before));
  assert.equal(both.state, 'evidence-complete', `the incident of two years ago asks for nothing now: ${both.text}`);
  const without = flow('F07', { '.emberdoor/ims/nonconformities.json': null });
  assert.notEqual(without.state, 'evidence-complete', 'no register of corrective actions');
});

test('F07: when no plugin describes the notices, the clock is a question', () => {
  const r = flow('F07', {}, '--plugins-dir', pluginsWithout('incident-notices'));
  assert.equal(r.state, 'undetermined', r.text);
  assert.match(r.text, /When did the clock of each law start/);
});

test('F08: the look at the licences must be there, be valid, be later than the change, and not end with "block"', () => {
  const file = 'docs/reviews/licences.json';
  const review = (more) => flow('F08', { [file]: JSON.stringify({ ...JSON.parse(RECORDS[file]), ...more }) });
  assert.match(flow('F08', { [file]: null }).text, /nobody looked at the licences/);
  assert.match(review({ summary: undefined }).text, /not a valid review\.v1/);
  const blocked = review({ verdict: 'block' });
  assert.deepEqual([blocked.exit, blocked.state], [1, 'gap']);
  assert.match(blocked.text, /ended with "block"/);
  assert.equal(review({ verdict: 'pass-with-comments' }).state, 'evidence-complete');
});

/* ------------------------------------------------------------------ F21 */

test('F21: a line with the initials of a leaver is asked about even when a login was written', () => {
  const left = rows('joiners-leavers', row('joiners-leavers', { who: 'M.R.' }));
  const account = (more) => rows('leaver-accounts', row('leaver-accounts', { login: 'mrossi', ...more }));
  const exported = (...lines) => ({ 'exports/repo-accounts.csv': ['login,owner,last_used', ...lines.map((l) => `${l},2026-12-10`), ''].join('\n') });
  for (const [login, line] of [['mrosi', 'mrossi,Mario Rossi'], ['mrossi', 'mrossi-admin,Mario Rossi'], ['none', 'mrossi,Mario Rossi']]) {
    const r = flow('F21', { ...left, ...account({ login }), ...exported(line) });
    assert.equal(r.state, 'undetermined', `${login}: ${r.text}`);
    assert.match(r.text, /line 2 of exports\/repo-accounts\.csv.*"notTheirs"/);
    assert.doesNotMatch(r.text, /Rossi|mrossi/i);
  }
  for (const line of ['mrossi2,Mario Luca Rossi', 'mrossi2,']) assert.equal(flow('F21', { ...left, ...account({}), ...exported(line) }).state, 'undetermined', line);
  assert.match(flow('F21', { ...left, ...account({}), ...exported('x9,') }).text, /line 2 .*names no owner/);
  assert.equal(flow('F21', { ...left, ...account({ notTheirs: ['x9'] }), ...exported('x9,') }).state, 'evidence-complete', 'a person looked at it');
  assert.equal(flow('F21', { ...left, ...account({}), ...exported('bb,Bruno Builder') }).state, 'evidence-complete');
  const role = rows('joiners-leavers', row('joiners-leavers', { who: 'the accountant' }));
  const byRole = flow('F21', { ...role, ...account({ login: 'mrosi' }), ...exported('mrossi,Mario Rossi') });
  assert.equal(byRole.state, 'undetermined', byRole.text);
  assert.match(byRole.text, /Write the initials or the name/);
  const namesake = account({ notTheirs: ['mrusso'] });
  assert.equal(flow('F21', { ...left, ...namesake, ...exported('mrusso,Maria Russo') }).state, 'evidence-complete');
  assert.equal(flow('F21', { ...left, ...namesake, ...exported('mrusso,Maria Russo', 'mr2,Mario Rossi') }).state, 'undetermined');
  assert.equal(flow('F21', { ...left, ...namesake, ...exported('mrossi,Mario Rossi') }).state, 'gap');
});
