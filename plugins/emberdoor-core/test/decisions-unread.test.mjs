/** "Nothing waits for you" is said only when everything was read. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { decide, queue } from '../lib/decisions.mjs';
import { ADR, HANDOFF, ON, ROW, cleanUp, io, project, put, run, signOffs } from './helpers/decision-project.mjs';

after(cleanUp);
const posix = process.platform !== 'win32';
const root0 = posix && process.getuid() !== 0;
const link = (to, root, rel) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.symlinkSync(to, f); };

test('H2: a list saved by blackboard_write is read one artifact at a time, and each has its own answer', async () => {
  const root = project();
  put(root, '.emberdoor/blackboard/w1/risk-manager.json', [HANDOFF, { ...HANDOFF, requestedAction: 'And who signs?' }, { ...HANDOFF, to: ['emberdoor-legal'] }, ADR]);
  const q = queue(root, ON);
  assert.deepEqual(q.waiting.map((i) => i.question), ['Which budget may we use?', 'And who signs?', 'Accept this decision? Keep one database']);
  assert.equal(run(root, 'decisions').code, 1);
  await decide(root, q.waiting[1].id, { choose: 'Ada', by: 'Ada Example' }, io(q.waiting[1].id));
  assert.equal(queue(root, ON).waiting.length, 2);
});

/** The only case with a hand-over that was read and waits for an answer. */
const WAITS = 'a list with something that is no artifact';
const cases = {
  [WAITS]: (r) => put(r, '.emberdoor/blackboard/w1/a.json', [HANDOFF, 'x']),
  'a file that holds no artifact': (r) => put(r, '.emberdoor/blackboard/w1/a.json', '"text"'),
  'a broken file': (r) => put(r, '.emberdoor/blackboard/w1/a.json', '{'),
  'a file that is not UTF-8': (r) => put(r, '.emberdoor/blackboard/w1/a.json', Buffer.from('{"a":"\xe0"}', 'latin1')),
  'a folder nested too deep': (r) => put(r, '.emberdoor/blackboard/1/2/3/4/5/6/7/8/a.json', HANDOFF),
  'a broken line in the file of decisions': (r) => put(r, '.emberdoor/decisions.jsonl', 'x\n'),
  'a finding in sign-offs': (r) => { put(r, 'docs/terms.md', 'v1'); signOffs(r, { ...ROW, reader: '' }); },
  'a document that is gone': (r) => signOffs(r, ROW),
  'a folder put forward as a document': (r) => { fs.mkdirSync(path.join(r, 'docs')); signOffs(r, { ...ROW, file: 'docs' }); },
  'both forms of sign-offs': (r) => { signOffs(r); put(r, '.emberdoor/registers/sign-offs.csv', 'id'); },
  ...(posix ? {
    'a linked file': (r) => link(put(r, 'h.json', HANDOFF), r, '.emberdoor/blackboard/w1/a.json'),
    'a linked folder': (r) => { put(r, 'w/h.json', HANDOFF); link(path.join(r, 'w'), r, '.emberdoor/blackboard/w1'); },
    'a blackboard that is itself a link': (r) => { put(r, 'w/h.json', HANDOFF); link(path.join(r, 'w'), r, '.emberdoor/blackboard'); },
    'a registers folder that leads nowhere': (r) => link(path.join(r, 'gone'), r, '.emberdoor/registers'),
    'a sign-offs file that leads nowhere': (r) => link(path.join(r, 'gone.json'), r, '.emberdoor/registers/sign-offs.json'),
  } : {}),
  ...(root0 ? {
    'a registers folder nobody may open': (r) => { signOffs(r, ROW); fs.chmodSync(path.join(r, '.emberdoor/registers'), 0); },
    'a blackboard folder nobody may open': (r) => { put(r, '.emberdoor/blackboard/w1/a.json', HANDOFF); fs.chmodSync(path.join(r, '.emberdoor/blackboard/w1'), 0); },
    'a document nobody may open': (r) => { fs.chmodSync(put(r, 'docs/terms.md', 'v1'), 0); signOffs(r, ROW); },
    'a folder of agents nobody may open, so that no name can be told from theirs': (r) => { put(r, '.claude/agents/x.md', ''); fs.chmodSync(path.join(r, '.claude/agents'), 0); },
    'a file of decisions nobody may open': (r) => fs.chmodSync(put(r, '.emberdoor/decisions.jsonl', ''), 0),
  } : {}),
};
for (const [name, make] of Object.entries(cases)) {
  test(`H2: ${name} is never clean, and is named`, () => {
    const root = project();
    make(root);
    const r = run(root, 'decisions');
    for (const d of ['.emberdoor/registers', '.emberdoor/blackboard/w1', '.claude/agents']) { try { fs.chmodSync(path.join(root, d), 0o755); } catch { /* not there */ } }
    assert.equal(r.code, name === WAITS ? 1 : 2, r.all);
    assert.match(r.err, /could not measure: /);
    assert.doesNotMatch(r.all, /nothing waits/);
  });
}

for (const name of ['sign_offs.json', 'signoffs.json', 'sign-off.csv', 'old-sign-offs.json', 'sign-offs.jsonl', 'sign-offs.json.bak', 'old/sign-offs.json', 'sign-offs/rows.json', '.sign-offs.json']) {
  test(`R1: signatures kept as ${name} are named, and give 2, or 1 when a good register has something waiting`, () => {
    const root = project();
    put(root, 'docs/terms.md', 'v1');
    put(root, `.emberdoor/registers/${name}`, { register: 'sign-offs', rows: [ROW] });
    for (const good of [false, true]) {
      if (good) signOffs(root, ROW);
      const r = run(root, 'decisions');
      assert.equal(r.code, good ? 1 : 2, r.all);
      assert.ok(r.err.includes(name.split('/')[0]), r.err);
      assert.doesNotMatch(r.all, /nothing waits/);
    }
  });
}

test('R1: another register, a register a plugin describes and the notes of the folder are not signatures', () => {
  const root = project();
  for (const name of ['obligations.json', 'design-offsets.json', 'README.md', '.gitkeep']) put(root, `.emberdoor/registers/${name}`, '');
  assert.equal(run(root, 'decisions').code, 0);
});

test('R2: a file a question names that cannot be read is said, and an answer says that it is not covered', async () => {
  const root = project();
  put(root, '.emberdoor/blackboard/w1/a.json', { ...HANDOFF, artifacts: [{ path: 'docs/plan.md' }, { path: '../outside.md' }] });
  const r = run(root, 'decisions');
  assert.equal(r.code, 1);
  assert.match(r.err, /docs\/plan\.md[^\n]*ENOENT[\s\S]*\.\.\/outside\.md[^\n]*not a path inside the project/);
  const [item] = queue(root, ON).waiting;
  let shown = '';
  const answered = await decide(root, item.id, { choose: 'yes', by: 'Ada Example' }, io(item.id, { ask: async (t) => { shown = t; return item.id; } }));
  assert.equal(answered.code, 0, answered.message);
  assert.match(shown, /docs\/plan\.md +not read: your answer does not cover it/);
  assert.equal(run(root, 'decisions').code, 0, 'the person was told, so it is not said again');
  put(root, 'docs/plan.md', 'spend 1000000');
  assert.equal(queue(root, ON).waiting.length, 1, 'the file appears later: it waits again');
});

test('H2: a capital in the extension or in the address does not hide a question', () => {
  const root = project();
  put(root, '.emberdoor/blackboard/w1/h.JSON', { ...HANDOFF, to: ['User'] });
  assert.equal(run(root, 'decisions').code, 1);
});

test('a row with a finding is not offered for a signature', () => {
  const root = project();
  put(root, 'docs/terms.md', 'v1');
  signOffs(root, { ...ROW, askedOn: 'soon' });
  assert.deepEqual(queue(root, ON).items, []);
});

test('signoff check is 2 when something else could not be read, although this document is signed', async () => {
  const root = project({ sign: true });
  const { id } = queue(root, ON).items[0];
  await decide(root, id, { choose: 'sign', by: 'Ada Example' }, io(id));
  assert.equal(run(root, 'signoff', 'check').code, 0);
  signOffs(root, ROW, { ...ROW, id: 'gone', file: 'docs/gone.md' });
  assert.equal(run(root, 'signoff', 'check', 'docs/terms.md').code, 2);
});

test('M6: only a regular file has a fingerprint: a pipe or a device would give the one of an empty text', { skip: !posix }, async () => {
  const { execFileSync } = await import('node:child_process');
  const { readBytes } = await import('../lib/read-whole.mjs');
  const pipe = path.join(project(), 'pipe');
  execFileSync('mkfifo', [pipe]);
  for (const f of [pipe, '/dev/null']) assert.throws(() => readBytes(f), /not a regular file/);
});

test('M6: a named pipe does not make the command wait for ever', { skip: !posix }, async () => {
  const { execFileSync } = await import('node:child_process');
  const root = project();
  fs.mkdirSync(path.join(root, 'docs'));
  execFileSync('mkfifo', [path.join(root, 'docs/terms.md')]);
  signOffs(root, ROW);
  assert.equal(run(root, 'decisions').code, 2);
  fs.rmSync(path.join(root, '.emberdoor/registers/sign-offs.json'));
  execFileSync('mkfifo', [path.join(root, '.emberdoor/registers/sign-offs.json')]);
  assert.equal(run(root, 'register', 'check', 'sign-offs').code, 2);
});
