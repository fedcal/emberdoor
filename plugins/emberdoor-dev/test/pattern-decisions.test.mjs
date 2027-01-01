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

test('a table of the pages that follow each other is not a state machine', () => {
  const table = "{ home: ['about'], about: ['contact', 'home'], contact: ['home'] }";
  assert.doesNotMatch(run('recognise.mjs', ['.'], folder({ 'a.js': `const nextPage = ${table};\n` })).out, /looks like a state machine/);
  assert.match(run('recognise.mjs', ['.'], folder({ 'a.js': `const nextState = ${table};\n` })).out, /looks like a state machine/);
});

describe('a choice that is hard to undo is guarded', () => {
  const RULE = 'node check.mjs';
  const SAYS = 'queries the database itself';
  const adr = (command, more = '') => `# 7. Orders have one store\n\n## Context and forces\n\nQueries are repeated.\n\n## Options\n\nnone, repository\n\n## Consequences\n\nOne more layer.\n\n## Fitness function\n\n\`\`\`bash\n${command}\n\`\`\`\n${more}`;
  const project = (command = RULE, more = {}) => folder({
    'check.mjs': "import fs from 'node:fs';\nconst page = fs.readFileSync('src/page.js', 'utf8');\nnew Function(page.replace(/^export /gm, ''));\nif (/db\\.query/.test(page)) { console.error('src/page.js queries the database itself'); process.exit(1); }\n",
    'src/page.js': 'export const page = 1;\n', 'adr.md': adr(command), ...more,
  });
  const LINE = "db.query('select 1')";
  const prepare = (root, line = LINE, file = 'src/page.js', says = SAYS) => { const r = run('prove-rule.mjs', ['prepare', 'adr.md', '--break', file, '--line', line, '--says', says], root); const made = /^Prepared: (.+)$/m.exec(r.out)?.[1]; if (made) prepared.push(made); return { ...r, dir: made }; };
  const prepared = [];
  after(() => prepared.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  /** What a person or an agent does between the two calls: the command as a call of its own, in each copy. */
  const start = (dir, command) => Object.fromEntries(['kept', 'broken'].map((copy) => { const r = spawnSync(command, { cwd: path.join(dir, copy), shell: true, encoding: 'utf8' }); fs.writeFileSync(path.join(dir, `${copy}.txt`), r.stdout + r.stderr); return [copy, String(r.status)]; }));
  const record = (dir, codes) => run('prove-rule.mjs', ['record', dir, '--kept', codes.kept, '--broken', codes.broken]);
  const prove = (root, command = RULE, line = LINE) => { const p = prepare(root, line); assert.ok(p.dir, p.out); return record(p.dir, start(p.dir, command)); };

  test('the script never runs the command of the record: it prints it', () => {
    const mark = path.join(folder({}), 'ran');
    const root = project(`node -e "require('fs').writeFileSync('${mark.replaceAll('\\', '/')}', 'x')"`);
    const p = prepare(root);
    assert.equal(p.code, 2, 'nothing is proven yet');
    assert.match(p.out, /NOT PROVEN YET/);
    assert.ok(p.out.includes(mark.replaceAll('\\', '/')), 'the whole command is shown');
    assert.equal(fs.existsSync(mark), false);
    assert.doesNotMatch(fs.readFileSync(path.join(SKILL, 'scripts', 'prove-rule.mjs'), 'utf8'), /child_process|\beval\(|import\(|new Function/);
    fs.rmSync(p.dir, { recursive: true });
  });
  test('the two runs give a proof that --check accepts, and the files stay as they were', () => {
    const root = project();
    const r = prove(root);
    assert.equal(r.code, 0, r.out);
    assert.equal(fs.readFileSync(path.join(root, 'src/page.js'), 'utf8'), 'export const page = 1;\n');
    fs.writeFileSync(path.join(root, 'adr.md'), adr(RULE, `\n${r.out}`));
    const done = run('prove-rule.mjs', ['check', 'adr.md'], root);
    assert.equal(done.code, 0, done.out);
    fs.writeFileSync(path.join(root, 'adr.md'), adr('node other.mjs', `\n${r.out}`));
    assert.match(run('prove-rule.mjs', ['check', 'adr.md'], root).out, /another command/);
  });
  test('what the command printed never reaches the proof', () => {
    // Written so that cmd and sh read it alike.
    const command = `node check.mjs || node -e "console.log('TOKEN=canary-value-123456'); process.exit(1)"`;
    const r = prove(project(command), command);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, /canary|TOKEN/);
  });
  test('a failure for another reason is not a proof', () => {
    const r = prove(project(), RULE, '}{');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /failed for another reason/);
    assert.equal(prepare(project(), LINE, 'src/page.js', 'select 1').code, 2, 'words that stand in the line itself would be found in any syntax error');
  });
  test('a command that guards nothing, one that fails today and one that could not run are told apart', () => {
    const codes = (kept, broken) => record(prepare(project()).dir, { kept, broken });
    assert.match(codes('0', '0').out, /still passes with the rule broken/);
    assert.match(codes('3', '1').out, /does not follow the rule today/);
    for (const c of ['127', '126', '9009', '124', '137']) assert.equal(codes('0', c).code, 2, c);
    assert.equal(codes('0', 'x').code, 2);
    assert.equal(codes('0', '1').code, 2, 'no output was kept, so nobody knows why it failed');
  });
  test('prose is not a proof', () => {
    const root = project('true');
    fs.writeFileSync(path.join(root, 'adr.md'), adr('true', '\nIt was never seen to fail; exit 1 would be expected.\n'));
    const r = run('prove-rule.mjs', ['check', 'adr.md'], root);
    assert.equal(r.code, 1);
    assert.match(r.out, /no proof/);
    fs.writeFileSync(path.join(root, 'adr.md'), '# 7\n\n## Context\n\nx\n');
    for (const what of [/the options/, /what was given up/, /no command/]) assert.match(run('prove-rule.mjs', ['check', 'adr.md'], root).out, what);
  });
  test('nothing outside the copy is linked, read or written', { skip: process.platform === 'win32' }, () => {
    const outside = folder({ 'real.js': 'export const real = 1;\n' });
    const root = project(RULE, { 'package.json': '{"dependencies":{"dep":"1"}}', 'node_modules/dep/index.js': 'module.exports = 1;\n' });
    fs.symlinkSync(outside, path.join(root, 'linked'));
    fs.symlinkSync(path.join(outside, 'real.js'), path.join(root, 'src/link.js'));
    for (const file of ['node_modules/dep/index.js', 'linked/real.js', 'src/link.js', '../x', path.join(outside, 'real.js')]) assert.equal(prepare(root, LINE, file).code, 2, file);
    assert.equal(fs.readFileSync(path.join(outside, 'real.js'), 'utf8'), 'export const real = 1;\n');
    assert.equal(fs.readFileSync(path.join(root, 'node_modules/dep/index.js'), 'utf8'), 'module.exports = 1;\n');
    const p = prepare(root);
    const links = fs.readdirSync(p.dir, { recursive: true, withFileTypes: true }).filter((e) => e.isSymbolicLink());
    assert.deepEqual(links.map((l) => l.name), []);
    assert.equal(fs.existsSync(path.join(p.dir, 'kept/node_modules')), false);
    assert.match(p.out, /have no node_modules.*git worktree/s);
    const r = record(p.dir, { kept: '1', broken: '1' });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /not measured/);
  });
  test('the copies are named, stay until they are used, and drop removes them', () => {
    const p = prepare(project());
    assert.match(p.out, /The copies stay in .*emberdoor-rule-.* until record or drop/);
    const r = run('prove-rule.mjs', ['drop', p.dir]);
    assert.equal(r.code, 0, r.out);
    assert.equal(fs.existsSync(p.dir), false);
    const other = folder({ 'case.json': '{}' });
    assert.equal(run('prove-rule.mjs', ['drop', other]).code, 2);
    assert.ok(fs.existsSync(other));
  });
  test('record takes only a folder that prepare made, and removes that one only', () => {
    const other = folder({ 'case.json': '{}', 'keep.txt': 'x' });
    assert.equal(record(other, { kept: '0', broken: '1' }).code, 2);
    assert.ok(fs.existsSync(path.join(other, 'keep.txt')));
    const p = prepare(project());
    record(p.dir, start(p.dir, RULE));
    assert.equal(fs.existsSync(p.dir), false);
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
