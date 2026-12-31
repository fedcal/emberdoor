/** A verdict on one claim, held against the rules of the agent that gives it (agents/evidence-verifier.md). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'check-verdict-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const SCRIPT = fileURLToPath(new URL('../scripts/check-verdict.mjs', import.meta.url));
function check(doc, ...more) {
  const file = path.join(dir, 'a.json');
  fs.writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc));
  const r = spawnSync(process.execPath, [SCRIPT, file, '--on', '2026-12-31', ...more], { encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

const URL_LINE = { kind: 'url', ref: 'https://example.org/spec, read 2026-12-30' };
const VERDICT = {
  schema: 'finding.v1', producedBy: 'evidence-verifier', id: 'v1', severity: 'info', title: 'Secret title', confidence: 'high', verdict: 'confirmed',
  summary: 'It holds for version 4.', failureScenario: 'Version 3, which has no such option.', evidence: [URL_LINE, { kind: 'command', ref: 'node try.mjs' }],
};

test('a confirmed, a plausible and a refuted verdict that keep the rules: 0', () => {
  assert.equal(check(VERDICT).code, 0);
  assert.equal(check({ ...VERDICT, verdict: 'plausible', summary: 'One source only. Not a design constraint without a spike.', evidence: [URL_LINE] }).code, 0);
  for (const word of ['Disproved', 'Unsubstantiated']) assert.equal(check({ ...VERDICT, verdict: 'refuted', summary: `${word}: no source says it.`, evidence: [URL_LINE] }).code, 0);
});

test('a source from the web with no address, no day, or a day that has not come: 1, and the line is named', () => {
  for (const ref of ['the vendor page', 'https://example.org/spec', 'read 2026-12-30', 'https://example.org/spec, read 2027-01-01', 'https://example.org/spec, read 2026-02-30']) {
    const r = check({ ...VERDICT, evidence: [VERDICT.evidence[1], { kind: 'url', ref }] });
    assert.equal(r.code, 1, ref);
    assert.match(r.text, /evidence 2 /);
  }
  assert.equal(check({ ...VERDICT, evidence: [{ kind: 'url', ref: 'https://example.org/2027-01-01/post, read 2026-12-30' }, URL_LINE] }).code, 0, 'a day in the address is not the day it was read');
});

test('nothing behind it, or one line behind a confirmed claim: 1', () => {
  for (const evidence of [undefined, [], [URL_LINE]]) assert.equal(check({ ...VERDICT, evidence }).code, 1);
  assert.equal(check({ ...VERDICT, evidence: [URL_LINE, { ...URL_LINE }] }).code, 1, 'the same source twice is one');
});

test('a refuted claim says which of the two it is, a plausible one asks for a spike, and each says when it is false', () => {
  assert.equal(check({ ...VERDICT, verdict: 'refuted' }).code, 1);
  assert.equal(check({ ...VERDICT, verdict: 'plausible' }).code, 1);
  for (const failureScenario of ['', 'n/a', 'None.', '-']) assert.equal(check({ ...VERDICT, failureScenario }).code, 1, failureScenario);
  assert.equal(check({ ...VERDICT, verdict: undefined }).code, 1);
});

test('another kind of artifact, a broken file, no file or a wrong option: 2; the text of the claim is never printed', () => {
  assert.equal(check({ schema: 'adr.v1' }).code, 2);
  assert.equal(check('{ Secret').code, 2);
  assert.equal(check(VERDICT, '--what').code, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, path.join(dir, 'none.json')], { encoding: 'utf8' }).status, 2);
  assert.doesNotMatch(check({ ...VERDICT, evidence: [] }).text + check('{ Secret').text, /Secret/);
});
