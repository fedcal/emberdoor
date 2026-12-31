// ROADMAP M106: the organisation profile is facts of the project. An expired field is reported by the
// review-due sweep and its value is not used; a sensitive value in the input of a connector call raises a
// question that names the field and never the value.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { activeFacts } from '../lib/emberdoor.mjs';
import { readProfile, sensitiveFieldsIn } from '../lib/org-profile.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const GATE = path.join(CORE, 'hooks', 'connector-gate.mjs');
const SWEEP = path.join(CORE, '..', 'emberdoor-business', 'scripts', 'review-due.mjs');
const TODAY = '2026-12-31';

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project(facts) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-org-profile-'));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  const dir = path.join(root, '.emberdoor', 'memory', 'facts');
  fs.mkdirSync(dir, { recursive: true });
  facts.forEach((f, i) => {
    const id = f.id ?? `fact-${String(i + 1).padStart(4, '0')}`;
    fs.writeFileSync(path.join(dir, `${id}.md`), `---\nschema: fact.v1\nid: ${id}\ntype: domain\ntitle: ${f.field}\n`
      + `tags: [profile, field:${f.field}${f.sensitive ? ', sensitive' : ''}]\nexpires: ${f.expires ?? '2027-06-30'}\n`
      + `supersedes: ${f.supersedes ?? 'null'}\n---\n\nValue: ${f.value}\n`);
  });
  return root;
}

const call = (root, tool, toolInput) => {
  const payload = { cwd: root, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: toolInput };
  const env = { ...process.env };
  delete env.CLAUDE_PROJECT_DIR;
  const r = spawnSync(process.execPath, [GATE], { cwd: root, env, encoding: 'utf8', input: JSON.stringify(payload) });
  return { ...r, decision: r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null };
};

describe('the profile', () => {
  test('a current field has its value; an expired one is marked and its value is withheld', () => {
    const root = project([{ field: 'sector', value: 'logistics' }, { field: 'revenue', value: '1200000', expires: '2026-12-30' }]);
    const p = readProfile(root, TODAY);
    assert.equal(p.get('sector').value, 'logistics');
    assert.equal(p.get('sector').expired, false);
    assert.equal(p.get('revenue').expired, true);
    assert.equal(p.get('revenue').value, null);
  });

  test('recall does not hand an expired field on', () => {
    const root = project([{ field: 'revenue', value: '1200000', expires: '2026-12-30' }, { field: 'sector', value: 'logistics' }]);
    assert.deepEqual(activeFacts(root, TODAY).map((f) => f.title), ['sector']);
  });

  test('a superseded fact is not read', () => {
    const root = project([{ field: 'sector', value: 'retail' }, { field: 'sector', value: 'logistics', supersedes: 'fact-0001' }]);
    assert.equal(readProfile(root, TODAY).get('sector').value, 'logistics');
  });

  test('review-due reports an expired field and exits 1', () => {
    const root = project([{ field: 'revenue', value: '1200000', expires: '2026-12-30' }, { field: 'sector', value: 'logistics' }]);
    const r = spawnSync(process.execPath, [SWEEP, '--root', root, '--on', TODAY, '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const { overdue } = JSON.parse(r.stdout);
    assert.deepEqual(overdue.map((o) => o.what), ['revenue']);
    assert.equal(overdue[0].daysOverdue, 1);
  });
});

describe('the sensitive fields', () => {
  const root = () => project([
    { field: 'revenue', value: '1200000', sensitive: true },
    { field: 'plan', value: 'Open a depot in Lyon', sensitive: true, expires: '2026-01-01' },
    { field: 'sector', value: 'logistics' },
  ]);

  test('a value is found however its thousands are written, and in a nested field', () => {
    for (const text of ['revenue was 1200000', '€ 1.200.000 last year', '1,200,000', 'EUR 1 200 000']) {
      assert.deepEqual(sensitiveFieldsIn(root(), { a: [{ body: text }] }), ['revenue'], text);
    }
    assert.deepEqual(sensitiveFieldsIn(root(), { n: 1200000 }), ['revenue']);
  });

  test('part of a longer number or word is not the value', () => {
    assert.deepEqual(sensitiveFieldsIn(root(), { q: 'order 12000001 and 91200000' }), []);
  });

  test('an expired sensitive field is still protected', () => {
    assert.deepEqual(sensitiveFieldsIn(root(), { q: 'we will  open a depot in LYON soon' }), ['plan']);
  });

  test('an outward call that carries one is asked, naming the field and not the value', () => {
    const d = call(root(), 'mcp__acme__send_message', { text: 'revenue: 1.200.000' }).decision;
    assert.equal(d.permissionDecision, 'ask');
    assert.match(d.permissionDecisionReason, /sensitive profile field: revenue/);
    assert.doesNotMatch(d.permissionDecisionReason, /1\.?200\.?000/);
  });

  test('a read call that carries one is asked too: the value leaves the machine all the same', () => {
    const d = call(root(), 'mcp__acme__search_messages', { q: '1200000' }).decision;
    assert.equal(d.permissionDecision, 'ask');
    assert.match(d.permissionDecisionReason, /sensitive profile field: revenue/);
  });

  test('a read call without one stays silent, and so does a public field', () => {
    assert.equal(call(root(), 'mcp__acme__search_messages', { q: 'logistics' }).stdout, '');
  });
});
