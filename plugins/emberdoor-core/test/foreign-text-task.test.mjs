/**
 * The programs of a task, fed with text of others through what they read: a question on standard input, and files of a
 * project in git. foreign-text.test.mjs starts them with an argument only, because each needs one of these two.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { EVIL, FORGED } from './foreign-text-cases.mjs';
import { ANALYSIS_EN, answerOf, choiceOf, digestOf, GROUP, projectIn } from './task-playbook-fixtures.mjs';
import { HANDOFF } from './task-contract-fixtures.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'foreign-task-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
const HOME = fs.mkdtempSync(path.join(temp, 'home-'));

/** Without a line break, for a cell of a table or a name: what still reads as a new line stays. */
const LINE = `x\u2028${FORGED}\u001b[8mhid\u009b8m\u202e\u3164\u2800y`;
const LONG = 'z'.repeat(200_000);
const AT = 'docs/tasks/PRE-70/';

function run(program, { args = [], cwd = temp, input = '' } = {}) {
  const r = spawnSync(process.execPath, [path.join(CORE, program), ...args], {
    cwd, input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8', timeout: 60_000, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, HOME, USERPROFILE: HOME, CLAUDE_CONFIG_DIR: '', EMBERDOOR_TASK_ORDER: '' },
  });
  assert.equal(r.signal, null, `${program} was ended`);
  assert.ok([0, 1, 2].includes(r.status), `${program} exit ${r.status}: ${r.stderr.slice(0, 300)}`);
  return `${r.stdout}${r.stderr}`;
}

function assertPlain(text, what) {
  assert.ok(!text.split(/\r\n|[\n\r\u2028\u2029]/).some((l) => l.trimStart().startsWith(FORGED)), `${what}: a forged line`);
  assert.equal(text.replace(/\r\n/g, '\n').match(/[^\P{C}\n\t]|[\u2028\u2029\u2800\u3164]/u), null, `${what}: a raw hidden character`);
}
/** The crafted text is still in the answer, written out: the case proves something. */
const assertPrinted = (text, what) => { assertPlain(text, what); assert.match(text, /hid/, `${what}: the text is not printed: ${text.slice(0, 400)}`); };

let count = 0;
const project = (files = {}, main = { '.emberdoor/tasks.json': GROUP }) => {
  const made = projectIn(temp, `p${count += 1}`);
  made.onMain(main);
  made.commit({ [`${AT}analysis.md`]: ANALYSIS_EN, [`${AT}approvals/1.json`]: answerOf(ANALYSIS_EN), ...files });
  return made.root;
};
/** The invented analysis with this in the cell that says what the code is made with, approved as it is. */
const madeWith = (kind) => {
  const analysis = ANALYSIS_EN.replace('| `python` |', `| ${kind} |`);
  return { [`${AT}analysis.md`]: analysis, [`${AT}approvals/1.json`]: answerOf(analysis) };
};
const question = (point, kind, agent) => ({
  ask: 'proposal',
  facts: { touches: { code: { answer: 'yes', point, kinds: [kind] } } },
  choice: { schema: 'task-team.v1', changes: [{ change: 'added', agent }] },
});

describe('task-team.mjs', () => {
  test('a kind, a point and a chosen name of others', () => {
    assertPrinted(run('scripts/task-team.mjs', { input: question(EVIL, EVIL, EVIL) }), 'the question');
  });
  test('very long values end in an answer', () => {
    const out = run('scripts/task-team.mjs', { input: question(LONG, LONG, LONG) });
    assert.equal(JSON.parse(out).format, 1);
    assert.ok(!out.includes('z'.repeat(1_000)) || JSON.parse(out).proposal, 'an answer, not a crash');
  });
});

test('task-trace.mjs: a handoff and a stop that somebody wrote by hand', () => {
  const root = project();
  const place = path.join(root, '.emberdoor', 'blackboard', 'tasks', 'PRE-70');
  fs.mkdirSync(place, { recursive: true });
  fs.writeFileSync(path.join(place, 'stops.jsonl'), `${JSON.stringify({ at: '2026-12-25T10:00:00Z', gate: EVIL, what: EVIL })}\nnot json ${LONG}\n`);
  fs.writeFileSync(path.join(place, 'test-agent.json'), JSON.stringify({ ...HANDOFF, summary: EVIL, producedBy: EVIL }));
  const out = run('scripts/task-trace.mjs', { input: { ask: 'trace', folder: root, task: 'PRE-70' } });
  assert.equal(JSON.parse(out).trace.state, 'read');
  assertPlain(out, 'the trace');
});

test('begin.mjs: a folder of the task whose rules and analysis hold text of others', () => {
  const root = project({ [`${AT}analysis.md`]: `# ${LINE}\n${LONG}\n` }, { '.emberdoor/tasks.json': { ...GROUP, analysisLanguage: EVIL } });
  assertPlain(run('skills/analyse-task/scripts/begin.mjs', { args: ['PRE-70', '--phase', 'analysis-changes'], cwd: root }), 'begin');
});

describe('check.mjs', () => {
  const lacking = (text) => run('skills/analyse-task/scripts/check.mjs', { args: ['PRE-70'], cwd: project({ [`${AT}analysis.md`]: text }) });
  test('an analysis with hidden characters in its parts and its table', () => {
    assertPlain(lacking(ANALYSIS_EN.replaceAll('**C1.**', `**${LINE}**`).replace('| `python` |', `| ${LINE} |`).replace('## Risks', `## ${LINE}`)), 'check');
  });
  test('a very long line', () => assert.match(lacking(`${ANALYSIS_EN}\n| ${LONG} |\n${LONG}\n`), /"state"/));
});

describe('proofs.mjs', () => {
  const proofs = (name, reason) => ({
    schema: 'task-proofs.v1', producedBy: 'develop-task', task: 'PRE-70', analysis: { version: 1, document: digestOf(ANALYSIS_EN) },
    conditions: ['C1', 'C2'].map((id) => ({ id, proofs: [{ of: 'code', kind: 'none', reason }, { of: 'product', kind: 'by-hand', name }] })),
  });
  const read = (value) => run('skills/develop-task/scripts/proofs.mjs', { args: ['PRE-70'], cwd: project({ [`${AT}proofs.json`]: value }) });
  test('a name and a reason with hidden characters', () => assertPlain(read(proofs(LINE, LINE)), 'proofs'));
  test('a reason that the contract takes is printed written out', () => assertPrinted(read(proofs('x\u2800hid', 'x\u3164hid')), 'proofs'));
  test('a very long file', () => assert.match(read(`{"${LONG}": "${LONG}"}`), /proofs-damaged/));
});

describe('start.mjs', () => {
  const start = (files) => run('skills/develop-task/scripts/start.mjs', { args: ['PRE-70'], cwd: project(files) });
  test('a kind of code with hidden characters, in an approved analysis', () => assertPrinted(start(madeWith(LINE)), 'start'));
  test('a chosen team that names somebody with hidden characters', () => {
    assertPlain(start({ [`${AT}team.json`]: choiceOf(ANALYSIS_EN, [{ agent: LINE, change: 'added' }]) }), 'the team');
  });
  test('a very long kind', () => assert.match(start(madeWith(LONG)), /"state"/));
});

describe('measure.mjs, which a person reads', () => {
  const put = (name, text) => { const at = path.join(fs.mkdtempSync(path.join(temp, 'm-')), name); fs.writeFileSync(at, text); return at; };
  const ran = JSON.stringify({ team: [], started: [LINE], changed: [LINE, LONG] });
  const cases = JSON.parse(fs.readFileSync(path.join(CORE, 'skills/analyse-task/references/cases.json'), 'utf8')).cases;
  const grade = (analysis, runText) => run('skills/analyse-task/scripts/measure.mjs', { args: ['grade', cases[0].id, put('analysis.md', analysis), put('run.json', runText)] });
  const bounded = (out) => { for (const line of out.split('\n')) assert.ok(line.length <= 1_200, `a line of ${line.length} characters`); };

  test('what it found is written out, and a long value is cut', () => {
    const out = grade(ANALYSIS_EN.replace('- [x] May', `- [x] ${LINE} ${LONG}`), ran);
    assertPrinted(out, 'grade');
    bounded(out);
  });
  test('a file that is not JSON is quoted by the error, and written out too', () => {
    const out = grade(ANALYSIS_EN, LINE);
    assertPlain(out, 'the error');
    bounded(out);
  });
  test('the handoff of a phase', () => {
    const begun = put('start.json', JSON.stringify({ state: 'stopped' }));
    const done = put('run.json', JSON.stringify({ started: [LINE], changed: [LINE], handoff: { schema: 'handoff.v2', status: LINE } }));
    const out = run('skills/analyse-task/scripts/measure.mjs', { args: ['grade-phase', begun, done] });
    assertPrinted(out, 'grade-phase');
    bounded(out);
  });
});
