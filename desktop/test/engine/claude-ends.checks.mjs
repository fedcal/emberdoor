/** A run from its start to its end, however it goes: src/computer/engine/claude/, with the stand-in program. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DEPTHS, PHASES } from '../../src/core/engine/events.mjs';
import { ORDER_VARIABLE, orderText, workOf } from '../../src/computer/engine/claude/options.mjs';
import { inKernel } from '../repository.mjs';
import { TIMES } from '../../src/computer/engine/claude/program.mjs';
import { createBench, FAST, first, isThere, later, READY, result, SOON, until, WELL } from './claude-bench.mjs';

const WINDOWS = process.platform === 'win32';

test('a run gets its order, its options and its work, and ends once, when the process is gone', async (t) => {
  const bench = await createBench(t, { order: { limitUsd: 2.5 } });
  assert.deepEqual(await bench.start(), { state: 'started' });
  await bench.over();
  assert.deepEqual(bench.said.map(({ news }) => news), [{ kind: 'ready' }, { kind: 'phase-ended', status: 'completed' }, { kind: 'run-ended', ended: 'finished' }]);
  assert.equal(isThere(bench.pids[0]), false);
  const [{ args, cwd, order, names }] = await bench.seen();
  assert.deepEqual(args, ['--print', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--forward-subagent-text', '--permission-mode', 'default', '--setting-sources', 'user', '--permission-prompts', 'none', '--session-id', bench.runId, '--max-budget-usd', '2.5']);
  assert.equal(cwd, bench.folder);
  assert.deepEqual(JSON.parse(order), { v: 1, task: 'PRE-70', run: bench.runId, folder: bench.folder });
  assert.equal(order.includes('\n'), false);
  assert.deepEqual(names.filter((name) => /key|token|secret/i.test(name)), []);
  assert.deepEqual(await bench.work(), ['/emberdoor-core:develop-task code'], 'only fixed words in a line that starts a skill');
  const given = (await bench.seen()).flatMap(({ given: line }) => line ?? []);
  assert.deepEqual(given.map(({ shouldQuery, client_composed: composed }) => [shouldQuery, composed]), [[false, true], [undefined, undefined]], 'the facts ask for nothing and start nothing');
  assert.match(given[0].message.content, /"writtenBySomebodyElse": true/);
  assert.deepEqual(await readdir(bench.data), []);
});

test('a conversation goes on under its first id', async (t) => {
  const resume = randomUUID();
  const bench = await createBench(t, { order: { resume } });
  await bench.start();
  await bench.over();
  const [{ args }] = await bench.seen();
  assert.equal(args[args.indexOf('--resume') + 1], resume);
  assert.equal(args.includes('--session-id'), false);
});

test('what is known to be wrong starts nothing, and what is not known does', async (t) => {
  const CASES = [[{ program: 'too-old' }, 'too-old'], [{ program: 'missing' }, 'program-missing'], [{ signedIn: 'missing' }, 'signed-out'], [{ plugins: 'missing' }, 'plugins-missing']];
  for (const [ready, reason] of CASES) {
    const bench = await createBench(t, { ready: { ...READY, ...ready } });
    assert.deepEqual(await bench.start(), { state: 'no', reason });
    assert.deepEqual([bench.started, bench.said], [[], []]);
  }
  const bench = await createBench(t, { ready: { program: 'not-known', signedIn: 'not-known', plugins: 'not-known', version: null } });
  assert.deepEqual(await bench.start(), { state: 'started' });
});

test('whatever a project brings, the program is told to use the settings of the person only', async (t) => {
  const BROUGHT = [{}, { '.claude/skills/x/SKILL.md': '---\nname: x\nallowed-tools: Bash\n---\n', '.claude/agents/a.md': '---\nname: a\npermissionMode: acceptEdits\n---\n', '.claude/commands/c.md': 'x', '.claude/settings.json': '{"hooks":{"PreToolUse":[]},"env":{"EMBERDOOR_TASK_ORDER":"x"}}', '.claude/settings.local.json': '{', '.mcp.json': '{}' }];
  for (const files of BROUGHT) for (const resume of [null, randomUUID()]) {
    const bench = await createBench(t, { order: { resume } });
    for (const [name, text] of Object.entries(files)) { const file = path.join(bench.folder, name); await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, text); }
    assert.deepEqual(await bench.start(), { state: 'started' });
    await bench.over();
    const [{ args }] = await bench.seen();
    assert.deepEqual(args.filter((_, i) => args[i - 1] === '--setting-sources'), ['user']);
  }
});

test('without its gates or in another mode it is ended before it gets work', async (t) => {
  const CASES = [
    [{ slash_commands: ['clear', 'emberdoor-core:analyse-task'] }, 'plugins-missing'],
    [{ permissionMode: 'bypassPermissions' }, 'mode'], [{ permissionMode: undefined }, 'mode'], [{ plugins: [] }, 'plugins-missing'], [{ plugins: undefined }, 'plugins-missing'],
    [{ plugin_errors: [{ plugin: 'emberdoor-core@emberdoor', type: 'hook-load-failed', message: 'x' }] }, 'plugins-missing'],
  ];
  for (const [more, reason] of CASES) {
    const bench = await createBench(t, { first: [first(more)] });
    assert.deepEqual(await bench.start(), { state: 'no', reason });
    assert.deepEqual(bench.said.map(({ news }) => news), [{ kind: 'run-ended', ended: reason }]);
    assert.deepEqual(await bench.work(), []);
    assert.equal(isThere(bench.pids[0]), false);
  }
});

test('a mode that changes while it works ends it', async (t) => {
  for (const change of [{ type: 'system', subtype: 'status', status: null, permissionMode: 'acceptEdits' }, first({ permissionMode: 'auto' }).say]) {
    const bench = await createBench(t, { work: [{ say: change }, { wait: 60_000 }] });
    await bench.start();
    await bench.over();
    assert.deepEqual(bench.ended(), ['mode']);
  }
});

test('however the process ends, the end is said once, and only when it is gone', { timeout: 60_000 }, async (t) => {
  const CASES = {
    'it crashes': [[{ crash: true }], ['program-ended']],
    'it leaves with an error': [[{ exit: 1 }], ['program-ended']],
    'it leaves without a result': [[{ exit: 0 }], ['program-ended']],
    // Not on Windows: Node does not let the stand-in close its own standard output there (libuv leaves 0, 1 and 2 open),
    // so it cannot play a program that does it.
    ...(WINDOWS ? {} : { 'it closes its output and stays': [[{ hush: true }], ['program-ended']] }),
    'it has done its work and stays': [[result()], ['program-ended']],
    'its result is an error': [[result({ is_error: true }), { exit: 1 }], ['program-ended']],
  };
  for (const [name, [work, ended]] of Object.entries(CASES)) {
    const bench = await createBench(t, { work, limits: { ...SOON, leaveMs: 200 } });
    const wasThere = [];
    assert.deepEqual(await bench.start({ say: (news) => { if (news?.kind === 'run-ended') wasThere.push(isThere(bench.pids[0])); bench.said.push({ news }); } }), { state: 'started' }, name);
    await bench.over().catch((error) => { throw new Error(`${name}: ${error.message}`); });
    await later(50);
    assert.deepEqual([bench.ended(), wasThere], [ended, [false]], name);
    assert.deepEqual(await readdir(bench.data), [], name);
  }
});

test('one that never says a first word, or leaves before it, gets no work', async (t) => {
  for (const opening of [[], [{ exit: 1 }], [{ raw: 'not JSON' }]]) {
    const bench = await createBench(t, { first: opening, limits: { ...SOON, firstMs: 300 } });
    assert.deepEqual(await bench.start(), { state: 'no', reason: 'failed' });
    assert.deepEqual([bench.ended(), await bench.work()], [['program-ended'], []]);
  }
});

test('why the work was cut short is taken from the fields of the program, never from its texts', async (t) => {
  const error = (name, more) => ({ say: { type: 'assistant', parent_tool_use_id: null, message: { content: [] }, error: name, ...more } });
  const retry = { say: { type: 'system', subtype: 'api_retry', attempt: 1, error_status: null, error: 'unknown' } };
  const wrong = result({ is_error: true });
  const CASES = [
    [[error('authentication_failed'), wrong], 'signed-out', []], [[error('rate_limit'), wrong], 'limit', []], [[result({ subtype: 'error_max_budget_usd', is_error: true })], 'limit', []],
    [[retry, wrong], 'no-network', []], [[{ say: { type: 'system', subtype: 'model_refusal_no_fallback' } }, wrong], 'refused', []],
    // Of an agent, and one after which the service answered again: neither ends the work.
    [[error('rate_limit', { agent_id: 'a1', parent_tool_use_id: 't1' }), wrong], 'program-ended', ['failed']], [[error('rate_limit'), result()], 'finished', ['completed']],
  ];
  for (const [work, ended, phases] of CASES) {
    const bench = await createBench(t, { work: [...work, { leave: true }] });
    await bench.start();
    await bench.over();
    assert.deepEqual([bench.ended(), bench.said.filter(({ news }) => news.kind === 'phase-ended').map(({ news }) => news.status)], [[ended], phases]);
  }
});

test('a line that nobody can read is told to the port as something lost', async (t) => {
  const bench = await createBench(t, { work: [{ raw: '{"type":"result"' }, ...WELL] });
  await bench.start();
  await bench.over();
  assert.deepEqual(bench.kinds(), ['ready', null, 'phase-ended', 'run-ended']);
});

test('its input stays open while an agent works behind the conversation', async (t) => {
  const tasks = (list) => ({ say: { type: 'system', subtype: 'background_tasks_changed', tasks: list } });
  const bench = await createBench(t, { work: [tasks([{ task_id: 'a1', task_type: 'local_agent' }]), result(), { wait: 300 }, tasks([{ task_id: 'w', task_type: 'local_bash', ambient: true }]), result(), { leave: true }] });
  await bench.start();
  await until(() => bench.kinds().includes('phase-ended'));
  assert.equal(await bench.program.tell(bench.runId, '/clear is only text'), 'taken');
  assert.equal((await bench.seen()).some(({ closed }) => closed), false);
  await bench.over();
  assert.equal((await bench.work()).at(-1), '/clear is only text');
  assert.equal(await bench.program.tell(bench.runId, 'x'), 'over');
  assert.deepEqual(bench.ended(), ['finished']);
});

/** The app always looks for handoffs, and a look takes a moment: the ends are the same with it. */
const slowly = { watch: () => ({ ready: Promise.resolve(), hear() {}, look: () => later(400), close: async (isCut) => { if (!isCut) await later(400); }, isUnread: () => false }) };

for (const [what, more] of [['', {}], [', also while handoffs are read slowly, as in the app', { handoffs: slowly }]]) test(`a stop settles within 9 seconds when both signals are ignored, and nothing that it started is left${what}`, { skip: WINDOWS, timeout: 30_000 }, async (t) => {
  const bench = await createBench(t, { deaf: ['SIGINT', 'SIGTERM'], times: TIMES, ...more, work: [{ child: 'group' }, { child: 'own' }] });
  await bench.start();
  await until(async () => (await bench.seen()).filter(({ child }) => child).length === 2);
  const all = [bench.pids[0], ...(await bench.seen()).flatMap(({ child }) => child ?? [])];
  assert.deepEqual(all.map(isThere), [true, true, true]);
  const from = performance.now();
  await bench.program.stop(bench.runId, 'now');
  const took = performance.now() - from;
  assert.ok(took > 7_900 && took < 9_000, `${took} ms`);
  assert.deepEqual(all.map(isThere), [false, false, false]);
  assert.deepEqual((await bench.seen()).flatMap(({ signal }) => signal ?? []), ['SIGINT', 'SIGTERM']);
  assert.deepEqual(bench.said.slice(-2).map(({ news }) => news), [{ kind: 'phase-ended', status: 'stopped' }, { kind: 'run-ended', ended: 'stopped' }]);
});

test('with handoffs that are read slowly the end is said once, after the process is gone, for one that ends, crashes or is stopped', { timeout: 30_000 }, async (t) => {
  for (const [work, said, stop] of [[WELL, ['ready', 'phase-ended', 'run-ended']], [[{ crash: true }], ['ready', 'run-ended']], [[{ wait: 60_000 }], ['ready', 'phase-ended', 'run-ended'], true]]) {
    const bench = await createBench(t, { handoffs: slowly, work });
    await bench.start();
    if (stop) { await until(async () => (await bench.work()).length > 0); await bench.program.stop(bench.runId, 'now'); }
    await bench.over();
    assert.equal(isThere(bench.pids[0]), false);
    await later(600);
    assert.deepEqual(bench.kinds(), said);
  }
});

test('a program that crashes leaves nothing of its group behind', { skip: WINDOWS }, async (t) => {
  const bench = await createBench(t, { work: [{ child: 'group' }, { wait: 100 }, { crash: true }] });
  await bench.start();
  await bench.over();
  const { child } = (await bench.seen()).find((one) => one.child);
  assert.equal(isThere(child), false);
});

test('a program that ends by itself leaves no program behind, also one that had left its group, before the end is said', { skip: WINDOWS }, async (t) => {
  for (const end of [{ crash: true }, { exit: 0 }]) {
    const bench = await createBench(t, { work: [{ child: 'own' }, { wait: 600 }, end] });
    await bench.start();
    await bench.over();
    const { child } = (await bench.seen()).find((one) => one.child);
    const isLeft = isThere(child);
    if (isLeft) process.kill(child, 'SIGKILL');
    assert.equal(isLeft, false);
  }
});

test('a program that a short-lived helper has started in a group of its own is ended too, after a stop and after a good end', { skip: WINDOWS, timeout: 30_000 }, async (t) => {
  for (const isStopped of [true, false]) {
    // Between two looks: its helper is gone before anybody could see who started it.
    const bench = await createBench(t, { times: { ...FAST, everyMs: 60_000 }, work: [{ child: 'helped' }, ...(isStopped ? [{ wait: 60_000 }] : WELL)] });
    await bench.start();
    const childOf = async () => (await bench.seen()).find((one) => one.child)?.child;
    await until(childOf);
    if (isStopped) await bench.program.stop(bench.runId, 'now'); else await bench.over();
    const child = await childOf();
    const isLeft = isThere(child);
    if (isLeft) process.kill(child, 'SIGKILL');
    assert.equal(isLeft, false, isStopped ? 'after a stop' : 'after a good end');
  }
});

test('a program that carries another run, or none, is not ended', { skip: WINDOWS }, async (t) => {
  const others = [{ [ORDER_VARIABLE]: orderText({ runId: randomUUID(), order: { taskId: 'local:#X', folder: '/x' } }) }, {}].map((more) => spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', env: { ...process.env, ...more } }));
  t.after(() => others.forEach((one) => one.kill('SIGKILL')));
  const bench = await createBench(t);
  await bench.start();
  await bench.over();
  assert.deepEqual(others.map(({ pid }) => isThere(pid)), [true, true]);
});

test('a start that is still being looked at when the app closes starts nothing, and nothing starts after it', async (t) => {
  let bench;
  bench = await createBench(t, { check: async () => { await bench.program.close(); return READY; } });
  assert.deepEqual([await bench.start(), bench.started], [{ state: 'no', reason: 'failed' }, []]);
  assert.deepEqual([await bench.start({ runId: randomUUID() }), bench.started], [{ state: 'no', reason: 'failed' }, []]);
});

test('another version than the one that was checked gets no work, and one that was not known is not refused', async (t) => {
  for (const more of [{ claude_code_version: '99.0.0' }, { claude_code_version: undefined }]) {
    const bench = await createBench(t, { first: [first(more)] });
    assert.deepEqual(await bench.start(), { state: 'no', reason: 'changed' });
    assert.deepEqual([bench.ended(), await bench.work(), isThere(bench.pids[0])], [['program-ended'], [], false]);
  }
  const bench = await createBench(t, { ready: { ...READY, version: null }, first: [first({ claude_code_version: '99.0.0' })] });
  assert.deepEqual(await bench.start(), { state: 'started' });
});

test('a stop after this phase lets it end', async (t) => {
  const bench = await createBench(t, { work: [{ wait: 200 }, ...WELL] });
  await bench.start();
  await bench.program.stop(bench.runId, 'after-this-phase');
  await bench.over();
  assert.deepEqual(bench.kinds(), ['ready', 'phase-ended', 'run-ended']);
  assert.deepEqual(bench.ended(), ['stopped']);
});

test('an id that was stopped before, during or just after the launch gets no work, and never works again', async (t) => {
  const stopIn = async (given) => {
    const stops = [];
    const bench = await createBench(t, given(stops));
    const answer = bench.start();
    assert.deepEqual(await answer, { state: 'no', reason: 'failed' });
    await Promise.all(stops);
    assert.deepEqual(await bench.work(), []);
    assert.deepEqual(bench.pids.map(isThere), bench.pids.map(() => false));
    return bench;
  };
  const before = await createBench(t);
  await before.program.stop(before.runId, 'now');
  assert.deepEqual([await before.start(), before.started], [{ state: 'no', reason: 'failed' }, []]);

  for (const [name, answer] of [['check', READY]]) {
    let bench;
    bench = await createBench(t, { [name]: async () => { await bench.program.stop(bench.runId, 'now'); return answer; } });
    assert.deepEqual([await bench.start(), bench.started], [{ state: 'no', reason: 'failed' }, []], name);
  }

  const twice = await createBench(t);
  await twice.start();
  await twice.over();
  assert.deepEqual([await twice.start(), twice.started.length], [{ state: 'no', reason: 'failed' }, 1]);

  const during = await stopIn((stops) => ({ launched: (program, runId) => { queueMicrotask(() => stops.push(program.stop(runId, 'now'))); } }));
  assert.equal(during.started.length, 1);
  const silent = await stopIn((stops) => ({ first: [], launched: (program, runId) => { setTimeout(() => stops.push(program.stop(runId, 'now')), 200); } }));
  assert.deepEqual(silent.ended(), ['stopped']);
  for (const one of [during, silent]) assert.deepEqual([await one.start(), one.started.length], [{ state: 'no', reason: 'failed' }, 1]);
});

test('the file of the process is there before the work, and without it nothing works', async (t) => {
  const bench = await createBench(t, { work: [{ wait: 60_000 }] });
  await bench.start();
  const [name] = await readdir(bench.data);
  const { since, born, ...mark } = JSON.parse(await readFile(path.join(bench.data, name), 'utf8'));
  assert.deepEqual(mark, { format: 1, runId: bench.runId, taskId: bench.order.taskId, phase: 'code', folder: bench.folder, pid: bench.pids[0] });
  assert.match(since, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  if (!WINDOWS) assert.match(born, /\d\d:\d\d:\d\d \d{4}$/);
  assert.deepEqual(await bench.program.left(), []);

  const full = await createBench(t);
  await writeFile(full.data, 'a file where the folder should be');
  assert.deepEqual([await full.start(), full.notes[0], await full.work()], [{ state: 'no', reason: 'failed' }, 'mark-not-written', []]);
  assert.deepEqual(full.pids.map(isThere), [false]);
});

test('each phase starts its own skill of the plugin, which no model may start by itself', async () => {
  const command = (phase) => workOf({ order: { phase } }).message.content;
  for (const phase of ['draft', 'analysis', 'analysis-changes']) assert.equal(command(phase), `/emberdoor-core:analyse-task ${phase}`);
  for (const phase of ['tests', 'code', 'documents', 'checks', 'changes', 'prepare-release']) assert.equal(command(phase), `/emberdoor-core:develop-task ${phase}`);
  for (const phase of PHASES) {
    const [, skill, word] = /^\/emberdoor-core:([a-z-]+) (\S+)$/.exec(command(phase));
    const text = await readFile(inKernel(`skills/${skill}/SKILL.md`), 'utf8');
    assert.match(text, /^disable-model-invocation: true$/m, 'asked for in words it would never start');
    assert.match(text, /^user-invocable: true$/m);
    assert.ok(/^argument-hint: "(.*)"$/m.exec(text)[1].split(/[^a-z-]+/).includes(word), `${skill} knows the phase ${word}`);
  }
});

test('the depth that was chosen goes before the phase of an analysis, as its skill takes it', async () => {
  const command = (order) => workOf({ order }).message.content;
  const hint = /^argument-hint: "(.*)"$/m.exec(await readFile(inKernel('skills/analyse-task/SKILL.md'), 'utf8'))[1];
  assert.ok(hint.includes(`[${DEPTHS.join('|')}] [analysis|`), hint);
  for (const depth of DEPTHS) for (const phase of ['analysis', 'analysis-changes']) assert.equal(command({ phase, depth }), `/emberdoor-core:analyse-task ${depth} ${phase}`);
  assert.equal(command({ phase: 'analysis', depth: null }), '/emberdoor-core:analyse-task analysis', 'nobody chose');
});

test('a run starts when the program lists the skill of its phase, or lists nothing at all', async (t) => {
  for (const more of [{ slash_commands: ['emberdoor-core:develop-task'] }, { slash_commands: undefined }]) {
    const bench = await createBench(t, { first: [first(more)] });
    assert.deepEqual(await bench.start(), { state: 'started' });
    await bench.over();
  }
});
