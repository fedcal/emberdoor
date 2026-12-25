/**
 * The analysis of one task, and the development from an approved one (slice K2 of docs/requirements/app-tasks-plan.md).
 * No model runs here: what agents do with these texts is measured by skills/analyse-task/scripts/measure.mjs, and has not been.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { DEPTHS, SECTIONS, analysisTeam, checkAnalysis, formOf, readAnalysis, touchesIn } from '../lib/task-analysis.mjs';
import { loadTeamRules, pluginsHere, proposeTeam } from '../lib/task-team.mjs';
import { ANALYSIS_EN, BROKEN, withTouches } from './task-playbook-fixtures.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(CORE, '..', '..');
const rules = loadTeamRules();
const installed = pluginsHere({ pluginsDir: path.dirname(CORE), enabled: 'all' });
const interfaces = fs.readFileSync(path.join(REPO, 'docs/requirements/app-tasks-interfaces.md'), 'utf8').replaceAll('\r\n', '\n');
const block = (label) => JSON.parse(interfaces.split(`\`\`\`json ${label}\n`)[1].split('\n```')[0]);

/* ------------------------------------------------------------------ the table of what the task touches */

const CASES = path.join(CORE, 'test/fixtures/task-touches.json');
const APP = path.join(REPO, 'desktop/src/core/tasks/analysis.mjs');
const noT7 = (file) => (fs.existsSync(file) ? false : 'slice T7 is not joined to this branch yet');

const allAreas = (some) => Object.fromEntries(Object.keys(rules.areas).map((a) => [a, some[a] ?? { answer: 'not-known', point: null }]));

test('the table is read as in the cases that the app shares', { skip: noT7(CASES) }, () => {
  const { cases } = JSON.parse(fs.readFileSync(CASES, 'utf8'));
  assert.ok(cases.length > 20);
  for (const { name, text, problem, touches } of cases) {
    const found = touchesIn(text.join('\n'));
    assert.deepEqual([found.problem, found.touches], [problem, allAreas(touches)], name);
  }
});

const table = (...rows) => ['<!-- emberdoor:touches -->', '| Area | Answer | Where | Made with |', '|---|---|---|---|', ...rows].join('\n');

describe('the table of what a task touches', () => {
  test('gives the sixteen areas, as they are written', () => {
    const { problem, touches } = touchesIn(`# A\n\n${table('| `code` | `yes` | C1; `src/a.py` | `python` |', '| `customer-data` | `no` | `src/people` | |')}\n\nAfter.`);
    assert.equal(problem, null);
    assert.deepEqual(touches, allAreas({ code: { answer: 'yes', point: 'C1; `src/a.py`', kinds: ['python'] }, 'customer-data': { answer: 'no', point: '`src/people`' } }));
  });
  test('a no that lets somebody go needs a place, and one name', () => {
    assert.equal(touchesIn(table('| `code` | `no` | | |')).touches.code.answer, 'not-known');
    assert.equal(touchesIn(table('| `code` | `no` | `src` | |', '| `co\u200bde` | `yes` | C1 | |')).touches.code.answer, 'not-known');
    assert.equal(touchesIn(table('| `code` | `no` | `src` | |', '| Code | `no` | `src` | |')).touches.code.answer, 'not-known');
    assert.equal(touchesIn(table('| `code` | `no` | `src` | |', '| `payments` | `yes` | C1 | |')).touches.code.answer, 'no', 'a name that is plain and not ours is about nothing here');
  });
  test('what cannot be seen on the page is no table', () => {
    const row = '| `code` | `no` | `src` | |';
    for (const text of [`<!-- a note\n${table(row)}`, `~~~\n${table(row)}\n~~~`, `\`\`\`\`\n\`\`\`\n${table(row)}\n\`\`\`\``, table(row).replace('| Area', '    | Area'), table(row).replace('|---|---|---|---|', '|---|---|---|')]) {
      assert.equal(touchesIn(text).problem, 'no-table', text);
      assert.equal(touchesIn(text).touches.code.answer, 'not-known');
    }
  });
  test('the rule of K3 finds nothing to correct in what this reader gives', () => {
    const { touches } = touchesIn(table('| `code` | `yes` | C1 | `python` |', '| `customer-data` | `no` | | |', '| `screens` | `Yes` | C1 | |'));
    const proposal = proposeTeam({ touches }, { rules, installed });
    assert.deepEqual([proposal.notUnderstood, proposal.doubts, proposal.customersData], [[], [], 'not-known']);
  });
});

/* ------------------------------------------------------------------ the document */

describe('the document', () => {
  test('has the twelve parts of the app, with the same names', { skip: noT7(APP) }, async () => {
    const app = await import(pathToFileURL(APP));
    assert.deepEqual(SECTIONS, app.SECTIONS);
  });
  test('a new form lacks everything, in both languages', () => {
    for (const language of ['en', 'it']) {
      const form = formOf({ language, key: 'PRE-70', depth: 'full', commit: 'a'.repeat(40) });
      const read = readAnalysis(form, { language });
      assert.deepEqual(read.missing, [...SECTIONS.map(({ id }) => `section:${id}`), 'no-conditions:']);
      assert.deepEqual(read.touches, allAreas({}), 'every row begins as not known');
      assert.match(form, language === 'it' ? /^> Misura: completa\. Letto al commit `a{40}`\.$/m : /^> Depth: full\. Read at commit `a{40}`\.$/m);
    }
  });
  test('a whole one lacks nothing and asks nothing', () => {
    assert.deepEqual(checkAnalysis(ANALYSIS_EN, { language: 'en' }), []);
  });
  test('the app agrees: the form, a whole one, and what each lacks', { skip: noT7(APP) }, async () => {
    const app = await import(pathToFileURL(APP));
    for (const [language, text] of [['en', ANALYSIS_EN], ['en', formOf({ language: 'en', key: 'PRE-70', depth: 'short', commit: null })], ['it', formOf({ language: 'it', key: 'PRE-70', depth: 'deep', commit: null })], ...BROKEN.map(([, broken]) => ['en', broken])]) {
      const [here, there] = [readAnalysis(text, { language }), app.readAnalysis(text, { language })];
      assert.equal(there.ok, true);
      assert.deepEqual([here.missing, here.open.length, here.touches], [there.missing, there.open.length, there.touches.touches], text.slice(0, 200));
    }
  });
  for (const [what, text, expected] of BROKEN) {
    test(`named: ${what}`, () => assert.deepEqual(checkAnalysis(text, { language: 'en' }), expected));
  }
  test('more than five questions are too many, answered or not', () => {
    const asking = (n) => ANALYSIS_EN.replace('- [x] May', `${Array.from({ length: n }, (_, i) => `- [x] Question ${i}? Yes.`).join('\n')}\n- [x] May`);
    assert.deepEqual(checkAnalysis(asking(4), { language: 'en' }), []);
    assert.deepEqual(checkAnalysis(asking(5), { language: 'en' }), ['too-many-questions:6']);
  });
  test('a yes without a place is named, because the text of the task alone is not evidence', () => {
    assert.deepEqual(checkAnalysis(withTouches('| `screens` | `yes` | | |'), { language: 'en' }), ['yes-without-a-place:screens']);
  });
});

/* ------------------------------------------------------------------ who works on the analysis */

describe('who works on the analysis', () => {
  test('is what interface 3.3 says for each depth', () => {
    const line = interfaces.split('\n').join(' ').match(/`full` and `deep`: (.*?)\. `short`: the same without the (.*?);/);
    const names = (text) => text.replaceAll(' and the ', ', ').replaceAll(/\s+/g, ' ').split(', ').map((n) => n.toLowerCase().replaceAll(' ', '-')).sort();
    const of = (depth) => analysisTeam(depth, { rules, installed }).map(({ id }) => id.split(':')[1]).sort();
    assert.deepEqual(DEPTHS, ['short', 'full', 'deep']);
    assert.deepEqual(of('full'), names(line[1]));
    assert.deepEqual(of('deep'), of('full'));
    assert.deepEqual(of('short'), of('full').filter((n) => !names(line[2]).includes(n)));
  });
  test('security is in every depth, and each one is a shipped agent', () => {
    for (const depth of DEPTHS) {
      const team = analysisTeam(depth, { rules, installed });
      assert.ok(team.some(({ id }) => id === 'emberdoor-dev:security-architect'));
      assert.ok(team.every(({ does, available }) => does && available === 'yes'), JSON.stringify(team));
    }
  });
  test('one that is not there keeps its place, and nobody takes it', () => {
    const without = installed.filter(({ plugin }) => plugin !== 'emberdoor-economics');
    const cost = analysisTeam('short', { rules, installed: without }).find(({ id }) => id.endsWith(':cost-engineer'));
    assert.equal(cost.available, 'not-installed');
  });
  test('the program of K3 gives it to the app', () => {
    const ask = (depth) => spawnSync(process.execPath, [path.join(CORE, 'scripts/task-team.mjs')], { input: JSON.stringify({ ask: 'analysis-team', depth }), encoding: 'utf8', cwd: REPO });
    const { status, stdout } = ask('short');
    assert.equal(status, 0, stdout);
    const answer = JSON.parse(stdout);
    assert.deepEqual([answer.format, answer.agents.length, Object.keys(answer.agents[0])], [1, 6, ['id', 'does', 'available']]);
    assert.equal(ask('constructor').status, 2);
  });
});
