/** The delivery cycle is off until a person turns it on, says what it is each time, and loosens nothing (ROADMAP.md, D-next of 2026-12-31). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { USAGE_COMMANDS } from '../lib/cli.mjs';
import { CONFIG_FILE, PLUGIN, STATE_DIR, cleanTemps, emberdoor, emberdoorJson, project, tenant } from './fixtures/project.mjs';
import { cycle } from './fixtures/cycle.mjs';

after(cleanTemps);
const ARGS = { area: ['ORD-1'], clean: ['ORD-1'], setup: ['--plan'], why: ['sha256:0'], results: ['unit'], observe: ['development'], hotfix: ['r-7'], artifact: ['api', '--of', 'x.json'], lines: ['x.json'], 'one-build': ['api'], pick: ['ORD-1'], start: ['ORD-1'], promote: ['--check', 'production', '--release', 'r-7'] };
const CYCLE = USAGE_COMMANDS.filter((c) => !['check', 'read'].includes(c));
const configured = (text) => {
  const dir = project(tenant(), { on: false });
  if (text !== undefined) fs.writeFileSync(path.join(dir, ...CONFIG_FILE.split('/')), text);
  return dir;
};

describe('off until it is turned on', () => {
  test('every command of the cycle ends with exit 2, says how to turn it on, and does nothing', () => {
    const dir = configured();
    const before = fs.readdirSync(path.join(dir, STATE_DIR));
    assert.ok(CYCLE.length > 10);
    for (const name of CYCLE) {
      const r = emberdoorJson(dir, [name, ...(ARGS[name] ?? [])]);
      assert.deepEqual([r.status, r.data?.verdict, r.data?.experimental], [2, 'could-not-measure', true], `${name}: ${r.all}`);
      assert.match(r.data.reason, /"experimental": true/, name);
    }
    assert.match(emberdoor(dir, ['status']).all, /"experimental": true/);
    assert.deepEqual(fs.readdirSync(path.join(dir, STATE_DIR)), before);
  });

  test('only the word true turns it on', () => {
    for (const text of ['{}', '{"delivery":true}', '{"delivery":{"experimental":"true"}}', '{"delivery":{"experimental":1}}', '{"delivery":{"experimental":false}}', '{']) assert.match(emberdoorJson(configured(text), ['status']).data.reason, /is off/, text);
    assert.doesNotMatch(emberdoorJson(configured('{"delivery":{"experimental":true}}'), ['status']).data.reason ?? '', /is off/);
  });

  test('check and read need no switch, and check says what the cycle is', () => {
    const r = emberdoor(configured(), ['check']);
    assert.match(r.all, /experimental/i);
    assert.doesNotMatch(r.all, /the delivery cycle is off/);
  });
});

test('turned on, the first line of every command says that it is experimental, on the error output, so that no output for a program changes', () => {
  const dir = project(tenant());
  for (const name of CYCLE) assert.match(emberdoor(dir, [name, ...(ARGS[name] ?? [])]).err.split('\n')[0], /^Experimental: never tried on real platforms/, name);
  assert.equal(emberdoorJson(dir, ['status']).data.experimental, true);
});

test('it loosens no gate: nothing that judges knows the switch, and production still waits for a person', async () => {
  const naming = fs.readdirSync(path.join(PLUGIN, 'lib')).filter((f) => f.endsWith('.mjs') && /experimental\.mjs/.test(fs.readFileSync(path.join(PLUGIN, 'lib', f), 'utf8')));
  assert.deepEqual(naming.filter((f) => f !== 'experimental.mjs').sort(), ['cli.mjs', 'render.mjs']);
  const c = await cycle();
  try {
    c.upTo(115);
    const r = await c.promote();
    assert.notEqual(r.exitCode, 0, JSON.stringify(r));
    assert.notEqual(r.promotion?.approval?.state, 'approved');
  } finally { await c.close(); }
});

test('the plugin says it in its README and on both pages', () => {
  const site = path.join(PLUGIN, '..', '..', 'site', 'src', 'content', 'docs');
  for (const [file, words] of [[path.join(PLUGIN, 'README.md'), /experimental.*never tried on real platforms/i], [path.join(site, 'en', 'plugins', 'delivery.md'), /experimental.*never tried on real platforms/i], [path.join(site, 'it', 'plugins', 'delivery.md'), /sperimentale.*mai provato su piattaforme reali/i]]) assert.match(fs.readFileSync(file, 'utf8'), words, file);
});
