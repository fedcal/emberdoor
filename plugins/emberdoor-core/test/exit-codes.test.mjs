/**
 * One rule for the exit code of a check: 1 when something was found, also if something else was not measured, and both
 * are said; 2 only when nothing was found and something was not measured. Each check of the firm layer is given one of each.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { STATEMENT } from '../lib/evidence-index.mjs';
import { coverage } from '../lib/pack-coverage.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codes-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const example = (plugin, id) => JSON.parse(fs.readFileSync(path.join(PLUGINS, `emberdoor-${plugin}/registers/${id}.json`), 'utf8')).example[0];
const register = (name, rows) => ({ [`.emberdoor/registers/${name}.json`]: { register: name, rows } });
const review = (by, target) => ({ schema: 'review.v1', producedBy: by, target, dimension: 'audit', verdict: 'pass', findings: [], summary: 's' });
const paper = {
  schema: 'workpaper.v1', producedBy: 'books-preparer', id: 'one', engagement: 'eng-0001', department: 'emberdoor-accounting', title: 'one', period: '2026-11', preparedOn: '2026-12-02', intendedUsers: ['self'],
  inputs: [{ path: 'a.csv', sha256: sha('before') }], sources: [], body: 'one.md', computed: [], limitations: [], reservedAct: null, reliance: 'internal-use-only',
  professionalReview: { required: false, reviewerRole: null, status: 'not-requested', reviewer: null, date: null, reviewerStatement: null },
};
const row = (record, text) => ({ record, state: 'present', path: record, sha256: text === null ? null : sha(text), ask: null, ownerRole: 'emberdoor-tax', owner: null, attestedBy: null, attestedOn: null, references: ['one'] });
const index = (rows) => ({ schema: 'evidence-index.v1', producedBy: 'evidence-pack', pack: null, packVersion: null, facts: [], openDecisions: [], rows, rollup: 'evidence-complete', hidden: [], statement: STATEMENT, generatedOn: '2026-12-31' });
const loaded = (product, more) => ({ product, endedAt: '2026-12-31T06:00:00Z', ok: true, sourceRows: 10, loadedRows: 10, rejectedRows: 0, ...more });
const product = (id) => ({ ...example('data', 'data-products'), id });
const answers = { cases: 'cases', old: 'was', new: 'now', oldCommand: null, newCommand: null };
const step = (id, kind) => ({ id, kind });
const customisation = { ...example('platforms', 'customisations'), id: 'cust-1' };
const study = example('research', 'studies');
const question = { ...example('research', 'study-questions'), study: study.id };
const engagement = { schema: 'engagement.v1', producedBy: 'emberdoor', id: 'eng-0001', title: 'Return', status: 'accepted', opened: '2026-12-01', request: { text: 'File it.', decisionOwner: 'Ada Neri' }, departments: ['emberdoor-tax'], history: [{ at: '2026-12-01T10:00:00.000Z', from: 'proposed', to: 'accepted', by: 'Ada Neri' }] };
const handoff = { schema: 'handoff.v2', producedBy: 'x', to: ['nobody-here'], wave: 'eng-0001.w', status: 'complete', artifacts: [], summary: 's' };

/** name: [plugin, script, files, arguments, what was found, what was not measured] */
const CASES = {
  'claims-lint': ['core', 'claims-lint', { 'a.md': 'We have audited the accounts of the company.\n' }, ['a.md', 'gone.md'], /audit-opinion/, /gone\.md/],
  'claims-bind': ['core', 'claims-bind', { 'c/deliverables/a.md': 'Growth is 12% in the year.\n', 'c/deliverables/deck.pdf': 'x', 'c/claims.json': { claims: [] } }, ['c'], /UNBOUND_NUMBER/, /deck\.pdf/],
  'separation-check': ['core', 'separation-check', { 'w/wp.json': { schema: 'workpaper.v1', producedBy: 'a' }, 'w/r1.json': review('a', 'wp.json'), 'w/r2.json': review('b', 'gone.json') }, ['w', '--escalate-at', 'high'], /reviewed its own work/, /r2\.json/],
  'workpaper-verify': ['core', 'workpaper-verify', { 'wp.json': paper, 'a.csv': 'after', 'one.md': 'x' }, ['wp.json', 'gone.json'], /a\.csv/, /gone\.json/],
  'industry-claims': ['core', 'industry-claims', { 'i.md': 'An index.\n' }, ['i.md', 'gone.md'], /fixed statement/, /gone\.md/],
  'evidence-pack --verify': ['core', 'evidence-pack', { 'p/index.json': index([row('a.csv', 'before'), row('b.csv', null)]), 'p/a.csv': 'after', 'p/b.csv': 'b' }, ['--verify', 'p'], /a\.csv changed/, /b\.csv/],
  'playbook-gate': ['core', 'playbook-gate', { 'plan.json': { schema: 'plan.v1', producedBy: 'x', goal: 'g', waves: [{ id: 'w', gate: { every_finding_has_a_failure_scenario: true, requirements_have_acceptance_criteria: true }, tasks: [{ id: 't', agent: 'a', description: 'd' }] }] }, '.emberdoor/blackboard/w/f.json': { schema: 'finding.v1', producedBy: 'x', id: 'F-1', failureScenario: '' } }, ['plan.json', 'w'], /fail {2}every_finding/, /could-not-measure {2}requirements/],
  'engagement sweep': ['core', 'engagement', { '.emberdoor/engagements/eng-0001.json': engagement, '.emberdoor/engagements/eng-0002.json': '{', '.emberdoor/blackboard/eng-0001.w/h.json': handoff }, ['sweep'], /nobody-here/, /eng-0002/],
  'engagement ready': ['core', 'engagement', { '.emberdoor/engagements/eng-0001.json': engagement, '.emberdoor/engagements/eng-0002.json': '{' }, ['ready', 'tax'], /does not say/, /eng-0002/],
  'check-data-loads': ['data', 'check-data-loads', { 'p.json': { rows: [product('orders'), product('people')] }, 'l.json': [loaded('orders', { loadedRows: 5 }), loaded('people', { sourceRows: undefined })] }, ['--products', 'p.json', '--loads', 'l.json', '--now', '2026-12-31T07:00:00Z'], /^orders/m, /people/],
  'check-data-quality': ['data', 'check-data-quality', { 'r.json': { columns: { id: { unique: true, looksRight: true }, gone: { notNull: true } } }, 'd.csv': 'id\n1\n1\n' }, ['--rules', 'r.json', '--data', 'd.csv'], /id unique/, /looksRight[^]*column-missing: gone/],
  'check-residency': ['dev', 'check-residency', { '.emberdoor/config.json': { architecture: { residency: { allowedRegions: ['eu-west-1'] } } }, ...register('data-residency', [{ ...example('dev', 'data-residency'), region: 'us-east-1' }]), 'a.tf': 'region = var.where\n' }, [], /us-east-1/, /a\.tf/],
  'check-workstation': ['dev', 'check-workstation', { 'p.json': { reportMaxAgeDays: 30, settings: { firewall: true, lock: { max: 5 }, disk: true, odd: { about: 5 } } }, 'r.json': { savedOn: '2026-12-20', settings: { firewall: false, lock: 5, odd: 1 } } }, ['--report', 'r.json', '--policy', 'p.json', '--on', '2026-12-31'], /firewall: wanted/, /odd[^]*disk|disk[^]*odd/],
  'compare-behaviour': ['dev', 'compare-behaviour', { 'c.json': answers, 'cases/a.json': '1', 'cases/deep/b.json': '1', 'was/a.json': '1', 'now/a.json': '2' }, ['c.json'], /a\.json: different/, /deep/],
  'check-cutover': ['ops', 'check-cutover', { 'm.json': { waves: [{ id: 'w1', movesData: true, steps: [step('go', 'cutover'), step('see', 'verify'), step('back', 'rollback')], rehearsals: [] }] } }, ['m.json', '--on', '2026-12-31'], /no data-reconcile step/, /how old may a rehearsal be/],
  'check-platform-access': ['platforms', 'check-platform-access', { 'u.csv': 'User,Role,Last\nada,Pay;Approve,2026-12-30\nbo,Read,31/12/2026\n', 'p.json': { exportedOn: '2026-12-30', exportMaxAgeDays: 10, adminMaxIdleDays: 30, columns: { user: 'User', roles: 'Role', lastLogin: 'Last' }, neverTogether: [['Pay', 'Approve']], adminRoles: ['Admin'] } }, ['--users', 'u.csv', '--policy', 'p.json', '--on', '2026-12-31'], /ada: holds/, /bo: a last login[^]*"Admin"/],
  'plan-platform-release': ['platforms', 'plan-platform-release', { ...register('customisations', [customisation, { ...customisation, id: 'cust-2' }]), ...register('platform-retests', [{ ...example('platforms', 'platform-retests'), customisation: 'cust-1', release: 'R1', vendorSource: null }]) }, ['--release', 'R1'], /cust-2 has no retest/, /where the day of the release was read/],
  'check-model-runs': ['risk', 'check-model-runs', { 'r.json': { seed: 1, inputs: [{ path: 'in.csv', sha256: sha('x') }], runs: [{ outputs: ['1.csv', '1b.csv'] }, { outputs: ['2.csv', '2b.csv'] }] }, 'in.csv': 'x', '1.csv': 'a', '2.csv': 'b', '1b.csv': 'c' }, ['r.json'], /2\.csv differs/, /2b\.csv/],
  'check-study': ['research', 'check-study', { '.emberdoor/config.json': {}, ...register('studies', [study]), ...register('study-questions', [{ ...question, serves: 'What nobody asked' }]), 'a.txt': 'yes\nno\n', 'r.md': 'x' }, ['--study', study.id, '--answers', 'a.txt', '--report', 'r.md'], /serves none/, /3 words or more/],
};
let n = 0;

for (const [name, [plugin, script, files, args, found, unmeasured]] of Object.entries(CASES)) {
  test(`${name}: one thing found and one not measured is 1, and both are said`, () => {
    const dir = path.join(tmp, String(n += 1));
    for (const [rel, body] of Object.entries({ '.emberdoor/config.json': {}, ...files })) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
    }
    const r = spawnSync(process.execPath, [path.join(PLUGINS, `emberdoor-${plugin}/scripts/${script}.mjs`), ...args], { cwd: dir, encoding: 'utf8', timeout: 60_000, env: { ...process.env, CLAUDE_PROJECT_DIR: dir, EMBERDOOR_PROJECT_DIR: dir } });
    const said = `${r.stdout}${r.stderr}`;
    assert.match(r.stdout, found, said);
    assert.match(said, unmeasured);
    assert.match(said, /could[ -]not[ -]measure/);
    assert.equal(r.status, 1, said);
  });
}

test('pack-coverage: a pack out of date and a country with none is 1; a country with none alone is 2', () => {
  const pack = { key: 'tax/in-tax', id: 'in-tax', kind: 'tax', controls: [], subdivisions: [], appliesWhen: null, data: { readAgainBy: { 'in-tax': '2026-01-01' } } };
  const ask = (jurisdictions) => coverage({ kind: 'tax', jurisdictions, on: '2026-12-31', loaded: { problems: [], packs: [pack] } });
  assert.deepEqual([ask(['IN', 'FR']).code, ask(['FR']).code], [1, 2]);
  assert.match(ask(['IN', 'FR']).rows[1].message, /no tax pack for FR/);
});
