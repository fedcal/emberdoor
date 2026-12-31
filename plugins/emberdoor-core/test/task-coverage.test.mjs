// Real-task coverage (ROADMAP §2.2, M11): `node scripts/task-coverage.mjs [<plugin>...]` reads each
// plugin's references/tasks.json and prints covered/total. Exit 0 when every catalogue is sound, 1
// when an entry points at an asset or test that does not exist (or breaks a rule), 2 when there is
// nothing it can measure. Every test builds a throwaway tree, except the two that read the real
// emberdoor-business catalogue — and those never write to it.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { assessPlugin, taskCoverage, formatReport, CATALOGUE_REL } from '../../../scripts/lib/task-coverage.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'task-coverage.mjs');

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (prefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); temps.push(d); return d; };

const covered = (over = {}) => ({
  id: 'lint-roles', title: 'Lint role files', driver: 'R', source: 'references/evidence.md',
  covered: true, assets: [{ type: 'check', path: 'scripts/lint.mjs' }], tests: ['test/lint.test.mjs'], ...over,
});
const uncovered = (over = {}) => ({
  id: 'grade-claims', title: 'Grade claims', driver: 'H', source: 'references/evidence.md',
  covered: false, reason: 'skill only; no fixture test', assets: [{ type: 'skill', path: 'skills/grade/SKILL.md' }], ...over,
});
const catalogue = (tasks, over = {}) => JSON.stringify({ plugin: 'emberdoor-demo', updated: '2026-11-30', tasks, ...over });

/** A repository with one plugin, emberdoor-demo, whose catalogue is sound unless a test breaks it. */
function repo(files = {}) {
  const root = tmp('task-coverage-');
  const base = {
    'plugins/emberdoor-demo/scripts/lint.mjs': 'process.exit(0);\n',
    'plugins/emberdoor-demo/test/lint.test.mjs': "test('x', () => run('scripts/lint.mjs'));\n",
    'plugins/emberdoor-demo/skills/grade/SKILL.md': '---\nname: grade\n---\n',
    [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: catalogue([covered(), uncovered()]),
    'plugins/emberdoor-other/.keep': '',
  };
  for (const [rel, body] of Object.entries({ ...base, ...files })) {
    if (body === null) continue;
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  return root;
}

const cli = (root, ...args) => {
  const r = spawnSync(process.execPath, [SCRIPT, ...(root ? ['--root', root] : []), ...args], { encoding: 'utf8' });
  assert.equal(r.error, undefined);
  return { code: r.status, out: r.stdout, err: r.stderr };
};

describe('assessPlugin', () => {
  test('a sound catalogue is measured: covered/total and the R/H split', () => {
    const r = assessPlugin(path.join(repo(), 'plugins'), 'emberdoor-demo');
    assert.equal(r.status, 'measured');
    assert.deepEqual([r.covered, r.total], [1, 2]);
    assert.deepEqual(r.byDriver, { R: { covered: 1, total: 1 }, H: { covered: 0, total: 1 } });
    assert.deepEqual(r.errors, []);
  });

  test('EXIT CRITERION shape: a covered task whose script was deleted is an error naming the path', () => {
    const r = assessPlugin(path.join(repo({ 'plugins/emberdoor-demo/scripts/lint.mjs': null }), 'plugins'), 'emberdoor-demo');
    assert.equal(r.status, 'measured');
    assert.ok(r.errors.some((e) => e.includes('scripts/lint.mjs') && e.includes('does not exist')), r.errors.join('\n'));
  });

  test('a check is named without its ending in quotes, as a test calls it: the bare word does not count', () => {
    const task = covered({ assets: [{ type: 'check', path: 'registers/services.json' }] });
    const errors = (body) => assessPlugin(path.join(repo({
      'plugins/emberdoor-demo/registers/services.json': '{}', 'plugins/emberdoor-demo/test/lint.test.mjs': body,
      [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: catalogue([task]),
    }), 'plugins'), 'emberdoor-demo').errors;
    assert.deepEqual(errors("test('x', () => check('services'));\n"), []);
    assert.deepEqual(errors("test('x', () => read('registers/services.json'));\n"), []);
    assert.match(errors("test('x', () => check('services-old'));\n").join(), /mention none of its assets/);
    assert.match(errors("test('x', () => say('nothing of our services'));\n").join(), /mention none of its assets/);
  });

  test('a deleted test is an error', () => {
    const r = assessPlugin(path.join(repo({ 'plugins/emberdoor-demo/test/lint.test.mjs': null }), 'plugins'), 'emberdoor-demo');
    assert.ok(r.errors.some((e) => e.includes('test/lint.test.mjs') && e.includes('does not exist')), r.errors.join('\n'));
  });

  test('an uncovered task pointing at a deleted asset is still an error: a dangling pointer is a dangling pointer', () => {
    const r = assessPlugin(path.join(repo({ 'plugins/emberdoor-demo/skills/grade/SKILL.md': null }), 'plugins'), 'emberdoor-demo');
    assert.ok(r.errors.some((e) => e.includes('skills/grade/SKILL.md')), r.errors.join('\n'));
  });

  const broken = [
    ['an uncovered task without a reason', [covered(), uncovered({ reason: '' })], /needs a reason/],
    ['a covered task with no test', [covered({ tests: [] })], /needs at least one test/],
    ['a covered task with no countable asset', [covered({ assets: [{ type: 'agent', path: 'scripts/lint.mjs' }] })], /check or skill/],
    ['a covered task backed only by a hook (strict §2.2: checks and skills only)', [covered({ assets: [{ type: 'hook', path: 'scripts/lint.mjs' }] })], /check or skill/],
    ['a covered task whose test never mentions the asset', [covered()], /mention none of its assets/, { 'plugins/emberdoor-demo/test/lint.test.mjs': '// nothing\n' }],
    ['a driver other than R or H', [covered({ driver: 'X' })], /driver must be R or H/],
    ['a task without a source', [covered({ source: ' ' })], /source/],
    ['a duplicate id', [covered(), covered()], /duplicate id/],
    ['an id that is not kebab-case', [covered({ id: 'Lint Roles' })], /kebab-case/],
    ['an unknown key (a typo is not silently ignored)', [covered({ coverd: true })], /unknown key "coverd"/],
    ['covered that is not a boolean', [covered({ covered: 'yes' })], /covered must be true or false/],
    ['an asset type outside the list', [covered({ assets: [{ type: 'doc', path: 'scripts/lint.mjs' }] })], /type must be one of/],
    ['an asset path that leaves the plugin', [covered({ assets: [{ type: 'check', path: '../emberdoor-other/.keep' }] })], /inside the plugin/],
    ['an absolute asset path', [covered({ assets: [{ type: 'check', path: '/etc/passwd' }] })], /inside the plugin/],
    ['a covered task carrying a reason', [covered({ reason: 'why' })], /reason only belongs/],
  ];
  for (const [label, tasks, expected, extra = {}] of broken) {
    test(`rejects ${label}`, () => {
      const root = repo({ [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: catalogue(tasks), ...extra });
      const r = assessPlugin(path.join(root, 'plugins'), 'emberdoor-demo');
      assert.equal(r.status, 'measured');
      assert.ok(r.errors.some((e) => expected.test(e)), r.errors.join('\n') || '(no errors)');
    });
  }

  test('a catalogue naming another plugin is an error', () => {
    const root = repo({ [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: catalogue([covered()], { plugin: 'emberdoor-x' }) });
    assert.ok(assessPlugin(path.join(root, 'plugins'), 'emberdoor-demo').errors.some((e) => /names plugin "emberdoor-x"/.test(e)));
  });

  const unmeasurable = [
    ['no catalogue', { [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: null }, 'no-catalogue'],
    ['unparseable JSON', { [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: '{ nope' }, 'could-not-measure'],
    ['tasks is not an array', { [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: catalogue('all') }, 'could-not-measure'],
    ['an empty task list', { [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: catalogue([]) }, 'could-not-measure'],
    ['a JSON array at the top', { [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: '[]' }, 'could-not-measure'],
  ];
  for (const [label, files, status] of unmeasurable) {
    test(`${label} -> ${status}`, () => {
      const r = assessPlugin(path.join(repo(files), 'plugins'), 'emberdoor-demo');
      assert.equal(r.status, status);
    });
  }

  test('a catalogue with a UTF-8 BOM and CRLF line endings still reads', () => {
    const body = `﻿${catalogue([covered(), uncovered()], {}).replace(/,/g, ',\r\n')}`;
    const r = assessPlugin(path.join(repo({ [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: body }), 'plugins'), 'emberdoor-demo');
    assert.equal(r.status, 'measured');
    assert.deepEqual(r.errors, []);
  });

  test('a plugin that does not exist -> could-not-measure', () => {
    assert.equal(assessPlugin(path.join(repo(), 'plugins'), 'emberdoor-nope').status, 'could-not-measure');
  });
});

describe('taskCoverage: the exit code', () => {
  test('0 for a sound catalogue', () => assert.equal(taskCoverage({ root: repo(), plugins: ['emberdoor-demo'] }).exitCode, 0));
  test('1 for a dangling pointer', () => {
    assert.equal(taskCoverage({ root: repo({ 'plugins/emberdoor-demo/scripts/lint.mjs': null }), plugins: ['emberdoor-demo'] }).exitCode, 1);
  });
  test('2 for a named plugin without a catalogue', () => {
    assert.equal(taskCoverage({ root: repo(), plugins: ['emberdoor-other'] }).exitCode, 2);
  });
  test('2 wins over 1: an incomplete verdict is not reported as a complete one', () => {
    const root = repo({ 'plugins/emberdoor-demo/scripts/lint.mjs': null });
    assert.equal(taskCoverage({ root, plugins: ['emberdoor-demo', 'emberdoor-other'] }).exitCode, 2);
  });
  test('with no plugin named, a plugin without a catalogue is listed, not failed', () => {
    const r = taskCoverage({ root: repo() });
    assert.equal(r.exitCode, 0);
    assert.deepEqual(r.results.map((x) => [x.plugin, x.status]), [['emberdoor-demo', 'measured'], ['emberdoor-other', 'no-catalogue']]);
  });
  test('with no plugin named and no catalogue anywhere -> 2', () => {
    assert.equal(taskCoverage({ root: repo({ [`plugins/emberdoor-demo/${CATALOGUE_REL}`]: null }) }).exitCode, 2);
  });
  test('a root without plugins/ -> 2', () => {
    assert.equal(taskCoverage({ root: tmp('empty-') }).exitCode, 2);
  });
});

describe('formatReport', () => {
  test('prints covered/total, the percentage and the R/H split; "no catalogue" is not 0/0', () => {
    const text = formatReport(taskCoverage({ root: repo() }).results).join('\n');
    assert.match(text, /emberdoor-demo\s+1\/2 covered \(50%\)\s+R 1\/1 · H 0\/1/);
    assert.match(text, /emberdoor-other\s+no catalogue/);
    assert.doesNotMatch(text, /emberdoor-other\s+0\/0/);
  });
});

describe('the CLI', () => {
  test('EXIT CRITERION: `node scripts/task-coverage.mjs emberdoor-business` prints covered/total and exits 0', () => {
    const r = cli(null, 'emberdoor-business');
    assert.equal(r.code, 0, r.out + r.err);
    const { tasks } = JSON.parse(fs.readFileSync(path.join(REPO, 'plugins', 'emberdoor-business', CATALOGUE_REL), 'utf8'));
    assert.ok(r.out.replace(/ +/g, ' ').includes(`emberdoor-business ${tasks.filter((t) => t.covered).length}/${tasks.length} covered`), r.out);
    assert.equal(r.err, '');
  });

  test('EXIT CRITERION: the real catalogue with one of its scripts deleted exits 1, naming the script', () => {
    const root = tmp('task-coverage-real-');
    fs.cpSync(path.join(REPO, 'plugins', 'emberdoor-business'), path.join(root, 'plugins', 'emberdoor-business'), { recursive: true });
    fs.rmSync(path.join(root, 'plugins', 'emberdoor-business', 'scripts', 'review-due.mjs'));
    const r = cli(root, 'emberdoor-business');
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.out, /scripts\/review-due\.mjs.*does not exist/);
  });

  test('exit 2 for a plugin with no catalogue, with the reason printed', () => {
    const r = cli(repo(), 'emberdoor-other');
    assert.equal(r.code, 2);
    assert.match(r.out, /emberdoor-other\s+no catalogue/);
  });

  test('exit 2 for unusable arguments', () => {
    assert.equal(cli(repo(), '--root').code, 2);
    assert.equal(cli(repo(), '--bogus').code, 2);
  });

  test('--help exits 0 and prints usage', () => {
    const r = cli(null, '--help');
    assert.equal(r.code, 0);
    assert.match(r.out, /usage: node scripts\/task-coverage\.mjs/);
  });
});

describe('what counts as a mention: only what a run executes', () => {
  const NAMED = /mention none of its assets/;
  const errors = (body) => assessPlugin(path.join(repo({ 'plugins/emberdoor-demo/test/lint.test.mjs': body }), 'plugins'), 'emberdoor-demo').errors.join('\n');
  const LIVE = "test('other', () => {});\n";

  for (const [what, body] of [
    ['a line comment', `${LIVE}// run('lint') and scripts/lint.mjs\n`],
    ['a block comment', `${LIVE}/* run('lint')\n * scripts/lint.mjs */\n`],
    ['a comment after code that holds slashes and quotes', `test('other', () => { ok('http://x', /['"]\\/\\//, a / b); }); // scripts/lint.mjs\n`],
    ['test.skip', `${LIVE}test.skip('x', () => run('lint'));\n`],
    ['test.todo', `${LIVE}test.todo('lint');\n`],
    ['skip: true', `${LIVE}test('x', { skip: true }, () => { run('lint'); });\n`],
    ['skip with a sentence', `${LIVE}test('x', { timeout: 5, skip: 'later, perhaps' }, () => { run('lint'); });\n`],
    ['a test inside a skipped group', `${LIVE}describe.skip('g', () => { test('x', () => { run('lint'); }); });\n`],
    ['a title', `${LIVE}test('lint', () => {});\ndescribe('scripts/lint.mjs', () => {});\n`],
    ['a title made of parts', "test(`${a} of scripts/lint.mjs ${b}`, () => {});\n"],
    ['a file with every test skipped, whatever it names outside them', "const S = 'scripts/lint.mjs';\ntest.skip('x', () => run(S));\n"],
    ['a file with no test', "run('lint');\n"],
  ]) test(`not ${what}`, () => assert.match(errors(body), NAMED));

  for (const [what, body] of [
    ['a call in a live test', "test('x', () => run('lint'));\n"],
    ['a constant beside a live test', "const S = join('scripts', 'lint.mjs');\ntest('x', () => run(S));\n"],
    ['a template', "test('x', () => run(`${root}/scripts/lint.mjs`));\n"],
    ['a test skipped on one system only', "test('x', { skip: process.platform === 'win32' && 'no links there' }, () => run('lint'));\n"],
    ['a test beside a skipped one', "test.skip('y', () => { a('}) lint'); });\ntest('x', () => run('lint'));\n"],
    ['a test after a text that looks like a comment or a skip', "test('x', () => { ok('/* { skip: true }, ', '//'); run('lint'); });\n"],
  ]) test(`yes ${what}`, () => assert.equal(errors(body), ''));
});
