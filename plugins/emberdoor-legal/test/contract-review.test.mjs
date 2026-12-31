/** The check behind review-contract (M127, REQ-CONS-FIN-027), on a supplier agreement invented for the test. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { description } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE = path.join(HERE, '..', '..', 'emberdoor-core');
const SCRIPT = path.join(HERE, '..', 'scripts', 'contract-review-check.mjs');
const DOC = path.join(HERE, 'fixtures', 'supplier-agreement', 'agreement.md');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'contract-review-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const put = (name, value) => { const f = path.join(dir, name); fs.writeFileSync(f, typeof value === 'string' ? value : JSON.stringify(value)); return f; };

const PLAYBOOK = put('contract-playbook.json', { register: 'contract-playbook', rows: description('contract-playbook').example });
const FINDING = {
  schema: 'finding.v1', producedBy: 'contract-reviewer', id: 'liability-1', severity: 'high', category: 'liability',
  title: 'The liability limit is below the walk-away point of the playbook', confidence: 'high',
  summary: 'The clause limits loss of data to one month of fees; the playbook does not accept a limit below twice the yearly fee.',
  failureScenario: 'The supplier loses customer data and the limit covers one month of fees.',
  location: { file: 'agreement.md', line: 6, component: 'cl. 2' },
  evidence: [{ kind: 'file', ref: 'agreement.md:6', excerpt: "The supplier's liability for any loss, including loss of data, is limited to the fees paid in the month before the event." }],
  remediation: 'For your lawyer: which limit can we ask for, and what can we do if it stays?',
};
const review = (...findings) => ({ schema: 'review.v1', producedBy: 'contract-reviewer', target: 'agreement.md', dimension: 'contract-playbook', verdict: 'block', findings, summary: 'One topic is past the walk-away point. For a lawyer to read.' });
const run = (doc, { document = DOC, playbook = PLAYBOOK } = {}) => {
  const r = spawnSync(process.execPath, [SCRIPT, put('review.json', doc), '--document', document, '--playbook', playbook], { encoding: 'utf8' });
  return { code: r.status, text: r.stdout + r.stderr };
};
const notice = (text) => spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'notice', 'check', path.basename(put('out.md', text))], { cwd: dir, encoding: 'utf8' });

test('a finding tied to its clause and to a topic passes, and the review is a valid review.v1', () => {
  const { schema, dir: schemaDir } = loadSchema('review.v1', path.join(CORE, 'schemas'));
  assert.deepEqual(validate(schema, review(FINDING), { schemaDir }), []);
  const r = run(review(FINDING));
  assert.equal(r.code, 0, r.text);
});

test('no topic, no line, no quotation, or words that are not in the clause: exit 1', () => {
  const cases = [
    [{ category: 'colour' }, /no-playbook-topic/], [{ location: { file: 'agreement.md' } }, /no-clause-location/],
    [{ location: { file: 'agreement.md', line: 900 } }, /no-clause-location/], [{ location: { file: 'other.md', line: 6 } }, /no-clause-location/],
    [{ evidence: [] }, /no-quotation/], [{ evidence: [{ kind: 'file', ref: 'x', excerpt: 'The supplier has unlimited liability' }] }, /quotation-not-found/],
    [{ location: { file: 'agreement.md', line: 3 } }, /quotation-not-found/],
  ];
  for (const [patch, says] of cases) {
    const r = run(review({ ...FINDING, ...patch }));
    assert.equal(r.code, 1, r.text);
    assert.match(r.text, says);
  }
});

test('no playbook, an empty one, no document or no review: exit 2', () => {
  const none = path.join(dir, 'none.json');
  assert.equal(run(review(FINDING), { playbook: none }).code, 2);
  assert.equal(run(review(FINDING), { playbook: put('empty.json', { register: 'contract-playbook', rows: [] }) }).code, 2);
  assert.equal(run(review(FINDING), { document: none }).code, 2);
  assert.equal(run('not json').code, 2);
  assert.equal(run(review()).code, 2, 'a review with no finding ties nothing');
});

test('the boundary check of the kernel reads the review: a ruling is found, the wording of the skill is not one', () => {
  const ruling = notice('This clause is unenforceable.');
  assert.equal(ruling.status, 1);
  assert.match(ruling.stdout, /legal-advice/);
  assert.equal(notice(`${FINDING.summary}\n${FINDING.remediation}`).status, 0);
});

test('sending a contract for signature, or a filing to a register, asks a person first', () => {
  const root = path.join(dir, 'project');
  fs.mkdirSync(path.join(root, '.emberdoor'), { recursive: true });
  const env = { ...process.env };
  delete env.EMBERDOOR_PROJECT_DIR;
  delete env.CLAUDE_PROJECT_DIR;
  const ask = (tool) => {
    const input = JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, session_id: 's', permission_mode: 'default', tool_input: {} });
    const r = spawnSync(process.execPath, [path.join(CORE, 'hooks', 'connector-gate.mjs')], { input, encoding: 'utf8', cwd: root, env });
    return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : null;
  };
  for (const tool of ['mcp__esign__send_envelope', 'mcp__esign__create_signature_request', 'mcp__registry__submit_filing', 'mcp__registry__file_accounts']) assert.equal(ask(tool), 'ask', tool);
  assert.equal(ask('mcp__registry__get_company'), null, 'reading a public register is not a filing');
});
