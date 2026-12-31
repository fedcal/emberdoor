/**
 * M101, review of 2026-12-31: how long a write set is held. A refused dispatch leaves no claim, a child may
 * have a part of what its parent holds, and an agent that may still write is a question to the person.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  background, backgroundEnd, cleanUp, contextOf, denialOf, hook, lines, notice, PLUGIN, project, prompt, says, session, uses,
} from './fixtures/orchestration.mjs';
import { ORCHESTRATION_RULE, strictestOrchestration } from '../lib/orchestration/settings.mjs';
import { declaredWrites } from '../lib/orchestration/write-sets.mjs';

after(cleanUp);

const MINUTE = 60_000;
const questionOf = (out) => (out?.hookSpecificOutput?.permissionDecision === 'ask' ? out.hookSpecificOutput.permissionDecisionReason : null);
let calls = 0;
const dispatch = (root, s, text, over = {}) => ({
  hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: `claim-${calls += 1}`, transcript_path: s.file,
  tool_input: { subagent_type: 'scout', prompt: text }, ...over,
});
const go = (root, d) => hook('dispatch-gate.mjs', root, d);
const send = (root, s, text, over) => go(root, dispatch(root, s, text, over));
const journalOf = (root) => path.join(root, '.emberdoor', 'scratch', 'session-1', 'dispatches.jsonl');

/** One subagent sent out with `a.ts`, whose transcript holds `records` and was last written `age` ago. */
function start(records, { age = 0, config } = {}) {
  const root = project({ config });
  const s = session();
  const first = dispatch(root, s, 'Writes: a.ts');
  assert.equal(go(root, first), null);
  const own = s.agent('a1', first.tool_use_id, records);
  if (age) { const at = new Date(Date.now() - age); fs.utimesSync(own, at, at); }
  return { root, s, own, add: (...more) => fs.appendFileSync(own, lines(more)), again: () => send(root, s, 'Writes: a.ts') };
}

describe('the write set a prompt declares', () => {
  test('is understood in the ordinary ways people write it, and what is not understood is kept apart', () => {
    for (const [text, expected, unread = []] of [
      ['Writes: `a.ts` and `b.ts`', ['a.ts', 'b.ts']],
      ['Writes: src/api/** (only handlers)', ['src/api/**']],
      ['Writes:\n- a.ts — the handler\n- b.ts: the test', ['a.ts', 'b.ts']],
      ['Writes: src/{a,b}.ts, c.ts', ['src/a.ts', 'src/b.ts', 'c.ts']],
      ['Writes:\n\n- a.ts\n- b.ts', ['a.ts', 'b.ts']],
      ['Writes: a.ts and b.ts', ['a.ts', 'b.ts']],
      ['Writes: `My Folder/a b.ts`', ['My Folder/a b.ts']],
      ['Writes: a.ts, whatever it needs', ['a.ts'], ['whatever it needs']],
      ['Writes: the handlers', [], ['the handlers']],
      ['## Writes\n- a.ts', ['a.ts']],
      ['Writes only: a.ts', ['a.ts']],
    ]) assert.deepEqual(declaredWrites(text), { paths: expected, unread }, text);
  });

  test('a part that is not understood is named, and the rest is still compared', () => {
    const root = project();
    const s = session();
    assert.match(contextOf(send(root, s, 'Writes: a.ts, whatever it needs')), /not understood[\s\S]*whatever it needs/);
    assert.ok(denialOf(send(root, s, 'Writes: a.ts')));
    assert.match(contextOf(send(root, s, 'Writes: the handlers')), /the handlers/);
  });
});

describe('a refused dispatch', () => {
  test('leaves no claim: sent again after the other has ended, it goes, and then it holds the file', () => {
    const run = start([prompt(), uses('Read')]);
    assert.ok(denialOf(run.again()));
    run.add(says());
    assert.equal(run.again(), null);
    assert.ok(denialOf(run.again()));
  });
});

describe('a subagent that sends out one of its own', () => {
  const nested = () => {
    const root = project();
    const s = session();
    const parent = dispatch(root, s, 'Writes: src/**');
    go(root, parent);
    s.agent('p1', parent.tool_use_id, [prompt(), uses('Read')]);
    return { root, s, from: (id, text) => dispatch(root, s, text, { agent_id: id, agent_type: 'scout' }) };
  };

  test('may give it a part of what it holds; the part is the child\'s until the child ends, then the parent\'s again', () => {
    const { root, s, from } = nested();
    const child = from('p1', 'Writes: src/a.ts');
    assert.equal(go(root, child), null);
    const own = s.agent('c1', child.tool_use_id, [prompt(), uses('Read')], 'scout', { parentAgentId: 'p1' });
    assert.equal(go(root, from('p1', 'Writes: src/b.ts')), null);
    assert.ok(denialOf(go(root, from('p1', 'Writes: src/a.ts'))), 'a second child on the same part is refused');
    const why = denialOf(send(root, s, 'Writes: src/a.ts'));
    assert.equal(why.match(/^- /gm).length, 1, `only the child is named: ${why}`);
    assert.ok(denialOf(send(root, s, 'Writes: src/z.ts')), 'the parent still holds the rest');
    const grandchild = from('c1', 'Writes: src/a.ts');
    assert.equal(go(root, grandchild), null, 'and so on down');
    s.agent('g1', grandchild.tool_use_id, [prompt(), says()], 'scout', { parentAgentId: 'c1' });
    fs.appendFileSync(own, lines([says()]));
    assert.match(denialOf(send(root, s, 'Writes: src/a.ts')), /meets src\/\*\*/);
  });

  test('has no more right than another to what a third one holds', () => {
    const { root, s, from } = nested();
    const other = dispatch(root, s, 'Writes: docs/**');
    assert.equal(go(root, other), null);
    s.agent('p2', other.tool_use_id, [prompt(), uses('Read')]);
    assert.ok(denialOf(go(root, from('p2', 'Writes: src/a.ts'))));
  });
});

describe('an agent that may still write is a question, not a refusal and not a free pass', () => {
  test('it closed its turn while its own background work runs', () => {
    assert.match(questionOf(start([prompt(), background('b1'), says()]).again()), /a\.ts[\s\S]*background work/);
    const woken = start([prompt(), background('b1'), says(), backgroundEnd('b1')]);
    assert.ok(denialOf(woken.again()), 'woken by the end of that work, it is at work again');
    woken.add(says());
    assert.equal(woken.again(), null);
  });

  test('background work is known by the field of the result, by its text, and as a subagent of its own', () => {
    assert.ok(questionOf(start([prompt(), background('b2', { field: false }), says()]).again()));
    assert.ok(questionOf(start([prompt(), background('a9', { agent: true }), says()]).again()));
    assert.equal(start([prompt(), background('b3'), uses('TaskStop', { task_id: 'b3' }), says()]).again(), null);
    assert.equal(start([prompt(), background('b4'), backgroundEnd('b4', { attached: true, status: 'failed' }), says()]).again(), null);
    assert.ok(questionOf(start([prompt(), background('b5'), backgroundEnd('b5', { attached: true, status: 'running' }), says()]).again()), 'news of it is not its end');
  });

  test('it was stopped at its limit with background work open', () => {
    const run = start([prompt(), background('b1')]);
    run.s.add(notice('a1', { turnLimit: { turns: 10 } }));
    assert.ok(questionOf(run.again()));
  });

  test('it has been silent for the minutes of the setting', () => {
    const quiet = [prompt(), uses('Read')];
    assert.ok(denialOf(start(quiet, { age: 29 * MINUTE }).again()));
    assert.match(questionOf(start(quiet, { age: 31 * MINUTE }).again()), /31 minutes/);
    assert.ok(questionOf(start(quiet, { age: 6 * MINUTE, config: { orchestration: { silentMinutes: 5 } } }).again()));
    assert.match(contextOf(start(quiet, { age: 31 * MINUTE, config: { orchestration: { overlap: 'warn' } } }).again()), /a warning/);
    assert.equal(ORCHESTRATION_RULE.check({ silentMinutes: 0 }), false);
    assert.equal(strictestOrchestration([{ orchestration: { silentMinutes: 5 } }, {}]).silentMinutes, 30);
  });

  test('a person was asked about it, and it has not started: asked again, whatever the answer was', () => {
    const run = start([prompt(), background('b1'), says()]);
    assert.ok(questionOf(run.again()));
    run.add(backgroundEnd('b1'), says());
    assert.match(questionOf(run.again()), /the person was asked/);
  });

  test('its transcript cannot be read', () => {
    const run = start([prompt(), uses('Read')]);
    fs.rmSync(run.own);
    fs.mkdirSync(run.own);
    assert.match(questionOf(run.again()), /cannot be read/);
  });

  test('a dispatch that a person let go holds the file like any other', () => {
    const run = start([prompt(), uses('Read')], { age: 31 * MINUTE });
    const second = dispatch(run.root, run.s, 'Writes: a.ts');
    assert.ok(questionOf(go(run.root, second)));
    run.s.agent('a2', second.tool_use_id, [prompt(), uses('Read')]);
    assert.ok(denialOf(run.again()));
  });
});

describe('what could not be compared is said', () => {
  test('no call id, no session id, no transcript of the session', () => {
    const root = project();
    const s = session();
    assert.match(contextOf(send(root, s, 'Writes: a.ts', { tool_use_id: undefined })), /not compared/);
    assert.match(contextOf(send(root, s, 'Writes: a.ts', { session_id: undefined })), /not compared/);
    assert.match(contextOf(send(root, s, 'Writes: a.ts', { transcript_path: '/nowhere/x.jsonl' })), /transcript[\s\S]*cannot be read/);
  });

  test('a damaged line of the journal is counted, and a journal that cannot be written is named', () => {
    const root = project();
    const s = session();
    send(root, s, 'Writes: a.ts');
    fs.appendFileSync(journalOf(root), '\n{"id":"call-x","wri');
    assert.match(contextOf(send(root, s, 'Writes: b.ts')), /1 line\(s\)[\s\S]*dispatches\.jsonl/);
    const blocked = project();
    fs.mkdirSync(journalOf(blocked), { recursive: true });
    assert.match(denialOf(send(blocked, s, 'Writes: a.ts')), /dispatches\.jsonl/);
  });

  test('the context, when the transcript cannot be read', () => {
    const over = { context_window: { context_window_size: 1000 }, transcript_path: '/nowhere/x.jsonl' };
    assert.match(contextOf(send(project(), session(), 'Look.', over)), /could not be measured/);
  });
});

describe('where the journal is kept', () => {
  test('never in a repository that has no state folder', () => {
    const root = project();
    const inner = path.join(root, 'vendor', 'inner');
    fs.mkdirSync(path.join(inner, '.git'), { recursive: true });
    const s = session();
    assert.equal(send(inner, s, 'Writes: a.ts'), null);
    assert.ok(!fs.existsSync(path.join(inner, '.emberdoor')));
    assert.ok(denialOf(send(inner, s, 'Writes: a.ts')));
    assert.ok(fs.readFileSync(journalOf(root), 'utf8').includes('a.ts'));
  });
});

describe('an agent that is sent a message again', () => {
  const send = (s, to, over = {}) => ({ hook_event_name: 'PreToolUse', tool_name: 'SendMessage', tool_use_id: `send-${Math.random()}`, transcript_path: s.file, tool_input: { to, message: 'go on' }, ...over });
  const dispatch = (s, id, writes) => ({ hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: id, transcript_path: s.file, tool_input: { subagent_type: 'scout', prompt: `Writes: ${writes}` } });
  const decision = (out) => out?.hookSpecificOutput?.permissionDecision ?? 'go';
  /** a1 held a.ts and is over. */
  function over(root) {
    const s = session();
    assert.equal(decision(hook('dispatch-gate.mjs', root, dispatch(s, 'c1', 'a.ts'))), 'go');
    s.agent('a1', 'c1', [prompt(), says()]);
    return s;
  }

  test('takes its files again: the next one that wants them is refused, before the agent has written a word', () => {
    const root = project();
    const s = over(root);
    assert.equal(decision(hook('dispatch-gate.mjs', root, send(s, 'a1'))), 'go');
    const next = hook('dispatch-gate.mjs', root, dispatch(s, 'c2', 'a.ts'));
    assert.match(denialOf(next) ?? '', /a\.ts, given to scout/);
    assert.equal((denialOf(next).match(/given to scout/g) ?? []).length, 1, 'named once');
  });

  test('is refused while another one is at work on its files, and is a question while nobody can tell', () => {
    const root = project();
    const s = over(root);
    hook('dispatch-gate.mjs', root, dispatch(s, 'c2', 'a.ts'));
    s.agent('b1', 'c2', [prompt(), uses('Read')]);
    assert.match(denialOf(hook('dispatch-gate.mjs', root, send(s, 'a1'))) ?? '', /a\.ts, given to scout/);
    s.agent('b1', 'c2', [prompt(), background('task1'), says()]);
    assert.equal(decision(hook('dispatch-gate.mjs', root, send(s, 'a1'))), 'ask');
    s.agent('b1', 'c2', [prompt(), says()]);
    assert.equal(decision(hook('dispatch-gate.mjs', root, send(s, 'a1'))), 'go');
  });

  test('a message to one that is at work, that declared nothing, or that is not a subagent is let through in silence', () => {
    const root = project();
    const s = over(root);
    s.agent('w1', 'c9', [prompt(), uses('Read')]);
    s.agent('a1', 'c1', [prompt(), uses('Read')]);
    for (const to of ['a1', 'w1', 'main', undefined]) assert.equal(hook('dispatch-gate.mjs', root, send(s, to)), null, String(to));
  });

  const named = (s, id, name, writes) => { const d = dispatch(s, id, writes); return { ...d, tool_input: { ...d.tool_input, name, ...(writes ? {} : { prompt: 'look' }) } }; };

  test('addressed by the name it was sent out with, it is judged as by its id', () => {
    const root = project();
    const s = session();
    hook('dispatch-gate.mjs', root, named(s, 'c1', 'builder', 'a.ts'));
    s.agent('a1', 'c1', [prompt(), says()]);
    hook('dispatch-gate.mjs', root, dispatch(s, 'c2', 'a.ts'));
    s.agent('b1', 'c2', [prompt(), uses('Read')]);
    assert.match(denialOf(hook('dispatch-gate.mjs', root, send(s, 'builder'))) ?? '', /a\.ts, given to scout/);
    s.agent('b1', 'c2', [prompt(), says()]);
    assert.equal(decision(hook('dispatch-gate.mjs', root, send(s, 'builder'))), 'go');
    assert.ok(denialOf(hook('dispatch-gate.mjs', root, dispatch(s, 'c3', 'a.ts'))), 'and it holds the file again');
  });

  test('one that declared nothing is known by its name too, also when only the runtime wrote the name down', () => {
    const root = project();
    const s = over(root);
    assert.equal(hook('dispatch-gate.mjs', root, named(s, 'c5', 'reader')), null);
    s.agent('r1', 'c5', [prompt(), says()]);
    s.agent('r2', 'c6', [prompt(), says()], 'scout', { name: 'other-reader' });
    for (const to of ['reader', 'other-reader']) assert.equal(hook('dispatch-gate.mjs', root, send(s, to)), null, to);
  });

  test('a name nobody was given is a note, one that two were given is a question; a dispatch that was refused gave no name', () => {
    const root = project();
    const s = over(root);
    const unknown = hook('dispatch-gate.mjs', root, send(s, 'nobody'));
    assert.equal(decision(unknown), 'go');
    assert.match(contextOf(unknown), /no subagent of this session is known as "nobody"/);
    hook('dispatch-gate.mjs', root, named(s, 'c2', 'twin', 'b.ts'));
    s.agent('t1', 'c2', [prompt(), uses('Read')]);
    assert.ok(denialOf(hook('dispatch-gate.mjs', root, named(s, 'c3', 'twin', 'b.ts'))));
    assert.equal(hook('dispatch-gate.mjs', root, send(s, 'twin')), null, 'one only');
    hook('dispatch-gate.mjs', root, named(s, 'c4', 'twin', 'c.ts'));
    s.agent('t2', 'c4', [prompt(), uses('Read')]);
    assert.equal(decision(hook('dispatch-gate.mjs', root, send(s, 'twin'))), 'ask');
  });

  test('a call with no message starts nobody and is let through in silence, whoever it names', () => {
    const root = project();
    const s = over(root);
    hook('dispatch-gate.mjs', root, dispatch(s, 'c2', 'a.ts'));
    s.agent('b1', 'c2', [prompt(), uses('Read')]);
    for (const to of ['a1', 'nobody']) assert.equal(hook('dispatch-gate.mjs', root, send(s, to, { tool_input: { to, notify_when_idle: true } })), null, to);
    assert.ok(denialOf(hook('dispatch-gate.mjs', root, send(s, 'a1'))));
  });

  test('a message that gives one at work a file of another one at work is refused, and a free file is then its own', () => {
    const root = project();
    const s = session();
    for (const [id, call, file] of [['a1', 'c1', 'a.ts'], ['b1', 'c2', 'b.ts']]) {
      hook('dispatch-gate.mjs', root, dispatch(s, call, file));
      s.agent(id, call, [prompt(), uses('Read')]);
    }
    const give = (file) => hook('dispatch-gate.mjs', root, send(s, 'a1', { tool_input: { to: 'a1', message: `Writes: ${file}` } }));
    assert.match(denialOf(give('b.ts')) ?? '', /b\.ts, given to scout/);
    assert.equal(decision(give('c.ts')), 'go');
    for (const [call, file] of [['c3', 'c.ts'], ['c4', 'a.ts']]) assert.ok(denialOf(hook('dispatch-gate.mjs', root, dispatch(s, call, file))), file);
  });

  test('is not stopped by the files of the agent it works for, whoever sends the message', () => {
    const root = project();
    const s = session();
    hook('dispatch-gate.mjs', root, dispatch(s, 'c1', 'src/**'));
    s.agent('p1', 'c1', [prompt(), uses('Read')]);
    assert.equal(decision(hook('dispatch-gate.mjs', root, { ...dispatch(s, 'c2', 'src/a.ts'), agent_id: 'p1', agent_type: 'scout' })), 'go');
    s.agent('k1', 'c2', [prompt(), says()], 'scout', { parentAgentId: 'p1' });
    assert.equal(decision(hook('dispatch-gate.mjs', root, send(s, 'k1'))), 'go');
  });

  test('a message can declare more files, and they are compared too', () => {
    const root = project();
    const s = over(root);
    hook('dispatch-gate.mjs', root, dispatch(s, 'c2', 'b.ts'));
    s.agent('b1', 'c2', [prompt(), uses('Read')]);
    assert.match(denialOf(hook('dispatch-gate.mjs', root, send(s, 'a1', { tool_input: { to: 'a1', message: 'Also this.\nWrites: b.ts' } }))) ?? '', /b\.ts/);
  });

  test('the gate is registered for the tool that sends the message', () => {
    const wired = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'hooks', 'hooks.json'), 'utf8')).hooks.PreToolUse.filter((e) => JSON.stringify(e).includes('dispatch-gate'));
    assert.ok(wired.some((e) => e.matcher.split('|').includes('SendMessage')));
  });
});

test('paths after the 200th are named, not dropped in silence', () => {
  const { paths, unread } = declaredWrites(`Writes: ${Array.from({ length: 203 }, (_, i) => `f${i}.ts`).join(', ')}`);
  assert.equal(paths.length, 200);
  assert.deepEqual(unread, ['f200.ts', 'f201.ts', 'f202.ts']);
});
