import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { emptyConfig, STORES } from '../../src/core/config.mjs';
import { PLATFORM_LIMITS } from '../../src/core/platform-limits.mjs';
import en from '../../src/locales/en.mjs';
import it from '../../src/locales/it.mjs';
import { translator } from '../../src/locales/index.mjs';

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

/** Every fixed key in the code, and the keys built from the values a field, a code or a state can have. */
test('every key the app uses exists', () => {
  const files = [...readdirSync(new URL('../../src/ui/', import.meta.url)).filter((f) => f.endsWith('.jsx')).map((f) => `ui/${f}`), 'core/session.mjs', 'main/main.mjs', 'main/confirm.mjs', 'main/menu.mjs'];
  const fixed = files.flatMap((f) => [...read(f).matchAll(/(?:\b(?:t|say)\(|key: |, |hint=)['"]((?:app|error|project|doctor|connect|config|limits|approvals|about|contributors|confirm|menu)\.[a-zA-Z.-]*[a-zA-Z])['"]/g)].map((m) => m[1]));
  const paths = (value, prefix) => (Array.isArray(value) ? [] : typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => paths(v, `${prefix}.${k}`)) : [prefix]);
  const { schema, ...shown } = emptyConfig();
  const fields = paths(shown, 'config').map((key) => key.replace(/\.credential\.(?:store|name)$/, '.credential'));
  const places = STORES.flatMap((store) => [`config.store.${store}`, `config.store.${store}.hint`]);
  const reasons = [...read('computer/workbench.mjs').matchAll(/notRun\('([a-z-]+)'\)|\? '([a-z-]+)' : '([a-z-]+)'\)|: '([a-z-]+)'[,}\s]/g)].flatMap((m) => m.slice(1).filter((r) => r && r !== 'not-run')).map((r) => `doctor.not-run.${r}`);
  const codes = [...['variable', 'item', 'entry'].map((code) => `invalid.${code}`), ...[...read('core/config.mjs').matchAll(/(?:code: |fail\([^,]+, )'([a-z-]+)'/g)].map((m) => `invalid.${m[1]}`)];
  const refusals = [...read('core/approvals.mjs').matchAll(/reason: '([a-z-]+)'|return '([a-z-]+)'|\? '([a-z-]+)' : null/g)].map((m) => `approvals.refused.${m[1] ?? m[2] ?? m[3]}`);
  const where = ['terminal', 'powershell', 'claude', 'browser'].map((place) => `connect.where.${place}`);
  const limits = PLATFORM_LIMITS.flatMap(({ id }) => [`limit.${id}.needs`, `limit.${id}.without`]);
  assert.ok(fixed.length > 50 && codes.length > 8 && refusals.length > 5 && reasons.length > 5);
  const used = new Set([...fixed, ...fields, ...places, ...reasons, ...codes, ...where, ...refusals, ...limits]);
  // The session also names commands, which look like keys.
  const commands = [...read('preload/preload.cjs').matchAll(/'([a-z]+\.[a-zA-Z]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...used].filter((key) => !(key in en) && !commands.includes(key)), []);
});

test('no price is written in the app', () => {
  for (const words of [en, it]) for (const [key, text] of Object.entries(words)) assert.doesNotMatch(text, /[$€£]|\b(USD|EUR)\b/, key);
  for (const { page } of PLATFORM_LIMITS) assert.match(page, /^https:\/\//);
});
