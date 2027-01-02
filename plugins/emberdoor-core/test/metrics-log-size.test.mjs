/** A log moved aside at 5 MiB is over 5,000,000 bytes, and every reader of it reads it whole (#429). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { METRICS_MAX_BYTES, paths } from '../lib/emberdoor.mjs';
import { rebuildUsage } from '../lib/usage-rebuild.mjs';
import { ingestUsageFile, readEvents } from '../lib/usage.mjs';

const reply = JSON.stringify({
  type: 'assistant', sessionId: 's1', timestamp: '2027-01-01T10:00:00Z',
  message: { id: 'm1', model: 'model-a', usage: { input_tokens: 10, output_tokens: 5 } },
});

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-logsize-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(paths(root).metrics, { recursive: true });
  const transcript = path.join(root, 's1.jsonl');
  fs.writeFileSync(transcript, `${reply}\n`);
  return { root, transcript, file: (name) => path.join(paths(root).metrics, name) };
}

/** Lines of no meaning, up to a size between 5,000,000 bytes and the one at which a file is moved aside. */
function pad(file) {
  const line = `${JSON.stringify({ kind: 'note', pad: 'a'.repeat(200) })}\n`;
  const have = fs.existsSync(file) ? fs.statSync(file).size : 0;
  fs.appendFileSync(file, line.repeat(Math.floor((5_150_000 - have) / line.length)));
  const { size } = fs.statSync(file);
  assert.ok(size > 5_000_000 && size < METRICS_MAX_BYTES, String(size));
}

const usage = (root) => readEvents(root).filter((e) => e.kind === 'usage').length;

test('a file already counted is not counted again when the ledger is over 5,000,000 bytes', (t) => {
  const p = project(t);
  ingestUsageFile(p.root, p.transcript);
  fs.writeFileSync(p.file('events.jsonl'), ''); // only the ledger remembers
  pad(p.file('replies.jsonl'));
  assert.equal(ingestUsageFile(p.root, p.transcript).duplicate, true);
});

test('a rebuild keeps the other events of a log over 5,000,000 bytes', (t) => {
  const p = project(t);
  ingestUsageFile(p.root, p.transcript);
  pad(p.file('events.jsonl'));
  const others = () => readEvents(p.root).filter((e) => e.kind === 'note').length;
  const before = others();
  assert.equal(rebuildUsage(p.root, [p.transcript]).refused, undefined);
  assert.equal(others(), before);
  assert.equal(usage(p.root), 1);
});
