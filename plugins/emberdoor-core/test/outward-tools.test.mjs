/**
 * The M17 connector table and its matcher (lib/outward-tools.mjs, data/outward-tools.json), and
 * the vendored copies emberdoor-business ships so its ledger classifies exactly as the gate does.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  loadOutwardTools, validateOutwardTools, classifyTool, compileToolClasses, splitToolName, operationWords, findApproval,
} from '../lib/outward-tools.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE = path.join(HERE, '..');
const BUSINESS = path.join(HERE, '..', '..', 'emberdoor-business');
const TABLE_FILE = path.join(CORE, 'data', 'outward-tools.json');
const table = () => {
  const t = loadOutwardTools(TABLE_FILE);
  assert.equal(t.error, undefined, t.error);
  return t.table;
};
const cls = (name, overrides = []) => classifyTool(name, table(), overrides)?.class ?? null;

describe('data/outward-tools.json', () => {
  test('the shipped table validates, and an unknown tool defaults to outward', () => {
    assert.deepEqual(validateOutwardTools(table()), []);
    assert.equal(table().default, 'outward');
  });

  test('emberdoor-business ships byte-identical copies of the table and the matcher', () => {
    const same = (a, b) => assert.equal(fs.readFileSync(a, 'utf8').replace(/\r\n/g, '\n'), fs.readFileSync(b, 'utf8').replace(/\r\n/g, '\n'), `${b} differs from ${a}`);
    same(TABLE_FILE, path.join(BUSINESS, 'data', 'outward-tools.json'));
    same(path.join(CORE, 'lib', 'outward-tools.mjs'), path.join(BUSINESS, 'hooks', 'outward-tools.mjs'));
  });

  test('validation rejects a read default, a bad server pattern and missing word lists', () => {
    const bad = { ...table(), default: 'read', servers: [{ pattern: '(', class: 'local' }], operations: {} };
    const p = validateOutwardTools(bad);
    assert.ok(p.some((m) => m.includes('"default"')));
    assert.ok(p.some((m) => m.includes('does not compile')));
    assert.ok(p.some((m) => m.includes('irreversible.anyWord')));
    assert.deepEqual(validateOutwardTools([]), ['outward-tools.json must contain a JSON object']);
  });

  test('a missing or unparseable file is an error, never a default table', (t) => {
    assert.match(loadOutwardTools(path.join(HERE, 'no-such-table.json')).error, /missing or unreadable/);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-outward-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.writeFileSync(path.join(dir, 'x.json'), '{ not json');
    assert.match(loadOutwardTools(path.join(dir, 'x.json')).error, /not valid JSON/);
  });
});

describe('classifyTool', () => {
  test('exit-criterion fixtures: send_invoice is outward, list_invoices is read', () => {
    assert.equal(cls('mcp__acme__send_invoice'), 'outward');
    assert.equal(cls('mcp__acme__list_invoices'), 'read');
    assert.equal(classifyTool('mcp__acme__send_invoice', table()).gated, true);
    assert.equal(classifyTool('mcp__acme__list_invoices', table()).gated, false);
  });

  test('a name without the mcp__ prefix is not a connector call', () => {
    for (const n of ['Bash', 'WebFetch', 'mcp_acme_send', '', null, 42]) assert.equal(classifyTool(n, table()), null);
  });

  test('Emberdoor\'s own server is local, as a plugin server and as a project server', () => {
    for (const op of ['memory_write', 'blackboard_write', 'memory_search', 'runbook_get']) {
      assert.equal(cls(`mcp__plugin_emberdoor-core_emberdoor__${op}`), 'local', op);
      assert.equal(cls(`mcp__emberdoor__${op}`), 'local', op);
    }
    assert.equal(cls('mcp__notemberdoor__memory_write'), 'outward');
  });

  test('irreversible beats outward, outward beats read, and nothing matched is outward', () => {
    assert.equal(cls('mcp__stripe__create_refund'), 'irreversible');
    assert.equal(cls('mcp__play__promote_release'), 'irreversible');
    assert.equal(cls('mcp__acme__get_and_send_report'), 'outward');
    assert.equal(cls('mcp__acme__frobnicate'), 'outward');
    assert.equal(classifyTool('mcp__acme__frobnicate', table()).basis, 'default');
    assert.equal(cls('mcp__acme__'), 'outward');
    assert.equal(cls('mcp__acme'), 'outward');
  });

  test('a tool that can start any workflow is irreversible, and one that stops or reads a run is not', () => {
    for (const op of ['actions_run_trigger', 'run_workflow', 'trigger_workflow', 'rerun_workflow_run', 'rerun_failed_jobs', 'create_pipeline', 'retryJob', 'workflow_dispatch', 'executeDestructive']) assert.equal(cls(`mcp__github__${op}`), 'irreversible', op);
    assert.equal(classifyTool('mcp__github__run_workflow', table()).basis, 'starts-work');
    for (const op of ['cancel_workflow_run', 'create_issue', 'run_report', 'actions_get']) assert.equal(cls(`mcp__github__${op}`), 'outward', op);
    for (const op of ['get_workflow_run', 'list_workflow_runs']) assert.equal(cls(`mcp__github__${op}`), 'read', op);
    const odd = structuredClone(table());
    odd.operations.irreversible.startsWork = { what: ['job'] };
    assert.match(validateOutwardTools(odd).join(), /startsWork/);
  });

  test('a read verb counts only in first position, and decides unless a second verb is chained', () => {
    assert.equal(cls('mcp__acme__search_threads'), 'read');
    assert.equal(cls('mcp__play__get_release'), 'read');
    assert.equal(cls('mcp__acme__get_or_create_customer'), 'outward');
    assert.equal(cls('mcp__acme__invoice_list'), 'outward');
  });

  test('camelCase, dashes and dots split into words', () => {
    assert.deepEqual(operationWords('sendInvoice-now.v2'), ['send', 'invoice', 'now', 'v2']);
    assert.equal(cls('mcp__acme__deleteCustomer'), 'irreversible');
    assert.equal(cls('mcp__acme__listInvoices'), 'read');
  });

  test('the operation is cut on the last double underscore', () => {
    assert.deepEqual(splitToolName('mcp__claude_ai_Gmail__send_message'), { server: 'claude_ai_Gmail', operation: 'send_message' });
    assert.deepEqual(splitToolName('mcp__plugin_emberdoor-core_emberdoor__memory_write'), { server: 'plugin_emberdoor-core_emberdoor', operation: 'memory_write' });
  });

  test('a real connector surface classifies as expected (Gmail tool names)', () => {
    const g = (op) => cls(`mcp__claude_ai_Gmail__${op}`);
    for (const op of ['get_message', 'list_labels', 'search_threads', 'download_gmail_attachment']) assert.equal(g(op), 'read', op);
    for (const op of ['send_message', 'reply', 'forward', 'create_draft', 'trash_message', 'label_thread']) assert.equal(g(op), 'outward', op);
    assert.equal(g('delete_label'), 'irreversible');
  });

  test('project overrides are consulted first, can demote, and the most severe override wins', () => {
    const o = compileToolClasses({ read: ['^mcp__acme__send_invoice$'] });
    assert.equal(cls('mcp__acme__send_invoice', o), 'read');
    assert.equal(classifyTool('mcp__acme__send_invoice', table(), o).basis, 'config');
    const both = compileToolClasses({ read: ['acme'], irreversible: ['send'] });
    assert.equal(cls('mcp__acme__send_invoice', both), 'irreversible');
    assert.deepEqual(compileToolClasses({ read: ['('], bogus: ['x'], outward: [42] }), []);
    assert.deepEqual(compileToolClasses(null), []);
  });

  test('without a table every connector name is outward, Emberdoor\'s own included (fail closed)', () => {
    const v = classifyTool('mcp__plugin_emberdoor-core_emberdoor__memory_search', null);
    assert.equal(v.class, 'outward');
    assert.equal(v.basis, 'no-table');
  });
});

describe('findApproval', () => {
  const doc = (entry) => ({ approvals: [entry] });
  const base = { tool: 'mcp__acme__send_invoice', preparer: 'alice', approver: 'bob', expires: '2026-12-31' };
  const T = '2026-12-05';

  test('an unexpired attestation with distinct people is active; a prefix pattern matches', () => {
    assert.equal(findApproval(doc(base), base.tool, T).state, 'active');
    assert.equal(findApproval(doc({ ...base, tool: 'mcp__acme__*' }), base.tool, T).state, 'active');
  });

  test('same person, missing person, expired, no expiry and no entry are all not active', () => {
    assert.equal(findApproval(doc({ ...base, approver: ' ALICE ' }), base.tool, T).state, 'same-person');
    assert.equal(findApproval(doc({ ...base, approver: '' }), base.tool, T).state, 'same-person');
    assert.equal(findApproval(doc({ ...base, expires: '2026-12-04' }), base.tool, T).state, 'expired');
    assert.equal(findApproval(doc({ ...base, expires: undefined }), base.tool, T).state, 'invalid');
    assert.equal(findApproval(doc(base), 'mcp__acme__send_reminder', T).state, 'none');
    assert.equal(findApproval({}, base.tool, T).state, 'none');
    assert.equal(findApproval(null, base.tool, T).state, 'none');
  });

  test('an active entry wins over an expired one for the same tool', () => {
    const d = { approvals: [{ ...base, expires: '2000-01-01' }, base] };
    assert.equal(findApproval(d, base.tool, T).state, 'active');
  });
});

describe('actions that a read verb leads (M70)', () => {
  const { table } = loadOutwardTools(TABLE_FILE);
  const of = (name) => classifyTool(name, table).class;
  test('a Merchant fetch and a Bing fetch are gated; a web-fetch server only reads', () => {
    assert.equal(of('mcp__merchant__fetch_data_source'), 'outward');
    assert.equal(of('mcp__mcp-server-bwt__fetch_url'), 'outward');
    assert.equal(of('mcp__web-fetch__fetch_url'), 'read');
  });
  test('a malformed entry, or a server expression that does not compile, is rejected', () => {
    for (const actions of [[{ class: 'outward' }], [{ operation: 'x', class: 'read' }], [{ operation: 'x', class: 'outward', server: '(' }]]) {
      assert.notDeepEqual(validateOutwardTools({ ...table, actions }), [], JSON.stringify(actions));
    }
  });
});
