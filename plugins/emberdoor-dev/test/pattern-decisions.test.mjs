/** Choosing a pattern, the decisions (ROADMAP M150; REQ-CRAFT-060, -063 to -068). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { recognise } from '../skills/choose-pattern/scripts/recognise.mjs';
import { propose, questions } from '../skills/choose-pattern/scripts/propose.mjs';
import { CATALOGUE } from '../skills/choose-pattern/scripts/patterns.mjs';
import { queryWords } from '../skills/find-existing-code/scripts/find-existing.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = path.join(PLUGIN, 'skills', 'choose-pattern');
const page = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const { patterns } = JSON.parse(fs.readFileSync(CATALOGUE, 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-pattern-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const folder = (files) => { const root = path.join(tmp, `r${n += 1}`); fs.mkdirSync(root); for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); } return root; };
const run = (script, args, cwd = tmp) => { const r = spawnSync(process.execPath, [path.join(SKILL, 'scripts', script), ...args], { cwd, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
/** The fixtures folder is left out of a search on purpose, so the project is copied out of it. */
const shop = () => { const root = path.join(tmp, `r${n += 1}`); fs.cpSync(path.join(PLUGIN, 'test', 'fixtures', 'patterns'), root, { recursive: true }); return root; };
const PROBLEM = JSON.parse(/ask for the options:\n\n```json\n([\s\S]*?)```/.exec(page)[1]);

describe('patterns that are in the code already', () => {
  test('a repository, an observer and a state machine, in Python and in TypeScript, with their place', () => {
    assert.deepEqual(recognise(shop()).found.map((f) => `${f.id} ${f.file}:${f.line}`), [
      'observer py/stock.py:5', 'observer ts/cart.ts:3', 'repository ts/customer-repository.ts:1', 'state py/life.py:1', 'state ts/payment.ts:1',
    ], 'the Python one shares the queries with another file and has no name that says so');
    const root = shop();
    fs.renameSync(path.join(root, 'py/orders.py'), path.join(root, 'py/orders_store.py'));
    assert.ok(recognise(root).found.some((f) => f.id === 'repository' && f.file === 'py/orders_store.py'));
    fs.rmSync(path.join(root, 'ts'), { recursive: true });
    fs.renameSync(path.join(root, 'py/orders_store.py'), path.join(root, 'py/orders.py'));
    assert.deepEqual(recognise(root).found.filter((f) => f.id === 'repository').map((f) => [f.file, f.evidence]), [['py/orders.py', '2 functions with queries (open_ones, save); no other file holds one']]);
  });
  test('the output is marked as a reading, and gives the reason', () => {
    const r = run('recognise.mjs', ['--root', shop()]);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /ts\/payment\.ts:1 {2}looks like a state machine: allowed\n {6}a table of 4 states and the 5 moves/);
    assert.match(r.out, /A reading of shapes and names, not a proof/);
  });
  test('twins: queries in many places, a list of values, a list of elements and a list nobody calls are none', () => {
    const root = folder({ 'a.js': "export function a(db) { return db.query('select a from t'); }", 'b.js': "export function b(db) { return db.query('select b from t'); }", 'c.js': 'const names = [];\nexport function add(name) { names.push(name); }\nexport const states = { small: [1, 2], large: [3] };\nexport const next = { a: ["x"], b: ["y"] };\n' });
    assert.deepEqual(recognise(root).found, []);
    assert.match(run('recognise.mjs', ['--root', root]).out, /They may be there in another shape/);
  });
  test('code it does not read is named, and that is exit 2', () => {
    const r = run('recognise.mjs', ['--root', folder({ 'a.js': 'let a = 1;', 'b.go': 'package b' })]);
    assert.equal(r.code, 2);
    assert.match(r.out, /NOT SEARCHED: 1 in a language this does not read \(b\.go\)/);
  });
});

describe('from the forces to the options', () => {
  const file = (value) => { const f = path.join(folder({}), 'problem.json'); fs.writeFileSync(f, JSON.stringify(value)); return f; };
  const named = new RegExp(`\\b(${patterns.filter((p) => p.id.length > 5).map((p) => p.id).join('|')})\\b`);
  test('a pattern asked for with no forces gets none, only the questions', () => {
    for (const forces of [undefined, [], [' ']]) {
      const r = run('propose.mjs', [file({ problem: 'Use the strategy pattern here', proposed: 'strategy', forces })]);
      assert.equal(r.code, 1);
      assert.match(r.out, /^No pattern yet\. Say first: what changes/);
      assert.doesNotMatch(r.out, named);
    }
    const noNumber = run('propose.mjs', [file({ ...PROBLEM, attributes: [{ name: 'speed', number: 'fast' }] })]);
    assert.equal(noNumber.code, 1);
    assert.match(noNumber.out, /"speed" has no number/);
    assert.deepEqual(questions(PROBLEM), []);
  });
  test('"no pattern" is the first option every time, whatever the forces are', () => {
    for (const p of patterns.filter((x) => !x.owner)) {
      const r = propose({ problem: p.name, forces: [p.force], attributes: PROBLEM.attributes }, { patterns });
      assert.equal(r.options[0].id, 'none', p.id);
      assert.ok(r.options.some((o) => o.id === p.id), `${p.id} is not found from its own force: ${r.options.map((o) => o.id)}`);
    }
    assert.deepEqual(propose({ forces: ['zzz qqq'], attributes: PROBLEM.attributes }, { patterns }).options.map((o) => o.id), ['none']);
  });
  test('the same forces get the idiom of the language of the project', () => {
    const idiom = patterns.find((p) => p.id === 'strategy').idiom;
    const projects = { python: { 'a.py': 'def a(): pass\n', 'b.py': 'b = 1\n', 'tool.js': '1' }, go: { 'a.go': 'package a\n' }, typescript: { 'a.ts': 'export const a = 1;\n' } };
    for (const [language, files] of Object.entries(projects)) {
      const r = run('propose.mjs', [file(PROBLEM), '--root', folder(files)]);
      assert.equal(r.code, 0, r.out);
      assert.ok(r.out.includes(`In ${language}: ${idiom[language]}`), r.out);
      for (const other of Object.keys(projects).filter((l) => l !== language)) assert.ok(!r.out.includes(idiom[other]), `${language} got the idiom of ${other}`);
      assert.match(r.out, /^none: no pattern\. A function passed as an argument/);
    }
  });
  test('what the code already does is said, with the cost of having both', () => {
    const r = run('propose.mjs', [file(PROBLEM), '--root', shop()]);
    assert.match(r.out, /already looks like it has a state machine at py\/life\.py:1, ts\/payment\.ts:1 \(a reading\)/);
    assert.match(r.out, /what it costs to have both/);
  });
  test('a pattern that was named and does not fit the words is shown as such; a broken file is exit 2', () => {
    assert.match(run('propose.mjs', [file({ ...PROBLEM, proposed: 'cache-aside' })]).out, /cache-aside: [\s\S]*Named by you\. None of its words are in your forces/);
    assert.equal(run('propose.mjs', [path.join(tmp, 'none.json')]).code, 2);
    assert.equal(run('propose.mjs', [file([])]).code, 2);
    assert.match(run('propose.mjs', [file({ ...PROBLEM, problem: '', forces: ['ogni trimestre si aggiunge un corriere'] })]).out, /^none: [\s\S]*No entry of the catalogue shares two words/);
  });
});

describe('a choice that is hard to undo is guarded', () => {
  const RULE = `node check.mjs`;
  const adr = (command, more = '') => `# 7. Orders have one store\n\n## Context and forces\n\nQueries are repeated.\n\n## Options\n\nnone, repository\n\n## Consequences\n\nOne more layer.\n\n## Fitness function\n\n\`\`\`bash\n${command}\n\`\`\`\n${more}`;
  const project = (command = RULE, more) => folder({
    'check.mjs': "import fs from 'node:fs';\nif (/db\\.query/.test(fs.readFileSync('src/page.js', 'utf8'))) { console.error('src/page.js queries the database itself'); process.exit(1); }\n",
    'src/page.js': 'export const page = 1;\n', 'adr.md': adr(command, more),
  });
  const prove = (root, ...more) => run('prove-rule.mjs', ['adr.md', '--break', 'src/page.js', '--line', "db.query('select 1')", ...more], root);
  test('the command passes, then fails with the rule broken, and the files stay as they were', () => {
    const root = project();
    const r = prove(root);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Seen to fail[\s\S]*exit 1\n {4}src\/page\.js queries the database itself/);
    assert.equal(fs.readFileSync(path.join(root, 'src/page.js'), 'utf8'), 'export const page = 1;\n');
    fs.writeFileSync(path.join(root, 'adr.md'), adr(RULE, r.out));
    const done = run('prove-rule.mjs', ['adr.md', '--check'], root);
    assert.equal(done.code, 0, done.out);
  });
  test('a record with no proof, no command or no options is a finding', () => {
    const root = project();
    assert.match(run('prove-rule.mjs', ['adr.md', '--check'], root).out, /nobody wrote that the command was seen to fail/);
    fs.writeFileSync(path.join(root, 'adr.md'), '# 7\n\n## Context\n\nx\n');
    const r = run('prove-rule.mjs', ['adr.md', '--check'], root);
    assert.equal(r.code, 1);
    for (const what of [/the options/, /what was given up/, /no command/]) assert.match(r.out, what);
  });
  test('a command that guards nothing, one that fails today and one that cannot run are told apart', () => {
    const asleep = prove(project('node -e 0'));
    assert.equal(asleep.code, 1);
    assert.match(asleep.out, /still passes with the rule broken/);
    const red = prove(project('node -e "process.exit(3)"'));
    assert.equal(red.code, 1);
    assert.match(red.out, /does not follow the rule today: exit 3/);
    const lost = prove(project('no-such-command-here'));
    if (process.platform !== 'win32') { assert.equal(lost.code, 2, lost.out); assert.match(lost.out, /not measured/); }
    assert.equal(run('prove-rule.mjs', ['adr.md', '--break', '../x', '--line', 'y'], project()).code, 2);
  });
});

/**
 * What a request reaches, judged by the words of the descriptions, which is all that a model has before it opens a skill.
 * Which one a model picks is not run here.
 */
describe('a request about the design inside one process reaches the chooser', () => {
  const described = ['agents', 'skills'].flatMap((kind) => fs.readdirSync(path.join(PLUGIN, kind)).map((f) => {
    const file = path.join(PLUGIN, kind, f, kind === 'skills' ? 'SKILL.md' : '');
    const text = /^description:\s*(.+)$/m.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
    // What a description says that it is not for does not attract a request.
    const own = text.split(/(?<=\.)\s+/).filter((s) => !/^(Do )?not (use )?(for|to)\b/i.test(s)).join(' ');
    return { name: f.replace(/\.md$/, ''), words: new Set(queryWords(own).map((w) => w.stem)) };
  }));
  const reached = (request) => {
    const asked = queryWords(request);
    const weight = asked.map((w) => { const c = described.filter((d) => d.words.has(w.stem)).length; return c ? Math.log(1 + described.length / c) : 0; });
    return described.map((d) => ({ name: d.name, score: asked.reduce((sum, w, i) => sum + (d.words.has(w.stem) ? weight[i] : 0), 0) })).sort((a, b) => b.score - a.score)[0].name;
  };
  for (const request of ['Which design pattern fits this growing switch?', 'How should I organise this module?', 'Should I add an interface with one implementation?', 'Do we need a state machine or a repository here?', 'Stop this if/else from growing']) {
    test(request, () => assert.equal(reached(request), 'choose-pattern'));
  }
  test('twins: other requests go elsewhere', () => {
    assert.notEqual(reached('Decide sync or async, retry and dead letter between two systems'), 'choose-pattern');
    assert.notEqual(reached('Create an index for a slow database query'), 'choose-pattern');
  });
});
