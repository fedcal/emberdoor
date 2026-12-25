/** Who can seal, where a seal is written, and that the next check accepts what was sealed. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { month, sealedMonth } from './helpers.mjs';

const seal = (m, by, ...what) => m.run('seal-journal.mjs', ...(what.length ? what : ['entries']), '--by', by);
const registers = (m) => path.join(m.root, '.emberdoor', 'registers');

test('the name of an agent cannot seal, in any spelling, and nothing is written', () => {
  const m = month();
  fs.mkdirSync(path.join(m.root, '.claude', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(m.root, '.claude', 'agents', 'ledger-keeper.md'), '---\nname: ledger-keeper\n---\n');
  for (const by of ['ledger-keeper', 'Ledger Keeper', 'some-plugin:ledger_keeper', 'Claude', 'the assistant', 'x', `Ada ${'E'.repeat(400)}`]) {
    const r = seal(m, by);
    assert.equal(r.exit, 2, by);
    assert.match(r.report.notes.join(), /Nothing was sealed/);
  }
  assert.equal(m.has('journal-seals.json'), false);
  assert.equal(seal(m, 'Ada Example').exit, 0);
  assert.equal(seal(m, 'ledger-keeper').exit, 2, 'also when there is nothing left to seal');
  assert.equal(seal(m, 'ledger-keeper', 'close', '2026-01').exit, 2);
  assert.equal(m.rows('journal-seals').length, 3);
  assert.equal(m.run('check-journal.mjs').exit, 0, 'whoever could seal is accepted by the next check');
});

test('when the names of the agents cannot be read, nobody is taken for a person', () => {
  const m = month();
  fs.mkdirSync(path.join(m.root, '.claude'));
  fs.writeFileSync(path.join(m.root, '.claude', 'agents'), 'not a folder');
  const r = seal(m, 'Ada Example');
  assert.equal(r.exit, 2);
  assert.match(r.report.unmeasured.join(), /names of the agents/);
  assert.equal(m.has('journal-seals.json'), false);
});

test('seals are written by the safe writer: no link is followed, and permissions stay', { skip: process.platform === 'win32' && 'links and modes' }, () => {
  const m = month();
  fs.renameSync(registers(m), path.join(m.root, 'src'));
  fs.symlinkSync('../src', registers(m));
  const r = seal(m, 'Ada Example');
  assert.equal(r.exit, 2);
  assert.match(r.report.unmeasured.join(), /is a link/);
  assert.equal(fs.existsSync(path.join(m.root, 'src', 'journal-seals.json')), false);

  const kept = sealedMonth();
  const file = path.join(registers(kept), 'journal-seals.json');
  fs.chmodSync(file, 0o600);
  assert.equal(seal(kept, 'Ada Example', 'close', '2026-01').exit, 0);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(fs.readdirSync(registers(kept)).filter((f) => f.includes('.tmp')), []);
});
