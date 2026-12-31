/** A choice of where a system runs, held against the rules of the agent that makes it (agents/cloud-architect.md). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'check-target-choice-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const SCRIPT = fileURLToPath(new URL('../scripts/check-target-choice.mjs', import.meta.url));
function check(doc, ...more) {
  const file = path.join(dir, 'a.json');
  fs.writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc));
  const r = spawnSync(process.execPath, [SCRIPT, file, '--on', '2026-12-31', ...more], { encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

const option = (name, cost = 'Instances and egress; both grow with traffic') => ({ name, pros: ['x'], cons: ['y'], cost });
const CHOICE = {
  schema: 'adr.v1', producedBy: 'cloud-architect', number: 1, title: 'Secret title', status: 'proposed', date: '2026-12-31', context: 'x', decision: 'x', deciders: ['Ada Neri'],
  options: [option('One server'), option('A platform'), option('A cluster')], consequences: { negative: ['Leaving costs about 3 engineer-weeks, if the data stays under 1 TB'] },
};
const costs = (cost) => check({ ...CHOICE, options: [option('a'), option('b'), option('c', cost)] });

test('three targets, each with what drives its cost, and the cost of leaving: 0', () => assert.equal(check(CHOICE).code, 0));

test('fewer than three targets, or one with no cost: 1, by its place in the list', () => {
  assert.equal(check({ ...CHOICE, options: CHOICE.options.slice(1) }).code, 1);
  assert.match(costs(' ').text, /option 3 says nothing of its cost/);
});

test('an amount of money needs the page and the day it was read', () => {
  for (const cost of ['$40 a month', 'about 40 EUR', '1.200,50 \u20ac', 'EUR500 a month', '500EUR a month', 'about 40k\u20ac a year', 'about 40k USD a year', '2 million dollars', '$40, https://example.org/pricing, read 2026-12-30; support is $90', 'USD 12 each, https://example.org/pricing', '40 euros, read 2026-12-30', '$40, https://example.org/pricing, 2027-01-01']) {
    const r = costs(cost);
    assert.equal(r.code, 1, cost);
    assert.match(r.text, /option 3 gives an amount/);
  }
  assert.equal(costs('$40 a month (https://example.org/pricing, read 2026-12-30)').code, 0);
  for (const cost of ['40 requests a minute drive it', '3 Europe regions', '$40 (https://example.org/pricing, read 2026-12-30); traffic drives it']) assert.equal(costs(cost).code, 0, cost);
});

test('the cost of leaving is a number of engineer-weeks, or the plain word that it would be written again', () => {
  for (const negative of [undefined, [], ['Hard to leave'], ['Some engineer-weeks']]) assert.equal(check({ ...CHOICE, consequences: { negative } }).code, 1);
  for (const said of ['Engineer-weeks to leave: 6', '2 to 4 engineer weeks', 'We would not move, we would rewrite']) assert.equal(check({ ...CHOICE, consequences: { negative: [said] } }).code, 0, said);
});

test('nobody named to decide: 1', () => assert.equal(check({ ...CHOICE, deciders: [] }).code, 1));

test('another kind of artifact, a broken file, no file or a wrong option: 2; no text of the choice is printed', () => {
  assert.equal(check({ schema: 'finding.v1' }).code, 2);
  assert.equal(check('{ Secret').code, 2);
  assert.equal(check(CHOICE, '--what').code, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, path.join(dir, 'none.json')], { encoding: 'utf8' }).status, 2);
  assert.doesNotMatch(check({ ...CHOICE, deciders: [] }).text + check('{ Secret').text, /Secret/);
});
