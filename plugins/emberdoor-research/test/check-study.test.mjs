/** check-study and its registers (ROADMAP M131, REQ-CONS-MKT-033 and -035). */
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

const example = (id) => JSON.parse(fs.readFileSync(new URL(`../registers/${id}.json`, import.meta.url), 'utf8'));
const [study] = example('studies').example;
const [question] = example('study-questions').example;
const ten = Array.from({ length: 10 }, (_, i) => ({ ...question, id: `sq-${i + 1}`, position: i + 1, question: `Question ${i + 1}?`, serves: study.objectives[i % 2] }));
const project = (questions = ten, files = {}) => folder({
  '.emberdoor/config.json': {}, '.emberdoor/registers/studies.json': { register: 'studies', rows: [study] },
  '.emberdoor/registers/study-questions.json': { register: 'study-questions', rows: questions }, ...files,
});
const { checkRows } = await import('../../emberdoor-core/lib/registers.mjs');
const broken = (id, change) => [...new Set(checkRows(example(id), [{ ...example(id).example[0], ...change }], { on: '2026-12-31', files: false }).findings.map((f) => f.rule))];

test('ten questions that each serve an objective: 0; one that serves none: 1 and named', () => {
  assert.equal(run('check-study', project(), '--study', 'st-1').code, 0);
  const r = run('check-study', project([...ten.slice(1), { ...ten[0], serves: 'What we would like to hear' }]), '--study', 'st-1');
  assert.equal(r.code, 1);
  assert.match(r.text, /question sq-1 serves none/);
});

test('a study with no consent text, no analysis plan or a passed day of deletion is a finding of its register', () => {
  assert.deepEqual(broken('studies', {}), []);
  assert.deepEqual(broken('studies', { consent: undefined }), ['missing-field']);
  assert.deepEqual(broken('studies', { analysisPlan: undefined }), ['missing-field']);
  assert.deepEqual(broken('studies', { deleteBy: '2026-12-30' }), ['answers-kept-too-long']);
  assert.deepEqual(broken('studies', { deleteBy: '2026-12-30', deletedOn: '2026-12-29', deletedBy: 'Ada Example' }), []);
  assert.deepEqual(broken('study-questions', { serves: undefined }), ['missing-field']);
  assert.deepEqual(broken('study-questions', { kind: 'scale' }), ['choices-missing']);
});

const ANSWERS = 'id,sq-1\n1,"My sister in Bari, who is ill, could not pay"\n2,no\n';
test('raw answers that git keeps are a finding; the same file outside git is not', () => {
  const dir = project(ten, { 'raw/answers.csv': ANSWERS });
  const git = (...args) => assert.equal(spawnSync('git', args, { cwd: dir, timeout: 20_000 }).status, 0, args.join(' '));
  git('init', '-q');
  assert.equal(run('check-study', dir, '--study', 'st-1', '--answers', 'raw/answers.csv').code, 0);
  git('add', '-f', 'raw/answers.csv');
  const r = run('check-study', dir, '--study', 'st-1', '--answers', 'raw/answers.csv');
  assert.equal(r.code, 1);
  assert.match(r.text, /git keeps the raw answers/);
});

test('an answer copied into a report is found over line breaks, and never printed', () => {
  const dir = project(ten, { 'raw/answers.csv': ANSWERS, 'good.md': 'Two of ten people could not pay.\n', 'bad.md': '# Report\n\nOne said: "my sister in\nBari, who is ill, could not pay".\n' });
  const go = (report) => run('check-study', dir, '--study', 'st-1', '--answers', 'raw/answers.csv', '--report', report);
  assert.equal(go('good.md').code, 0, go('good.md').text);
  const r = go('bad.md');
  assert.equal(r.code, 1);
  assert.match(r.text, /bad\.md:3 {2}an answer of a participant/);
  assert.doesNotMatch(r.text, /sister|Bari/);
});

test('no register, no such study, no question, a report with no answers to look for: 2', () => {
  assert.equal(run('check-study', folder({ '.emberdoor/config.json': {} }), '--study', 'st-1').code, 2);
  assert.equal(run('check-study', project(), '--study', 'st-9').code, 2);
  assert.equal(run('check-study', project([]), '--study', 'st-1').code, 2);
  assert.equal(run('check-study', project(), '--study', 'st-1', '--report', 'x.md').code, 2);
  assert.equal(run('check-study', project(ten, { 'a.txt': 'yes\nno\n', 'r.md': 'x' }), '--study', 'st-1', '--answers', 'a.txt', '--report', 'r.md').code, 2);
  assert.equal(run('check-study', project()).code, 2);
});

test('a report that says who the participant is: a name, a surname, an e-mail, a number, a short quotation; none is printed', () => {
  const answers = 'participant,full name,e-mail,Question 1?\nP01,Maria Rossi,maria.rossi@example.com,"I could not pay"\nP02,Li Wei,li@example.com,no\n';
  const dir = project(ten, { 'raw/a.csv': answers });
  const go = (text, file = 'raw/a.csv') => { fs.writeFileSync(path.join(dir, 'r.md'), text); return run('check-study', dir, '--study', 'st-1', '--answers', file, '--report', 'r.md'); };
  for (const [text, what] of [['Ms Maria Rossi agreed.', /name or contact/], ['Rossi agreed.', /name or contact/], ['Write to someone@example.org.', /e-mail/], ['Call +39 340 123 4567.', /telephone/], ['Call 02 1234 5678.', /telephone/],
    ['She "could not" do it.', /word for word/], ['They said: I could not pay.', /word for word/]]) {
    const r = go(`# Report\n\n${text}\n`);
    assert.equal(r.code, 1, text);
    assert.match(r.text, what);
    assert.match(r.text, /r\.md:3/);
    assert.doesNotMatch(r.text, /Maria|Rossi|example|could not pay|340|1234/);
  }
  const clean = go('# Report\n\nP01 did not finish. In 2026, 10 of 120 people paid 1.250,00 € on 2026-12-31.\n');
  assert.equal(clean.code, 0, clean.text);
  assert.match(clean.text, /Looked for in the report: .*full name, e-mail/);
  assert.match(clean.text, /A person must still read the report/);
  assert.doesNotMatch(clean.text, /[Nn]othing found/);
  fs.writeFileSync(path.join(dir, 'raw/b.txt'), 'I could not pay at all\n');
  const plain = go('Maria was there.', 'raw/b.txt');
  assert.equal(plain.code, 2);
  assert.match(plain.text, /raw\/b\.txt has no columns/);
});

const told = (head, value, report, ...more) => {
  const dir = project(ten, { 'raw/a.csv': `id,${head},sq-1\n1,${value},"I could not pay it"\n`, 'r.md': `# Report\n\n${report}\n` });
  return run('check-study', dir, '--study', 'st-1', '--answers', 'raw/a.csv', '--report', 'r.md', ...more);
};
test('a heading that speaks of a person in any words is looked for; one that nobody knows is named and gives 2', () => {
  for (const head of ['Participant name', 'Nome completo', 'Nome intervistato', 'participant_name', 'First Name', 'Cognome e nome', 'Contact person']) {
    const r = told(head, 'Maria Rossi', 'Rossi agreed.');
    assert.equal(r.code, 1, `${head}: ${r.text}`);
    assert.match(r.text, /name or contact/);
  }
  for (const head of ['Chi', 'Sig.ra', 'Column 7', 'City']) {
    const r = told(head, 'Maria Rossi', 'Rossi agreed.');
    assert.equal(r.code, 2, head);
    assert.ok(r.text.includes(`the column "${head}" is not known`), r.text);
    assert.doesNotMatch(r.text, /Maria|Looked for/);
  }
  const said = told('City', 'Bari', 'Ten people answered.', '--no-names-in', 'city');
  assert.equal(said.code, 0, said.text);
  assert.match(said.text, /You said that nobody is named in: city/);
  const hushed = told('Participant name', 'Maria Rossi', 'Rossi agreed.', '--no-names-in', 'Participant name');
  assert.equal(hushed.code, 1, 'a heading that names a person is not silenced by a word');
  assert.match(hushed.text, /name or contact/);
  assert.match(told('Participant name', 'Maria Rossi', 'Ten agreed.', '--no-names-in', 'Participant name').text, /"Participant name" speaks of a person/);
  assert.equal(told('Name', 'Ana Gil', 'We met Gil.').code, 1);
  assert.equal(told('Name', 'Ana Gil', 'The gil was a coin.').code, 0);
  assert.equal(told('Name', 'Maria Rossi 2', 'Maria Rossi 2 agreed.').code, 1);
  assert.equal(told('Name', 'Li', 'Li agreed.').code, 2, 'too short to look for');
});

test('a telephone number is a run of digits, however it is written; days, amounts and years are not', () => {
  for (const n of ['3331234567', '333 1234567', '(415) 555-0132', '555-0132', '+39 02 1234567', '02/12345678', '333.123.4567', '0039 333 12 34 567']) assert.match(told('segment', 'a', `Call ${n} now.`).text, /telephone/, n);
  for (const n of ['31/12/2026', '2026-12-31', 'from 2026-12-01 to 2026-12-31', '1.250.000,00 \u20ac', '12,500,000 users', '2024, 2025 and 2026', '2025-2026', 'in 2026. 1200 more', '10 of 120', '12.50 and 13.75', '1234567 visits', '12345678 visits', '12.000.000 EUR', 'ISO 27001:2022', 'order 20261231']) assert.equal(told('segment', 'a', `It was ${n} then.`).code, 0, n);
});

test('a quotation between single marks is one too; an apostrophe is not a mark', () => {
  for (const q of ["'could not'", '\u2018could not\u2019']) assert.equal(told('segment', 'a', `She ${q} do it.`).code, 1, q);
  assert.equal(told('segment', 'a', "The users' budget could not grow, and that's all.").code, 0);
});
