// K-X1, K-X2 and the release plan (ROADMAP M54), run through the programs.
import { describe, test } from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { DAY, check, project, run } from './helpers.mjs';

const APPLE = 'ios/fastlane/metadata/ja';
const PLAY = 'fastlane/metadata/android/en-US';

function expect(script, files, code, pattern, extra) {
  const r = check(script, files, extra);
  assert.equal(r.code, code, r.out);
  if (pattern) assert.match(r.out, pattern);
  return r;
}
const listing = (files, code, pattern) => expect('check-store-listing.mjs', files, code, pattern);

describe('K-X1 store listing limits', () => {
  test('a CJK keyword list over 100 bytes and under 100 characters exits 1', () => {
    const keywords = '地図,天気,'.repeat(8);
    assert.ok(keywords.length < 100 && Buffer.byteLength(keywords) > 100);
    listing({ [`${APPLE}/keywords.txt`]: keywords }, 1, /keywords.*112 bytes, the limit is 100/);
  });

  test('the same number of characters in one-byte letters passes', () => {
    listing({ [`${APPLE}/keywords.txt`]: 'a'.repeat(48) }, 0);
  });

  test('a final line end is not counted', () => {
    listing({ [`${APPLE}/keywords.txt`]: `${'a'.repeat(100)}\r\n` }, 0);
    listing({ [`${APPLE}/keywords.txt`]: `${'a'.repeat(101)}\n` }, 1);
  });

  test('every field of both stores has its limit', () => {
    const fields = [[PLAY, 'title', 30], [PLAY, 'short_description', 80], [PLAY, 'full_description', 4000], [APPLE, 'name', 30], [APPLE, 'subtitle', 30], [APPLE, 'promotional_text', 170], [APPLE, 'description', 4000], [APPLE, 'release_notes', 4000]];
    for (const [dir, file, max] of fields) {
      listing({ [`${dir}/${file}.txt`]: '字'.repeat(max) }, 0);
      listing({ [`${dir}/${file}.txt`]: '字'.repeat(max + 1) }, 1, new RegExp(`the limit is ${max}`));
    }
  });

  test('no metadata in the repository, or text that is not UTF-8, is not measured', () => {
    listing({ 'readme.txt': 'x' }, 2, /no store metadata/);
    listing({ [`${APPLE}/name.txt`]: Buffer.from([0xff, 0xfe, 0x41]) }, 2, /UTF-8/);
  });
});

describe('K-X2 account deletion', () => {
  const signup = { 'src/auth.ts': 'export function signUp() {}\n' };
  const deletion = { 'src/account.ts': 'export function deleteAccount() {}\n', [`${PLAY}/full_description.txt`]: 'Delete your account: https://x.test/delete-account\n' };
  const account = (files, pattern) => expect('check-account-deletion.mjs', files, 0, pattern);

  test('account creation without a deletion path or a web link is flagged', () => {
    const r = account(signup, /REVIEW +K-X2.*no in-app deletion/);
    assert.match(r.out, /no web address/);
  });

  test('it never passes by absence', () => {
    account({ 'src/a.ts': 'const a = 1;\n' }, /REVIEW +K-X2.*does not show/);
    account({ ...signup, ...deletion }, /REVIEW +K-X2.*try/);
    assert.equal(JSON.parse(check('check-account-deletion.mjs', signup, ['--json']).out).heuristic, true);
  });

  test('a folder with no source is not measured', () => {
    expect('check-account-deletion.mjs', { 'readme.txt': 'x' }, 2);
  });
});

describe('the check-mobile skill', () => {
  test('check-mobile names every check this plugin ships', () => {
    const at = (p) => new URL(`../${p}`, import.meta.url);
    const skill = fs.readFileSync(at('skills/check-mobile/SKILL.md'), 'utf8');
    for (const script of fs.readdirSync(at('scripts')).filter((n) => n.startsWith('check-'))) assert.ok(skill.includes(`scripts/${script}`), script);
  });
});

const task = (description) => ({ id: 't', description, agent: 'release-engineer' });
const plan = (descriptions, more = {}) => JSON.stringify({ schema: 'plan.v1', producedBy: 'x', goal: 'Release 2.0 to Google Play and the App Store', waves: [{ id: 'w1', tasks: descriptions.map(task), gate: {} }], ...more });
const GOOD = ['Put the new screen behind a kill switch', 'Upload the AAB and start the staged rollout at 5%', 'Hotfix lane: a new build with a higher version, submitted for expedited review'];
const release = (text, code, pattern, extra = []) => {
  const r = run('check-release-plan.mjs', [`${project({ 'plan.json': text })}/plan.json`, '--on', DAY, ...extra]);
  assert.equal(r.code, code, r.out);
  if (pattern) assert.match(r.out, pattern);
};

describe('release plans for store builds', () => {
  test('a plan with a kill switch and a hotfix lane has no defect', () => {
    release(plan(GOOD), 0);
    release(plan(GOOD, { rollback: 'halt-rollout, forward-fix' }), 0);
    release(plan([...GOOD, 'A store build cannot be rolled back']), 0);
    release(plan([...GOOD, 'Roll back the server API if the error rate rises']), 0);
  });

  test('the rollback field of a store plan takes a closed list, with an optional note', () => {
    for (const rollback of ['halt-rollout', 'forward-fix', 'halt-rollout, forward-fix, server-switch', 'halt-rollout; note: a store build cannot be rolled back, the flag turns the feature off']) {
      release(plan(GOOD, { rollback }), 0);
    }
    for (const rollback of ['Halt the rollout and roll back', 'Stop the rollout. Restore 2.3 for everyone', 'Halt the staged rollout, then re-upload the old AAB', 'Republish the previous APK to every user', 'halt-rollout, rollback', 'none', '', { action: 'halt-rollout' }]) {
      release(plan(GOOD, { rollback }), 1, /halt-rollout, forward-fix, server-switch/);
    }
    release(plan(GOOD, { rollback: 'halt-rollout; note: then roll back to 2.3' }), 1, /counts on a rollback/);
    release(plan(GOOD, { rollback: 'forward-fix; note: republish the previous APK' }), 1);
  });

  test('a denial after the word is no rollback step, unless the sentence then goes back', () => {
    for (const step of ['A rollback cannot be done on the App Store', 'Rollback of a store build does not exist', 'Il rollback non è disponibile sullo store', "Rolling back isn't possible"]) release(plan([...GOOD, step]), 0);
    release(plan([...GOOD, 'Rollback: not possible on the store, so reinstall the previous APK by hand']), 1);
  });

  test('past the day the rules expire the answer is 2', () => {
    listing({ [`${APPLE}/keywords.txt`]: 'a' }, 0);
    const r = expect('check-store-listing.mjs', { [`${APPLE}/keywords.txt`]: 'a' }, 2, /expired on 2027-01-30/, ['--on', '2027-01-31']);
    assert.ok(r);
    expect('check-store-listing.mjs', { [`${APPLE}/keywords.txt`]: 'a' }, 0, null, ['--on', '2027-01-30']);
  });

  test('a plan written in Italian is read the same way', () => {
    const good = ['Rilascio graduale su Google Play; l\'interruttore di spegnimento disattiva la funzione.', 'La correzione urgente è una nuova versione inviata alla revisione.'];
    release(plan([...good, 'Non esiste rollback di una build dello store', 'Senza rollback: si ferma la distribuzione']), 0);
    release(plan([...good, 'In caso di problemi torniamo alla versione precedente']), 1, /rollback/i);
    release(plan([...good, 'Ripristinare la build precedente su Play']), 1);
    release(plan([...good, 'Se il tasso di errore non scende, rollback']), 1);
  });

  test('a rollback step for a store build exits 1', () => {
    release(plan([...GOOD, 'Rollback to the previous version in Play Console']), 1, /rollback/i);
    release(plan([...GOOD, 'If the crash rate does not drop, roll back']), 1);
    release(plan(GOOD, { rollback: 'Roll back the app to 1.9.' }), 1);
    release(plan([...GOOD, 'Rollback: publish the previous one again, the API stays']), 1);
    release(plan([...GOOD, 'Downgrade the iOS app for affected users']), 1);
  });

  test('a plan.v2 task plan is read too', () => {
    const v2 = { schema: 'plan.v2', producedBy: 'x', goal: 'Ship the Android app', reuseSearch: [], tasks: [{ id: 't', title: 'Rollback the release', steps: [{ kind: 'run', description: 'kill switch and hotfix' }] }] };
    release(JSON.stringify(v2), 1);
  });

  test('a plan without a kill switch or a hotfix lane exits 1', () => {
    release(plan(['Upload the AAB']), 1, /kill switch/);
    release(plan(['Upload the AAB behind a kill switch']), 1, /hotfix/);
  });

  test('what is not a store release plan is not measured', () => {
    release('not json', 2);
    release('{"schema":"adr.v1"}', 2);
    release(JSON.stringify({ schema: 'plan.v1', goal: 'Deploy the service', waves: [] }), 2, /no store build/);
    release(JSON.stringify({ schema: 'plan.v1', goal: 'Deploy', waves: [{ id: 'w', gate: {}, tasks: [task('Roll back on error')] }] }), 1, /rollback/i, ['--store']);
    assert.equal(run('check-release-plan.mjs', ['/no/such/plan.json']).code, 2);
  });
});
