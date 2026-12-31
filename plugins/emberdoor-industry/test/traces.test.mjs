/** ROADMAP M133 and M134: hazards, safety functions and the lifecycle, linked by identifiers (REQ-CONS-IND-035 to -037, -053). */
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';

import { cleanUp, commit, decision, fact, git, project, put, run } from './helpers.mjs';

after(cleanUp);
const hazards = (list) => ({ 'docs/hazards.json': { hazards: list } });
const TEST = { 'test/dose.test.js': "test('REQ-001 warns above the maximum', () => {});" };
const one = (over = {}, control = {}) => ({ id: 'HZ-1', description: 'Wrong dose shown', controls: [{ id: 'C1', description: 'warning', verifiedBy: ['test/dose.test.js#warns above'], ...control }], ...over });
const accepted = decision('healthcare', 'd4', 'accepted', 'HZ-1');
const trace = (packs, files) => run(project(packs, files), ['hazards']);

describe('hazards (REQ-CONS-IND-036)', () => {
  test('every link followed: clean, with the count, and nothing about whether the list is enough', async () => {
    const r = await trace(['healthcare'], { ...hazards([one()]), ...TEST, ...accepted });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /links checked: 2/);
    assert.match(r.out, /Whether the list is complete is for the risk owner/);
  });
  test('no verification, a test that is not there, a name that is not in it, nobody who accepts', async () => {
    const found = async (control, files = accepted) => (await trace(['healthcare'], { ...hazards([one({}, control)]), ...TEST, ...files })).out;
    assert.match(await found({ verifiedBy: [] }), /HZ-1 \/ C1: nothing verifies this control/);
    assert.match(await found({ verifiedBy: ['test/none.test.js'] }), /does not exist/);
    assert.match(await found({ verifiedBy: ['test/dose.test.js#other'] }), /holds no test "other"/);
    assert.match(await found({}, {}), /nobody has accepted the risk that is left/);
    assert.match(await found({}, decision('healthcare', 'd4', 'not-accepted', 'HZ-1')), /did not accept/);
  });
  test('a verification that names no test does not count', async () => {
    const files = { ...TEST, ...accepted, 'test/empty.test.js': 'const a = 1;', 'test/ten.test.js': "test('REQ-010 logs the dose', () => {});" };
    const found = async (ref) => (await trace(['healthcare'], { ...hazards([one({}, { verifiedBy: [ref] })]), ...files })).out;
    for (const ref of ['t', 'TODO', 'test', 'a', 'TODO write the test']) assert.match(await found(ref), /missing verification: ".*" is not a test file, an identifier or the name of a test/, ref);
    for (const [ref, says] of [['test/dose.test.js#war', /holds no test "war"/], ['test/empty.test.js', /holds no test/], ['REQ-01', /no test names "REQ-01"/], ['REQ-0', /no test names/]]) assert.match(await found(ref), says, ref);
    files['test/more.test.js'] = "import assert from 'node:assert';\nconst limit = readLimit();\ntest(\n  'refuses a wrong unit', () => assert.ok(limit));\n";
    files['test/test_pump.py'] = 'def test_pump_stops_on_alarm():\n    assert pump.stopped\n';
    for (const ref of ['import assert', 'const limit', 'test/more.test.js#import']) assert.match(await found(ref), /missing verification/, ref);
    for (const ref of ['refuses a wrong unit', 'test_pump_stops_on_alarm', 'test/test_pump.py#test_pump_stops_on_alarm']) assert.doesNotMatch(await found(ref), /missing verification/, ref);
    for (const ref of ['REQ-001', 'REQ_001', 'warns above the maximum', 'test/dose.test.js', 'REQ-010']) assert.doesNotMatch(await found(ref), /missing verification/, ref);
  });
  test('an empty list is for the risk owner, no file is not measured, and a file that is not JSON neither', async () => {
    const empty = await trace(['healthcare'], hazards([]));
    assert.equal(empty.code, 1);
    assert.match(empty.out, /a record for the risk owner to sign, not a result/);
    assert.equal((await trace(['healthcare'], {})).code, 2);
    assert.equal((await trace(['healthcare'], { 'hazards.json': '{' })).code, 2);
  });
});

describe('safety functions (REQ-CONS-IND-053)', () => {
  const req = (text) => ({ 'docs/requirements/stop.md': `# REQ-001 Stop\n\n${text}\n` });
  const stop = one({}, { id: 'C1', safetyFunction: true, requirements: ['REQ-001'] });
  const d4 = decision('robotics', 'd4', 'accepted', 'HZ-1');
  const d3 = { '.emberdoor/industry/decisions/robotics.d3.json': { pack: 'robotics', decision: 'd3', answer: 'Stop within 200 ms, PL d', decidedBy: 'Ada Rossi', decidedOn: '2026-12-01', basis: [] } };
  test('a value and a level need the decision of a person behind them', async () => {
    const files = { ...hazards([stop]), ...TEST, ...req('The arm stops in 200 ms. PL d.'), ...d4 };
    const without = await trace(['robotics'], files);
    assert.equal(without.code, 1);
    assert.match(without.out, /no person has recorded what this safety function must do/);
    assert.match(without.out, /states "200 ms", and that value has no human decision/);
    assert.match(without.out, /PL d: a level with no human decision/);
    const withIt = await trace(['robotics'], { ...files, ...d3 });
    assert.equal(withIt.code, 0, withIt.out);
  });
  test('another value than the decided one is named', async () => assert.match((await trace(['robotics'], { ...hazards([stop]), ...TEST, ...req('The arm stops in 500 ms.'), ...d4, ...d3 })).out, /"500 ms"/));
  test('a value inside a longer one is not the decided one, and a time in other words is', async () => {
    const say = async (text) => (await trace(['robotics'], { ...hazards([stop]), ...TEST, ...req(text), ...d4, ...d3 })).out;
    assert.match(await say('The arm stops in 20 ms.'), /states "20 ms"/);
    assert.doesNotMatch(await say('The arm stops in 0,2 seconds, performance level d.'), /no human decision/);
  });
  test('levels in words, and a stop time in a control nobody marked or in a document, are found', async () => {
    const root = project(['robotics'], { ...hazards([one({}, { description: 'The gripper stops within 50 ms, category 3' })]), ...TEST, ...d4, 'docs/design.md': 'We aim at Performance Level d.\n\nIl braccio si ferma in 80 ms. The log is kept for 30 s. The PL a person assigns. PL e SIL sono di una persona. The API response takes 90 ms. React renders in 9 ms.\n', 'README.md': 'It is built to safety integrity level 2 and PL e.' });
    const { out, code } = await run(root, ['hazards']);
    assert.equal(code, 1);
    for (const re of [/states "50 ms" for a stop and is not marked a safety function/, /category 3: a level/, /docs\/design\.md +Performance Level d: a level/, /docs\/design\.md +80 ms: a time for a stop/, /README\.md +safety integrity level 2: a level/, /README\.md +PL e: a level/]) assert.match(out, re);
    assert.doesNotMatch(out, /30 s:|PL a|docs\/design\.md +PL e|90 ms|9 ms:/);
    const care = await trace(['healthcare'], { ...hazards([one({ harm: 'a category 3 pressure injury' })]), ...TEST, ...accepted });
    assert.doesNotMatch(care.out, /category 3/);
  });
  test('no control marked and nobody who said that there is none is an open question', async () => {
    const files = { ...hazards([one()]), ...TEST, ...d4 };
    const open = await trace(['robotics'], files);
    assert.equal(open.code, 1);
    assert.match(open.out, /no control is marked a safety function, and no person has said that there is none/);
    assert.match((await trace(['robotics'], { ...files, ...fact({ 'product.safety-function': true }) })).out, /something here keeps people safe, and no control is marked/);
    assert.doesNotMatch((await trace(['healthcare'], { ...hazards([one()]), ...TEST, ...accepted })).out, /safety function/);
  });
  test('"none", recorded by a person, is said with the name', async () => {
    const r = await trace(['robotics'], { ...hazards([one()]), ...TEST, ...d4, ...fact({ 'product.safety-function': false }) });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /safety functions: not applicable, Ada Rossi recorded/);
  });
  test('code changed after its review is stale', async () => {
    const root = project(['robotics'], { ...TEST, ...req('It stops.'), ...d4, ...d3, 'src/stop.c': '1' });
    const at = git(root, 'rev-parse', 'HEAD');
    put(root, 'docs/hazards.json', { hazards: [one({}, { safetyFunction: true, requirements: ['REQ-001'], paths: ['src/stop.c'], review: { by: 'Ada Rossi', on: '2026-12-01', commit: at } })] });
    assert.equal((await run(root, ['hazards'])).code, 0);
    put(root, 'src/stop.c', '2');
    commit(root);
    assert.match((await run(root, ['hazards'])).out, /stale: src\/stop\.c changed after the review/);
  });
});

describe('lifecycle (REQ-CONS-IND-035, -037)', () => {
  const REQ = { 'docs/requirements/dose.md': '# REQ-001 Warn\n\ntext\n\n# REQ-002 Log\n\ntext\n' };
  test('a requirement with no test and a test with no requirement', async () => {
    const r = await run(project(['healthcare'], { ...REQ, ...TEST, 'test/x.test.js': 'test("REQ_009 old")' }), ['lifecycle']);
    assert.equal(r.code, 1);
    assert.match(r.out, /REQ-002: no test carries this identifier/);
    assert.match(r.out, /REQ-009: named by a test and by no requirement/);
    assert.match(r.out, /2 requirements, 1 with a test, 1 without; 1 orphan/);
    assert.equal((await run(project(['healthcare'], TEST), ['lifecycle'])).code, 2);
  });
  test('a changed requirement needs a design decision, or the note that there is none, and its line in the release', async () => {
    const root = project(['healthcare'], { 'docs/requirements/dose.md': '# REQ-001 Warn\n\ntext\n', ...TEST });
    put(root, 'README.md', 'x');
    commit(root);
    const none = await run(root, ['lifecycle', '--range', 'HEAD~1..HEAD']);
    assert.equal(none.code, 0, none.out);
    assert.match(none.out, /0 requirements changed/);
    put(root, 'docs/requirements/dose.md', '# REQ-001 Warn\n\nanother text\n');
    commit(root);
    const r = await run(root, ['lifecycle', '--range', 'HEAD~1..HEAD']);
    assert.match(r.out, /REQ-001: changed, with no design decision/);
    assert.match(r.out, /REQ-001: changed, and there is no release record/);
    put(root, 'docs/adr/0001.md', 'For REQ-001');
    put(root, 'docs/releases/1.1.md', 'Holds REQ-001');
    commit(root);
    assert.equal((await run(root, ['lifecycle', '--range', 'HEAD~2..HEAD'])).code, 0);
    assert.equal((await run(root, ['lifecycle', '--range', 'nope..HEAD'])).code, 2);
  });
  test('the record of a release holds the index, the traces, the claims and what it waits for', async () => {
    const root = project(['healthcare'], { ...REQ, ...TEST, 'README.md': 'It diagnoses flu.' });
    const r = await run(root, ['release', '1.0.0']);
    assert.equal(r.code, 1);
    assert.match(r.out, /This release waits for a person: healthcare d1/);
    assert.match(r.out, /written: \.emberdoor\/industry\/releases\/1\.0\.0\.json/);
    assert.equal((await run(root, ['release', '../x'])).code, 2);
  });
});
