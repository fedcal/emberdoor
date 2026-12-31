/** The rules of workpaper.v1, evidence-index.v1 and engagement.v1 hold wherever an artifact is written or validated. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { STATEMENT } from '../lib/evidence-index.mjs';

const SERVER = fileURLToPath(new URL('../mcp/server.mjs', import.meta.url));
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'firm-rules-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
fs.mkdirSync(path.join(root, '.emberdoor'));

function call(name, args) {
  const messages = [
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } },
    { id: 2, method: 'tools/call', params: { name, arguments: args } },
  ].map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n');
  return spawnSync(process.execPath, [SERVER], { cwd: root, input: `${messages}\n`, encoding: 'utf8', timeout: 30_000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } }).stdout;
}
const kept = (agent) => fs.existsSync(path.join(root, '.emberdoor', 'blackboard', 'w1', `${agent}.json`));

/** The blackboard refuses it and keeps no file, and contract_validate says the same. */
function refused(schema, data, reason) {
  assert.match(call('blackboard_write', { wave: 'w1', agent: data.producedBy, schema, data }), reason);
  assert.equal(kept(data.producedBy), false);
  assert.match(call('contract_validate', { schema, data }), reason);
}
function accepted(schema, data) {
  const said = call('blackboard_write', { wave: 'w1', agent: data.producedBy, schema, data });
  assert.equal(kept(data.producedBy), true, said);
}

const paper = {
  schema: 'workpaper.v1', producedBy: 'tax-preparer', id: 'vat-q4', engagement: null, department: 'emberdoor-tax', title: 'VAT', period: '2026-Q4', preparedOn: '2026-12-02', intendedUsers: ['self'],
  inputs: [{ path: 'books/ledger.csv', sha256: 'a'.repeat(64) }], sources: [], body: 'out/vat.md', computed: [], limitations: [], reservedAct: null, reliance: 'internal-use-only',
  professionalReview: { required: false, reviewerRole: null, status: 'not-requested', reviewer: null, date: null, reviewerStatement: null },
};
test('workpaper.v1: a tax return, or work that others will read, that asks for no review is refused', () => {
  refused('workpaper.v1', { ...paper, reservedAct: 'tax-return-filing' }, /professionalReview\/required/);
  refused('workpaper.v1', { ...paper, intendedUsers: ['authority'], reliance: 'draft-for-professional-review' }, /professionalReview\/required/);
  accepted('workpaper.v1', paper);
});

const row = { record: 'books/bank.csv', state: 'present', path: 'files/books/bank.csv', sha256: 'a'.repeat(64), ask: null, ownerRole: 'emberdoor-accounting', owner: null, attestedBy: null, attestedOn: null, references: ['b'] };
const index = { schema: 'evidence-index.v1', producedBy: 'evidence-pack', pack: null, packVersion: null, facts: [], openDecisions: [], rows: [row], rollup: 'evidence-complete', hidden: [], statement: STATEMENT, generatedOn: '2026-12-31' };
test('evidence-index.v1: a record attested by nobody, and another statement, are refused', () => {
  refused('evidence-index.v1', { ...index, rows: [{ ...row, state: 'attested', path: null, sha256: null }] }, /attestedBy/);
  refused('evidence-index.v1', { ...index, statement: 'This product conforms.' }, /#\/statement/);
  accepted('evidence-index.v1', index);
});

const engagement = { schema: 'engagement.v1', producedBy: 'emberdoor', id: 'eng-0001', title: 'New price list', status: 'proposed', request: { text: 'Prepare the price list.', decisionOwner: 'Ada Neri' }, departments: ['emberdoor-dev'], opened: '2026-12-31' };
test('engagement.v1: a decision owner who is no person, and a decline with no reason, are refused', () => {
  refused('engagement.v1', { ...engagement, request: { ...engagement.request, decisionOwner: 'the team' } }, /decisionOwner/);
  refused('engagement.v1', { ...engagement, status: 'declined' }, /#\/reason/);
  accepted('engagement.v1', engagement);
});
