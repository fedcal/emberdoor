// M152 · what the offline check says of each part: REQ-DELIV-002, -005, -065, -067.
// Every case runs `emberdoor delivery check` as a real process.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { buildCapabilities } from '../lib/capabilities.mjs';
import { loadKnownValues, loadPlanFacts, loadPlatforms } from '../lib/data.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { PLUGIN, cleanTemps, emberdoor, emberdoorJson, project, tenant } from './fixtures/project.mjs';

after(cleanTemps);

const cap = (r, id) => r.data?.capabilities.find((c) => c.id === id);
const check = (file, args = []) => emberdoorJson(project(file), ['check', ...args]);

describe('a partial tenant (-002)', () => {
  const partial = () => check(tenant((t) => { t.environments = [t.environments[0]]; }));

  test('no acceptance environment: exit 1, the missing keys listed, tracker and development configured', () => {
    const r = partial();
    assert.equal(r.status, 1, r.all);
    assert.equal(cap(r, 'tracker').state, 'configured');
    assert.equal(cap(r, 'environment:development').state, 'configured');
    const a = cap(r, 'environment:acceptance');
    assert.equal(a.state, 'absent');
    assert.ok(a.missing.includes('forgeEnvironment') && a.missing.includes('commands.deploy') && a.missing.includes('commands.observe'), a.missing.join());
    assert.match(emberdoor(project(tenant((t) => { t.environments = [t.environments[0]]; })), ['check']).out, /commands\.deploy/);
  });

  test('a tracker with no credential name is partial, and says which key is missing', () => {
    const r = check(tenant((t) => { delete t.tracker.credentials; }));
    assert.equal(r.status, 1);
    assert.equal(cap(r, 'tracker').state, 'partial');
    assert.deepEqual(cap(r, 'tracker').missing, ['tracker.credentials.user', 'tracker.credentials.token']);
  });

  test('a component with no artifact or no results is partial, and says which key is missing', () => {
    const c = cap(check(tenant((t) => { delete t.components[0].artifact; t.components[1].results = []; })), 'component:api');
    assert.deepEqual([c.state, c.finding, c.missing], ['partial', true, ['components.0.artifact']]);
    const web = cap(check(tenant((t) => { t.components[1].results = []; })), 'component:web');
    assert.deepEqual([web.finding, web.missing], [true, ['components.1.results']]);
  });

  test('no tracker and no chat are absent, are not findings, and name the account to create (-065)', () => {
    const r = check(tenant((t) => { delete t.tracker; delete t.chat; }));
    assert.equal(r.status, 0, r.all);
    for (const id of ['tracker', 'chat']) {
      assert.equal(cap(r, id).state, 'absent');
      assert.ok(cap(r, id).accounts.length > 0 && cap(r, id).accounts.every((a) => a.page.startsWith('https://')), id);
    }
  });

  test('two, three or four environments with any names are accepted (-005)', () => {
    const names = (n) => tenant((t) => {
      const extra = { ...t.environments[0], id: 'demo', role: 'other', order: 9 };
      t.environments = [...t.environments, extra].slice(0, n).map((e, i) => ({ ...e, id: `stage-${i}` }));
    });
    for (const n of [2, 3, 4]) {
      const r = check(names(n));
      assert.deepEqual(r.data.problems, [], `${n} environments`);
      assert.equal(r.data.capabilities.filter((c) => c.id.startsWith('environment:stage-')).length, n);
    }
  });
});

describe('who does the work (-067) and with which account (-065)', () => {
  test('every capability says platform, person, nobody or Emberdoor', () => {
    const r = check(tenant());
    for (const c of r.data.capabilities) {
      assert.ok(['platform', 'emberdoor', 'person', 'nobody'].includes(c.doneBy.kind), `${c.id}: ${JSON.stringify(c.doneBy)}`);
      assert.ok(c.doneBy.name, c.id);
    }
  });

  test('Emberdoor does five things and no other', () => {
    const own = check(tenant()).data.capabilities.filter((c) => c.doneBy.kind === 'emberdoor').map((c) => c.id).sort();
    assert.deepEqual(own, ['machine-gates', 'plan-and-cost-check', 'promotion-rule', 'record', 'throwaway-data']);
  });

  test('a part that is not built says so', () => {
    const r = check(tenant());
    assert.equal(cap(r, 'promotion-rule').state, 'available');
    assert.equal(cap(r, 'throwaway-data').state, 'not-built');
  });
});

describe('the pages', () => {
  const page = (lang) => fs.readFileSync(path.join(PLUGIN, '..', '..', 'site', 'src', 'content', 'docs', lang, 'how-to', 'check-a-delivery.md'), 'utf8');
  for (const lang of ['en', 'it']) {
    test(`the smallest file shown on the ${lang} page is accepted, and is reported as incomplete`, () => {
      const example = /```json[^\n]*\r?\n([\s\S]*?)```/.exec(page(lang))[1];
      const r = check(JSON.parse(example));
      assert.deepEqual(r.data.problems, []);
      assert.equal(r.status, 1, r.all);
    });
  }
});

describe('the automations of tracker and chat: missing or not checkable', () => {
  const files = { isFile: () => true, isFolder: () => true };
  const build = (t) => buildCapabilities(t, { platforms: loadPlatforms(), facts: loadPlanFacts(), known: loadKnownValues(), files });
  const of = (list, id) => list.find((c) => c.id === id);
  const said = (c) => c.notes.map((n) => n.text).join(' ');

  test('without a tracker or a chat they are missing, and that is not a finding', () => {
    const list = build(tenant((t) => { delete t.tracker; delete t.chat; }));
    for (const id of ['automation:tracker', 'automation:chat']) assert.deepEqual([of(list, id).state, of(list, id).finding], ['missing', false], id);
  });

  test('nothing reads them, so they are not checkable, with the reason, who may set them up and the guide', () => {
    for (const provider of Object.keys(loadPlatforms().tracker)) {
      const parts = build(tenant((t) => { t.tracker.provider = provider; })).filter((c) => c.id.startsWith('automation:tracker'));
      assert.ok(parts.length, provider);
      for (const c of parts) {
        assert.deepEqual([c.state, c.finding, c.doneBy.kind], ['not-checkable', false, 'platform'], provider);
        assert.ok(c.reason.text && c.needs.text, provider);
        assert.match(said(c), /https:\/\//, provider);
      }
    }
    const chat = of(build(tenant()), 'automation:chat:slack');
    assert.equal(chat.state, 'not-checkable');
    assert.match(chat.needs.text, /permission to install apps/);
    assert.match(said(chat), /\/github subscribe example\/orders workflows:\{event:"pull_request","release","workflow_dispatch"\} deployments/);
  });

  test('a pair with no known guide is not called missing: this version does not know', () => {
    const c = of(build(tenant((t) => { t.forge.provider = 'gitlab'; })), 'automation:chat:slack');
    assert.deepEqual([c.state, c.reason.code], ['not-checkable', 'automation-no-guide']);
  });

  test('the report lists what no program checked, in both forms', () => {
    const r = emberdoorJson(project(tenant()), ['check']);
    assert.deepEqual(r.data.notCheckable, ['automation:tracker:branch-created', 'automation:tracker:deployed', 'automation:chat:slack']);
    assert.match(emberdoor(project(tenant()), ['check']).out, /Look at these yourself[^\n]*automation:tracker:branch-created, automation:tracker:deployed, automation:chat:slack/);
  });
});
