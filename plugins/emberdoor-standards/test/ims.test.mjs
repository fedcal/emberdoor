/** The nine records that the ISO management system standards share (M72). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { findPack, loadPacks, resolvePack, runControlChecks } from '../../emberdoor-core/lib/packs.mjs';
import { packSources } from '../../emberdoor-core/lib/plugins.mjs';
import { descriptionProblems } from '../../emberdoor-core/lib/register-description.mjs';
import { checkExample } from '../../emberdoor-core/lib/registers.mjs';
import { ON, PLUGINS, REVIEW, checkIms, document, exists, organisation, profile, register, reviewBody } from './ims-project.mjs';
import { PLUGIN, folder, json, read } from './search.mjs';

const example = (name) => read(path.join(PLUGIN, 'ims', `${name}.json`)).example;
const IMS = '.emberdoor/ims';
const BROKEN = '{ "register": ';
const run = (over, id, options) => { const r = checkIms(organisation(over, options), '--only', id, '--json'); const [result] = json(r).results; return { exit: r.status, ...result }; };
const audit = (more) => register('audit-programme', [{ ...example('audit-programme')[0], ...more }]);
const item = (more) => JSON.stringify({ schema: 'tracker-item.v1', producedBy: 'tracker-operator', provider: 'github', sourceId: 'example/service#42', title: 'x', type: 'bug', state: 'done', nativeState: 'closed', labels: ['nonconformity'], ...more });

test('the descriptions of the records are valid, and each example passes its own rules', () => {
  for (const f of fs.readdirSync(path.join(PLUGIN, 'ims'))) {
    const d = read(path.join(PLUGIN, 'ims', f));
    assert.deepEqual(descriptionProblems(d, { acts: [] }), [], f);
    assert.deepEqual(checkExample(d), [], f);
  }
});

test('a complete organisation has no gap, in one set of records for both standards', () => {
  const r = checkIms(organisation());
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /One set of records for: ISO\/IEC 27001, ISO 9001/);
  assert.match(r.stdout, /9 evidence-complete/);
});

/** Per element: files that make a gap, and files that cannot be read. */
const CASES = {
  I1: [{ [`${IMS}/ims.json`]: null }, { [`${IMS}/ims.json`]: BROKEN }],
  I2: [{ [`${IMS}/policies/quality.md`]: document({ approvedBy: '<who approved it>' }) }, { [`${IMS}/policies/quality.md`]: '---\nowner: {a: 1}\n---\n' }],
  I3: [{ '.emberdoor/registers/enterprise-risks.json': null }, { '.emberdoor/registers/enterprise-risks.json': BROKEN }],
  I4: [{ [`${IMS}/objectives.json`]: register('objectives-ims', [{ ...example('objectives-ims')[0], dueOn: '2026-06-30' }]) }, { [`${IMS}/objectives.json`]: BROKEN }],
  I5: [{ [`${IMS}/policies/quality.md`]: document({ reviewBy: '2026-01-01' }) }, { [`${IMS}/policies/quality.md`]: '---\nowner: [a\n---\n' }],
  I6: [{ [`${IMS}/competence.json`]: register('competence', [{ ...example('competence')[0], evidenceIn: 'missing' }]) }, { [`${IMS}/competence.json`]: BROKEN }],
  I7: [{ [`${IMS}/audit-programme.json`]: audit({ nextAudit: '2026-12-01' }) }, { [`${IMS}/audit-programme.json`]: BROKEN }],
  I8: [{ [REVIEW]: document({ heldOn: '2026-11-20' }, reviewBody({ 'Audit results': null })) }, { [REVIEW]: '---\nheldOn: {a}\n---\n' }],
  I9: [{ [`${IMS}/nonconformities.json`]: null }, { '.emberdoor/blackboard/w/tracker-item-1.json': BROKEN }],
};
for (const [id, [gap, unread]] of Object.entries(CASES)) {
  test(`${id}: 0 with the record, 1 with a gap, 2 when it cannot be read`, () => {
    const whole = run({}, id);
    assert.deepEqual([whole.exit, whole.state], [0, 'evidence-complete'], whole.why.join('\n'));
    assert.ok(whole.records.length, 'it names the file');
    const missing = run(gap, id);
    assert.deepEqual([missing.exit, missing.state], [1, 'gap'], missing.why.join('\n'));
    const broken = run(unread, id);
    assert.deepEqual([broken.exit, broken.state], [2, 'could-not-measure'], broken.why.join('\n'));
  });
}

test('I1: the scope names the adopted standards, no more and no less', () => {
  const more = run({ '.emberdoor/compliance/profile.json': profile({ 'adopts.iso9001': true, 'adopts.iso27001': true, 'adopts.iso14001': true }) }, 'I1');
  assert.equal(more.exit, 1);
  assert.match(more.why.join(), /adopts iso14001, and the scope does not name it/);
  const less = run({ '.emberdoor/compliance/profile.json': profile({ 'adopts.iso9001': true }) }, 'I1');
  assert.match(less.why.join(), /names iso27001, which the profile does not adopt/);
  assert.equal(run({ '.emberdoor/compliance/profile.json': null }, 'I1').exit, 2, 'without a profile nobody knows what was adopted');
});

const PEOPLE = path.join(PLUGINS, 'emberdoor-people', 'registers');
const skills = (held = {}, holder = {}) => ({
  '.emberdoor/registers/skill-needs.json': register('skill-needs', read(path.join(PEOPLE, 'skill-needs.json')).example),
  '.emberdoor/registers/skill-holders.json': register('skill-holders', [{ id: 'ae', kind: 'person', toldOn: '2026-12-01', ...holder }]),
  '.emberdoor/registers/skills-held.json': register('skills-held', [{ ...read(path.join(PEOPLE, 'skills-held.json')).example[0], ...held }]),
});
const pointing = (more = {}) => ({ [`${IMS}/competence.json`]: register('competence', [{ id: 'comp-db', role: 'Database owner', requirement: 'Tunes the database', person: 'Ada Example', evidenceIn: 'skills-register', skill: 'ae-postgres', checkedOn: '2026-12-10', ...more }]) });

test('I6: a competence that stands in the skills register is read there, and is never written twice', () => {
  const whole = run({ ...skills(), ...pointing() }, 'I6');
  assert.deepEqual([whole.exit, whole.state], [0, 'evidence-complete'], whole.why.join());
  assert.ok(whole.records.some((f) => f.endsWith('skills-held.json')), 'the record shown is the row of the skills register');
  for (const [over, why] of [
    [{ ...skills(), ...pointing({ evidence: 'docs/restore-test.md' }) }, /two places/],
    [{ ...skills(), ...pointing({ skill: undefined }) }, /comp-db: skill/],
    [{ ...skills(), ...pointing({ checkedOn: undefined }) }, /comp-db: checkedOn/],
    [{ ...skills(), ...pointing({ skill: 'nobody' }) }, /skill names no row of the register/],
    [{ ...skills({ evidence: undefined }), ...pointing() }, /ae-postgres: evidence is empty/],
    [{ ...skills({}, { kind: 'agent', toldOn: undefined }), ...pointing() }, /held by an agent/],
  ]) {
    const r = run(over, 'I6');
    assert.deepEqual([r.exit, r.state], [1, 'gap'], r.why.join());
    assert.match(r.why.join(), why);
  }
  const newer = run({ ...skills({ statedOn: '2026-12-20' }), ...pointing() }, 'I6');
  assert.deepEqual([newer.exit, newer.state], [0, 'undetermined'], newer.why.join());
  assert.match(newer.ask.join(), /changed on 2026-12-20/);
  for (const over of [pointing(), { ...skills(), ...pointing(), '.emberdoor/registers/skills-held.json': BROKEN }, { ...skills(), ...pointing(), '.emberdoor/registers/skill-needs.json': BROKEN }]) {
    const r = run(over, 'I6');
    assert.deepEqual([r.exit, r.state], [2, 'could-not-measure'], r.why.join());
    assert.match(r.why.join(), /skills-held|skill-needs/);
  }
});

test('I6: a wrong value is never printed, only its field, and another person than the holder is a question', () => {
  const secret = 'Mario Rossi, mario@example.com, IT60X0542811101000000123456';
  const competence = (more) => ({ [`${IMS}/competence.json`]: register('competence', [{ ...example('competence')[0], ...more }]) });
  for (const [over, field] of [
    [{ ...skills({ evidence: secret }), ...pointing() }, /ae-postgres: evidence/], [{ ...skills({ holder: secret }), ...pointing() }, /ae-postgres: holder/],
    [{ ...skills({ statedOn: secret }), ...pointing() }, /ae-postgres: statedOn/], [{ ...skills(), ...pointing({ evidence: secret }) }, /comp-db/],
    [competence({ evidenceIn: 'project', evidence: secret }), /evidence/], [competence({ checkedOn: secret }), /checkedOn/],
    [{ ...skills(), ...pointing(), '.emberdoor/registers/skills-held.json': `{ "register": ${secret}` }, /skills-held/], [{ [`${IMS}/competence.json`]: `{ "register": ${secret}` }, /competence/],
  ]) {
    const r = checkIms(organisation(over), '--only', 'I6', '--json');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, field);
    assert.doesNotMatch(r.stdout + r.stderr, /Mario|mario@|IT60/, String(field));
  }
  for (const [more, why] of [
    [{ evidenceIn: 'project', evidence: 'docs/mario-rossi.md', checkedOn: '2026-10-01', keptAt: undefined }, /evidence names a file that is not in the project, or that is empty/],
    [{ expires: '2026-01-31' }, /expires has passed/], [{ level: 'Mario' }, /level is not a field of this register/],
  ]) {
    const r = checkIms(organisation(competence(more)), '--only', 'I6');
    assert.match(r.stdout, why);
    assert.doesNotMatch(r.stdout, /mario|2026-01-31/i);
  }
  const other = run({ ...skills(), ...pointing({ person: 'Bruno Other' }) }, 'I6');
  assert.equal(other.state, 'undetermined');
  assert.match(other.ask.join(), /^comp-db: is the person of this row the one that holds ae-postgres/);
  assert.doesNotMatch(other.ask.join(), /Bruno/);
  for (const person of ['Ada Example', 'ae', 'A. E.', 'Ada Maria Example']) assert.equal(run({ ...skills(), ...pointing({ person }) }, 'I6').state, person === 'Ada Maria Example' ? 'undetermined' : 'evidence-complete', person);
});

test('there is one register of who holds which skill, and one record of competence that points at it', () => {
  const all = [...fs.readdirSync(PLUGINS).flatMap((p) => ['registers', 'ims'].map((d) => path.join(PLUGINS, p, d)))].filter((d) => fs.existsSync(d))
    .flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => read(path.join(d, f))));
  const holds = (d) => Object.values(d.fields).some((f) => f.type === 'ref' && ['skill-holders', 'skill-needs'].includes(f.to)) || d.id === 'competence';
  assert.deepEqual(all.filter(holds).map((d) => d.id).sort(), ['competence', 'skills-held']);
  assert.equal(all.find((d) => d.id === 'competence').fields.skill.to, 'skills-held');
});

test('I4: two lists of objectives are a gap', () => {
  const r = run({ '.emberdoor/registers/objectives.json': register('objectives', [], { emptyBecause: 'x' }) }, 'I4');
  assert.equal(r.exit, 1);
  assert.match(r.why.join(), /two lists of objectives/);
});

test('I5: a document that git does not keep is a gap, and without git nothing can be said', () => {
  const r = run({}, 'I5', { tracked: false });
  assert.equal(r.exit, 1);
  assert.match(r.why.join(), /not kept by git/);
  const plain = checkIms(folder({ '.emberdoor/ims/policies/quality.md': document({}) }, { git: false }), '--only', 'I5');
  assert.equal(plain.status, 2, plain.stdout);
});

test('I6: evidence kept elsewhere is a question for a person, never a pass', () => {
  const root = organisation({ [`${IMS}/competence.json`]: null, [`${IMS}/competence.csv`]: 'id,role,requirement,person,evidenceIn,keptAt,checkedOn\nc1,Restore operator,Restores the database,Bruno Example,elsewhere,"HR system, record 114",2026-10-01\n' });
  const r = checkIms(root, '--only', 'I6', '--write', 'w1', '--json');
  const [result] = json(r).results;
  assert.deepEqual([r.status, result.state], [0, 'undetermined']);
  assert.match(result.ask[0], /^c1 \(Restore operator\): who looked at the evidence/);
  assert.doesNotMatch(r.stdout, /Bruno|record 114/, 'no person and no reference in the report');
  const record = read(path.join(root, '.emberdoor/blackboard/w1/emberdoor-standards.i6.json'));
  assert.deepEqual([record.schema, record.status, record.reason], ['check-result.v1', 'review', 'heuristic']);
  assert.match(record.reasonDetail, /^undetermined\. ask: /);
});

test('I7: an auditor who owns the area is a gap, and so is a standard nobody audits', () => {
  const own = run({ [`${IMS}/audit-programme.json`]: audit({ auditor: 'Ada Example' }) }, 'I7');
  assert.equal(own.exit, 1);
  assert.match(own.why.join(), /Nobody can audit their own work/);
  assert.match(run({ [`${IMS}/audit-programme.json`]: audit({ standards: ['adopts.iso9001'] }) }, 'I7').why.join(), /no area is audited against iso27001/);
});

test('I8: decisions are facts, actions have an owner and a day, and last year does not count', () => {
  const review = (over, head = {}) => run({ [REVIEW]: document({ heldOn: '2026-11-20', ...head }, reviewBody(over)) }, 'I8');
  assert.match(review({ Decisions: '- fact-0009 not recorded' }).why.join(), /names no fact of type decision/);
  assert.match(review({ Actions: '- add the restore test, someone, soon' }).why.join(), /is not written as: item of the tracker/);
  assert.match(review({}, { heldOn: '2025-11-20' }).why.join(), /no management review was held/);
  assert.equal(review({ Decisions: 'None: nothing to decide this time', Actions: 'None: all closed' }).exit, 0);
  assert.equal(run({ [REVIEW]: fs.readFileSync(path.join(PLUGIN, 'templates', 'management-review.md'), 'utf8').replace('heldOn: <YYYY-MM-DD>', 'heldOn: 2026-11-20') }, 'I8').exit, 1, 'an empty template is not a review');
});

test('I9: closed without a look at the effect is a gap, and so is a tracker item nobody recorded', () => {
  const row = { ...example('nonconformities')[0] };
  delete row.effectivenessCheckedOn;
  const closed = run({ [`${IMS}/nonconformities.json`]: register('nonconformities', [row]) }, 'I9');
  assert.equal(closed.exit, 1);
  assert.match(closed.why.join(), /effectivenessCheckedOn/);
  assert.match(run({ '.emberdoor/blackboard/w/items.json': item({ sourceId: 'example/service#50' }) }, 'I9').why.join(), /#50 carries the label/);
  assert.equal(run({ '.emberdoor/blackboard/w/items.json': item({}) }, 'I9').exit, 0);
});

test('both standards read their audit and review evidence from the same files', async () => {
  const loaded = loadPacks({ sources: packSources({ pluginsDir: PLUGINS, enabled: new Set(['emberdoor-standards', 'emberdoor-legal']) }) });
  const control = (pack, id) => resolvePack(loaded, findPack(loaded, `standard/${pack}`).pack.key).controls.find((c) => c.controlId === id);
  // The checks of a pack read the real day, so the dates move with it.
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const root = organisation({
    [`${IMS}/audit-programme.json`]: audit({ lastAudit: yesterday, nextAudit: '2099-01-01' }),
    [REVIEW]: document({ heldOn: yesterday, approvedOn: yesterday, reviewBy: '2099-01-01' }, reviewBody()),
  });
  const cited = async (c) => {
    const results = await runControlChecks(c, { projectDir: root });
    assert.deepEqual(results.map((r) => r.status), ['review', 'review'], JSON.stringify(results.map((r) => r.reasonDetail)));
    return results.flatMap((r) => r.evidence.map((e) => e.excerpt ?? '').join('\n').match(/record: \S+/g));
  };
  const quality = await cited(control('std-iso9001', 'std-iso9001-2026-review'));
  assert.deepEqual(quality, ['record: .emberdoor/ims/audit-programme.json', `record: ${REVIEW}`]);
  assert.deepEqual(await cited(control('std-iso27001', 'std-iso27001-2022-c9-evaluation')), quality);
});

test('no report says that a standard is met', () => {
  const roots = [organisation(), organisation(CASES.I7[0]), organisation(CASES.I1[1]), folder()];
  for (const root of roots) assert.doesNotMatch(checkIms(root).stdout, /\b(compliant|certified|conforms?|conformity with)\b/i);
});

test('the empty records are written once, and are not taken for evidence', () => {
  const root = folder({ '.emberdoor/ims/policies/mine.md': document({}) });
  const begin = () => spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'ims-start.mjs'), '--root', root, '--json'], { encoding: 'utf8', timeout: 60_000 });
  const dry = json(spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'ims-start.mjs'), '--root', root, '--dry-run', '--json'], { encoding: 'utf8', timeout: 60_000 }));
  assert.equal(dry.written, false);
  assert.ok(!exists(root, '.emberdoor/ims/ims.json'), 'a dry run writes nothing');
  const first = json(begin()).files;
  assert.deepEqual(first, dry.files);
  assert.ok(first.includes('.emberdoor/ims/ims.json') && first.includes('.emberdoor/runbooks/ims.md'), first.join());
  assert.ok(!exists(root, '.emberdoor/ims/policies/policy.md'), 'a policy was there');
  assert.deepEqual(json(begin()).files, []);
  const states = json(checkIms(root, '--json')).results.map((r) => r.state);
  assert.equal(states.filter((s) => s === 'evidence-complete' || s === 'no-occurrence').length, 1, `only the policy: ${states}`);
});

test('emberdoor init never keeps the records out of git', () => {
  const root = folder({ '.emberdoor/ims/ims.json': '{}' });
  const r = spawnSync(process.execPath, [path.join(PLUGINS, 'emberdoor-core', 'bin', 'emberdoor.mjs'), 'init'], { cwd: root, encoding: 'utf8', timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(spawnSync('git', ['-C', root, 'check-ignore', '-q', '.emberdoor/ims/ims.json']).status, 1, 'git ignores the records');
});

test('a wrong question is refused with 2', () => {
  for (const more of [['--only', 'I10'], ['--on', 'today'], ['extra']]) assert.equal(checkIms(folder(), ...more).status, 2, more.join(' '));
  assert.equal(ON.length, 10);
});
