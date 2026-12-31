/** choose-pattern (ROADMAP M150): the catalogue is complete, and a choice without a reason is refused. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CATALOGUE, FAMILIES, checkCatalogue, judgeChoice, main } from '../skills/choose-pattern/scripts/patterns.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(PLUGIN, 'skills', 'choose-pattern', 'scripts', 'patterns.mjs');
const page = fs.readFileSync(path.join(PLUGIN, 'skills', 'choose-pattern', 'SKILL.md'), 'utf8');
const data = JSON.parse(fs.readFileSync(CATALOGUE, 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pattern-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const file = (name, value) => { const f = path.join(tmp, name); fs.writeFileSync(f, typeof value === 'string' ? value : JSON.stringify(value)); return f; };
const run = (...argv) => { const out = []; const code = main(argv, (l) => out.push(l), (l) => out.push(l)); return { code, out: out.join('\n') }; };
/** A copy of the catalogue with one entry changed. */
const withEntry = (id, change) => ({ ...data, patterns: data.patterns.map((p) => (p.id === id ? change(p) : p)) });
const without = (key) => (p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== key));

describe('the catalogue', () => {
  test('is complete: eight families, each with an entry of its own', () => {
    assert.deepEqual(checkCatalogue(data), []);
    assert.equal(FAMILIES.length, 8);
    assert.equal(run('check').code, 0);
  });
  for (const key of ['force', 'cost', 'notWhen', 'first', 'warning', 'source', 'undo', 'needsSecond', 'idiom']) {
    test(`an entry without "${key}" exits 1 and is named`, () => {
      const r = run('check', '--file', file(`${key}.json`, withEntry('strategy', without(key))));
      assert.equal(r.code, 1);
      assert.match(r.out, /strategy: /);
    });
  }
  test('blank text, a source nobody opened and a day in the future do not count', () => {
    assert.match(checkCatalogue(withEntry('state', (p) => ({ ...p, cost: '  ' }))).join(), /state: missing: what it costs/);
    assert.match(checkCatalogue(withEntry('state', (p) => ({ ...p, source: { ...p.source, read: undefined } }))).join(), /no day on which/);
    assert.match(checkCatalogue(withEntry('state', (p) => ({ ...p, source: { ...p.source, read: '2999-01-01' } }))).join(), /no day on which/);
  });
  test('an empty family is named, and pointers alone do not fill one', () => {
    const r = checkCatalogue({ ...data, patterns: data.patterns.filter((p) => p.family !== 'ai-agent' || p.owner) });
    assert.deepEqual(r, ['family "ai-agent" has no complete entry']);
  });
  test('an entry that another asset owns repeats nothing, and its owner exists', () => {
    assert.match(checkCatalogue(withEntry('saga', (p) => ({ ...p, cost: 'x' }))).join(), /saga: belongs to .* remove cost/);
    assert.match(checkCatalogue(withEntry('saga', (p) => ({ ...p, owner: ['emberdoor-dev', 'nobody'].join(':') }))).join(), /does not exist/);
  });
  test('a broken file is exit 2, not a clean catalogue', () => {
    assert.equal(run('check', '--file', file('broken.json', '{')).code, 2);
    assert.equal(run('check', '--file', file('empty.json', '{}')).code, 1);
    for (const [i, bad] of [null, 3, [], { patterns: [null] }, { patterns: ['x'] }, { patterns: {} }].entries()) {
      const r = run('check', '--file', file(`bad-${i}.json`, JSON.stringify(bad)));
      assert.equal(r.code, 2, JSON.stringify(bad)); assert.match(r.out, /is not a catalogue/);
    }
  });
  test('installed alone, it finds its own assets and says how many owners it could not check', () => {
    const home = path.join(tmp, 'market', 'emberdoor-dev', '9.9.9');
    for (const d of ['.claude-plugin', 'agents', 'lib', 'skills']) fs.cpSync(path.join(PLUGIN, d), path.join(home, d), { recursive: true });
    const check = (...argv) => spawnSync(process.execPath, [path.join(home, 'skills', 'choose-pattern', 'scripts', 'patterns.mjs'), 'check', ...argv], { encoding: 'utf8' });
    const others = data.patterns.filter((p) => p.owner && !p.owner.startsWith('emberdoor-dev:')).length;
    assert.ok(others > 0);
    const r = check();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, new RegExp(`${others} of these could not be checked`));
    assert.ok(!/could not be checked/.test(run('check').out), 'in the repository every owner is there');
    const wrong = check('--file', file('own.json', withEntry('saga', (p) => ({ ...p, owner: ['emberdoor-dev', 'nobody'].join(':') }))));
    assert.equal(wrong.status, 1); assert.match(wrong.stdout, /does not exist/);
  });
});

describe('list and show', () => {
  test('list names each pattern once; a family narrows it; an unknown one is refused', () => {
    assert.equal(run('list').out.split('\n').length, data.patterns.length);
    assert.ok(run('list', '--family', 'data').out.split('\n').every((l) => l.startsWith('data ')));
    assert.equal(run('list', '--family', 'x').code, 2);
  });
  test('show puts the simpler thing first and sends an owned pattern to its owner', () => {
    assert.match(run('show', 'strategy').out, /^Strategy .*\n {2}Try first: /);
    assert.match(run('show', 'saga').out, /ask emberdoor-dev:integration-architect/);
    const r = run('show', 'nope'); assert.equal(r.code, 1); assert.match(r.out, /not in the catalogue: nope/);
  });
});

describe('judging a choice', () => {
  const good = JSON.parse(/```json\n([\s\S]*?)```/.exec(page)[1]);
  const judge = (change) => judgeChoice({ ...good, ...change }, data.patterns);
  test('the example of the skill is accepted, by the command as it is printed', () => {
    const r = spawnSync(process.execPath, [SCRIPT, 'judge', file('choice.json', good)], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Accepted: strategy\.\nEasy to undo/);
  });
  test('with no forces there is no pattern, only the questions', () => {
    for (const forces of [undefined, [], ['  ']]) {
      const r = judge({ forces });
      assert.equal(r.verdict, 'ask'); assert.match(r.lines[0], /^No pattern yet\. Say first/);
    }
  });
  test('an attribute without a number, or more than three, is refused', () => {
    assert.match(judge({ attributes: [{ name: 'speed', number: 'fast' }] }).lines.join(), /"speed" has no number/);
    assert.match(judge({ attributes: Array(4).fill({ name: 'a', number: '1' }) }).lines.join(), /one to 3/);
  });
  test('"none" has to be compared, and a number has to rule it out', () => {
    assert.match(judge({ options: [good.options[1], { id: 'state' }] }).lines.join(), /"none" is not among the options/);
    assert.match(judge({ options: [{ id: 'none' }, good.options[1]] }).lines.join(), /"none" is enough unless a number rules it out/);
    assert.match(judge({ options: [{ id: 'none', ruledOutBy: 'taste' }, good.options[1]] }).lines.join(), /"none" is enough/);
  });
  test('one implementation and no second one is refused, also when it is written twice', () => {
    for (const implementations of [undefined, ['DHL'], ['DHL', ' dhl ']]) {
      const r = judge({ options: [good.options[0], { id: 'strategy', implementations }] });
      assert.equal(r.verdict, 'refused'); assert.match(r.lines.join(), /refused: "strategy" has (one|no) named implementation/);
    }
  });
  test('a pattern that varies nothing does not need a second; one the catalogue does not know does', () => {
    const pick = (id) => judge({ options: [good.options[0], { id }], chosen: id });
    assert.equal(pick('optimistic-lock').verdict, 'accepted');
    assert.equal(pick('visitor').verdict, 'refused');
  });
  test('"none" is accepted without a second case', () => {
    assert.deepEqual(judge({ chosen: 'none' }).lines[0], 'Accepted: no pattern.');
  });
  test('a choice that is hard to undo is sent to write-adr with a command that fails', () => {
    const r = judge({ options: [good.options[0], { id: 'pure-core' }], chosen: 'pure-core' });
    assert.match(r.lines[1], /write-adr, with one command that fails/);
  });
  test('an owned pattern is sent to its owner, and a choice outside the options is refused', () => {
    assert.match(judge({ options: [good.options[0], { id: 'saga' }], chosen: 'saga' }).lines.join(), /belongs to emberdoor-dev:integration-architect/);
    assert.match(judge({ chosen: 'state' }).lines.join(), /not among the options/);
  });
  test('a file that cannot be read is exit 2', () => {
    assert.equal(run('judge', path.join(tmp, 'missing.json')).code, 2);
    assert.equal(run('judge').code, 2);
  });
});

test('the architects that leave in-process design out say who takes it', () => {
  for (const a of ['integration-architect', 'solution-architect']) assert.match(fs.readFileSync(path.join(PLUGIN, 'agents', `${a}.md`), 'utf8'), /`choose-pattern`/, a);
});
