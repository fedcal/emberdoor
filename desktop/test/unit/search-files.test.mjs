import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { filesHolding } from '../../scripts/search-files.mjs';

test('a text is found in any file below a folder, in both encodings', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-search-'));
  try {
    await mkdir(path.join(home, 'deep', 'er'), { recursive: true });
    await writeFile(path.join(home, 'clean'), 'nothing');
    await writeFile(path.join(home, 'deep', 'a.bin'), Buffer.concat([Buffer.from([0, 255]), Buffer.from('canary', 'utf16le')]));
    await writeFile(path.join(home, 'deep', 'er', 'b.log'), 'a canary here');
    const { searched, holding, unread } = await filesHolding(home, 'canary');
    assert.equal(searched, 3);
    assert.deepEqual(unread, []);
    assert.deepEqual(holding.map((f) => path.basename(f)).sort(), ['a.bin', 'b.log']);
  } finally { await rm(home, { recursive: true, force: true }); }
});

test('a file that another program holds is named, not passed over, and does not stop the search; another fault does', async () => {
  const home = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-search-'));
  const read = (code) => async (file) => { if (path.basename(file) === 'LOCK') throw Object.assign(new Error(code), { code }); return readFile(file); };
  try {
    for (const name of ['LOCK', 'b.log']) await writeFile(path.join(home, name), 'a canary here');
    const { searched, holding, unread } = await filesHolding(home, 'canary', { read: read('EBUSY') });
    assert.deepEqual([searched, holding, unread], [1, [path.join(home, 'b.log')], [path.join(home, 'LOCK')]]);
    await assert.rejects(filesHolding(home, 'canary', { read: read('EIO') }), { code: 'EIO' });
  } finally { await rm(home, { recursive: true, force: true }); }
});
