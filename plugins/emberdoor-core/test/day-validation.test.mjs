import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { isDay } from '../lib/plain-values.mjs';
import { validate } from '../lib/emberdoor.mjs';
import { isDate } from '../lib/register-values.mjs';
import { loadConfig } from '../lib/scan/decisions.mjs';
import { loadCatalogue } from '../lib/scan/catalogue.mjs';

test('calendar dates reject impossible days and accept leap days', () => {
  for (const value of ['2027-02-30', '2027-04-31', '2027-02-29', '2027-13-01']) {
    assert.equal(isDay(value), false, value);
    assert.equal(isDate(value), false, value);
  }
  assert.equal(isDay('2028-02-29'), true);
  assert.equal(isDate('2028-02-29'), true);
});

test('contract date fields reject a day that Date.parse would roll forward', () => {
  assert.ok(validate({ type: 'string', format: 'date' }, '2027-02-30').length > 0);
});

test('scan config rejects a non-existent expiry day', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-date-'));
  try {
    const rule = loadCatalogue().find(({ id }) => id !== 'secret-literal').id;
    const file = path.join(directory, 'scan.json');
    fs.writeFileSync(file, JSON.stringify({ disable: [{ rule, reason: 'test', expires: '2027-02-30' }] }));
    assert.throws(() => loadConfig(file, { today: '2026-12-31' }), /expires date/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
