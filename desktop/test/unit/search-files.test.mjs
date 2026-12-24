import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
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
    const { searched, holding } = await filesHolding(home, 'canary');
    assert.equal(searched, 3);
    assert.deepEqual(holding.map((f) => path.basename(f)).sort(), ['a.bin', 'b.log']);
  } finally { await rm(home, { recursive: true, force: true }); }
});
