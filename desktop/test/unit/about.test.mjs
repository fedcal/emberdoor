import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { addressOf, noticesInside, PAGE_IDS } from '../../src/core/about.mjs';
import { LANGUAGES } from '../../src/core/preferences.mjs';
import { inKernel, untilRenamed } from '../repository.mjs';

const ROOT = new URL('../../../', import.meta.url);
const read = (file) => readFileSync(new URL(file, ROOT), 'utf8');

test('the About page leads to the source, the author, the documentation and where a problem is reported and privacy is told, and nowhere else', () => {
  const opened = (language) => Object.fromEntries(PAGE_IDS.map((id) => [id, addressOf(id, { language })]));
  assert.deepEqual(LANGUAGES, ['en', 'it']);
  for (const language of LANGUAGES) {
    assert.deepEqual(opened(language), {
      author: `https://federicocalo.dev/${language}/`, source: 'https://github.com/fedcal/emberdoor',
      documentation: `https://emberdoor.federicocalo.dev/${language}/`, problem: 'https://github.com/fedcal/emberdoor/issues/new/choose',
      privacy: `https://emberdoor.federicocalo.dev/${language}/project/app-privacy/`,
    });
  }
  const screen = read('desktop/src/parts/about/screen.jsx');
  assert.doesNotMatch(screen, /https?:/, 'a screen has no address');
});

test('in every language the documentation is a page the site has', { skip: untilRenamed }, () => {
  const settings = read('site/astro.config.mjs');
  const [site, base] = ['site', 'base'].map((name) => (new RegExp(`^ {2}${name}: '([^']+)'`, 'm').exec(settings)?.[1] ?? '').replace(/\/$/, ''));
  for (const language of LANGUAGES) {
    const address = addressOf('documentation', { language });
    assert.ok(address.startsWith(`${site}${base}/`), address);
    assert.ok(existsSync(new URL(`site/src/content/docs/${address.slice(`${site}${base}/`.length)}index.mdx`, ROOT)), address);
  }
});

test('in every language the privacy page is a page the site has', { todo: 'the two pages are not in the site yet' }, () => {
  for (const language of LANGUAGES) assert.ok(existsSync(new URL(`site/src/content/docs/${language}/project/app-privacy.md`, ROOT)), language);
});

test('the source is the repository the plugins name', { skip: untilRenamed }, () => {
  assert.equal(addressOf('source', {}), JSON.parse(readFileSync(inKernel('.claude-plugin/plugin.json'), 'utf8')).repository);
});

test('the notices in the window are those of what is inside, with each licence whole', () => {
  const shown = noticesInside(readFileSync(new URL('../../THIRD-PARTY-NOTICES.md', import.meta.url), 'utf8'));
  for (const name of ['react-native-web', 'react-dom', 'scheduler']) assert.match(shown, new RegExp(`### ${name} [\\d.]+ \\(MIT\\)`));
  assert.ok(shown.split('Permission is hereby granted').length > 6 && !shown.includes('playwright-core'));
});
