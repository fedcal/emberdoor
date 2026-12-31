import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PAGE_IDS } from '../../src/core/about.mjs';
import { LANGUAGES, CHOICES } from '../../src/core/preferences.mjs';
import { commandsOf } from '../../src/core/part.mjs';
import { languageName, TEXTS, translator } from '../../src/locales/index.mjs';
import { idsOf, isLeftOut } from '../../src/core/switches.mjs';
import ENGINE_PARTS from '../../src/parts/engine-parts.mjs';
import { ON, PARTS, SWITCHED } from '../../src/parts/index.mjs';
import TASK_PARTS from '../../src/parts/task-parts.mjs';

const { en, it } = TEXTS;

const read = (file) => readFileSync(new URL(`../../src/${file}`, import.meta.url), 'utf8');
const names = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('English and Italian have the same texts with the same values', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(it).sort());
  for (const key of Object.keys(en)) assert.deepEqual(names(en[key]), names(it[key]), key);
});

test('a missing key shows itself, and an unknown language falls back to English', () => {
  assert.equal(translator('it')('no.such.key'), 'no.such.key');
  assert.equal(translator('xx')('config.view'), 'Configuration');
});

/** What a key can begin with: a part without any text yet is there too. */
const beginnings = () => [...new Set([...Object.keys(en).map((key) => key.split('.')[0]), ...PARTS.map(({ id }) => id)])];

/** Every fixed key in the code, and the keys built from the values a field, a code or a state can have. */
test('every key the app uses exists', () => {
  const inside = (folder) => readdirSync(new URL(`../../src/${folder}/`, import.meta.url), { recursive: true }).map((f) => `${folder}/${f.replaceAll('\\', '/')}`).filter((f) => /\.(?:mjs|jsx)$/.test(f) && !f.endsWith('/words.mjs'));
  // What a switch that is off holds has its texts with it, and is looked at when the switch is on.
  const files = [...inside('ui'), ...inside('parts'), ...inside('main'), 'core/session.mjs'].filter((f) => !isLeftOut(`/src/${f}`, ON, idsOf(SWITCHED)));
  // Every text in the code that begins as a key does. The list of beginnings is made from the parts and their texts.
  const KEY = new RegExp(`['"\`]((?:${beginnings().join('|')})\\.[a-zA-Z.-]*[a-zA-Z])['"\`]`, 'g');
  const fixed = files.flatMap((f) => [...read(f).matchAll(KEY)].map((m) => m[1]));
  const reasons = [...read('computer/workbench.mjs').matchAll(/(?:return|\?\?) '([a-z-]+)'|\? '([a-z-]+)' : '([a-z-]+)';|: '([a-z-]+)'[,}\s]/g)].flatMap((m) => m.slice(1).filter((r) => r && r !== 'not-run')).map((r) => `doctor.not-run.${r}`);
  const refusals = [...read('core/approvals.mjs').matchAll(/reason: '([a-z-]+)'|return '([a-z-]+)'|\? '([a-z-]+)' : null/g)].map((m) => `approvals.refused.${m[1] ?? m[2] ?? m[3]}`);
  const where = ['terminal', 'powershell', 'claude', 'browser'].map((place) => `connect.where.${place}`);
  // The fields of the form and their mistakes are in form.test.mjs.
  assert.ok(fixed.length > 50 && refusals.length > 5 && reasons.length > 5);
  const used = new Set([...fixed, ...reasons, ...where, ...refusals]);
  const commands = commandsOf(PARTS);
  const notes = commands.filter((name) => name !== 'log.clear').map((name) => `log.${name}`);
  for (const key of [...notes, ...PAGE_IDS.map((id) => `about.${id}`), ...Object.entries(CHOICES).flatMap(([name, all]) => [`settings.${name}`, ...(name === 'language' ? [] : all.map((one) => `settings.${name}.${one}`))]), 'settings.density.hint', 'settings.transparency.hint', 'app.group.main', 'app.group.more']) used.add(key);
  // Commands are named in the code too, and look like keys.
  assert.deepEqual([...used].filter((key) => !(key in en) && !commands.includes(key)), []);
});

/** WCAG 2.2, 2.5.3: who speaks to the computer says the words that are on the button. */
test('the full name of a control has the words that are seen on it', () => {
  for (const texts of [en, it]) {
    const pairs = Object.entries(texts).filter(([key, text]) => key.endsWith('.name') && key.slice(0, -5) in texts && /\{(?:name|version|title)\}/.test(text));
    assert.ok(pairs.length >= 5);
    for (const [key, text] of pairs) assert.ok(text.toLowerCase().includes(texts[key.slice(0, -5)].toLowerCase()), `${key}: ${text}`);
  }
});

/** A limit is a value that the person gave, `{limit} USD`. A price would be a number, or a currency that says of what it is. */
test('no price is written in the app', () => {
  const price = /[$€£]|\b(USD|EUR)\b/;
  for (const words of [en, it]) for (const [key, text] of Object.entries(words)) assert.doesNotMatch(text.replaceAll('{limit} USD', ''), price, key);
});

/** docs/tasks/approved-words.json has what the maintainer approved. The parts are looked at whatever the switches are. */
test('a sentence that the maintainer approved changes only together with its record', () => {
  const { approved, words, withdrawn } = JSON.parse(readFileSync(new URL('../../docs/tasks/approved-words.json', import.meta.url), 'utf8'));
  assert.match(approved, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Object.keys(words).length > 250);
  const said = (language) => Object.assign({}, ...[...TASK_PARTS, ...ENGINE_PARTS].map((part) => part.words?.[language]));
  const now = { en: said('en'), it: said('it') };
  const changed = Object.entries(words).filter(([key, { en: english, it: italian }]) => now.en[key] !== english || now.it[key] !== italian).map(([key]) => key);
  assert.deepEqual(changed, [], 'ask the maintainer first, then change docs/tasks/approved-words.json too');
  for (const { on, keys, decision } of withdrawn) {
    assert.match(on, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(decision.length > 0);
    assert.deepEqual(keys.filter((key) => Object.hasOwn(words, key) || Object.hasOwn(now.en, key) || Object.hasOwn(now.it, key)), [], 'a withdrawn sentence is said nowhere');
  }
});

test('every language the app offers has its texts and its own name', () => {
  assert.deepEqual(LANGUAGES.map(languageName), ['English', 'Italiano']);
});
