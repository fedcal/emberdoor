/** A description that could not be read is no fault of the name of the register's file (#447). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { PLUGIN, inOwnProcess, month } from './helpers.mjs';

const ID = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'registers', 'journal.json'), 'utf8')).id;

test('the description of a register that ran out of time is named, and no new file name is asked for', () => {
  const books = JSON.stringify(pathToFileURL(path.join(PLUGIN, 'lib', 'books.mjs')).href);
  const description = JSON.stringify(path.join('emberdoor-accounting', 'registers', `${ID}.json`));
  const r = inOwnProcess(`
    import fs from 'node:fs';
    const open = fs.openSync;
    fs.openSync = (file, ...rest) => {
      if (String(file).endsWith(${description})) throw Object.assign(new Error('late'), { code: 'ETIMEDOUT' });
      return open(file, ...rest);
    };
    const { openBooks } = await import(${books});
    process.stdout.write(JSON.stringify(openBooks(${JSON.stringify(month().root)}, { need: [${JSON.stringify(ID)}] }).report.unmeasured));
  `);
  assert.equal(r.stderr, '');
  const said = JSON.parse(r.stdout).join('\n');
  assert.match(said, /description cannot be used: cannot be read \(ETIMEDOUT\)/);
  assert.doesNotMatch(said, /name of a register|Give it its name back/);
});
