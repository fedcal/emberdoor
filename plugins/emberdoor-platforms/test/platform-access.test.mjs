/** check-platform-access (ROADMAP M118, REQ-CONS-TECH-062). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
/** A folder with the given files; objects are written as JSON. */
function folder(files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'check-')));
  made.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
function run(script, cwd, ...args) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}.mjs`, import.meta.url)), ...args], { cwd, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

const POLICY = { columns: { user: 'User', roles: 'Role', lastLogin: 'Last login' }, neverTogether: [['Create supplier', 'Approve payment']], adminRoles: ['Admin'], unusedRoles: ['Create supplier', 'Approve payment', 'Admin'], adminMaxIdleDays: 60, exportedOn: '2026-12-20', exportMaxAgeDays: 30 };
const check = (csv, policy = POLICY, on = '2026-12-31') => run('check-platform-access', folder({ 'u.csv': csv, ...(policy ? { 'p.json': policy } : {}) }), '--users', 'u.csv', '--policy', 'p.json', '--on', on);
const HEAD = 'User,Role,Last login\n';

test('nobody holds a forbidden pair and every administrator logs in: 0 with the number of users', () => {
  const r = check(`${HEAD}ada,Create supplier;Read,2026-01-01\nbob,Approve payment,2026-12-01\nroot,Admin,2026-12-19 10:22\n`);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /^3 users/m);
});

test('a pair on one row or on two, in any case of letters, is named with the account', () => {
  for (const rows of ['ada,Create supplier;approve payment,2026-12-01\n', 'ada,Create supplier,2026-12-01\nADA,Approve Payment,2026-12-01\n']) {
    const r = check(HEAD + rows);
    assert.equal(r.code, 1);
    assert.match(r.text, /ada: holds "Create supplier" and "Approve payment"/);
  }
});

test('an administrator who does not log in is named; the last day of the period still counts', () => {
  assert.equal(check(`${HEAD}root,Admin,2026-11-01\n`).code, 0);
  assert.match(check(`${HEAD}root,Admin,2026-10-31\n`).text, /root: an administrator, last login 61 days ago/);
  assert.match(check(`${HEAD}root,Admin,\n`).text, /never logged in/);
  assert.equal(check(`${HEAD}ada,Read,\n`).code, 0, 'only administrators');
});

test('an old export, no policy, a missing column or a day written another way is not measured', () => {
  const rows = `${HEAD}ada,Read,2026-12-01\n`;
  assert.match(check(rows, { ...POLICY, exportedOn: '2026-11-30' }).text, /export-stale/);
  assert.equal(check(rows, { ...POLICY, exportedOn: '2026-11-30' }).code, 2);
  assert.equal(check(rows, null).code, 2);
  assert.equal(check(rows, { ...POLICY, neverTogether: [] }).code, 2);
  assert.equal(check('User,Role\nada,Read\n').code, 2);
  assert.equal(check(HEAD).code, 2);
  assert.equal(check(`${HEAD}root,Admin,31/12/2026\n`).code, 2);
});

test('a row whose day cannot be read makes the login of that person unknown, never idle, and its roles still count', () => {
  const strict = { ...POLICY, unusedRoles: ['Create supplier', 'Approve payment'] };
  const two = check(`${HEAD}ada,Admin,2026-09-01\nada,Admin,30/12/2026\nroot,Admin,2026-12-19\n`, strict);
  assert.equal(two.code, 2, two.text);
  assert.doesNotMatch(two.text, /days ago|never logged in/);
  assert.match(two.text, /could not measure: ada: /);
  assert.equal(check(`${HEAD}ada,Admin,2026-12-19\nada,Admin,30/12/2026\n`, strict).code, 0, 'a login within the limit is enough, whatever the other row says');
  assert.equal(check(`${HEAD}root,Admin,2026-12-19\nbob,Read,30/12/2026\n`, strict).code, 0, 'only the login of an administrator is judged');
  const only = check(`${HEAD}ada,Admin,30/12/2026\n`, strict);
  assert.equal(only.code, 2);
  assert.doesNotMatch(only.text, /nobody in the export holds/);
  assert.equal(check(`${HEAD}ada,Create supplier,30/12/2026\nada,Approve payment,2026-12-01\n`).code, 1, 'the pair does not depend on the day');
  const nobody = check(`${HEAD},Admin,2026-12-19\nbob,Read,2026-12-19\n`, strict);
  assert.equal(nobody.code, 2);
  assert.doesNotMatch(nobody.text, /nobody in the export holds/);
});

test('a role of the policy that nobody holds, or a separator we do not know, is not measured', () => {
  const strict = { ...POLICY, unusedRoles: [] };
  const r = check(`${HEAD}ada,"Create supplier, Approve payment",2026-12-01\nroot,Admin,2026-12-19\n`, strict);
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /nobody in the export holds "Create supplier"/);
  assert.equal(check(`${HEAD}ada,"Create supplier, Approve payment",2026-12-01\nroot,Admin,2026-12-19\n`, { ...strict, roleSeparator: ',' }).code, 1);
  const both = check(`${HEAD}root,Admin,2026-01-19\n`, { ...strict, unusedRoles: ['approve payment'] });
  assert.equal(both.code, 1, 'an idle administrator, and one role still unknown');
  assert.match(both.text, /could not measure: nobody in the export holds "Create supplier"/);
  assert.equal(check(`${HEAD}root,Admin,2026-01-19\n`, { ...strict, unusedRoles: ['approve payment', 'Create supplier'] }).code, 1);
  assert.equal(check(`${HEAD}root,Admin,2026-01-19\n`, { ...strict, unusedRoles: 'x' }).code, 2);
});
