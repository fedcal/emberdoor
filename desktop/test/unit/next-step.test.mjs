/** What Home tells a person to connect next comes from the file and from checks that were made, and from nothing else. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHECKS } from '../../src/core/connection.mjs';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { openForm } from '../../src/core/delivery-form.mjs';
import { readGuides } from '../../src/core/guides.mjs';
import { nextStep } from '../../src/core/next-step.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { inKernel } from '../repository.mjs';

const FILE = JSON.parse(readFileSync(new URL('../delivery.fixture.json', import.meta.url), 'utf8'));
const guides = readGuides(JSON.parse(readFileSync(inKernel('data/integrations.json'), 'utf8')));
const COMPLETE = { ...FILE, forge: { ...FILE.forge, defaultBranch: 'main' } };
const known = (file, more = {}) => {
  const text = file && JSON.stringify(file);
  return { delivery: readDelivery(text), form: openForm(text), guides, connections: {}, unsaved: false, ...more };
};
const checked = (state, why) => ({ connections: { github: { state, why, checkedAt: '2026-12-24T18:00:00.000Z' } } });
const said = (...args) => { const next = nextStep(known(...args)); return next && [next.kind, next.guide?.id ?? null, next.field]; };

test('the next step is the first thing that is missing, in the order in which a person can do it', () => {
  const { forge, ...unnamed } = FILE;
  assert.deepEqual(said(null), ['write', null, null]);
  assert.deepEqual(said(unnamed), ['name', null, null]);
  assert.deepEqual(said(FILE), ['complete', 'github', 'forge.defaultBranch']);
  assert.deepEqual(nextStep(known(FILE)).missing, ['forge.defaultBranch']);
  assert.deepEqual(said(COMPLETE), ['check', 'github', null]);
  assert.deepEqual(said(COMPLETE, checked('not-connected', 'check-failed')), ['again', 'github', null]);
  assert.deepEqual(said(COMPLETE, checked('connected', 'check-passed')), ['see', null, null]);
  assert.deepEqual(said(COMPLETE, { unsaved: true }), ['unsaved', null, null]);
});

test('a platform with no guide or no check is never called connected, nor missing', () => {
  assert.deepEqual(said({ ...COMPLETE, forge: { ...COMPLETE.forge, provider: 'azure-devops' } }), ['see', null, null]);
  assert.deepEqual(said(COMPLETE, checked('connected', 'somebody-said-so')), ['check', 'github', null], 'only a check that was made counts');
});

test('nothing is said while the file or the guides are not known, or the file is wrong', () => {
  assert.equal(nextStep(known(FILE, { delivery: null })), null);
  assert.equal(nextStep(known(FILE, { form: null })), null);
  assert.equal(said(FILE, { guides: null }), null);
  for (const state of ['gone', 'unreadable', 'newer']) assert.equal(said(FILE, { delivery: { ...readDelivery(null), state } }), null, state);
});

test('every step has its words, and a button that names what it does', () => {
  for (const [language, texts] of Object.entries(TEXTS)) {
    for (const kind of ['unsaved', 'write', 'name', 'complete', 'check', 'again', 'see']) assert.ok(texts[`next.${kind}`] && texts[`next.go.${kind}`], `${language} ${kind}`);
  }
  assert.ok(CHECKS.github);
});
