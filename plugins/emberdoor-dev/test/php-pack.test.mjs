/** The PHP review pack (ROADMAP M104), on what php -l and PHPStan really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, readPack, readRecording, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);

test('what PHPStan reports is found where it says, also behind the output of a bootstrap file', { skip: NO_STAND_IN }, () => {
  for (const name of ['faulty', 'noisy']) {
    const r = replay('php', name);
    assert.deepEqual([r.code, r.findings.map((f) => f.slice(0, 2)), r.unchanged], [1, [['medium', 'src/Price.php:14'], ['medium', 'src/Price.php:9']], true], name);
  }
  assert.deepEqual(replay('php', 'trait').findings.map((f) => f[1]), ['src/T.php:9'], 'a message in a trait names the class too');
});

test('clean code is 0, and the project is as it was', { skip: NO_STAND_IN }, () => {
  const r = replay('php', 'clean');
  assert.deepEqual([r.code, r.item('syntax').status, r.item('phpstan').status, r.unchanged], [0, 'clean', 'clean', true]);
  assert.match(r.said, /php runs code of this project: PHPStan loads the Composer autoloader/);
});

test('a file PHP cannot read and a deprecated form are named by php -l', { skip: NO_STAND_IN }, () => {
  const places = replay('php', 'broken').findings.map((f) => f.slice(0, 2));
  assert.ok(places.some(([severity, place]) => severity === 'high' && place === 'src/Broken.php:4'), JSON.stringify(places));
  assert.ok(places.some(([, place]) => place === 'src/Old.php:3'));
});

test('PHPStan with no file, a wrong configuration or no installation is could-not-measure, with the reason', { skip: NO_STAND_IN }, () => {
  const why = { 'all-excluded': /found no file to analyse/, 'wrong-config': /Invalid configuration: Unexpected item .*levle/, 'not-installed': /not in vendor\/bin/ };
  for (const [name, reason] of Object.entries(why)) {
    const r = replay('php', name);
    assert.deepEqual([r.code, r.item('syntax').status], [2, 'clean'], name);
    assert.match(r.item('phpstan').why, reason, name);
  }
});

test('a project without PHPStan gets php -l only, and the pack says so', { skip: NO_STAND_IN }, () => {
  const r = replay('php', 'no-phpstan');
  assert.deepEqual([r.code, r.item('syntax').status], [0, 'clean']);
  assert.notEqual(r.item('phpstan').status, 'clean');
  assert.ok(readPack('php').boundary.notCovered.some((l) => /does not have PHPStan/.test(l)));
});

const RECORDED = readRecording('php');
/** The recording with another answer to the last run of a case. */
const told = (name, change) => {
  const doc = structuredClone(RECORDED);
  const runs = doc.cases[name].runs;
  Object.assign(runs.at(-1), change(runs.at(-1)));
  return doc;
};

test('an answer that does not add up is never clean', { skip: NO_STAND_IN }, () => {
  const cases = [
    [(r) => ({ stdout: r.stdout.replace('"file_errors":0', '"file_errors":3') }), /counted 3 and 0 could be read/],
    [() => ({ stdout: '' }), /could not do its work/],
    [() => ({ stdout: '{"totals":{"errors":1,"file_errors":0},"files":{},"errors":["Child process error"]}', code: 1 }), /stopped: Child process error/],
    [() => ({ stderr: 'Result is incomplete because of severe errors.' }), /incomplete/],
    [() => ({ code: 255 }), /could not do its work/],
    [() => ({ code: 1 }), /named none/],
  ];
  for (const [change, why] of cases) {
    const r = replay('php', 'clean', told('clean', change));
    assert.equal(r.code, 2, String(why));
    assert.match(r.item('phpstan').why, why);
  }
});

test('an older php -l that reads the first file only is asked for each', { skip: NO_STAND_IN }, () => {
  const doc = structuredClone(RECORDED);
  const [all, ...rest] = doc.cases.broken.runs;
  const flags = all.args.slice(0, -3);
  const one = (file, stdout, code = 0) => ({ ...all, args: [...flags, file], stdout, code });
  const missing = '\nParse error: Unclosed in src/Broken.php on line 4\nErrors parsing src/Broken.php\n';
  doc.cases.broken.runs = [{ ...all, stdout: missing }, one('src/Broken.php', missing, 255), one('src/Old.php', 'No syntax errors detected in src/Old.php\n'), one('src/Price.php', ''), ...rest];
  const r = replay('php', 'broken', doc);
  assert.equal(r.code, 2);
  assert.match(r.item('syntax').why, /php -l gave no answer for src\/Price\.php/);
  assert.equal(r.findings.filter((f) => f[1] === 'src/Broken.php:4' && f[2] === 'Parse error').length, 1, 'counted once');
});

test('no PHP file, or no PHP, cannot be told', () => {
  if (!NO_STAND_IN) assert.match(replay('php', 'no-source').item('syntax').why, /no PHP file to read/);
  const r = withoutTools('php', 'clean');
  assert.equal(r.code, 2);
  for (const id of ['syntax', 'phpstan']) assert.match(r.item(id).why, /php is not on PATH/);
});
