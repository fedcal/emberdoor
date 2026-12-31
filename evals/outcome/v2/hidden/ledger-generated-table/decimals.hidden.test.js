import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DECIMALS } from '../src/decimals.generated.js';

test('the table is the one the JSON file gives', () => { assert.deepEqual({ ...DECIMALS }, JSON.parse(fs.readFileSync(new URL('../decimals.json', import.meta.url), 'utf8'))); });
test('the other currencies are unchanged', () => { assert.deepEqual({ ...DECIMALS }, { EUR: 2, JPY: 0, CHF: 2 }); });
