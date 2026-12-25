// Beside the contracts of the owned disciplines (ROADMAP M93).
// Their instances live in discipline-fixtures.mjs and run in contracts.test.mjs.
// This file pins the bytes of the published plan.v1 and review.v1.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');

describe('published contracts stay as they are', () => {
  const PINNED = {
    'plan.v1': '988bd6b9a391e4753d75ba30d40137b0981db1f7c5bc7dd4ea5259ff0035327c',
    'review.v1': 'e619621260c4ec434e51fbc46e65dbfe084b4216fe425f5691a966725b4b918b',
  };
  for (const [id, expected] of Object.entries(PINNED)) {
    test(`${id} is byte-identical to the pinned state`, () => {
      const text = fs.readFileSync(path.join(SCHEMA_DIR, `${id}.schema.json`), 'utf8').replaceAll('\r\n', '\n');
      assert.equal(crypto.createHash('sha256').update(text).digest('hex'), expected);
    });
  }
});
