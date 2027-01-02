/** Detection rules (ROADMAP M38). Every rule, technique and id below is invented for the test. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { run } from '../scripts/check-detection-rules.mjs';
import { answer, project, rulesOf } from './project.mjs';

const NOW = new Date('2026-12-31T12:00:00Z');
const SCRIPT = fileURLToPath(new URL('../scripts/check-detection-rules.mjs', import.meta.url));

const RULE = `title: Example service started twice
id: 00000000-0000-4000-8000-000000000001
status: experimental
description: |
    Two starts: one after the other.
    # not a comment
author: Ada Example
date: 2026-12-31
tags:
    - attack.t9001.001
    - attack.example-tactic
    - cve.2099-0001
logsource:
    product: example
    service: exampled
detection:
    selection_one:
        Message|contains:
            - 'started'
            - "again"
    filter_known: { }
    condition: selection_one and not 1 of filter_*
falsepositives: [Maintenance, 'A restart, by hand']
level: medium
`.replace('    filter_known: { }\n', '    filter_known:\n        Host: build-1\n');

const object = (type, id, more = {}) => ({ type, id: `${type}--${id}`, name: `Example ${id}`, external_references: [{ source_name: 'mitre-attack', external_id: id }], ...more });
const STIX = {
  type: 'bundle', id: 'bundle--1',
  objects: [
    { type: 'x-mitre-collection', id: 'x-mitre-collection--1', name: 'Example', x_mitre_version: '99.1', modified: '2026-12-23T00:00:00.000Z' },
    object('attack-pattern', 'T9001'), object('attack-pattern', 'T9001.001'),
    object('attack-pattern', 'T9002', { revoked: true }), object('attack-pattern', 'T9003', { x_mitre_deprecated: true }),
    object('intrusion-set', 'G9001'),
    object('x-mitre-tactic', 'TA9001', { x_mitre_shortname: 'example-tactic' }),
    { type: 'relationship', id: 'relationship--1', relationship_type: 'revoked-by', source_ref: 'attack-pattern--T9002', target_ref: 'attack-pattern--T9001' },
  ],
};
const COPY = { id: 'enterprise', domain: 'enterprise', file: 'attack.json', source: { title: 'Example', url: 'https://example.com/', checkedOn: '2026-12-30' }, downloadedOn: '2026-12-30', expires: '2027-06-30' };
const check = (rule, { copies = [COPY], stix = STIX, argv = [], json = true } = {}) => answer(run, ['--root', project(
  { ...(typeof rule === 'string' ? { 'rules/linux/one.yml': rule } : rule), ...(stix ? { 'attack.json': stix } : {}) }, copies ? { 'attack-snapshots': copies } : {},
), ...argv], { now: NOW, json });

test('a rule with everything it needs and tags that are in the saved release exits 0', async () => {
  const r = await check(RULE);
  assert.equal(r.code, 0, r.text);
  assert.equal(r.report.rules, 1);
  assert.equal(r.report.attack[0].version, '99.1');
});

test('a rule missing logsource exits 1', async () => {
  const r = await check(RULE.replace(/logsource:\n.*\n.*\n/, ''));
  assert.equal(r.code, 1, r.text);
  assert.deepEqual(rulesOf(r), ['missing-key']);
  assert.match(r.report.findings[0].message, /logsource/);
  assert.equal(r.report.findings[0].id, 'rules/linux/one.yml');
});

test('each other mandatory key is asked for: title, detection, condition', async () => {
  for (const [cut, word] of [[/title: .*\n/, 'title'], [/detection:\n(?: .*\n)+/, 'detection'], [/ {4}condition: .*\n/, 'condition']]) {
    const r = await check(RULE.replace(cut, ''));
    assert.equal(r.code, 1, `${word}: ${r.text}`);
    assert.match(r.report.findings.map((f) => f.message).join(), new RegExp(word));
  }
});

test('a tag for a technique absent from the snapshot exits 1', async () => {
  const r = await check(RULE.replace('attack.t9001.001', 'attack.t9999'));
  assert.equal(r.code, 1, r.text);
  assert.deepEqual(rulesOf(r), ['attack-unknown']);
  assert.match(r.report.findings[0].message, /attack\.t9999 .*enterprise 99\.1/);
});

test('a technique the release withdrew is a finding and names what replaced it', async () => {
  const gone = await check(RULE.replace('attack.t9001.001', 'attack.t9002'));
  assert.deepEqual([gone.code, rulesOf(gone)], [1, ['attack-withdrawn']], gone.text);
  assert.match(gone.report.findings[0].message, /replaced by T9001/);
  assert.equal((await check(RULE.replace('attack.t9001.001', 'attack.t9003'))).code, 1);
});

test('a tactic and a group are looked up too', async () => {
  assert.equal((await check(RULE.replace('attack.t9001.001', 'attack.g9001'))).code, 0);
  assert.equal((await check(RULE.replace('attack.example-tactic', 'attack.example_tactic'))).code, 0);
  assert.equal((await check(RULE.replace('attack.example-tactic', 'attack.nothing-like-it'))).code, 1);
});

test('with no snapshot a sound rule is 2, and what is wrong in a rule is still a finding', async () => {
  for (const [name, setup] of [['no register', { copies: null }], ['no rows', { copies: [] }], ['no file', { stix: null }],
    ['expired', { copies: [{ ...COPY, expires: '2026-12-30' }] }], ['no release', { stix: { ...STIX, objects: STIX.objects.slice(1) } }], ['cut', { stix: '{"type":"bundle","obj' }]]) {
    const r = await check(RULE.replace('level: medium', 'level: enormous'), setup);
    assert.equal(r.code, 1, `${name}: ${r.text}`);
    assert.deepEqual(rulesOf(r), ['wrong-value'], name);
    assert.ok(r.report.unmeasured.length > 0, name);
    assert.equal((await check(RULE, setup)).code, 2, name);
  }
});

test('status and level outside the lists of the specification exit 1', async () => {
  const r = await check(RULE.replace('status: experimental', 'status: production').replace('level: medium', 'level: severe'));
  assert.equal(r.code, 1);
  assert.equal(r.report.findings.length, 2, r.text);
});

test('a condition that names a search nobody defined exits 1', async () => {
  const r = await check(RULE.replace('condition: selection_one', 'condition: selection_two'));
  assert.deepEqual([r.code, rulesOf(r)], [1, ['condition-names-nothing']], r.text);
});

test('a file nobody can read is 2, never a clean rule', async () => {
  for (const bad of ['title: &x y\n', 'title: x\n\tlevel: low\n', '# only a comment\n', 'action: global\ntitle: x\n', Buffer.from([0x74, 0xff, 0xfe])]) {
    const r = await check({ 'rules/bad.yml': bad });
    assert.equal(r.code, 2, r.text);
  }
});

test('no rules folder and an empty one are 2', async () => {
  assert.equal((await check({ 'other/one.yml': RULE })).code, 2);
  assert.equal((await check({ 'rules/readme.txt': 'x' })).code, 2);
  assert.equal((await check({ 'other/one.yml': RULE }, { argv: ['--rules', 'other'] })).code, 0);
});

test('two rules in one file are both read, and the finding says which', async () => {
  const r = await check(`${RULE}---\n${RULE.replace(/logsource:\n.*\n.*\n/, '')}`);
  assert.equal(r.code, 1);
  assert.match(r.report.findings[0].id, /\(rule 2\)$/);
});

test('a correlation rule needs no logsource, and the answer says what was not read', async () => {
  const r = await check({ 'rules/a.yml': RULE, 'rules/b.yml': 'title: Many\ncorrelation:\n    type: event_count\n    rules:\n        - one\n' }, { json: false });
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /1 are correlation or filter rules/);
});

test('it runs as a program with the same answer, and an unknown option is 2', () => {
  const root = project({ 'rules/one.yml': RULE, 'attack.json': STIX }, { 'attack-snapshots': [{ ...COPY, downloadedOn: '2026-12-30', expires: '2999-01-01' }] });
  const start = (...argv) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...argv], { encoding: 'utf8', cwd: path.dirname(root) });
  assert.equal(start('--fix').status, 2);
  const r = start();
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Nothing to correct/);
});

test('a finding wins over what was not read, and the output names both; a tag an unread copy may hold is no finding', async () => {
  const bad = await check({ 'rules/one.yml': RULE.replace('level: medium', 'level: enormous'), 'rules/two.yml': 'title: &x y\n' });
  assert.deepEqual([bad.code, rulesOf(bad)], [1, ['wrong-value']], bad.text);
  assert.ok(bad.report.unmeasured.some((u) => u.includes('rules/two.yml')), bad.text);
  const copies = [COPY, { ...COPY, id: 'second', domain: 'mobile', file: 'docs/cut.json' }];
  const tag = await check({ 'rules/one.yml': RULE.replace('attack.t9001.001', 'attack.t9999'), 'docs/cut.json': '{' }, { copies });
  assert.equal(tag.code, 2, tag.text);
  assert.deepEqual(tag.report.findings.filter((f) => f.rule.startsWith('attack-')), [], tag.text);
  assert.ok(tag.report.unmeasured.some((u) => u.includes('attack.t9999')), tag.text);
});
