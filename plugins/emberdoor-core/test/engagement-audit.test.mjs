/** How far real work follows the way of working: eight measures with their numbers (ROADMAP M111, REQ-CONS-ORG-034). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { engagementCommand } from '../lib/engagement-cli.mjs';
import { cleanUp, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
const fixture = (name) => JSON.parse(fs.readFileSync(new URL(`fixtures/engagement-audit/${name}.json`, import.meta.url), 'utf8'));
const EXPECTED = fixture('expected-audit');

function project(leaveOut = () => false) {
  const root = temp('audit-');
  fs.mkdirSync(path.join(root, '.emberdoor'));
  for (const [rel, { json, text, at }] of Object.entries(fixture('project').files)) {
    if (leaveOut(rel)) continue;
    const file = put(root, rel, text ?? json);
    if (at) fs.utimesSync(file, new Date(at), new Date(at));
  }
  return root;
}
async function audit(root, ...more) {
  const lines = [];
  const code = await engagementCommand(['audit', ...more], { root, out: (s) => lines.push(s), errOut: (s) => lines.push(s) });
  return { code, text: lines.join('\n') };
}

test('the eight measures of the fixture project are those expected of it', async () => {
  const root = project();
  const r = await audit(root, '--json');
  assert.equal(r.code, 0, r.text);
  const measured = JSON.parse(r.text).measures;
  assert.deepEqual(Object.fromEntries(measured.map(({ id, what, percent, ...m }) => [id, m])), EXPECTED);
  assert.equal(measured.find((m) => m.id === 'plans').percent, 50);
  const text = (await audit(root)).text;
  assert.match(text, /required reviews done or waived: 2 of 3 \(67%\)/);
  for (const line of text.split('\n').filter((l) => l.includes('%'))) assert.match(line, /\d+ of \d+ \(\d+%\)/, 'never a percentage alone');
});

test('each measure has a case that counts and one that does not', () => {
  assert.equal(Object.keys(EXPECTED).length, 8);
  for (const [id, { done, of }] of Object.entries(EXPECTED)) assert.ok(done > 0 && done < of, id);
});

test('nothing to count is not measured, no engagement is 2, and a record that cannot be read is 2', async () => {
  const bare = await audit(project((f) => !f.endsWith('eng-0003.json')));
  assert.equal(bare.code, 2, 'nothing was measured');
  assert.equal(bare.text.match(/could-not-measure/g).length, 8, bare.text);
  const none = await audit(project(() => true));
  assert.deepEqual([none.code, /no engagement/.test(none.text)], [2, true]);
  const broken = project();
  put(broken, '.emberdoor/engagements/eng-0002.json', '{');
  assert.equal((await audit(broken)).code, 2);
});
