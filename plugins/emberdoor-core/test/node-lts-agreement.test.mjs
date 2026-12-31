/**
 * Two files hold Node's end dates: the support table, refreshed by a job, and scripts/data/node-lts.json, which
 * sets the CI matrix and is edited by a person. When Node moves a date this fails on the refresh's pull request:
 * update node-lts.json there. lifecycle-refresh.yml leaves this file out, or it could never propose that change.
 */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PLUGIN } from './eol-helpers.mjs';
import { loadLifecycle } from '../lib/eol/lifecycle.mjs';

test('the support table and scripts/data/node-lts.json give the same end for every Node line', () => {
  const lts = JSON.parse(fs.readFileSync(path.join(PLUGIN, '..', '..', 'scripts', 'data', 'node-lts.json'), 'utf8'));
  const { lines } = loadLifecycle().data.products.node;
  assert.ok(lts.lines.length > 0);
  for (const l of lts.lines) assert.equal(lines.find((x) => x.line === l.node)?.end, l.eol, `Node ${l.node}: update scripts/data/node-lts.json`);
});
