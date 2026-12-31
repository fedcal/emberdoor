/**
 * M101: what is refused before a subagent is sent out (hooks/dispatch-gate.mjs): write sets that meet,
 * and a context under pressure with nothing written down. The shipped hook is spawned each time.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import {
  cleanUp, compacted, contextOf, denialOf, events, handoff, hook, hookStarted, notice, PLUGIN, project, prompt, says, session, temp, uses,
} from './fixtures/orchestration.mjs';
import { declaredWrites, overlaps, planOverlaps } from '../lib/orchestration/write-sets.mjs';

after(cleanUp);

let calls = 0;
const dispatch = (root, s, text, over = {}) => ({
  hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: `call-${calls += 1}`, transcript_path: s.file,
  tool_input: { subagent_type: 'scout', prompt: text }, ...over,
});
const send = (root, s, text, over) => hook('dispatch-gate.mjs', root, dispatch(root, s, text, over));
const journal = (root) => fs.readFileSync(path.join(root, '.emberdoor', 'scratch', 'session-1', 'dispatches.jsonl'), 'utf8');

describe('the write set a prompt declares', () => {
  test('on its line, as the list under it, none, or not at all', () => {
    assert.deepEqual(declaredWrites('Do it.\nWrites: src/a.ts, `docs/b.md`.\nThen stop.'), ['src/a.ts', 'docs/b.md']);
    assert.deepEqual(declaredWrites('**Write set:**\n- src/a.ts\n* docs/\n\n- not this'), ['src/a.ts', 'docs/']);
    assert.deepEqual(declaredWrites('Writes: none'), []);
    for (const text of ['It writes: nothing to see', 'Writes:', '', undefined]) assert.equal(declaredWrites(text), null, String(text));
  });

  test('two sets meet on the same file, in a folder, through a pattern, and in another letter case', () => {
    const meet = (a, b, roots) => overlaps([a], [b], roots).length === 1;
    for (const [a, b] of [['src/a.ts', './src/a.ts'], ['src', 'src/a.ts'], ['src/**', 'src/x/y.ts'], ['src/*.ts', 'src/a.ts'], ['**/*.md', 'docs/a.md'],
      ['SRC/A.ts', 'src/a.TS'], ['src\\a.ts', 'src/a.ts'], ['.', 'any/file.txt'], ['src/x/../a.ts', 'src/a.ts'], ['**/x.md', 'docs/'], ['a/*b', 'a/x*'], ['src/v1.d/', 'src/v1.d/f.ts']]) assert.ok(meet(a, b), `${a} meets ${b}`);
    for (const [a, b] of [['src/a.ts', 'src/b.ts'], ['src', 'srcs/a.ts'], ['src/*.ts', 'src/a.js'], ['**/*.md', 'src/a.ts'], ['docs/en/**', 'docs/it/**'], ['a/x*', 'a/y*'], ['src/a.ts', 'src/a.ts.map']]) assert.ok(!meet(a, b), `${a} does not meet ${b}`);
    assert.ok(meet('/work/p/src/a.ts', 'src/a.ts', ['/work/p']));
  });

  test('a pattern of many stars is compared in bounded time', () => {
    const many = Array(40).fill('**').join('/');
    const t0 = performance.now();
    overlaps([`${many}/x.ts`], [`${many}/y.ts`]);
    assert.ok(performance.now() - t0 < 500);
  });
});

describe('a fan-out whose write sets meet', () => {
  test('is refused with no configuration, naming the files; one that does not meet goes', () => {
    const root = project();
    const s = session();
    assert.equal(send(root, s, 'Writes: src/api/**, docs/api.md'), null);
    const why = denialOf(send(root, s, 'Writes: src/api/users.ts, docs/api.md'));
    assert.match(why, /fan-out-overlap/);
    assert.match(why, /src\/api\/users\.ts meets src\/api\/\*\*, given to scout/);
    assert.match(why, /docs\/api\.md, given to scout/);
    assert.equal(send(root, s, 'Writes: src/web/**'), null);
    assert.equal(send(root, s, 'Look at src/api and report.'), null, 'nothing declared, no opinion');
    assert.equal(events(root, 'gate_blocked').filter((e) => e.gate === 'fan-out-overlap').length, 1);
  });

  test('a refused dispatch holds nothing', () => {
    const root = project();
    const s = session();
    send(root, s, 'Writes: a.ts');
    assert.ok(denialOf(send(root, s, 'Writes: a.ts, b.ts')));
    assert.equal(send(root, s, 'Writes: b.ts'), null);
  });

  test('is let go with a warning under "warn", and not looked at under "off"', () => {
    for (const [config, says_] of [[{ orchestration: { overlap: 'warn' } }, true], [{ enforcement: 'warn' }, true], [{ orchestration: { overlap: 'off' } }, false], [{ enforcement: 'off' }, false]]) {
      const root = project({ config });
      const s = session();
      send(root, s, 'Writes: a.ts');
      const text = contextOf(send(root, s, 'Writes: a.ts'));
      if (says_) assert.match(text, /a warning\): this subagent would write files[\s\S]*a\.ts/); else assert.equal(text, null);
    }
  });

  test('silent before emberdoor init; an unexpired override lets it go, an expired one does not', () => {
    const none = project({ init: false });
    const s = session();
    send(none, s, 'Writes: a.ts');
    assert.equal(send(none, s, 'Writes: a.ts'), null);
    assert.equal(fs.existsSync(path.join(none, '.emberdoor')), false);
    for (const [expires, goes] of [['2999-01-01', true], ['2020-01-01', false]]) {
      const root = project();
      fs.writeFileSync(path.join(root, '.emberdoor', 'overrides.json'), JSON.stringify({ overrides: [{ gate: 'fan-out-overlap', reason: 'x', expires }] }));
      send(root, s, 'Writes: a.ts');
      assert.equal(send(root, s, 'Writes: a.ts') === null, goes, expires);
    }
  });

  test('an input without a prompt is refused, and says no value of it', () => {
    const root = project();
    const why = denialOf(send(root, session(), 'x', { tool_input: { secretField: 'secret-value' } }));
    assert.match(why, /unreadable/);
    assert.ok(!why.includes('secret-value'));
  });

  test('the journal holds the paths and no other text of the prompt', () => {
    const root = project();
    send(root, session(), 'The customer is Anna.\nWrites: a.ts');
    assert.ok(!journal(root).includes('Anna'));
  });
});

describe('two dispatches at the same moment', () => {
  test('of eight with the same file exactly one goes, every time', async () => {
    for (let round = 0; round < 3; round += 1) {
      const root = project();
      const s = session();
      const started = Array.from({ length: 8 }, () => hookStarted('dispatch-gate.mjs', root, dispatch(root, s, 'Writes: src/same.ts')));
      const codes = (await Promise.all(started.map((x) => x.done))).map((r) => r.code).sort();
      assert.deepEqual(codes, [0, 2, 2, 2, 2, 2, 2, 2]);
    }
  });

  test('a gate killed at any moment leaves no lock: the next dispatches are still judged', async () => {
    const root = project();
    const s = session();
    for (const ms of [5, 20, 35, 50, 65, 80]) {
      const { child, done } = hookStarted('dispatch-gate.mjs', root, dispatch(root, s, `Writes: killed-${ms}.ts`));
      setTimeout(() => child.kill('SIGKILL'), ms);
      await done;
    }
    assert.equal(send(root, s, 'Writes: a.ts'), null);
    assert.ok(denialOf(send(root, s, 'Writes: a.ts')));
  });

  test('a line cut in half by a kill hides neither the claim before it nor the one after', () => {
    const root = project();
    const s = session();
    send(root, s, 'Writes: a.ts');
    fs.appendFileSync(path.join(root, '.emberdoor', 'scratch', 'session-1', 'dispatches.jsonl'), '\n{"id":"call-x","wri');
    assert.equal(send(root, s, 'Writes: b.ts'), null);
    assert.ok(denialOf(send(root, s, 'Writes: a.ts')));
    assert.ok(denialOf(send(root, s, 'Writes: b.ts')));
  });
});

describe('a write set is held as long as its subagent runs', () => {
  const start = (records, age = 0) => {
    const root = project();
    const s = session();
    const first = dispatch(root, s, 'Writes: a.ts');
    assert.equal(hook('dispatch-gate.mjs', root, first), null);
    const own = s.agent('a1', first.tool_use_id, records);
    if (age) { const at = new Date(Date.now() - age); fs.utimesSync(own, at, at); }
    return { root, s, own, again: () => send(root, s, 'Writes: a.ts') };
  };

  test('held while it works, free when it has reported or failed', () => {
    assert.ok(denialOf(start([prompt(), uses('Read')]).again()));
    assert.equal(start([prompt(), uses('Read'), says()]).again(), null);
    assert.equal(start([prompt(), uses('SubagentHandback', {})]).again(), null);
    assert.equal(start([prompt(), { type: 'assistant', isApiErrorMessage: true, message: { id: 'e', content: [] } }]).again(), null);
  });

  test('free when the runtime stopped it at its limit, held again once it is resumed', () => {
    const run = start([prompt(), uses('Read')]);
    run.s.add(notice('a1', { turnLimit: { turns: 10 } }));
    assert.equal(run.again(), null);
    const other = start([prompt(), uses('Read')]);
    other.s.add(notice('a1', { turnLimit: { turns: 10 } }));
    const later = new Date(Date.now() + 60_000);
    fs.utimesSync(other.own, later, later);
    assert.ok(denialOf(other.again()), 'written to after the notice');
  });

  test('a session killed with its subagents and resumed later is not held up by them', () => {
    assert.equal(start([prompt(), uses('Read')], 31 * 60_000).again(), null);
  });
});

describe('a context under pressure', () => {
  const window = { context_window: { context_window_size: 1000 } };
  const run = (parent, { config, over = window } = {}) => send(project({ config }), session(parent), 'Look.', over);

  test('the next dispatch is refused until a handoff was written under pressure, with no configuration', () => {
    const why = denialOf(run([prompt(), uses('Read', {}, { tokens: 850 })]));
    assert.match(why, /context-checkpoint[\s\S]*85% full[\s\S]*handoff\.v2/);
    assert.equal(run([prompt(), uses('Read', {}, { tokens: 850 }), handoff('partial', 860)]), null);
    assert.ok(denialOf(run([prompt(), handoff('partial', 300), uses('Read', {}, { tokens: 850 })])), 'one from before the pressure does not count');
  });

  test('no pressure below the share, after a compaction, or where the runtime names no window', () => {
    assert.equal(run([prompt(), uses('Read', {}, { tokens: 700 })]), null);
    assert.equal(run([prompt(), uses('Read', {}, { tokens: 900 }), compacted()]), null);
    assert.equal(run([prompt(), uses('Read', {}, { tokens: 900 })], { over: {} }), null);
  });

  test('"advised" says so and lets it go, "off" says nothing', () => {
    const full = [prompt(), uses('Read', {}, { tokens: 900 })];
    assert.match(contextOf(run(full, { config: { orchestration: { contextPressure: { checkpoint: 'advised' } } } })), /90% full/);
    assert.equal(run(full, { config: { orchestration: { contextPressure: { checkpoint: 'off' } } } }), null);
  });
});

describe('emberdoor orchestration check', () => {
  const task = (id, modify, dependsOn = []) => ({ id, title: id, dependsOn, files: { create: [], modify, test: [] } });
  const check = (plan) => {
    const root = project();
    const file = path.join(temp('plan'), 'plan.json');
    if (plan !== undefined) fs.writeFileSync(file, typeof plan === 'string' ? plan : JSON.stringify(plan));
    return spawnSync(process.execPath, [path.join(PLUGIN, 'bin', 'emberdoor.mjs'), 'orchestration', 'check', file], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });
  };

  test('names the files two tasks of a plan would write at the same time, exit 1; in sequence it is clean', () => {
    const r = check({ schema: 'plan.v2', tasks: [task('t1', ['src/a.ts']), task('t2', ['src/**'])] });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /t1 and t2[\s\S]*src\/a\.ts meets src\/\*\*/);
    assert.equal(check({ schema: 'plan.v2', tasks: [task('t1', ['src/a.ts']), task('t2', ['src/b.ts'], ['t1']), task('t3', ['src/a.ts'], ['t2'])] }).status, 0);
    assert.deepEqual(planOverlaps({ tasks: [task('a', ['x'], ['b']), task('b', ['x'], ['a'])] }), [], 'a circle does not hang');
  });

  test('could not measure: no file, not JSON, not a plan.v2, no task', () => {
    for (const plan of [undefined, '{', { schema: 'plan.v1' }, { schema: 'plan.v2', tasks: [] }]) assert.equal(check(plan).status, 2);
  });
});
