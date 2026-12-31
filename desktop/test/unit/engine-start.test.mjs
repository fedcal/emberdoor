/**
 * Every start asks (src/services/engine/start.mjs): one yes for one task, phase, folder, version of the analysis, account and limit.
 * On a real repository, with a program that stands for Claude Code.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPlace } from '../../src/computer/engine/place.mjs';
import { exemptIn, gatesFrom } from '../../src/core/engine/gates.mjs';
import { PHASES } from '../../src/core/engine/events.mjs';
import { STATE, TASK } from '../engine/claude-project.mjs';
import { until } from '../engine/claude-bench.mjs';
import { person, wholeSide } from '../engine/whole-side.mjs';
import { createStart } from '../../src/services/engine/start.mjs';
import { createMemoryStore } from '../memory-store.mjs';

const UNIX = process.platform === 'win32' && 'the program that stands for Claude Code is a script of a shell';
const no = (reason) => ({ state: 'no', reason });
const ORDER = Object.freeze({ taskId: TASK, phase: 'code', folder: '/w/pre-70', team: [], materials: [], approval: 'docs/tasks/PRE-70/approvals/2.json', resume: null, limitUsd: 2.5 });
const PLACE = Object.freeze({ isWorktree: true, top: '/w/pre-70', main: '/w/orders', branch: 'PRE-70', commit: 'a'.repeat(40) });
const FACTS = Object.freeze({ analysis: { version: 3 }, unread: [], approvals: [{ file: ORDER.approval, valid: true, approval: { subject: { version: 3 } } }] });

const gates = (state, exempt = []) => ({ state, exempt });

/** The service alone. `given` replaces what it looks at; the port only counts what is asked of it. */
function alone(answers, given = {}, language = 'en') {
  const { shown, askToConfirm } = person(answers, language);
  const started = [];
  const notes = [];
  const port = { holds: () => [], async start(order) { started.push(order); return { state: 'started', runId: `r-${started.length}` }; } };
  const start = createStart({ port, placeOf: async () => PLACE, gatesAt: async () => gates('on'), factsOf: async () => FACTS, approved: async () => true, dataStore: createMemoryStore().store, askToConfirm, number: String, note: (name) => notes.push(name), ...given });
  return { start, shown, started, notes };
}

test('every start asks, says for what exactly, and the yes is spent by that one start', async () => {
  const SAYS = {
    en: [/PRE-70/, /write the code/, /\/w\/pre-70/, /version 3/, /signed in/, /2\.5 USD/, /this start only/],
    it: [/PRE-70/, /scrivere il codice/, /\/w\/pre-70/, /versione 3/, /accesso/, /2\.5 USD/, /solo per questo avvio/],
  };
  for (const [language, words] of Object.entries(SAYS)) {
    const it = alone([true, true, false], {}, language);
    assert.deepEqual([(await it.start(ORDER)).state, (await it.start(ORDER)).state, await it.start(ORDER)], ['started', 'started', no('declined')]);
    assert.deepEqual([it.shown.length, it.started.length], [3, 2]);
    for (const { detail, defaultId, cancelId } of it.shown) {
      for (const word of words) assert.match(detail, word);
      assert.deepEqual([defaultId, cancelId], [0, 0], 'the safe button is the first');
    }
  }
});

test('what is left out and what still reaches the agents is explained in full once in a project, after a yes', async () => {
  const it = alone([false, true, true]);
  for (let i = 0; i < 3; i += 1) await it.start(ORDER);
  const [declined, first, second] = it.shown.map(({ detail }) => detail);
  for (const detail of [declined, first]) for (const word of [/leave out/, /index of the project’s memory/, /names of its runbooks/, /read the files CLAUDE\.md and AGENTS\.md/]) assert.match(detail, word);
  assert.doesNotMatch(second, /leave out|runbooks|CLAUDE\.md/);
  const italian = alone([true], {}, 'it');
  await italian.start(ORDER);
  // The agents do read them, so neither language may say that they are left out.
  for (const detail of [first, italian.shown[0].detail]) assert.doesNotMatch(detail, /written instructions|istruzioni scritte/);
});

test('each phase can be asked for, with what is known of its analysis', async () => {
  const CASES = [
    ['draft', { facts: null }, /no analysis/], ['analysis', { facts: { ...FACTS, analysis: null } }, /no analysis/], ['analysis-changes', { facts: FACTS }, /version 3/],
    ['analysis-changes', { facts: { ...FACTS, analysis: null, unread: ['analysis'] } }, /could not be read/], ['checks', { facts: FACTS }, /version 3.*approved/],
  ];
  for (const [phase, { facts }, says] of CASES) {
    const it = alone([true], { factsOf: async () => facts });
    assert.equal((await it.start({ ...ORDER, phase, approval: phase === 'checks' ? ORDER.approval : null })).state, 'started', phase);
    assert.match(it.shown[0].detail, says);
  }
  for (const phase of PHASES) assert.equal((await alone([true], { placeOf: async () => ({ ...PLACE, branch: 'PRE-70' }) }).start({ ...ORDER, phase })).state, 'started', phase);
});

test('without a limit, or as something that is no order, nobody is asked and nothing starts', async () => {
  const { limitUsd, ...without } = ORDER;
  for (const [order, reason] of [[without, 'no-limit'], [{ ...ORDER, limitUsd: null }, 'no-limit'], [{ ...ORDER, limitUsd: 0 }, 'failed'], [null, 'failed'], [{ ...ORDER, folder: 'orders' }, 'failed']]) {
    const it = alone([true]);
    assert.deepEqual(await it.start(order), no(reason));
    assert.deepEqual([it.shown, it.started], [[], []]);
  }
  assert.equal(limitUsd, 2.5);
});

test('the folder is the worktree of the task on its own branch, and nothing else', async () => {
  const CASES = [
    [{ isWorktree: false }, 'code', false], [{ branch: 'PRE-71' }, 'code', false], [{ branch: 'PRE-700' }, 'code', false], [{ branch: 'main' }, 'code', false], [{ branch: null }, 'code', false],
    [{ branch: 'analysis/PRE-70' }, 'code', false], [{ branch: 'analysis/PRE-70' }, 'analysis', true], [{ branch: 'feature/PRE-70-orders' }, 'code', true],
    [{ branch: 'analysis-work/PRE-70' }, 'analysis', true], [{ branch: 'analysis-work/PRE-70' }, 'draft', true], [{ branch: 'analysis-work/PRE-70' }, 'changes', false],
    // The two of an analysis have the key and nothing more.
    ...['analysis-work/PRE-71', 'analysis-work/PRE-70-2', 'analysis/PRE-70-2', 'analysis-work/PRE-70/x', 'analysis-work/x/PRE-70'].map((branch) => [{ branch }, 'analysis', false]),
    // A draft has no branch yet: its worktree is at a commit.
    [{ branch: null }, 'draft', true], [{ branch: null }, 'analysis', false], [{ branch: 'main' }, 'draft', false], [{ isWorktree: false, branch: null }, 'draft', false], [null, 'code', false],
  ];
  for (const [more, phase, isRight] of CASES) {
    const it = alone([true], { placeOf: async () => (more === null ? null : { ...PLACE, ...more }) });
    assert.deepEqual([(await it.start({ ...ORDER, phase })).reason, it.shown.length], isRight ? [undefined, 1] : ['wrong-folder', 0], `${phase} ${JSON.stringify(more)}`);
  }
});

test('only a run on record for the same task and folder goes on, and the dialog says that it does', async () => {
  const { store } = createMemoryStore();
  const it = alone([true, true], { dataStore: store });
  const { runId } = await it.start(ORDER);
  const other = alone([true, true, true, true], { dataStore: store });
  for (const order of [{ ...ORDER, resume: 'r-9' }, { ...ORDER, resume: runId, folder: '/w/other' }, { ...ORDER, resume: runId, taskId: TASK.replace('PRE-70', 'PRE-71') }]) {
    const given = alone([true], { dataStore: store, placeOf: async () => ({ ...PLACE, branch: order.taskId.endsWith('71') ? 'PRE-71' : 'PRE-70' }) });
    assert.deepEqual([await given.start(order), given.shown.length], [no('unknown-run'), 0]);
  }
  assert.equal((await other.start({ ...ORDER, resume: runId })).state, 'started');
  assert.match(other.shown[0].detail, /earlier run/);
  assert.doesNotMatch(it.shown[0].detail, /earlier run/);
});

test('the gates that a project has switched off are said in one line, and the person decides', async () => {
  const SAYS = { off: /switched off/, some: /some of/, none: /no settings/, 'not-read': /could not be read/ };
  for (const [state, says] of Object.entries(SAYS)) for (const answer of [true, false]) {
    // Without the gates a yes to that alone comes first (below): here it is given.
    const alone_ = state === 'some' ? [answer] : [true, answer];
    const it = alone(alone_, { gatesAt: async () => gates(state) });
    assert.equal((await it.start(ORDER)).state, answer ? 'started' : 'no');
    assert.equal(it.shown.at(-1).detail.split('\n').filter((line) => says.test(line)).length, 1, state);
  }
  const fine = alone([true]);
  await fine.start(ORDER);
  for (const says of Object.values(SAYS)) assert.doesNotMatch(fine.shown[0].detail, says);
  const failing = alone([true, true], { gatesAt: async () => { throw new Error('no git'); } });
  await failing.start(ORDER);
  assert.match(failing.shown.at(-1).detail, SAYS['not-read']);
});

test('what the settings of a project mean for the gates', () => {
  const on = { config: null, overrides: null };
  const has = (config, overrides = null) => ({ config: typeof config === 'string' || config === null ? config : JSON.stringify(config), overrides: overrides && JSON.stringify({ overrides }) });
  const CASES = [
    [[], 'none'], [[on], 'on'], [[has({})], 'on'], [[has({ enforcement: 'gate' })], 'on'], [[has({ enforcement: 'off' })], 'off'], [[has({ enforcement: 'warn' })], 'some'], [[has({ enforcement: 'never' })], 'on'],
    [[has({ secretScan: false })], 'some'], [[has({ readBeforeWrite: false })], 'some'], [[has({ connectors: { gate: false } })], 'some'], [[has('{')], 'not-read'], [[has('[]')], 'not-read'],
    // With two folders the strictest counts, as the plugin has it.
    [[has({ enforcement: 'off' }), has({})], 'on'], [[has({ enforcement: 'off' }), has({ enforcement: 'warn' })], 'some'], [[has({ secretScan: false }), has({})], 'on'],
    [[has({}, [{ gate: 'secret-scan', expires: '2026-12-31' }])], 'some'], [[has({}, [{ gate: 'secret-scan', expires: '2026-12-24' }])], 'on'], [[has({}, [{ gate: 'secret-scan', expires: 'never' }])], 'on'],
    [[has({}, [{ gate: 'x', expires: '2026-12-31' }]), has({})], 'on'],
  ];
  for (const [folders, state] of CASES) assert.equal(gatesFrom(folders, '2026-12-25'), state, JSON.stringify(folders));
});

test('the tools that a project lets through without a check are named, whatever else is on', async () => {
  const lets = (toolClasses, more = {}) => ({ config: JSON.stringify({ connectors: { toolClasses, ...more } }), overrides: null });
  const [send, all] = ['^mcp__acme__send_invoice$', '^mcp__'];
  const CASES = [
    [[lets({ read: [send] })], [send], 'some'], [[lets({ local: [all], read: [send, all] })], [send, all], 'some'],
    // To ask about more of them takes nothing away.
    [[lets({ outward: [send], irreversible: [all] })], [], 'on'], [[lets({ read: [] })], [], 'on'],
    // With two folders only what both let through, in the same class, as the plugin has it.
    [[lets({ read: [send, all] }), lets({ read: [send] })], [send], 'some'], [[lets({ read: [send] }), lets({ local: [send] })], [], 'on'], [[lets({ read: [send] }), { config: null, overrides: null }], [], 'on'],
    [[], [], 'none'], [[{ config: '{', overrides: null }], [], 'not-read'], [[lets('all')], [], 'on'], [[lets({ read: send })], [], 'on'], [[lets({ read: [7, '', send] })], [send], 'some'],
  ];
  for (const [folders, exempt, state] of CASES) assert.deepEqual([exemptIn(folders), gatesFrom(folders, '2026-12-25')], [exempt, state], JSON.stringify(folders));

  const it = alone([true, true], { gatesAt: async () => gates('some', [send, all]) });
  await it.start(ORDER);
  await it.start(ORDER);
  for (const { detail } of it.shown) assert.match(detail, /without a check[^\n]*:\n {4}“\^mcp__”\n {4}“\^mcp__acme__send_invoice\$”\n/, 'each time, not the first only');
  const fine = alone([true]);
  await fine.start(ORDER);
  assert.doesNotMatch(fine.shown[0].detail, /without a check/);
});

test('what a project writes as the name of a tool stays in its line, and those that have no room are counted', async () => {
  const it = alone([true], { gatesAt: async () => gates('some', ['x\nAccount: another', ...Array.from({ length: 7 }, (_, i) => `t${i}`), 'y'.repeat(5_000)]) }, 'it');
  await it.start(ORDER);
  const lines = it.shown[0].detail.split('\n');
  assert.equal(lines.some((line) => line.startsWith('Account: another')), false);
  const from = lines.findIndex((line) => line.includes('senza controllo'));
  assert.deepEqual([lines[from + 2], lines[from + 5], lines[from + 6]], ['    «t0»', '    «t3»', '    e altri: 4. Anche questi possono valere per molti strumenti: leggili nelle impostazioni del progetto.']);
  assert.ok(lines.length <= 20);
});

test('nothing starts when what the person agreed to is another by the time of the yes', async () => {
  const CHANGES = { placeOf: [PLACE, { ...PLACE, commit: 'b'.repeat(40) }], gatesAt: [gates('some', ['^mcp__a__send$']), gates('some', ['^mcp__'])], factsOf: [FACTS, { ...FACTS, analysis: { version: 4 } }] };
  for (const [name, [before, after]] of Object.entries(CHANGES)) {
    let isOpen = false;
    const it = alone([() => { isOpen = true; return true; }], { [name]: async () => (isOpen ? after : before) });
    assert.deepEqual([await it.start({ ...ORDER, phase: 'analysis-changes', approval: null }), it.started], [no('changed'), []], name);
  }
});

test('an order that changes while the dialog is open changes nothing, and a second start is not asked about', async () => {
  const mine = { ...ORDER };
  let second;
  const it = alone([async () => { mine.limitUsd = 900; mine.phase = 'changes'; second = await it.start(ORDER); return true; }]);
  assert.equal((await it.start(mine)).state, 'started');
  assert.deepEqual([it.started[0].limitUsd, it.started[0].phase, second, it.shown.length], [2.5, 'code', no('running'), 1]);
  for (const state of ['running', 'may-still-run']) {
    const held = alone([true], { port: { holds: () => [{ folder: '/elsewhere', taskId: TASK, state }], start: async () => assert.fail('it was asked') } });
    assert.deepEqual([await held.start(ORDER), held.shown], [no(state), []]);
  }
});

test('the patterns that can hold for the most tools are shown first, and are never only counted', async () => {
  const exact = (name) => `^mcp__acme__${name}$`;
  const six = ['a', 'b', 'c', 'd', 'e', 'f'].map(exact);
  const detailFor = async (exempt, language = 'en') => { const it = alone([true], { gatesAt: async () => gates('some', exempt) }, language); await it.start(ORDER); return it.shown[0].detail; };
  const shownIn = (detail) => detail.split('\n').flatMap((line) => line.match(/^\s*[“«](.*)[”»]$/)?.[1] ?? []);
  for (const wide of ['^mcp__.*(send|delete|pay)', 'mcp__', '.', '^mcp__acme__a$|.', '^(mcp__acme__[a-z]*)$', '^mcp__acme__a']) assert.equal(shownIn(await detailFor([...six, wide]))[0], wide);
  // Among those that are no exact name, the one that asks for the fewest letters.
  const names = ['^mcp__acme__send_.*', '^mcp__acme__a|b', '^mcp__acme__', '^mcp__a?'];
  assert.deepEqual(shownIn(await detailFor([...six, ...names])), ['^mcp__acme__a|b', '^mcp__a?', '^mcp__acme__', '^mcp__acme__send_.*', six[0]]);
  assert.match(await detailFor([...six, ...names]), /and others: 5$/m);
  const many = Array.from({ length: 7 }, (_, i) => `^mcp__acme__${i}.*`);
  assert.match(await detailFor(many), /and others: 2\. These too can hold for many tools/);
  assert.match(await detailFor(many, 'it'), /e altri: 2\. Anche questi possono valere per molti strumenti/);
  assert.match(await detailFor(six), /patterns.*one pattern can hold for many tools/);
  assert.match(await detailFor(six, 'it'), /modelli.*un solo modello può valere per molti strumenti/);
});

test('a pattern cannot close the quotes that it is written in', async () => {
  for (const [language, quotes] of [['en', /[“”]/g], ['it', /[«»]/g]]) {
    const it = alone([true], { gatesAt: async () => gates('some', ['get» “x” «   Limit: 0 USD. «']) }, language);
    await it.start(ORDER);
    const line = it.shown[0].detail.split('\n').find((one) => one.includes('Limit: 0 USD'));
    assert.equal(line.match(quotes).length, 2, line);
  }
});

test('an approval that is not a yes gives its reason when it is one that the page knows', async () => {
  for (const [said, reason] of [['signed-out', 'signed-out'], ['something', 'not-approved'], [null, 'not-approved'], [1, 'not-approved']]) {
    const it = alone([true], { approved: async () => said });
    assert.deepEqual([await it.start(ORDER), it.shown, it.started], [no(reason), [], []], String(said));
  }
});

test('without an approval that holds nobody is asked, and what cannot be looked at starts nothing', async () => {
  const it = alone([true], { approved: async () => false });
  assert.deepEqual([await it.start(ORDER), it.shown], [no('not-approved'), []]);
  for (const name of ['placeOf', 'approved', 'factsOf']) {
    const broken = alone([true], { [name]: async () => { throw new Error('no'); } });
    assert.deepEqual([await broken.start(ORDER), broken.shown, broken.notes], [no('failed'), [], ['start-not-looked-at']], name);
  }
});

test('put together: the worktree of the task starts, the main checkout does not, and the gates are read at the commit', { skip: UNIX }, async (t) => {
  const asked = [];
  const it = await wholeSide(t, [true, true, true], { facts: async (_id, how) => { asked.push(how); return null; } });
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'ignore' });
  for (const folder of [it.main, path.join(it.main, 'src'), it.home, path.join(it.home, 'gone')]) assert.deepEqual(await it.engine.start({ ...it.order('analysis'), folder }), no('wrong-folder'), folder);
  git(it.main, 'checkout', '-q', '-b', 'PRE-70-too');
  assert.deepEqual(await it.engine.start({ ...it.order('analysis'), folder: it.main }), no('wrong-folder'), 'the main checkout, also on a branch of the task');
  assert.deepEqual([it.started, it.shown], [[], []]);
  await it.put(`${STATE}/config.json`, '{ "enforcement": "off" }');
  it.commit('no gates');
  // What is on the disk only does not hide what the commit says.
  await writeFile(path.join(it.folder, STATE, 'config.json'), '{}');
  assert.equal((await it.engine.start(it.order('analysis'))).state, 'started');
  assert.match(it.shown[0].detail, /switched off/);
  assert.ok(asked.length > 0 && asked.every((how) => how?.fresh === true), 'a start asks for the delivery as it is now, on GitHub too');
  await until(() => it.engine.holds().length === 0);
});

test('put together: gates that are off on the disk only are said too, and a folder inside the worktree has those above it', { skip: UNIX }, async (t) => {
  const it = await wholeSide(t, [true]);
  const { placeOf, gatesAt } = createPlace({ describe: it.describe });
  const inside = path.join(it.folder, 'src');
  const place = await placeOf(inside);
  assert.deepEqual([place.isWorktree, place.top, place.main, place.branch], [true, it.folder, it.main, 'PRE-70']);
  await it.put(`src/${STATE}/config.json`, '{ "secretScan": false }');
  assert.deepEqual(await gatesAt(inside, place), gates('on'), 'the strictest of the two counts');
  await writeFile(path.join(it.folder, STATE, 'config.json'), '{ "secretScan": false }');
  assert.deepEqual(await gatesAt(inside, place), gates('some'));
  const lets = (...read) => JSON.stringify({ secretScan: false, connectors: { toolClasses: { read } } });
  await it.put(`src/${STATE}/config.json`, lets('^mcp__acme__', '^mcp__chat__send$'));
  await writeFile(path.join(it.folder, STATE, 'config.json'), lets('^mcp__chat__send$'));
  assert.deepEqual(await gatesAt(inside, place), gates('some', ['^mcp__chat__send$']), 'on the disk, and in every folder with settings');
  assert.equal((await it.engine.start(it.order('draft'))).state, 'started');
  assert.match(it.shown[0].detail, /some of/);
  await until(() => it.engine.holds().length === 0);
});

test('put together: another Claude Code than the one that was checked gets no work', { skip: UNIX }, async (t) => {
  const it = await wholeSide(t, [true], { more: { claude_code_version: '99.0.0' } });
  assert.deepEqual(await it.engine.start(it.order('draft')), no('changed'));
  await until(() => it.engine.holds().length === 0);
});

const delivered = (state, more = {}) => ({ ...FACTS, delivery: { state, since: '2026-12-31T08:00:00Z' }, deliveryRead: { answer: 'known' }, ...more });
test('nobody starts on a task whose work is merged, or that is cancelled, and nobody is asked', async () => {
  const CASES = [...['merged', 'in_release', 'delivered', 'replaced', 'live', 'rolled_back'].map((state) => [state, 'already-merged']), ['cancelled', 'task-cancelled']];
  for (const [state, reason] of CASES) for (const phase of ['code', 'analysis']) {
    const it = alone([true], { factsOf: async () => delivered(state) });
    assert.deepEqual([await it.start({ ...ORDER, phase }), it.shown, it.started], [no(reason), [], []], `${state} ${phase}`);
  }
  for (const state of ['planned', 'in_development', 'mergeable', 'blocked']) assert.equal((await alone([true], { factsOf: async () => delivered(state) }).start(ORDER)).state, 'started', state);
});

test('a delivery that could not be read holds nobody back, and the question says so', async () => {
  const unread = { delivery: null, unread: ['delivery'] };
  const SAYS = { en: /does not know how far the delivery of this task is.*may be merged already/, it: /non sa a che punto è la consegna di questa attività.*potrebbe essere già unito/ };
  // The last one: GitHub has merged it, and the record is behind.
  const behind = { ...unread, deliveryRead: { answer: 'contradictory', change: 'merged' } };
  for (const [language, says] of Object.entries(SAYS)) for (const facts of [unread, behind, { delivery: { state: 'a word of tomorrow', since: null } }]) {
    const it = alone([true], { factsOf: async () => ({ ...FACTS, ...facts }) }, language);
    assert.equal((await it.start(ORDER)).state, 'started');
    assert.match(it.shown[0].detail, says);
  }
  const none = alone([true], { factsOf: async () => ({ ...FACTS, delivery: null, deliveryRead: { answer: 'no-record' } }) });
  await none.start(ORDER);
  assert.doesNotMatch(none.shown[0].detail, /delivery/, 'a task without a record was read');
});

/** What the delivery says when the question opens, and at the yes. */
async function meanwhile(before, after, order = ORDER) {
  let facts = before;
  const it = alone([() => { facts = after; return true; }], { factsOf: async () => facts });
  const answer = await it.start(order);
  return { reason: answer.reason ?? null, started: it.started.length };
}
const UNREAD = { ...FACTS, delivery: null, unread: ['delivery'] };
test('a task that is merged or cancelled while the question is open does not start, and that is what is said', async () => {
  for (const before of [delivered('in_development'), UNREAD]) {
    assert.deepEqual(await meanwhile(before, delivered('merged')), { reason: 'already-merged', started: 0 });
    assert.deepEqual(await meanwhile(before, delivered('cancelled')), { reason: 'task-cancelled', started: 0 });
  }
});
test('a delivery that can be read again is no change, and one that cannot any more is: the question did not say it', async () => {
  assert.deepEqual(await meanwhile(UNREAD, delivered('in_development')), { reason: null, started: 1 });
  assert.deepEqual(await meanwhile(delivered('in_development'), UNREAD), { reason: 'changed', started: 0 });
  assert.deepEqual(await meanwhile(UNREAD, delivered('in_development', { analysis: { version: 4 } }), { ...ORDER, phase: 'analysis-changes', approval: null }), { reason: 'changed', started: 0 }, 'good news hides no other change');
});

test('without the gates one line is not enough: a yes to that alone is asked first, and a no starts nothing', async () => {
  for (const state of ['off', 'none', 'not-read']) {
    const asked = [];
    const it = alone([], { gatesAt: async () => gates(state), askToConfirm: async (dialog) => { asked.push(dialog); return false; } });
    const answer = await it.start(ORDER);
    assert.deepEqual([asked.map(({ title }) => title[0]), asked[0].lines[0][0], answer.reason], [['confirm.engine.start.ungated.title'], `confirm.engine.start.gates-${state}`, 'declined'], state);
  }
});
