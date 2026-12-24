/**
 * What the form writes is what the command line reads. The contracts and the reader are those of the plugins: in this
 * repository, or in the folder of plugins given by DESKTOP_PLUGINS. Without them these tests are skipped, and say so.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { replaceAt, valueAt } from '../../src/core/at.mjs';
import { parseCheck } from '../../src/core/delivery-check.mjs';
import { DELIVERY_NAME } from '../../src/core/delivery-file.mjs';
import { FORM, KINDS, NEEDS } from '../../src/core/delivery-fields.mjs';
import { addItem, moveItem, openForm, removeItem } from '../../src/core/delivery-form.mjs';
import { reviewOf } from '../../src/core/delivery-review.mjs';
import { withoutComments } from '../../src/core/json-text.mjs';
import { HERE } from '../repository.mjs';

const PLUGINS = process.env.DESKTOP_PLUGINS ? pathToFileURL(`${process.env.DESKTOP_PLUGINS}/`) : new URL('../../../plugins/', import.meta.url);
const inPlugins = (name) => new URL(name, PLUGINS);
const schemas = `${HERE.plugin}/schemas`;
const cycle = HERE.plugin.replace(/core$/, 'delivery');
const json = (name) => JSON.parse(readFileSync(inPlugins(name), 'utf8'));
const without = (name) => (existsSync(inPlugins(name)) ? false : `${name} is not here`);
const fixture = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('the fields have the forms and the limits of the published contract', { skip: without(`${schemas}/tenant.v1.schema.json`) }, () => {
  const [tenant, environment] = ['tenant', 'environment'].map((name) => json(`${schemas}/${name}.v1.schema.json`));
  const inside = (node, path) => path.split('.').reduce((one, key) => one?.properties?.[key], node);
  for (const { id, list, fields, most } of FORM) {
    const holder = list ? inside(tenant, id) : tenant;
    if (list) assert.equal(holder.maxItems, most, id);
    const item = !list ? tenant : id === 'environments' ? environment : holder.items;
    for (const field of fields) {
      const rule = inside(item, field.id);
      const kind = KINDS[field.kind];
      assert.ok(rule, `${id} ${field.id}`);
      if (field.choices && !field.known) assert.deepEqual(field.choices, rule.enum, field.id);
      if (kind.form && rule.pattern) assert.equal(kind.form.source, new RegExp(rule.pattern).source, field.id);
      if (rule.maxLength) assert.equal(kind.most, rule.maxLength, field.id);
      if (rule.minimum !== undefined) assert.deepEqual([kind.from, kind.to], [rule.minimum, rule.maximum], field.id);
      if (list) assert.equal(field.required, item.required.includes(field.id), field.id);
    }
  }
});

/** A home of its own, because the settings of a person can turn the plugin off. */
test('a real report of the command line is read, for a good file and for one with a mistake', { skip: without(`${cycle}/lib/cli.mjs`) }, () => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'check-'));
  try {
    // The folder that this command line knows: until the repository is renamed it is the earlier one.
    const file = path.join(home, 'pay', HERE.folder, DELIVERY_NAME);
    mkdirSync(path.dirname(file), { recursive: true });
    const check = (text) => {
      writeFileSync(file, text);
      const { stdout, status: code } = spawnSync(process.execPath, [fileURLToPath(inPlugins(`${HERE.plugin}/bin/${HERE.command}.mjs`)), 'delivery', 'check', '--json'], { cwd: path.join(home, 'pay'), env: { HOME: home, USERPROFILE: home, PATH: '' }, encoding: 'utf8' });
      return { read: parseCheck({ stdout, code }), problems: JSON.parse(stdout).problems.length };
    };
    const good = fixture('../delivery.fixture.json');
    const [right, wrong] = [check(good), check(good.replace('tenant.v1', 'tenant.v9'))];
    assert.deepEqual([right.problems, ['ready', 'findings'].includes(right.read.verdict)], [0, true]);
    assert.ok(wrong.problems > 0 && wrong.read.verdict === 'findings' && wrong.read.count >= wrong.problems);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('the platforms, and what each needs, are those of the command line', { skip: without(`${cycle}/data/platforms.json`) }, () => {
  const known = json(`${cycle}/data/platforms.json`);
  for (const group of Object.keys(NEEDS)) {
    assert.deepEqual(FORM.find(({ id }) => id === group).fields.find(({ id }) => id === `${group}.provider`).choices, Object.keys(known[group]), group);
    for (const [id, { needs }] of Object.entries(known[group])) assert.deepEqual(NEEDS[group][id], needs.filter((name) => name !== 'stateMap'), `${group} ${id}`);
  }
});

/** The file of the tests without the keys that the contract does not have. */
const HAND = fixture('../delivery.hand.jsonc').replace('  "x-owner": "platform team",\n', '').replace(', "x-note": "reset on Mondays"', '').replace('["deploy.sh"] } }', '["deploy.sh"], "observe": ["o.sh"], "verify": ["v.sh"] } }');
const GOOD = {
  slug: (n) => `s${n}`, variable: (n) => `V_${n}`, site: () => 'https://a.example', url: (n) => `https://a.example/x${n}`, repository: (n) => `a/b${n}`, branch: () => 'main', project: () => 'AB',
  text: () => ' A b ', channel: () => '#c', environment: () => 'an env', path: (n) => `p/${n}`, artifact: () => 'a.example/b', account: (n) => String(n), amount: (n) => `${1 + (n % 9)}.50`, 'yes-no': (n) => ['yes', 'no'][n % 2],
};

/** A number below `n`, the same ones in every run. */
function numbers(start) {
  let state = start;
  return (n) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor((state / 2147483648) * n); };
}

/** What a person might do in one visit: add, remove or move an item, and change some fields of a group. */
function visit(below, given) {
  const typed = ({ kind, choices, required }, most = 3) => (!required && below(most) === 0 ? '' : (choices?.[below(choices.length)] ?? GOOD[kind](below(999))));
  const item = ({ fields }) => ({ ...Object.fromEntries(fields.map((field) => [field.id, typed(field)])), from: null });
  const add = (draft, list) => replaceAt(addItem(draft, list.id), `${list.id}.${valueAt(draft, list.id).length}`, item(list));
  const lists = FORM.filter(({ list }) => list);
  const list = lists[below(lists.length)];
  const groups = FORM.filter((group) => !group.list);
  const size = valueAt(given, list.id).length;
  const change = [(draft) => add(draft, list), (draft) => (size > list.least ? removeItem(draft, list.id, below(size)) : draft), (draft) => moveItem(draft, list.id, below(size + 1)), (draft) => draft][below(4)];
  const whole = lists.filter(({ id, least }) => valueAt(given, id).length < least).reduce(add, given.tenant === '' ? { ...given, tenant: 'pay' } : given);
  return groups[below(groups.length)].fields.reduce((draft, field) => (below(2) === 0 ? replaceAt(draft, field.id, typed(field, 4)) : draft), change(whole));
}
const asShown = (draft) => JSON.stringify(draft, (key, value) => (key === 'from' ? undefined : typeof value === 'string' ? value.trim().replace(/(\.\d)0$/, '$1') : value));

test('whatever a person does to the form, the file says it and the command line reads it', { skip: without(`${cycle}/lib/tenant.mjs`) }, async () => {
  const { parseTenant } = await import(inPlugins(`${cycle}/lib/tenant.mjs`));
  const { validate, loadSchema } = await import(inPlugins(`${HERE.plugin}/lib/emberdoor.mjs`));
  const { findSecret } = await import(inPlugins(`${HERE.plugin}/lib/write-rules.mjs`));
  const problemsOf = (text) => parseTenant(withoutComments(text).text, { validate, loadSchema, findSecret }).problems;
  const starts = [null, HAND, fixture('../delivery.fixture.json')];
  assert.deepEqual(starts.slice(1).map(problemsOf), [[], []], 'the files of the tests are good ones');
  const below = numbers(7);
  let written = 0;
  for (let round = 0; round < 150; round += 1) {
    let text = starts[round % starts.length];
    for (let step = 0; step < 3; step += 1) {
      const draft = visit(below, openForm(text).draft);
      const { errors, next } = reviewOf(text, draft);
      if (errors.length > 0) {
        assert.ok(errors.every(({ code }) => ['duplicate', 'one-production', 'required'].includes(code)), JSON.stringify(errors));
        continue;
      }
      assert.deepEqual(problemsOf(next), [], next);
      assert.equal(asShown(openForm(next).draft), asShown(draft), next);
      text = next;
      written += 1;
    }
  }
  assert.ok(written > 225, `only ${written} were written`);
});
