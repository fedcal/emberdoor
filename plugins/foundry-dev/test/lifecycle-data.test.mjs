/** The support table that ships, the resolver that points at it, and the files that read them (ROADMAP M44). */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PLUGIN } from './eol-helpers.mjs';
import { DEFAULT_SNAPSHOT, isDay, judge, loadLifecycle } from '../scripts/lib/lifecycle.mjs';

const table = loadLifecycle();
const resolver = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'references', 'stack-versions.json'), 'utf8'));
const products = table.data?.products ?? {};
const ask = (id, version) => judge(table.data, id, version, { today: products[id].retrieved });

describe('stack-lifecycle.json', () => {
  test('is valid and holds at least 20 entries, the stacks of the milestone among them', () => {
    assert.equal(table.ok, true, table.reason);
    assert.ok(Object.keys(products).length >= 20);
    for (const id of ['react', 'nextjs', 'reactNative', 'flutter', 'dart', 'go', 'dotnet', 'python', 'kotlin', 'gradle', 'agp', 'androidTargetSdk', 'xcode', 'iosDeploymentTarget']) assert.ok(products[id], id);
  });
  test('no source is an aggregator, and no date was read later than its own expiry', () => {
    const text = fs.readFileSync(DEFAULT_SNAPSHOT, 'utf8');
    assert.doesNotMatch(text, /endoflife\.date|wikipedia/i);
    for (const [id, p] of Object.entries(products)) assert.ok(p.retrieved < p.expires, id);
  });
  test('an entry that says the vendor publishes no end date holds none', () => {
    for (const [id, p] of Object.entries(products)) {
      if (p.endDates === 'none') assert.ok(p.lines.every((l) => l.end === null && !l.notBefore), id);
    }
  });
  test('published ends that cannot change any more', () => {
    for (const [id, version, end] of [['node', [20], '2026-04-30'], ['dotnet', [8, 0], '2026-11-10'], ['dotnet', [9, 0], '2026-11-10'], ['python', [3, 10], '2026-10-01'], ['angular', [20], '2026-11-28'], ['postgresql', [14], '2026-11-12']]) {
      const v = ask(id, version);
      assert.deepEqual([id, v.status, v.end], [id, 'ended', end]);
    }
  });
  test('it agrees with scripts/data/node-lts.json, which sets the CI matrix', () => {
    const lts = JSON.parse(fs.readFileSync(path.join(PLUGIN, '..', '..', 'scripts', 'data', 'node-lts.json'), 'utf8'));
    for (const l of lts.lines) assert.equal(products.node.lines.find((x) => x.line === l.node)?.end, l.eol, `Node ${l.node}`);
  });
});

describe('stack-versions.json', () => {
  test('keeps every key its readers use', () => {
    for (const key of ['kind', 'verifiedOn', 'policy', 'detect', 'featureProbes', 'upstream', 'standards', 'reporting']) assert.ok(key in resolver, key);
    assert.equal(resolver.policy.onMissingEvidence, 'state-unknown');
    for (const id of ['java', 'springBoot', 'springCloud', 'hibernate', 'postgresql', 'migrationTool', 'node', 'angular', 'containerBase']) assert.ok(resolver.detect[id].sources.length > 0, id);
    assert.ok(resolver.featureProbes.springConfigurationProperty);
  });
  test('says how to find the version of every product in the table', () => {
    for (const id of Object.keys(products)) assert.ok(resolver.detect[id]?.sources.every((s) => s.file && s.how && s.command), id);
  });
  test('points at files that exist', () => {
    assert.ok(fs.existsSync(path.join(PLUGIN, resolver.lifecycle.table)));
    assert.ok(fs.existsSync(path.join(PLUGIN, /scripts\/[\w-]+\.mjs/.exec(resolver.lifecycle.check)[0])));
  });
  test('verifiedOn is null, or a day together with the CI run that recorded it', () => {
    const { verifiedOn, verifiedBy } = resolver;
    if (verifiedOn === null) assert.equal(verifiedBy, null);
    else {
      assert.ok(isDay(verifiedOn));
      assert.match(verifiedBy, /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+$/);
    }
  });
});
