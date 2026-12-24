/** The real file of the guides, data/integrations.json of the kernel plugin, against what this app shows of it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { CHECKS, checkOf } from '../../src/core/connection.mjs';
import { withPresentName } from '../../scripts/present-name.mjs';
import { FORMER } from '../../src/core/identity.mjs';
import { guidesFor, linkOf, plansOf, readGuides } from '../../src/core/guides.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { inKernel } from '../repository.mjs';

const at = (name) => new URL(name, import.meta.url);
const SHARED = inKernel('data/integrations.json');
/** As the build of the app copies it. */
const raw = () => withPresentName(JSON.parse(readFileSync(SHARED, 'utf8')));
const guides = readGuides(raw());

/** Every text in a value, with the place where it is. */
function textsIn(value, where = '') {
  if (typeof value === 'string') return [[where, value]];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, part]) => textsIn(part, where === '' ? key : `${where}.${key}`));
}

/** What is in the file and not on the page. Each has a reason; anything else that is left out is a mistake. */
const NOT_SHOWN = [
  /^(?:schema|_README)$/, /^languages\.\d+$/, // how the file is written
  /^platforms\.\d+\.assets\.\d+$/, // files of the product, for its own tests
  /^platforms\.\d+\.plugins\.\d+\.name$/, // the commands that install it have the name in them
];

test('the guides call the product by its present name, whatever the shared file says', () => {
  assert.doesNotMatch(JSON.stringify(raw()), new RegExp(FORMER.name, 'i'));
  assert.deepEqual(withPresentName(raw()), raw(), 'a file that is right stays as it is');
  assert.deepEqual(withPresentName({ en: `A ${FORMER.name} plugin, or a ${FORMER.name}.`, it: `a ${FORMER.name}`, run: `${FORMER.command} doctor`, list: [null, 2] }), { en: 'An Emberdoor plugin, or an Emberdoor.', it: 'a Emberdoor', run: 'emberdoor doctor', list: [null, 2] });
});

test('nothing of the shared file is left out in silence', () => {
  const shown = new Set(textsIn(guides).map(([, text]) => text));
  const addresses = new Set(guides.guides.flatMap(({ links }) => links).concat(guides.common.links).map(({ url }) => url));
  const left = textsIn(raw()).filter(([where, text]) => !NOT_SHOWN.some((known) => known.test(where)) && !shown.has(text) && !(URL.canParse(text) && addresses.has(new URL(text).href)));
  assert.deepEqual(left.map(([where, text]) => `${where}: ${text.slice(0, 60)}`), []);
});

test('the guides have the steps of the file, in its order and in both languages, on every system', () => {
  for (const [i, platform] of raw().platforms.entries()) {
    for (const system of ['unix', 'windows']) {
      const steps = guidesFor(guides, system).guides[i + 1].sections.find(({ part }) => part === 'steps').items;
      const mine = platform.steps.filter(({ commands = [], check }) => check || commands.length === 0 || commands.some(({ os }) => os === undefined || os === system));
      assert.deepEqual(steps.map(({ texts: [text] }) => text), mine.map(({ text }) => text), `${platform.id} on ${system}`);
    }
  }
});

test('a source beside a sentence can be opened from there', () => {
  const step = guides.guides.flatMap(({ sections }) => sections).flatMap(({ items }) => items).filter(({ links }) => links.length > 0);
  assert.ok(step.length > 20);
  for (const id of step.flatMap(({ links }) => links)) assert.match(linkOf(guides, id), /^https:/, id);
  for (const { id, url } of guides.common.links) assert.equal(linkOf(guides, id), url);
});

test('the plans that cost money come from the file, each with what is not protected without it and its page', () => {
  const plans = plansOf(guides);
  const paid = raw().platforms.flatMap((platform) => platform.paid.map((one) => [platform.name, one.text, one.unprotected, one.sources]));
  assert.deepEqual(plans.map(({ name, text, without, links }) => [name.en, text, without, links.map(({ id }) => id)]), paid);
  assert.equal(new Set(plans.map(({ id }) => id)).size, plans.length);
  for (const { links } of plans) assert.ok(links.length > 0 && links.every(({ url, read }) => url.startsWith('https://') && read !== ''));
  for (const none of [null, readGuides({ schema: 'integrations.v2' })]) assert.deepEqual(plansOf(none), []);
});

test('the check that the app makes is the one of the guide, word for word', () => {
  for (const { id } of guides.guides) {
    const run = Object.hasOwn(CHECKS, id) ? [CHECKS[id].program, ...CHECKS[id].args].join(' ') : null;
    assert.equal(checkOf(guides.guides.find((guide) => guide.id === id)), run, id);
  }
  assert.deepEqual(Object.keys(CHECKS), ['github', 'gitlab']);
});

test('every kind of section has a title in both languages', () => {
  const parts = [...guides.common.sections, ...guides.guides.flatMap(({ sections }) => sections)].map(({ part }) => `connect.part.${part}`);
  for (const key of new Set(parts)) for (const texts of Object.values(TEXTS)) assert.ok(key in texts, key);
});

test('no sample is among the files of the app', () => {
  assert.ok(existsSync(at('../guides.fixture.json')), 'the sample is for the tests');
  assert.deepEqual(readdirSync(at('../../src/data/')).filter((name) => /^guides\..*fixture|^guides\.sample/.test(name)), []);
});
