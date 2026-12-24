import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PAGE_IDS } from '../../src/core/about.mjs';
import { emptyConfig } from '../../src/core/config.mjs';
import { STORES } from '../../src/core/credential-stores.mjs';
import { KINDS, PLATFORMS } from '../../src/core/platforms.mjs';
import { LANGUAGES, CHOICES } from '../../src/core/preferences.mjs';
import { PLATFORM_LIMITS } from '../../src/core/platform-limits.mjs';
import { commandsOf } from '../../src/core/part.mjs';
import { languageName, TEXTS, translator } from '../../src/locales/index.mjs';
import { PARTS } from '../../src/parts/index.mjs';

const { en, it } = TEXTS;

const read = (file) => readFileSync(new URL(`../../src/${file}`, import.meta.url), 'utf8');
const names = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('English and Italian have the same texts with the same values', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(it).sort());
  for (const key of Object.keys(en)) assert.deepEqual(names(en[key]), names(it[key]), key);
});

test('a missing key shows itself, and an unknown language falls back to English', () => {
  assert.equal(translator('it')('no.such.key'), 'no.such.key');
  assert.equal(translator('xx')('config.save'), 'Save');
});

/** What a key can begin with: a part without any text yet is there too. */
const beginnings = () => [...new Set([...Object.keys(en).map((key) => key.split('.')[0]), ...PARTS.map(({ id }) => id)])];

/** Every fixed key in the code, and the keys built from the values a field, a code or a state can have. */
test('every key the app uses exists', () => {
  const inside = (folder) => readdirSync(new URL(`../../src/${folder}/`, import.meta.url), { recursive: true }).map((f) => `${folder}/${f.replaceAll('\\', '/')}`).filter((f) => /\.(?:mjs|jsx)$/.test(f) && !f.endsWith('/words.mjs'));
  const files = [...inside('ui'), ...inside('parts'), ...inside('main'), 'core/session.mjs'];
  // Every text in the code that begins as a key does. The list of beginnings is made from the parts and their texts.
  const KEY = new RegExp(`['"\`]((?:${beginnings().join('|')})\\.[a-zA-Z.-]*[a-zA-Z])['"\`]`, 'g');
  const fixed = files.flatMap((f) => [...read(f).matchAll(KEY)].map((m) => m[1]));
  const paths = (value, prefix) => (Array.isArray(value) ? [] : typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => paths(v, `${prefix}.${k}`)) : [prefix]);
  const fields = paths(emptyConfig(), 'config').map((key) => key.replace(/\.credential\.(?:store|name)$/, '.credential'));
  const places = STORES.flatMap((store) => [`config.store.${store}`, `config.store.${store}.hint`]);
  const reasons = [...read('computer/workbench.mjs').matchAll(/(?:return|\?\?) '([a-z-]+)'|\? '([a-z-]+)' : '([a-z-]+)';|: '([a-z-]+)'[,}\s]/g)].flatMap((m) => m.slice(1).filter((r) => r && r !== 'not-run')).map((r) => `doctor.not-run.${r}`);
  const codes = [...['variable', 'item', 'entry', ...Object.values(KINDS).flatMap(({ code }) => code ?? [])].map((code) => `invalid.${code}`), ...[...read('core/config.mjs').matchAll(/(?:code: |fail\([^,]+, )'([a-z-]+)'/g)].map((m) => `invalid.${m[1]}`)];
  const refusals = [...read('core/approvals.mjs').matchAll(/reason: '([a-z-]+)'|return '([a-z-]+)'|\? '([a-z-]+)' : null/g)].map((m) => `approvals.refused.${m[1] ?? m[2] ?? m[3]}`);
  const where = ['terminal', 'powershell', 'claude', 'browser'].map((place) => `connect.where.${place}`);
  const limits = PLATFORM_LIMITS.flatMap(({ id }) => [`limit.${id}.needs`, `limit.${id}.without`]);
  assert.ok(fixed.length > 50 && codes.length > 8 && refusals.length > 5 && reasons.length > 5);
  const used = new Set([...fixed, ...fields, ...places, ...reasons, ...codes, ...where, ...refusals, ...limits]);
  const commands = commandsOf(PARTS);
  const lists = ['approvers', 'environments'].flatMap((list) => ['', '.explain', '.add', '.remove', '.removed'].map((part) => `config.${list}${part}`));
  const items = ['name', 'url', 'needsApproval', 'credential', 'earlier'].map((part) => `config.environments.${part}`);
  const hints = PLATFORMS.flatMap(({ fields: all }) => all.flatMap(({ hint }) => hint ?? []));
  const notes = commands.filter((name) => name !== 'log.clear').map((name) => `log.${name}`);
  for (const key of [...lists, ...items, ...hints, ...notes, 'config.approvers.name', 'config.approvers.contact', 'config.approval.yes', 'config.approval.no', ...PAGE_IDS.map((id) => `about.${id}`), ...Object.entries(CHOICES).flatMap(([name, all]) => [`settings.${name}`, ...(name === 'language' ? [] : all.map((one) => `settings.${name}.${one}`))]), 'settings.density.hint', 'settings.transparency.hint', 'app.group.main', 'app.group.more']) used.add(key);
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

test('no price is written in the app', () => {
  for (const words of [en, it]) for (const [key, text] of Object.entries(words)) assert.doesNotMatch(text, /[$€£]|\b(USD|EUR)\b/, key);
  for (const { page } of PLATFORM_LIMITS) assert.match(page, /^https:\/\//);
});

test('every language the app offers has its texts and its own name', () => {
  assert.deepEqual(LANGUAGES.map(languageName), ['English', 'Italiano']);
});
