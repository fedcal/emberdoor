// M152 · what the offline check says of each part: REQ-DELIV-002, -005, -065, -067.
// Every case runs `foundry delivery check` as a real process.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { PLUGIN, cleanTemps, foundry, foundryJson, project, tenant } from './fixtures/project.mjs';

after(cleanTemps);

const cap = (r, id) => r.data?.capabilities.find((c) => c.id === id);
const check = (file, args = []) => foundryJson(project(file), ['check', ...args]);

describe('a partial tenant (-002)', () => {
  const partial = () => check(tenant((t) => { t.environments = [t.environments[0]]; delete t.approvers; }));

  test('no acceptance environment: exit 1, the missing keys listed, tracker and development configured', () => {
    const r = partial();
    assert.equal(r.status, 1, r.all);
    assert.equal(cap(r, 'tracker').state, 'configured');
    assert.equal(cap(r, 'environment:development').state, 'configured');
    const a = cap(r, 'environment:acceptance');
    assert.equal(a.state, 'absent');
    assert.ok(a.missing.includes('forgeEnvironment') && a.missing.includes('commands.deploy') && a.missing.includes('commands.observe'), a.missing.join());
    assert.match(foundry(project(tenant((t) => { t.environments = [t.environments[0]]; })), ['check']).out, /commands\.deploy/);
  });

  test('a tracker with no credential name is partial, and says which key is missing', () => {
    const r = check(tenant((t) => { delete t.tracker.credentials; }));
    assert.equal(r.status, 1);
    assert.equal(cap(r, 'tracker').state, 'partial');
    assert.deepEqual(cap(r, 'tracker').missing, ['tracker.credentials.user', 'tracker.credentials.token']);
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
  test('every capability says platform, person, nobody or Foundry', () => {
    const r = check(tenant());
    for (const c of r.data.capabilities) {
      assert.ok(['platform', 'foundry', 'person', 'nobody'].includes(c.doneBy.kind), `${c.id}: ${JSON.stringify(c.doneBy)}`);
      assert.ok(c.doneBy.name, c.id);
    }
  });

  test('Foundry does five things and no other', () => {
    const own = check(tenant()).data.capabilities.filter((c) => c.doneBy.kind === 'foundry').map((c) => c.id).sort();
    assert.deepEqual(own, ['machine-gates', 'plan-and-cost-check', 'promotion-rule', 'record', 'throwaway-data']);
  });

  test('a part that is not built says so', () => {
    const r = check(tenant());
    assert.equal(cap(r, 'promotion-rule').state, 'not-built');
    assert.equal(cap(r, 'throwaway-data').state, 'not-built');
  });

  test('the chat capability prints the exact subscription of the vendor app', () => {
    assert.match(cap(check(tenant()), 'chat').notes.join(' '), /\/github subscribe example\/orders workflows deployments/);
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
