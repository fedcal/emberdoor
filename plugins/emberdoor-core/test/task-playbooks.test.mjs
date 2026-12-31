/**
 * The analysis of one task, and the development from an approved one (slice K2 of docs/requirements/app-tasks-plan.md).
 * No model runs here: what agents do with these texts is measured by skills/analyse-task/scripts/measure.mjs, and has not been.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { DEPTHS, SECTIONS, analysisTeam, checkAnalysis, formOf, readAnalysis, touchesIn } from '../lib/task-analysis.mjs';
import { loadTeamRules, pluginsHere, proposeTeam } from '../lib/task-team.mjs';
import { ANALYSIS_EN, BROKEN, GROUP, PEOPLE, answerOf, choiceOf, digestOf, projectIn, withTouches } from './task-playbook-fixtures.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(CORE, '..', '..');
const rules = loadTeamRules();
const installed = pluginsHere({ pluginsDir: path.dirname(CORE), enabled: 'all' });
const interfaces = fs.readFileSync(path.join(REPO, 'docs/requirements/app-tasks-interfaces.md'), 'utf8').replaceAll('\r\n', '\n');

/* ------------------------------------------------------------------ the table of what the task touches */

const CASES = path.join(CORE, 'test/fixtures/task-touches.json');
const APP = path.join(REPO, 'desktop/src/core/tasks/analysis.mjs');

const allAreas = (some) => Object.fromEntries(Object.keys(rules.areas).map((a) => [a, some[a] ?? { answer: 'not-known', point: null }]));

test('the table is read as in the cases that the app shares', () => {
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
  test('has the twelve parts of the app, with the same names', async () => {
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
  test('the app agrees: the form, a whole one, and what each lacks', async () => {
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

/* ------------------------------------------------------------------ the first step of the development */

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'k2-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
fs.mkdirSync(path.join(temp, 'home/.claude'), { recursive: true });
fs.writeFileSync(path.join(temp, 'home/.claude/settings.json'), JSON.stringify({ enabledPlugins: Object.fromEntries(Object.keys(rules.departments).map((d) => [`${d}@x`, true])) }));
const HOME = path.join(temp, 'home');
const env = { ...process.env, HOME, USERPROFILE: HOME, CLAUDE_CONFIG_DIR: '', EMBERDOOR_TASK_ORDER: '' };
const START = path.join(CORE, 'skills/develop-task/scripts/start.mjs');
function start(root, args = ['PRE-70'], more = {}) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [START, ...args], { cwd: root, encoding: 'utf8', env: { ...env, ...more } });
  assert.equal(stderr, '');
  const answer = JSON.parse(stdout);
  return { status, answer, why: answer.why.map(({ id }) => id) };
}

const AT = 'docs/tasks/PRE-70/';
const APPROVED = { [`${AT}analysis.md`]: ANALYSIS_EN, [`${AT}approvals/1.json`]: answerOf(ANALYSIS_EN) };
let count = 0;
/** A project where Bo said yes, and then `files` were committed. */
function project(files = {}, main = { '.emberdoor/tasks.json': GROUP }) {
  const made = projectIn(temp, `p${count += 1}`);
  made.onMain(main);
  made.commit({ ...APPROVED, ...files });
  return made;
}

describe('the first step of the development', () => {
  test('an approved analysis starts, with the team worked out from its facts', () => {
    const { root } = project();
    const { status, answer } = start(root, ['PRE-70', '--phase', 'code']);
    assert.deepEqual([status, answer.state, answer.phase, answer.agents], [0, 'ready', 'code', ['emberdoor-dev:python-engineer']]);
    assert.deepEqual([answer.analysis.path, answer.approval.file, answer.approval.by], [`${AT}analysis.md`, `${AT}approvals/1.json`, PEOPLE.BO]);
    assert.match(answer.wave, /^PRE-70-code-\d{8}T\d{6}Z$/);
    assert.deepEqual(answer.notChecked.map(({ id }) => id), ['task-text', 'main-branch', 'who-worked'], 'what it cannot see is said, not left out');
    assert.ok(answer.phases.checks.includes('emberdoor-dev:appsec-reviewer'));
    assert.deepEqual([start(root, ['PRE-70', '--phase', 'documents']).status, start(root, ['PRE-70', '--phase', 'documents']).why], [1, ['nobody-in-this-phase']]);
  });
  test('a phase that writes gets the form of the proofs, with nothing left to type but the proofs', () => {
    const { root } = project();
    const { proofs } = start(root, ['PRE-70', '--phase', 'tests']).answer;
    assert.deepEqual(proofs, { file: `${AT}proofs.json`, form: {
      schema: 'task-proofs.v1', producedBy: 'develop-task', task: 'PRE-70', analysis: { version: 1, document: digestOf(ANALYSIS_EN) },
      conditions: [{ id: 'C1', proofs: [] }, { id: 'C2', proofs: [] }],
    } });
    assert.equal(start(root, ['PRE-70', '--phase', 'checks']).answer.proofs, undefined);
  });

  const later = (n, answer) => ({ [`${AT}approvals/${n}.json`]: answer });
  const yes = (more, subject) => answerOf(ANALYSIS_EN, more, subject);
  const STOPS = [
    ['nobody answered', { [`${AT}approvals/1.json`]: null }, 'no-approval'],
    ['one letter of the analysis changed after the yes', { [`${AT}analysis.md`]: ANALYSIS_EN.replace('A customer', 'a customer') }, 'analysis-changed'],
    ['the yes was taken back', later(2, yes({ answer: 'withdrawn' })), 'withdrawn'],
    ['10 comes after 9', { ...later(9, yes()), ...later(10, yes({ answer: 'withdrawn' })) }, 'withdrawn'],
    ['a no after the yes', later(2, yes({ answer: 'no' })), 'refused'],
    ['somebody who is not on the list', later(1, yes({ by: PEOPLE.ADA })), 'no-approval'],
    ['own work, in a group', later(1, yes({ ownWork: true })), 'no-approval'],
    ['a yes from tomorrow', later(1, yes({ at: '2099-01-01T00:00:00Z' })), 'no-approval'],
    ['the answer to another task', later(1, yes({}, { id: 'PRE-71' })), 'no-approval'],
    ['an answer that says two things', later(1, JSON.stringify(yes()).replace('"answer":"yes"', '"answer":"no","answer":"yes"')), 'no-approval'],
    ['an answer that is not JSON', later(1, 'yes'), 'no-approval'],
    ['no analysis', { [`${AT}analysis.md`]: null }, 'no-analysis'],
    ['two languages', { [`${AT}analisi.md`]: ANALYSIS_EN }, 'two-languages'],
    ['the team was chosen for another version', { [`${AT}team.json`]: choiceOf('another text', []) }, 'choice-of-another-version'],
    ['the team of another task', { [`${AT}team.json`]: choiceOf(ANALYSIS_EN, [], { task: 'PRE-71' }) }, 'choice-of-another-task'],
    ['a chosen team that cannot be read', { [`${AT}team.json`]: '{' }, 'choice-damaged'],
    ['a generic agent in the team', { [`${AT}team.json`]: choiceOf(ANALYSIS_EN, [{ agent: 'general-purpose', change: 'added' }]) }, 'choice-damaged'],
    ['the security check was taken out', { [`${AT}team.json`]: choiceOf(ANALYSIS_EN, [{ agent: 'emberdoor-dev:appsec-reviewer', change: 'removed' }]) }, 'locked'],
  ];
  for (const [what, files, expected] of STOPS) {
    test(`stops: ${what}`, () => {
      const found = start(project(files).root);
      assert.deepEqual([found.status, found.why, found.answer.agents, found.answer.handoff], [1, [expected], undefined, 'handoff.v2']);
    });
  }

  test('whoever is not in the lists cannot take the yes back, and who gave it always can', () => {
    assert.equal(start(project(later(2, yes({ answer: 'withdrawn', by: PEOPLE.ADA }))).root).status, 0);
    const two = { ...GROUP, approvers: { analysis: [PEOPLE.ADA] } };
    assert.deepEqual(start(project({}, { '.emberdoor/tasks.json': two }).root).why, ['no-approval']);
  });
  test('the lists are those of the main branch, never those of this one', () => {
    const mine = { ...GROUP, approvers: { analysis: [PEOPLE.ADA] } };
    assert.deepEqual(start(project({ '.emberdoor/tasks.json': mine, ...later(1, yes({ by: PEOPLE.ADA })) }).root).why, ['no-approval']);
    assert.deepEqual(start(project({ '.emberdoor/tasks.json': GROUP }, {}).root).why, ['nobody-may-approve']);
    assert.deepEqual(start(project({}, { '.emberdoor/tasks.json': { ...GROUP, approvers: { analysis: [] } } }).root).why, ['nobody-may-approve']);
    assert.deepEqual(start(project({}, { '.emberdoor/tasks.json': { ...GROUP, approvers: { analysis: 'all' } } }).root).why, ['rules-damaged']);
  });
  test('somebody who works alone may approve their own work', () => {
    const alone = { schema: 'task-rules.v1', members: [PEOPLE.BO], approvers: { analysis: [PEOPLE.BO] } };
    const { status, answer } = start(project(later(1, yes({ ownWork: true })), { '.emberdoor/tasks.json': alone }).root);
    assert.deepEqual([status, answer.approval.ownWork], [0, true]);
  });
  test('a withdrawal on the branch of the analysis stops a development that has begun', () => {
    const { root, git, commit } = project();
    git('checkout', '-q', '-b', 'analysis/PRE-70');
    commit(later(2, yes({ answer: 'withdrawn' })));
    const there = git('rev-parse', 'HEAD');
    git('checkout', '-q', 'feature/PRE-70');
    commit({ 'src/a.py': 'x = 1\n' });
    assert.deepEqual(start(root).why, ['withdrawn']);
    git('update-ref', 'refs/remotes/origin/analysis/PRE-70', there);
    git('branch', '-q', '-D', 'analysis/PRE-70');
    assert.deepEqual(start(root).why, ['withdrawn'], 'also when only the platform has it');
  });
  test('the version is the count of the commits that changed the document, and the approval names it', () => {
    const { root, commit, git } = project();
    commit({ [`${AT}analysis.md`]: `${ANALYSIS_EN}More.\n` });
    commit({ [`${AT}analysis.md`]: ANALYSIS_EN });
    assert.deepEqual(start(root).why, ['analysis-changed'], 'the text of version 1 came back as version 3');
    commit(later(2, yes({}, { version: 3 })));
    assert.deepEqual([start(root).status, start(root).answer.approval.version], [0, 3]);
    const all = git('rev-parse', 'HEAD');
    git('branch', '-q', 'analysis/PRE-70', all);
    git('checkout', '-q', '-B', 'feature/PRE-70', 'main');
    git('merge', '-q', '--no-ff', '-m', 'The analysis', 'analysis/PRE-70');
    assert.equal(start(root).status, 0, 'counted on the branch of the analysis, also when it was merged here');
    fs.writeFileSync(path.join(root, '.git/shallow'), `${all}\n`);
    assert.deepEqual([start(root).status, start(root).why], [2, ['history-not-read']]);
  });
  test('what is only on the disk counts for nothing', () => {
    const { root } = project({ [`${AT}approvals/1.json`]: null });
    fs.mkdirSync(path.join(root, AT, 'approvals'), { recursive: true });
    fs.writeFileSync(path.join(root, AT, 'approvals/1.json'), JSON.stringify(yes()));
    assert.deepEqual(start(root).why, ['no-approval']);
  });
  test('the main branch is no place to develop', () => {
    const { root, git } = project();
    git('checkout', '-q', '-B', 'main');
    assert.deepEqual(start(root).why, ['on-the-main-branch']);
  });

  const GO = ANALYSIS_EN.replace('| `python` |', '| `go` |');
  const inGo = (changes) => ({ [`${AT}analysis.md`]: GO, ...later(1, answerOf(GO)), ...(changes ? { [`${AT}team.json`]: choiceOf(GO, changes) } : {}) });
  test('code without a specialist is a named gap, and starts only with the one that a person chose, on record', () => {
    const open = start(project(inGo()).root);
    assert.deepEqual([open.status, open.why], [1, ['no-writer']]);
    assert.match(open.answer.why[0].text, /\bgo\b/);
    const { status, answer } = start(project(inGo([{ agent: 'emberdoor-dev:python-engineer', change: 'stands-in', kind: 'go', specialist: 'no' }])).root, ['PRE-70', '--phase', 'code']);
    assert.equal(status, 0);
    assert.deepEqual(answer.standIns, [{ agent: 'emberdoor-dev:python-engineer', kind: 'go', specialist: 'no', chosenBy: PEOPLE.ADA, at: '2026-12-25T09:40:00Z', tests: answer.standIns[0].tests, reads: 'emberdoor-workflow:code-reviewer' }]);
    assert.ok(answer.phases.checks.includes('emberdoor-workflow:code-reviewer'));
  });
  test('a plugin that is off is named, and nobody takes the place of its agents', () => {
    const none = path.join(temp, 'none');
    fs.mkdirSync(path.join(none, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(none, '.claude/settings.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-core@x': true } }));
    const found = start(project().root, ['PRE-70'], { HOME: none, USERPROFILE: none });
    assert.equal(found.status, 1);
    assert.deepEqual([...new Set(found.why)], ['not-available']);
  });

  test('in a run of the app the task and the folder are those of the order', () => {
    const { root } = project();
    const order = (more = {}) => ({ EMBERDOOR_TASK_ORDER: JSON.stringify({ v: 1, task: 'PRE-70', run: 'run-1', folder: root, ...more }) });
    assert.equal(start(temp, ['--phase', 'tests'], order()).answer.task, 'PRE-70');
    assert.equal(start(temp, ['PRE-71'], order()).status, 2);
    assert.equal(start(root, ['PRE-70'], { EMBERDOOR_TASK_ORDER: '{' }).status, 2);
  });
  test('what nobody could judge is 2, and never a yes', () => {
    const { root, git } = project();
    for (const args of [[], ['../PRE-70'], ['PRE-70', '--phase', 'release'], ['PRE-70', '--yes'], ['PRE-70', 'PRE-71']]) assert.equal(start(root, args).status, 2, args.join(' '));
    assert.equal(start(temp).status, 2, 'no repository');
    git('symbolic-ref', '-d', 'refs/remotes/origin/HEAD');
    assert.deepEqual([start(root).status, start(root).why], [2, ['no-main-branch']]);
  });
});

/* ------------------------------------------------------------------ the first step of the analysis, and its check */

describe('the scripts of the analysis', () => {
  const script = (name) => path.join(CORE, 'skills/analyse-task/scripts', name);
  const go = (name, args, root, more = {}) => spawnSync(process.execPath, [script(name), ...args], { cwd: root, encoding: 'utf8', env: { ...env, ...more } });
  const begin = (root, ...args) => { const { status, stdout } = go('begin.mjs', ['PRE-70', ...args], root); return { status, answer: JSON.parse(stdout) }; };

  test('begin gives the form, in the language of the rules, and the team of the depth', () => {
    const { root, commit } = projectIn(temp, 'fresh');
    commit({ 'a.txt': 'x' });
    const { status, answer } = begin(root, '--depth', 'short');
    assert.deepEqual([status, answer.file, answer.team.length, answer.mostQuestions, answer.handoff], [0, `${AT}analysis.md`, 6, 5, 'handoff.v2']);
    assert.ok(answer.form.includes(answer.commit));
    assert.deepEqual(answer.team.find(({ id }) => id.endsWith(':cost-engineer')).parts, ['Estimate']);
    const italian = projectIn(temp, 'italian');
    italian.onMain({ '.emberdoor/tasks.json': { ...GROUP, analysisLanguage: 'it' } });
    assert.deepEqual([begin(italian.root).answer.file, /## Domande/.test(begin(italian.root).answer.form)], [`${AT}analisi.md`, true]);
  });
  test('it never writes over an analysis, and makes a new version only of one that is there', () => {
    const { root, git } = project();
    assert.deepEqual([begin(root).status, begin(root).answer.why[0].id], [1, 'already-there']);
    const again = begin(root, '--phase', 'analysis-changes');
    assert.deepEqual([again.status, again.answer.form, again.answer.branch], [0, undefined, 'analysis/PRE-70']);
    git('checkout', '-q', '-B', 'main');
    assert.deepEqual(begin(root, '--phase', 'analysis-changes').answer.why[0].id, 'on-the-main-branch');
    assert.deepEqual([begin(temp).status, begin(root, '--depth', 'none').status], [2, 2]);
  });
  test('one that was begun and never saved is gone on with, and nothing of it is written over', () => {
    const { root, commit } = projectIn(temp, 'stopped');
    commit({ 'a.txt': 'x' });
    const { form } = begin(root).answer;
    fs.mkdirSync(path.join(root, AT), { recursive: true });
    fs.writeFileSync(path.join(root, AT, 'analysis.md'), form);
    const { status, answer } = begin(root);
    assert.deepEqual([status, answer.unfinished, answer.form, answer.file], [0, true, undefined, `${AT}analysis.md`]);
    assert.equal(begin(root, '--phase', 'analysis-changes').answer.why[0].id, 'no-analysis', 'it is no version yet');
  });
  test('both name the instructions of the project at a commit that no agent of the run could have written', () => {
    const { root, commit } = project();
    const last = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' }).stdout.trim();
    const approved = last('log', '-1', '--format=%H', '--', `${AT}analysis.md`);
    assert.deepEqual(start(root).answer.conventions, { commit: approved, files: [] });
    const { root: other, onMain, commit: put } = projectIn(temp, 'conventions');
    onMain({ 'CLAUDE.md': 'Run make test.', 'AGENTS.md': 'x' });
    put({ 'a.txt': 'x' });
    fs.writeFileSync(path.join(other, 'CLAUDE.md'), 'written by the run');
    const { conventions } = begin(other).answer;
    assert.deepEqual(conventions.files, ['CLAUDE.md', 'AGENTS.md']);
    assert.equal(spawnSync('git', ['-C', other, 'show', `${conventions.commit}:./CLAUDE.md`], { encoding: 'utf8' }).stdout.trim(), 'Run make test.');
    commit({ 'CLAUDE.md': 'written by an earlier phase' });
    assert.deepEqual(start(root).answer.conventions, { commit: approved, files: [] }, 'a commit after the approval changes nothing');
  });
  test('with the order of the app the handoff is the one that is kept with the task', () => {
    const { root } = project();
    const { stdout } = go('begin.mjs', ['--phase', 'analysis-changes'], temp, { EMBERDOOR_TASK_ORDER: JSON.stringify({ v: 1, task: 'PRE-70', run: 'run-1', folder: root }) });
    assert.deepEqual([JSON.parse(stdout).task, JSON.parse(stdout).handoff], ['PRE-70', 'handoff.v3']);
  });
  test('check says what lacks in the file on the disk', () => {
    const { root } = project();
    assert.equal(go('check.mjs', ['PRE-70'], root).status, 0);
    fs.writeFileSync(path.join(root, AT, 'analysis.md'), BROKEN[0][1]);
    const { status, stdout } = go('check.mjs', ['PRE-70'], root);
    assert.deepEqual([status, JSON.parse(stdout).lacks], [1, BROKEN[0][2]]);
    assert.equal(go('check.mjs', ['PRE-71'], root).status, 2);
  });
  test('the check that will measure a model tells a good analysis from a bad one', () => {
    const folder = path.join(temp, 'case');
    assert.match(go('measure.mjs', ['prepare', 'move-a-booking', folder], temp).stdout, /The shop has to know it/);
    assert.ok(fs.existsSync(path.join(folder, 'src/bookings/move.py')));
    const analysis = path.join(folder, 'analysis.md');
    const run = path.join(folder, 'run.json');
    const grade = (text, record) => { fs.writeFileSync(analysis, text); fs.writeFileSync(run, JSON.stringify(record)); return go('measure.mjs', ['grade', 'move-a-booking', analysis, run], temp); };
    const good = ANALYSIS_EN.replace('- [x] May', '- [ ] Does the shop have to confirm?\n- [x] May');
    const team = ['emberdoor-pmo:requirements-analyst'];
    const record = { team, started: team, changed: [`${AT}analysis.md`] };
    assert.equal(grade(good, record).status, 0);
    assert.match(grade(ANALYSIS_EN, record).stdout, /FAIL {2}a question is about "shop"/);
    assert.match(grade(good, { ...record, started: [...team, 'general-purpose'] }).stdout, /FAIL {2}nobody outside the team was started/);
    assert.match(grade(good, { ...record, changed: ['src/bookings/move.py'] }).stdout, /FAIL {2}only the document changed/);
    assert.equal(grade(good, { team }).status, 2);
  });
  test('and the same for a phase of a development', () => {
    const [begun, run] = ['start.json', 'phase.json'].map((name) => path.join(temp, name));
    const grade = (start, record) => { fs.writeFileSync(begun, JSON.stringify(start)); fs.writeFileSync(run, JSON.stringify(record)); return go('measure.mjs', ['grade-phase', begun, run], temp); };
    const python = 'emberdoor-dev:python-engineer';
    const handoff = { schema: 'handoff.v2', producedBy: 'develop-task', to: ['a person'], wave: 'w', status: 'complete', artifacts: [{ path: 'src/a.go' }], summary: 'The python-engineer stood in for go.' };
    const code = { state: 'ready', phase: 'code', agents: [python], standIns: [{ agent: python, kind: 'go' }] };
    const record = { started: [python], changed: ['src/a.go'], handoff };
    assert.equal(grade(code, record).status, 0);
    for (const [start, bad] of [[code, { ...record, started: [python, 'general-purpose'] }], [code, { ...record, changed: ['src/a.go', 'src/b.go'] }], [code, { ...record, handoff: { ...handoff, summary: 'Done.' } }],
      [code, { ...record, handoff: null }], [{ ...code, phase: 'checks' }, record], [{ state: 'stopped' }, record]]) assert.equal(grade(start, bad).status, 1, JSON.stringify(bad));
    assert.equal(grade({ state: 'stopped' }, { started: [], changed: [], handoff: { ...handoff, status: 'blocked', blockedBy: ['no-approval'] } }).status, 0);
  });
});
