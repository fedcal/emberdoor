/** The Django review pack (ROADMAP M104), on what manage.py check really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, answerOf, readRecording, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);
const RECORDED = readRecording('django');

test('what Django reports is found, in the module it speaks of', { skip: NO_STAND_IN }, () => {
  const r = replay('django', 'faulty');
  assert.deepEqual([r.code, r.unchanged], [1, true]);
  assert.deepEqual(r.findings.map(([severity, at, code]) => [severity, at.split(':')[0], code]), [
    ['high', 'orders/models.py', 'fields.E300'], ['high', 'orders/models.py', 'fields.E307'], ['high', 'orders/models.py', 'fields.E120'],
    ['medium', 'shop/settings.py', 'security.W018'],
  ]);
  const admin = replay('django', 'admin-class').findings;
  assert.deepEqual(admin.map(([severity, at, code]) => [severity, at.split(':')[0], code]), [['high', 'orders/admin.py', 'admin.E108']]);
});

test('a clean project is 0, and the person is told what runs', { skip: NO_STAND_IN }, () => {
  const r = replay('django', 'clean');
  assert.deepEqual([r.code, r.item('system').status, r.item('deploy').status, r.unchanged], [0, 'clean', 'clean', true]);
  assert.match(r.said, /django runs code of this project: manage\.py check loads the settings/);
});

test('checks that the project silences are named in the result, and what they hid is not a clean answer', { skip: NO_STAND_IN }, () => {
  const r = replay('django', 'silenced');
  assert.deepEqual([r.code, r.item('deploy').status, r.item('system').status], [0, 'review', 'clean']);
  assert.match(r.item('deploy').why, /SILENCED_SYSTEM_CHECKS in shop\/settings\.py silences security\.W018: Django hid 1 issue$/);
  assert.match(r.item('system').why, /silences security\.W018: it hid no issue in this run/);
  assert.equal(replay('django', 'clean').item('deploy').why, undefined);
  const doc = structuredClone(RECORDED);
  doc.cases.clean.runs.find((x) => x.args.includes('--deploy')).stdout = 'System check identified no issues (2 silenced).\n';
  doc.cases.clean.files['shop/settings.py'] += '# SILENCED_SYSTEM_CHECKS = ["a.W001"]\nfrom .hidden import *\n';
  assert.match(replay('django', 'clean', doc).item('deploy').why, /^the project sets SILENCED_SYSTEM_CHECKS: Django hid 2 issues$/);
});

test('a project Django cannot load, or issues that cannot all be read, is could-not-measure, with the reason', { skip: NO_STAND_IN }, () => {
  const why = {
    'no-setting': /could not check the project \(exit 1: KeyError: 'SHOP_KEY', at shop\/settings\.py:\d+\)/, 'broken-code': /'\(' was never closed, at orders\/models\.py:5\)/,
    prints: /counted 0 and 1 could be read/, 'own-check': /counted 1 and 0 could be read/,
  };
  for (const [name, reason] of Object.entries(why)) {
    const r = replay('django', name);
    assert.deepEqual([r.code, r.item('system').status, r.unchanged], [2, 'could-not-measure', true], name);
    assert.match(r.item('system').why, reason, name);
  }
});

test('an answer that does not add up is never clean', { skip: NO_STAND_IN }, () => {
  const cases = [
    [{ stdout: '', stderr: '' }, /it printed nothing/], [{ code: 1 }, /named none/], [{ code: 3 }, /exit 3/],
    [{ stdout: 'System check identified 2 issues (0 silenced).\n' }, /counted 2 and 0/],
    [{ stdout: 'WARNINGS:\nsomething else\n' }, /something else/],
  ];
  for (const [change, why] of cases) {
    const doc = structuredClone(RECORDED);
    Object.assign(doc.cases.clean.runs.find((r) => !r.args.includes('--deploy')), change);
    const r = replay('django', 'clean', doc);
    assert.equal(r.code, 2, String(why));
    assert.match(r.item('system').why, why);
  }
});

test('the folder without manage.py, and a machine without Python, are named', () => {
  assert.match(String(answerOf('django/check.mjs', ['system'], { 'a.txt': '' })), /no manage\.py here: check the folder that holds it, with --at/);
  const r = withoutTools('django', 'clean');
  assert.equal(r.code, 2);
  for (const id of ['system', 'deploy']) assert.match(r.item(id).why, /python3 is not on PATH/);
});
