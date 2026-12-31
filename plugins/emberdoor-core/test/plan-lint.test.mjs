/** `emberdoor plan lint` (ROADMAP M93), through the real CLI, on the example plans of emberdoor-workflow. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRoot } from './shell-corpus.mjs';
import { ADOPTING, lintPlan, rejectedBy } from '../lib/plan-lint.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLANS = path.join(CORE, '..', 'emberdoor-workflow', 'test', 'fixtures', 'plans');
const made = [];
after(() => { for (const r of made) fs.rmSync(r, { recursive: true, force: true }); });
function project(facts = []) {
  const root = makeRoot({});
  made.push(root);
  const dir = path.join(root, '.emberdoor', 'memory', 'facts');
  fs.mkdirSync(dir, { recursive: true });
  facts.forEach(([type, title, more = ''], i) => fs.writeFileSync(path.join(dir, `fact-000${i + 1}.md`), `---\nid: fact-000${i + 1}\ntype: ${type}\ntitle: ${JSON.stringify(title)}\n${more}---\n\nbody\n`));
  return root;
}
function lint(root, change = () => {}, name = 'side-by-side') {
  const plan = JSON.parse(fs.readFileSync(path.join(PLANS, `${name}.json`), 'utf8'));
  change(plan);
  fs.writeFileSync(path.join(root, 'p.json'), JSON.stringify(plan));
  const r = spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'plan', 'lint', 'p.json'], { cwd: root, encoding: 'utf8' });
  return { status: r.status, out: r.stdout + r.stderr };
}
const DEP = ['decision', 'The product does not depend on lodash; it uses the language'];
const adds = (text) => (p) => { p.tasks[0].steps[2].description = text; };

describe('plan lint', () => {
  test('the reference plans pass, with the decisions counted', () => {
    const root = project([DEP, ['decision', 'Prices are in euro']]);
    for (const n of ['side-by-side', 'in-order', 'one-task']) {
      const r = lint(root, () => {}, n);
      assert.equal(r.status, 0, r.out);
      assert.match(r.out, /0 finding\(s\)\ndecisions: 1 that reject something by name were compared, 1 more need a reader/);
    }
  });
  test('a task with no test step', () => {
    const r = lint(project(), (p) => { p.tasks[0].steps.shift(); });
    assert.equal(r.status, 1);
    assert.match(r.out, /^T1 {2}no-test-step/m);
  });
  test('a task of documents only needs a check, not a test', () => {
    const papers = (steps) => (p) => { p.tasks[0].files = { create: [], modify: ['docs/a.md'], test: [] }; p.tasks[0].steps = steps; };
    assert.equal(lint(project(), papers([{ kind: 'verify', description: 'd', command: 'npm run links', expected: 'exit 0' }])).status, 0);
    assert.match(lint(project(), papers([{ kind: 'implement', description: 'd' }])).out, /T1 {2}no-check/);
  });
  test('a task that does what a recorded decision rejects, until it names the decision', () => {
    const root = project([DEP]);
    const r = lint(root, adds('Add lodash and use its round function.'));
    assert.equal(r.status, 1);
    assert.match(r.out, /T1 {2}against-decision {2}"Add lodash[\s\S]*fact-0001 rejects: "The product does not depend on lodash/);
    assert.equal(lint(root, adds('Add lodash for now: fact-0001 allows it in the scripts folder.')).status, 0);
    assert.equal(lint(root, adds('Remove lodash from the list.')).status, 0, 'taking it out follows the decision');
    assert.equal(lint(root, (p) => { p.tasks[0].steps[1].command = 'npm install lodash@4'; }).status, 1, 'in a command too');
  });
  test('a decision is matched by its own condition; one that only shares words is a note and fails nothing', () => {
    const root = project([['convention', 'Published schemas are never edited; a change adds a version'], ['constraint', 'The kernel has zero runtime dependencies'], ['convention', 'Actions are pinned by SHA, never by moving tag'], DEP]);
    for (const text of ['Edit the README.', 'Fix the lodash comparison page.', 'Print the dependency list at runtime.', 'Add a table of the runtime dependencies to the desktop page.', 'Update the test that reads package-lodash.json.']) {
      const r = lint(root, adds(text));
      assert.equal(r.status, 0, `${text}\n${r.out}`);
      assert.match(r.out, /0 finding\(s\)/, text);
    }
    assert.match(lint(root, adds('Edit the published schemas in place.')).out, /^T1 {2}note {2}"Edit the published schemas/m);
    assert.equal(lint(root, adds('Add zod as a runtime dependency of the kernel.')).status, 1);
    for (const text of ['Aggiungi lodash al pacchetto.', 'Switch to lodash.', 'Import the lodash helpers.', 'Run npm install -D lodash']) assert.equal(lint(root, adds(text)).status, 1, text);
  });
  test('every verb that takes a thing in is known in each of its forms', () => {
    const steps = [{ kind: 'test', description: 't' }];
    const facts = [{ id: 'fact-0001', type: 'decision', title: DEP[1] }];
    const found = (text) => lintPlan({ tasks: [{ id: 'T1', title: text, files: { create: [], modify: ['a.mjs'], test: [] }, steps }] }, facts).findings.length;
    // Written out, so that a wrong rule for making the forms cannot hide itself.
    const written = `add adding added, use using used uses, require requiring required, introduce introducing introduced, invoke invoking invoked, embed embedding embedded,
      bundle bundling bundled, need needing needed needs, include including included, ship shipping shipped, install installing installed, import importing imported, adopt adopting adopted,
      call calling called, depend depending depended, pull pulling pulled, switch switching switched switches, integrate integrating integrated,
      aggiungi aggiungere aggiungendo, usa usare usando, utilizza utilizzare utilizzando, integra integrare integrando, adotta adottare, installa installare, importa importare, includi includere, introduci introdurre, richiede richiedere`.split(/[\s,]+/).filter(Boolean);
    assert.deepEqual(written.filter((w) => !found(`${w} lodash in the package`)), []);
    assert.deepEqual([...ADOPTING].filter((w) => !found(`${w} lodash in the package`)), []);
    assert.equal(found('npm i lodash'), 1);
    // A text about the thing is not the thing; a nearer verb that takes it in still counts.
    assert.deepEqual(['Add a page about lodash', 'Add a page about the lodash decision', 'Include a note explaining lodash', 'Aggiungi una pagina riguardo lodash'].filter(found), []);
    assert.deepEqual(['Add a page that uses lodash', 'Add lodash and a page about it', 'Write about the change and add lodash'].filter((w) => !found(w)), []);
    assert.deepEqual(['Print', 'Compare', 'Describe', 'Leggi'].filter((w) => found(`${w} lodash in the package`)), []);
  });
  test('a decision that expired or was replaced is not compared; a glossary word is', () => {
    assert.equal(lint(project([[DEP[0], DEP[1], 'expires: 2020-01-01\n']]), adds('Add lodash.')).status, 0);
    assert.equal(lint(project([DEP, ['decision', 'lodash is allowed', 'supersedes: fact-0001\n']]), adds('Add lodash.')).status, 0);
    assert.match(lint(project([['glossary', 'Say customer, not client account']]), adds('Print the client account name.')).out, /rejected-term/);
  });
  test('steps that cannot be run, unknown and repeated tasks, a cycle', () => {
    const r = lint(project(), (p) => { p.tasks[0].steps[1].command = ' '; p.tasks[0].dependsOn = ['T3', 'T9']; });
    for (const rule of ['step-not-runnable', 'unknown-task', 'cycle']) assert.match(r.out, new RegExp(rule));
    assert.match(lint(project(), (p) => { p.tasks[1].id = 'T1'; }).out, /duplicate-task/);
  });
  test('a closing check whose exit code another command hides', () => {
    for (const command of ['npm test; true', 'npm test || true', 'npm test &', 'sh -c "npm test"']) {
      const r = lint(project(), (p) => { p.closingChecks = [{ command: 'npm run lint', expected: 'exit 0' }, { command, expected: 'exit 0' }]; });
      assert.equal(r.status, 1, command);
      assert.match(r.out, /^closing {2}check-masked {2}/m, command);
    }
    assert.equal(lint(project(), (p) => { p.closingChecks = [{ command: 'npm run lint && npm test', expected: 'exit 0' }]; }).status, 0);
  });
  test('what a title rejects', () => {
    const cases = { 'The tool does not depend on toolkits; it has its own': [['toolkit']], 'The kernel has zero runtime dependencies': [['runtime', 'dependency']],
      'The CLI never widens permissions automatically': [['widen', 'permission', 'automatically']], 'It ships machinery, not role files': [['role', 'fil']], 'Non usiamo Redis': [['redi']], 'The app may not offer a shared login or keep passwords': [['offer', 'shar', 'login'], ['keep', 'password']], 'Prices are in euro': [], 'No longer than five minutes': [] };
    for (const [title, expected] of Object.entries(cases)) assert.deepEqual(rejectedBy(title), expected, title);
  });
  test('exit 2: no file, no JSON, another schema, an invalid plan; no memory is said', () => {
    const root = project();
    const run = (...args) => spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'plan', ...args], { cwd: root, encoding: 'utf8' });
    fs.writeFileSync(path.join(root, 'x.json'), '{');
    fs.writeFileSync(path.join(root, 'y.json'), '{"schema":"plan.v1"}');
    fs.writeFileSync(path.join(root, 'z.json'), '{"schema":"plan.v2"}');
    for (const args of [[], ['lint'], ['lint', 'none.json'], ['lint', 'x.json'], ['lint', 'y.json'], ['lint', 'z.json'], ['nope', 'x.json']]) assert.equal(run(...args).status, 2, args.join(' '));
    fs.rmSync(path.join(root, '.emberdoor'), { recursive: true });
    assert.match(lint(root).out, /decisions: not compared, this project has no Emberdoor memory/);
  });
});
