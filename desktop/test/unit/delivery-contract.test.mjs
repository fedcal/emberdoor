/**
 * What the form writes is what the command line reads. The contracts, the examples and the reader are the files of the
 * plugins themselves, never a copy: those of this repository, or of the folder of plugins given by DESKTOP_PLUGINS.
 * Without them these tests are skipped, and say so.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { putAt, replaceAt, valueAt } from '../../src/core/at.mjs';
import { parseCheck } from '../../src/core/delivery-check.mjs';
import { DELIVERY_NAME, readDelivery } from '../../src/core/delivery-file.mjs';
import { FORM, KINDS, NEEDS } from '../../src/core/delivery-fields.mjs';
import { addItem, moveItem, openForm, removeItem } from '../../src/core/delivery-form.mjs';
import { reviewOf } from '../../src/core/delivery-review.mjs';
import { withoutComments } from '../../src/core/json-text.mjs';
import { namesIn } from '../repository.mjs';

const PLUGINS = process.env.DESKTOP_PLUGINS ? pathToFileURL(`${process.env.DESKTOP_PLUGINS}/`) : new URL('../../../plugins/', import.meta.url);
const NAMES = namesIn(PLUGINS);
const inPlugins = (name) => new URL(name, PLUGINS);
const schemas = `${NAMES.plugin}/schemas`;
const cycle = NAMES.plugin.replace(/core$/, 'delivery');
const json = (name) => JSON.parse(readFileSync(inPlugins(name), 'utf8'));
const without = (name) => (existsSync(inPlugins(name)) ? false : `${name} is not here`);
const fixture = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** What a text without a form of its own may not have: `hidesSomething` refuses it for every field. */
const NOTHING_HIDDEN = '^[^\\u0000-\\u001f\\u007f]+$';
/** Where the contract leaves the values open, the program says which it knows. */
const OPEN_VALUES = { approval: 'approvals', 'artifact.kind': 'artifactKinds' };
const inside = (node, name) => name.split('.').reduce((one, key) => one?.properties?.[key], node);

test('the fields have the forms and the limits of the published contract', { skip: without(`${schemas}/tenant.v1.schema.json`) }, () => {
  const [tenant, environment] = ['tenant', 'environment'].map((name) => json(`${schemas}/${name}.v1.schema.json`));
  const values = json(`${cycle}/data/known-values.json`);
  const compare = ({ id, list, fields, least, most, lists = [] }, holder) => {
    const rule = list ? inside(holder, id) : null;
    if (list) assert.deepEqual([rule.type, rule.maxItems, rule.minItems ?? 0], ['array', most, holder.required.includes(id) ? least : rule.minItems ?? 0], id);
    const item = !list ? holder : id === 'environments' ? environment : rule.items;
    for (const field of fields) {
      const one = inside(item, field.id);
      const kind = KINDS[field.kind];
      const name = `${id} ${field.id}`;
      assert.ok(one && one.type !== 'object' && one.type !== 'array', name);
      if (field.choices && !field.known) assert.deepEqual(field.choices, one.enum ?? values[OPEN_VALUES[field.id]], name);
      if (one.pattern && field.kind !== 'choice') assert.equal(kind.form?.source ?? NOTHING_HIDDEN, new RegExp(one.pattern).source, name);
      if (one.maxLength) assert.equal(kind.most, one.maxLength, name);
      if (one.minimum !== undefined) assert.deepEqual([kind.from, kind.to], [one.minimum, one.maximum], name);
      if (list) assert.equal(field.required, item.required.includes(field.id), name);
      const [whole, part] = field.id.split('.');
      if (list && part) assert.equal(Boolean(field.with), item.properties[whole].required.includes(part), `${name}: with the other parts, or not at all`);
    }
    for (const inner of lists) compare(inner, item);
  };
  for (const group of FORM) compare(group, tenant);
});

/** What the real command line says of a file, in a home of its own, because the settings of a person can turn the plugin off. */
function withCheck(act) {
  const home = mkdtempSync(path.join(os.tmpdir(), 'check-'));
  try {
    // The folder that this command line knows: until the repository is renamed it is the earlier one.
    const file = path.join(home, 'pay', NAMES.folder, DELIVERY_NAME);
    mkdirSync(path.dirname(file), { recursive: true });
    act((text) => {
      writeFileSync(file, text);
      const { stdout, status: code } = spawnSync(process.execPath, [fileURLToPath(inPlugins(`${NAMES.plugin}/bin/${NAMES.command}.mjs`)), 'delivery', 'check', '--json'], { cwd: path.join(home, 'pay'), env: { HOME: home, USERPROFILE: home, PATH: '' }, encoding: 'utf8' });
      return { read: parseCheck({ stdout, code }), problems: JSON.parse(stdout).problems };
    });
  } finally { rmSync(home, { recursive: true, force: true }); }
}

test('a real report of the command line is read, for a good file and for one with a mistake', { skip: without(`${cycle}/lib/cli.mjs`) }, () => withCheck((check) => {
  const good = fixture('../delivery.fixture.json');
  const [right, wrong] = [check(good), check(good.replace('tenant.v1', 'tenant.v9'))];
  assert.deepEqual([right.problems, ['ready', 'findings'].includes(right.read.verdict)], [[], true]);
  assert.ok(wrong.problems.length > 0 && wrong.read.verdict === 'findings' && wrong.read.count >= wrong.problems.length);
}));

test('the examples of the plugin open whole, are saved as they are, and the command line accepts them before and after a change', { skip: without(`${cycle}/examples`) }, () => withCheck((check) => {
  const examples = readdirSync(inPlugins(`${cycle}/examples`)).map((name) => `${cycle}/examples/${name}/${DELIVERY_NAME}`).filter((name) => !without(name));
  assert.ok(examples.length > 0);
  for (const name of examples) {
    const text = readFileSync(inPlugins(name), 'utf8');
    const { state, draft, errors, kept } = openForm(text);
    assert.deepEqual([state, errors, readDelivery(text).state], ['found', [], 'found'], name);
    const same = reviewOf(text, draft);
    assert.deepEqual([same.errors, same.next === text, same.review], [[], true, null], name);
    assert.deepEqual(check(text).problems, [], name);
    const first = draft.environments.findIndex(({ role }) => role === 'acceptance');
    const changed = reviewOf(text, replaceAt(addItem(addItem(draft, `environments.${first}.approvers`), 'chat'), `chat.${draft.chat.length}.provider`, 'teams'));
    assert.deepEqual(changed.errors.map(({ code }) => code), ['required', 'required'], 'an empty approver is not written');
    const full = [['provider', 'github'], ['accountId', '4242']].reduce((next, [id, value]) => replaceAt(next, `environments.${first}.approvers.${draft.environments[first].approvers.length}.${id}`, value), addItem(draft, `environments.${first}.approvers`));
    const { next, review } = reviewOf(text, full);
    assert.deepEqual([check(next).problems, review.lost, review.removed <= 1, openForm(next).kept], [[], [], true, kept], name);
  }
}));

test('the platforms, and what each needs, are those of the command line', { skip: without(`${cycle}/data/platforms.json`) }, () => {
  const known = json(`${cycle}/data/platforms.json`);
  for (const group of Object.keys(NEEDS)) {
    assert.deepEqual(FORM.find(({ id }) => id === group).fields.find((field) => field.known).choices, Object.keys(known[group]), group);
    for (const [id, { needs }] of Object.entries(known[group])) assert.deepEqual(NEEDS[group][id], needs.filter((name) => name !== 'stateMap'), `${group} ${id}`);
  }
});

/** The file of the tests without the keys that the contract does not have. */
const HAND = fixture('../delivery.hand.jsonc').replace('  "x-owner": "platform team",\n', '').replace(', "x-note": "reset on Mondays"', '');
const GOOD = {
  slug: (n) => `s${n}`, variable: (n) => `V_${n}`, site: (n) => ['https://a.example', 'https://a.example/jira'][n % 2], url: (n) => `https://a.example/x${n}`, repository: (n) => [`a/b${n}`, `Gruppo Città/più ${n}`][n % 2], branch: (n) => ['main', 'più/@1'][n % 2], project: (n) => ['AB', 'Il mio progetto'][n % 2],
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
  const item = ({ fields, lists = [] }) => {
    const filled = fields.reduce((next, field) => putAt(next, field.id, typed(field)), { from: null });
    return lists.reduce((next, inner) => ({ ...next, [inner.id]: Array.from({ length: below(3) }, () => item(inner)) }), filled);
  };
  const add = (draft, list, at = list.id) => replaceAt(addItem(draft, at), `${at}.${valueAt(draft, at).length}`, item(list));
  const lists = FORM.filter(({ list }) => list);
  const list = lists[below(lists.length)];
  const groups = FORM.filter((group) => !group.list);
  const size = valueAt(given, list.id).length;
  /** The approvers of one environment, when there is one. */
  const within = (draft) => {
    const [inner] = list.lists ?? [];
    if (!inner || size === 0) return draft;
    const at = `${list.id}.${below(size)}.${inner.id}`;
    const there = valueAt(draft, at).length;
    return there > 0 && below(2) === 0 ? removeItem(draft, at, below(there)) : add(draft, inner, at);
  };
  const change = [(draft) => add(draft, list), (draft) => (size > list.least ? removeItem(draft, list.id, below(size)) : draft), (draft) => moveItem(draft, list.id, below(size + 1)), within, (draft) => draft][below(5)];
  const whole = lists.filter(({ id, least }) => valueAt(given, id).length < least).reduce((draft, one) => add(draft, one), given.tenant === '' ? { ...given, tenant: 'pay' } : given);
  return groups[below(groups.length)].fields.reduce((draft, field) => (below(2) === 0 ? replaceAt(draft, field.id, typed(field, 4)) : draft), change(whole));
}
const asShown = (draft) => JSON.stringify(draft, (key, value) => (key === 'from' ? undefined : typeof value === 'string' ? value.trim().replace(/(\.\d)0$/, '$1') : value));

test('whatever a person does to the form, the file says it and the command line reads it', { skip: without(`${cycle}/lib/tenant.mjs`) }, async () => {
  const { parseTenant } = await import(inPlugins(`${cycle}/lib/tenant.mjs`));
  const { validate, loadSchema } = await import(inPlugins(`${NAMES.plugin}/lib/${NAMES.command}.mjs`));
  const { findSecret } = await import(inPlugins(`${NAMES.plugin}/lib/write-rules.mjs`));
  const problemsOf = (text) => parseTenant(withoutComments(text).text, { validate, loadSchema, findSecret }).problems;
  const examples = existsSync(inPlugins(`${cycle}/examples/spring-boot-angular/${DELIVERY_NAME}`)) ? [readFileSync(inPlugins(`${cycle}/examples/spring-boot-angular/${DELIVERY_NAME}`), 'utf8')] : [];
  const starts = [null, HAND, fixture('../delivery.fixture.json'), ...examples];
  assert.deepEqual(starts.slice(1).flatMap(problemsOf), [], 'the files of the tests are good ones');
  const below = numbers(7);
  let written = 0;
  for (let round = 0; round < 200; round += 1) {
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
  assert.ok(written > 300, `only ${written} were written`);
});
