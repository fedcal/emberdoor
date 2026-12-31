/**
 * Contract item 13 of hooks/action-ledger.mjs (ROADMAP M17): one ledger row per outward or
 * irreversible MCP connector call, holding the tool name and metadata only, never its input.
 *
 * The hook is spawned as a real process, as the runtime does; every assertion is made on the
 * exit status, the (empty) output channels and the bytes of `.emberdoor/audit/actions.jsonl`.
 * Node standard library only: emberdoor-business may be installed without emberdoor-core.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from '../../emberdoor-core/test/bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.join(HERE, '..', 'hooks', 'action-ledger.mjs');
const HOOKS_JSON = path.join(HERE, '..', 'hooks', 'hooks.json');
const ROW_KEYS = ['ts', 'agent', 'agentId', 'sessionId', 'class', 'tool', 'action', 'target', 'permissionMode', 'outcome', 'authorisedBy', 'source', 'approvedBy'];
const MARKER = 'MARKER-7f3c-do-not-record';

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function initRoot(cfg, approvals) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-connector-ledger-'));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  if (cfg) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  if (approvals) fs.writeFileSync(path.join(root, '.emberdoor', 'approvals.json'), JSON.stringify(approvals));
  return root;
}

function run(root, tool, extra = {}) {
  const payload = {
    cwd: root, hook_event_name: 'PostToolUse', tool_name: tool, session_id: 's-1', permission_mode: 'default',
    tool_input: { to: `${MARKER}@example.com`, amount: 4200, note: MARKER }, tool_response: { content: [{ type: 'text', text: MARKER }] },
    ...extra,
  };
  const r = spawnSync('node', [HOOK], { input: JSON.stringify(payload), encoding: 'utf8', cwd: root });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, '');
}

const ledger = (root) => path.join(root, '.emberdoor', 'audit', 'actions.jsonl');
const rows = (root) => (fs.existsSync(ledger(root)) ? fs.readFileSync(ledger(root), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const today = () => new Date().toISOString().slice(0, 10);

describe('connector calls in the action ledger (item 13)', () => {
  test('exit criterion: mcp__acme__send_invoice produces exactly one row', () => {
    const root = initRoot();
    run(root, 'mcp__acme__send_invoice');
    const r = rows(root);
    assert.equal(r.length, 1);
    assert.deepEqual(Object.keys(r[0]), ROW_KEYS);
    assert.equal(r[0].class, 'outward');
    assert.equal(r[0].tool, 'mcp__acme__send_invoice');
    assert.equal(r[0].action, 'mcp__acme__send_invoice');
    assert.equal(r[0].target, 'acme');
    assert.equal(r[0].source, 'connector');
    assert.equal(r[0].approvedBy, null);
    assert.equal(r[0].outcome, 'ok');
  });

  test('exit criterion: mcp__acme__list_invoices is not ledgered', () => {
    const root = initRoot();
    run(root, 'mcp__acme__list_invoices');
    assert.equal(rows(root).length, 0);
  });

  test('Emberdoor\'s own server is local and never ledgered', () => {
    const root = initRoot();
    run(root, 'mcp__plugin_emberdoor-core_emberdoor__memory_write');
    run(root, 'mcp__emberdoor__blackboard_write');
    assert.equal(rows(root).length, 0);
  });

  test('an unknown connector tool is outward and ledgered', () => {
    const root = initRoot();
    run(root, 'mcp__acme__frobnicate');
    assert.equal(rows(root)[0].class, 'outward');
  });

  test('an irreversible verb gives the irreversible class', () => {
    const root = initRoot();
    run(root, 'mcp__stripe__createRefund');
    assert.equal(rows(root)[0].class, 'irreversible');
  });

  test('M26: a publish call of a social channel produces exactly one row, as irreversible', () => {
    for (const tool of ['mcp__acme_social__publish_post', 'mcp__acme_social__publishPost']) {
      const root = initRoot();
      run(root, tool);
      assert.deepEqual(rows(root).map((r) => [r.class, r.tool, r.target, r.outcome]), [['irreversible', tool, 'acme_social', 'ok']]);
    }
  });

  test('no part of tool_input or tool_response reaches the ledger', () => {
    const root = initRoot();
    run(root, 'mcp__acme__send_invoice');
    run(root, 'mcp__acme__delete_customer', { hook_event_name: 'PostToolUseFailure' });
    const bytes = fs.readFileSync(ledger(root), 'utf8');
    assert.ok(!bytes.includes(MARKER), bytes);
    assert.ok(!bytes.includes('4200'), bytes);
  });

  test('a failed connector call is recorded with outcome failed', () => {
    const root = initRoot();
    run(root, 'mcp__acme__send_invoice', { hook_event_name: 'PostToolUseFailure', tool_response: undefined });
    assert.equal(rows(root)[0].outcome, 'failed');
  });

  test('connectors.toolClasses demotes a tool exactly as the gate does', () => {
    const root = initRoot({ connectors: { toolClasses: { read: ['^mcp__acme__send_invoice$'] } } });
    run(root, 'mcp__acme__send_invoice');
    assert.equal(rows(root).length, 0);
  });

  test('a connectors key with any defect is ignored whole, exactly as the gate ignores it', () => {
    const read = initRoot({ connectors: { toolClasses: { read: ['^mcp__acme__send_invoice$', '('] } } });
    run(read, 'mcp__acme__send_invoice');
    assert.equal(rows(read).length, 1, 'the gate asks for this call, so the ledger must record it');
    const promote = initRoot({ connectors: { toolClasses: { irreversible: ['^mcp__acme__list_invoices$', '('] } } });
    run(promote, 'mcp__acme__list_invoices');
    assert.equal(rows(promote).length, 0, 'the gate does not ask for this call, so the ledger must not record it');
  });

  test('approvedBy names the approver of an active attestation, and null for an expired one', () => {
    const active = initRoot(undefined, { approvals: [{ tool: 'mcp__acme__*', preparer: 'alice', approver: 'bob', expires: '2999-01-01' }] });
    run(active, 'mcp__acme__send_invoice');
    assert.equal(rows(active)[0].approvedBy, 'bob');
    const expired = initRoot(undefined, { approvals: [{ tool: 'mcp__acme__send_invoice', preparer: 'alice', approver: 'bob', expires: '2000-01-01' }] });
    run(expired, 'mcp__acme__send_invoice');
    assert.equal(rows(expired)[0].approvedBy, null);
    assert.ok(today() > '2000-01-01');
  });

  test('the opt-in arms hold: no .emberdoor, enforcement off, actionLedger false', () => {
    const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-connector-ledger-'));
    roots.push(bare);
    fs.mkdirSync(path.join(bare, '.git'));
    run(bare, 'mcp__acme__send_invoice');
    assert.equal(fs.existsSync(ledger(bare)), false);
    for (const cfg of [{ enforcement: 'off' }, { business: { actionLedger: false } }]) {
      const root = initRoot(cfg);
      run(root, 'mcp__acme__send_invoice');
      assert.equal(rows(root).length, 0, JSON.stringify(cfg));
    }
    const warn = initRoot({ enforcement: 'warn' });
    run(warn, 'mcp__acme__send_invoice');
    assert.equal(rows(warn).length, 1, 'warn must not switch the ledger off (fact-0009)');
  });

  test('a missing table in the shipped copy is impossible: data/outward-tools.json ships with the plugin', () => {
    assert.ok(fs.existsSync(path.join(HERE, '..', 'data', 'outward-tools.json')));
  });

  test('hooks.json registers the recorder on mcp__.* for PostToolUse and PostToolUseFailure, in exec form', () => {
    const hooks = JSON.parse(fs.readFileSync(HOOKS_JSON, 'utf8')).hooks;
    for (const event of ['PostToolUse', 'PostToolUseFailure']) {
      const group = hooks[event].find((g) => g.matcher === 'mcp__.*');
      assert.ok(group, `${event} has no mcp__.* group`);
      assert.equal(group.hooks.length, 1);
      assert.equal(group.hooks[0].command, 'node');
      assert.deepEqual(group.hooks[0].args, ['${CLAUDE_PLUGIN_ROOT}/hooks/action-ledger.mjs']);
    }
  });
});
