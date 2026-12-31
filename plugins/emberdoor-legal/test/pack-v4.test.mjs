/** The five packs in pack.v4 (M30): the new controls are there, no id was renamed, and a day is never in the future. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { loadPacks } from '../../emberdoor-core/lib/packs.mjs';
import { packSources } from '../../emberdoor-core/lib/plugins.mjs';
import { fileURLToPath } from 'node:url';

const IDS = ['eu', 'it', 'north-america', 'uk-apac-latam', 'global-baseline'];
const packs = Object.fromEntries(IDS.map((id) => [id, JSON.parse(readFileSync(new URL(`../packs/${id}.json`, import.meta.url), 'utf8'))]));
const before = JSON.parse(readFileSync(new URL('fixtures/control-ids-0.3.9.json', import.meta.url), 'utf8'));
const EU_BUSINESS = {
  'eu-vat-invoice-content': /2006\/112\/EC Art\. 226.*2025\/516/, 'eu-einvoicing-public-procurement': /2014\/55\/EU/, 'eu-late-payment-terms': /2011\/7\/EU/,
  'eu-crd-distance-contracts': /2011\/83\/EU/, 'eu-ucpd-unfair-practices': /2005\/29\/EC/, 'eu-eprivacy-direct-marketing': /2002\/58\/EC Art\. 13/,
  'eu-pay-transparency-recruitment': /2023\/970/, 'eu-data-act-unfair-terms': /2023\/2854\) Art\. 13/,
};
const control = (id, pack) => packs[pack].controls.find((c) => c.controlId === id);

test('the eight EU business instruments have a control each, dated and tied to the official text', () => {
  for (const [id, instrument] of Object.entries(EU_BUSINESS)) {
    const c = control(id, 'eu');
    assert.ok(c, `${id} is missing`);
    assert.match(c.instrument, instrument);
    assert.match(c.source, /^https:\/\/publications\.europa\.eu\/resource\/celex\/\w+/);
    assert.ok(packs.eu.pack.sources.some((s) => s.url === c.source && s.note.includes(id)), `${id}: no source note says what was read`);
  }
});

test('Form 8-K Item 1.05 is there, and says who decides that an incident is material', () => {
  const c = control('na-sec-8k-cyber-incident', 'north-america');
  assert.deepEqual(c.appliesWhen, { allOf: ['org.us-public-company'] });
  assert.match(c.requirement, /a decision of the registrant with its counsel, never of a tool/);
});

test('every pack loads through the kernel loader, and no control id of 0.3.9 was renamed or dropped', () => {
  const plugins = fileURLToPath(new URL('../..', import.meta.url));
  const loaded = loadPacks({ sources: packSources({ pluginsDir: plugins }) });
  assert.deepEqual(loaded.problems, []);
  for (const id of IDS) {
    const p = loaded.packs.find((x) => x.key === `jurisdiction/${id}`);
    assert.equal(p?.format, 'pack.v4', id);
    const ids = p.controls.map((c) => c.controlId);
    assert.deepEqual(ids.filter((x) => before[id].includes(x)), before[id], id);
  }
});

test('a day of reading is a past day, and a control marked unverified has one only when its source says what was not read', () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const [id, { pack, controls }] of Object.entries(packs)) {
    for (const c of controls) {
      if (c.unverifiedCitation && c.checkedOn) {
        const note = pack.sources.find((s) => s.url === c.source && s.checkedOn === c.checkedOn)?.note ?? '';
        assert.ok(note.includes(c.controlId) && /not read/.test(note), `${c.controlId}: a day beside unverifiedCitation needs a source that says what was not read`);
      }
      if (c.checkedOn) assert.ok(c.checkedOn <= today, c.controlId);
    }
    for (const s of pack.sources) assert.ok(s.checkedOn === null || s.checkedOn <= today, `${id}: ${s.url}`);
  }
});
