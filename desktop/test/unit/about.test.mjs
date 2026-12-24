import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { addressOf, noticesInside, PAGE_IDS } from '../../src/core/about.mjs';
import { LANGUAGES } from '../../src/core/preferences.mjs';

const ROOT = new URL('../../../', import.meta.url);
const read = (file) => readFileSync(new URL(file, ROOT), 'utf8');

test('the About page leads to the source, the author and the documentation, and nowhere else', () => {
  const all = LANGUAGES.flatMap((language) => PAGE_IDS.map((id) => addressOf(id, { language })));
  assert.deepEqual([...new Set(all)].sort(), ['https://fedcal.github.io/foundry/en/', 'https://fedcal.github.io/foundry/it/', 'https://federicocalo.dev/', 'https://github.com/fedcal/foundry']);
  const screen = read('desktop/src/parts/about/screen.jsx');
  assert.doesNotMatch(screen, /https?:/, 'a screen has no address');
});

test('in every language the documentation is a page the site has', () => {
  const settings = read('site/astro.config.mjs');
  const [site, base] = ['site', 'base'].map((name) => new RegExp(`^ {2}${name}: '([^']+)'`, 'm').exec(settings)[1]);
  for (const language of LANGUAGES) {
    const address = addressOf('documentation', { language });
    assert.ok(address.startsWith(`${site}${base}/`), address);
    assert.ok(existsSync(new URL(`site/src/content/docs/${address.slice(`${site}${base}/`.length)}index.mdx`, ROOT)), address);
  }
});

test('the source is the repository the plugins name', () => {
  assert.equal(addressOf('source', {}), JSON.parse(read('plugins/foundry-core/.claude-plugin/plugin.json')).repository);
});

test('the notices in the window are those of what is inside, with each licence whole', () => {
  const shown = noticesInside(readFileSync(new URL('../../THIRD-PARTY-NOTICES.md', import.meta.url), 'utf8'));
  for (const name of ['react-native-web', 'react-dom', 'scheduler']) assert.match(shown, new RegExp(`### ${name} [\\d.]+ \\(MIT\\)`));
  assert.ok(shown.split('Permission is hereby granted').length > 6 && !shown.includes('playwright-core'));
});
