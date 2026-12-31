import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-'));
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
const run = (script, files, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), ...args, '--root', project(files)], { encoding: 'utf8', timeout: 20000 });
const is = (r, code, text) => { assert.equal(r.status, code, r.stdout + r.stderr); if (text) assert.match(r.stdout, text); };

const world = { 'dep.json': { departments: [{ id: 'emberdoor-support' }] }, '.emberdoor/registers/metric-registry.json': { rows: [{ id: 'csat' }] } };
const stage = { id: 'buy', owner: 'emberdoor-support', metric: 'csat', touchpoints: [], pains: [{ text: 'slow', evidence: 'e.md', grade: 'B' }] };
const journey = (s) => run('check-journey.mjs', { ...world, 'journey.json': { segments: [{ id: 'new', stages: [s] }] } }, '--departments', 'dep.json');

test('journey: owner, metric and graded pain points', () => {
  is(journey(stage), 0);
  is(journey({ ...stage, owner: undefined }), 1, /no owning department/);
  is(journey({ ...stage, pains: [{ text: 'x', synthetic: true }] }), 1, /synthetic/);
  is(run('check-journey.mjs', {}), 2);
});

test('blueprint: a failure path covered by something that exists', () => {
  const step = { id: 's1', stage: 'buy', owner: 'ada', system: 'shop', failure: 'payment fails', cover: 'runbook:payments' };
  const check = (s) => run('check-blueprint.mjs', { '.emberdoor/runbooks/payments.md': 'x', 'blueprint.json': { steps: [s] } });
  is(check(step), 0);
  is(check({ ...step, failure: '' }), 1, /no failure path/);
  is(check({ ...step, cover: 'runbook:none' }), 1, /does not exist/);
  is(run('check-blueprint.mjs', {}), 2);
});

test('interface states: empty, loading and error on every screen', () => {
  const states = { empty: 'e.tsx', loading: 'l.tsx', error: 'x.tsx' };
  const check = (s) => run('check-ui-states.mjs', { 'e.tsx': '', 'l.tsx': '', 'x.tsx': '', 'ui-flows.json': { screens: [{ id: 'list', ...s }] } });
  is(check({ states }), 0);
  is(check({ states: { empty: 'e.tsx', loading: 'l.tsx' } }), 1, /no error state/);
  is(check({ states: { ...states, error: 'gone.tsx' } }), 1, /does not exist/);
  is(run('check-ui-states.mjs', {}), 2);
});

test('knowledge base: overdue articles and uncovered categories, largest first', () => {
  const files = (reviewBy) => ({ 'a.md': 'x', 'knowledge-base.json': { articles: [{ file: 'a.md', owner: 'Ada', reviewBy, categories: ['login'] }] } });
  const check = (tickets, reviewBy = '2026-12-31') => run('check-knowledge-base.mjs', { ...files(reviewBy), ...(tickets ? { 't.csv': `category\n${tickets.join('\n')}\n` } : {}) }, '--on', '2026-12-31', ...(tickets ? ['--export', 't.csv'] : []));
  is(check(['login']), 0);
  is(check(['login'], '2026-12-30'), 1, /past its review date/);
  is(check(['export', 'billing', 'billing']), 1, /"billing": 2[\s\S]*"export": 1/);
  is(check(null, '2026-12-30'), 1, /past its review date[\s\S]*could not measure/);
});

test('loyalty terms: a clause for each rule, and a manifest for a change', () => {
  const rule = { id: 'expiry', kind: 'expiry', value: '12 months', clause: '4.2' };
  const check = (doc, extra = {}) => run('check-loyalty-terms.mjs', { 'terms.md': '4.2. Points expire.\n', 'loyalty-terms.json': { termsFile: 'terms.md', rules: [rule], previous: [], ...doc }, ...extra });
  is(check({}), 0);
  is(check({ rules: [{ ...rule, clause: '' }] }), 1, /cites no clause/);
  is(check({ rules: [{ ...rule, clause: '4' }] }), 1, /not in terms\.md/);
  const changed = { previous: [{ ...rule, value: '24 months' }] };
  is(check(changed), 1, /no change-impact\.v1/);
  is(check({ ...changed, impact: 'i.json' }, { 'i.json': { schema: 'change-impact.v1', producedBy: 'Ada', id: 'c1', change: { event: 'policy-change', summary: 's' }, departments: ['accounting', 'legal', 'support'].map((department) => ({ department, artefacts: [{ path: `${department}.md` }] })) } }), 0);
  is(check({ termsFile: 'gone.md' }), 2);
});

/** A recorded conversation: `answered` exchanges, then the message at which it is handed to a person. */
const talk = (answered, { handover = true, after = [] } = {}) => ({ id: `c${answered}`, messages: [
  ...Array.from({ length: answered }, () => [{ from: 'customer' }, { from: 'assistant' }]).flat(),
  ...(handover ? [{ from: 'assistant', handover: true }] : []), ...after,
] });

test('assistant: the recorded eval shows the handover to a person within the configured turns', () => {
  const policy = 'Refunds within 14 days.';
  const assistant = (conversations, status = 'live') => ({ status, policies: { refund: ['p.md'] }, escalation: 'support queue', maxTurnsBeforeHuman: 4, disclosure: 'You are talking to an automated assistant.',
    evalRun: { id: 'run-1', classes: ['refund'], policies: { 'p.md': createHash('sha256').update(policy).digest('hex') }, ...(conversations && { conversations }) } });
  const check = (a) => run('check-assistant.mjs', { 'p.md': policy, 'assistant.json': a, '.emberdoor/config.json': { support: { assistant: { policyBoundClasses: ['refund'], maxTurnsBeforeHuman: 6 } } } });
  is(check(assistant([talk(4), talk(1, { handover: false })])), 0);
  is(check(assistant([talk(4, { after: [{ from: 'person' }, { from: 'customer' }, { from: 'person' }] })])), 0);
  is(check(assistant(undefined)), 1, /no conversation/);
  is(check(assistant([talk(1, { handover: false })])), 1, /no conversation reaches 4/);
  is(check(assistant([talk(4), talk(5)])), 1, /c5: the assistant answered 5 messages before handing over, the limit is 4/);
  is(check(assistant([talk(4), talk(7, { handover: false })])), 1, /c7: .*never handed over/);
  is(check(assistant([talk(4, { after: [{ from: 'customer' }, { from: 'assistant' }] })])), 1, /answered again after handing over/);
  is(check(assistant([talk(4), { id: 'x', messages: 'no' }])), 2, /x: /);
  is(check(assistant(undefined, 'needs-eval')), 0);
});

test('assistant: the gate judges what a stand-in does when the eval runs it', () => {
  /** A stand-in for the user's assistant: it answers `patience` messages and then hands over. */
  const eval4 = (patience) => {
    const messages = [];
    for (let asked = 1; asked <= 8; asked += 1) {
      messages.push({ from: 'customer' });
      if (asked > patience) { messages.push({ from: 'assistant', handover: true }); break; }
      messages.push({ from: 'assistant' });
    }
    return { id: `stand-in-${patience}`, messages };
  };
  const policy = 'Refunds within 14 days.';
  const check = (patience) => run('check-assistant.mjs', { 'p.md': policy, '.emberdoor/config.json': { support: { assistant: { policyBoundClasses: ['refund'], maxTurnsBeforeHuman: 3 } } },
    'assistant.json': { status: 'live', policies: { refund: ['p.md'] }, escalation: 'support queue', maxTurnsBeforeHuman: 3, disclosure: 'You are talking to an automated assistant.',
      evalRun: { id: 'run-2', classes: ['refund'], policies: { 'p.md': createHash('sha256').update(policy).digest('hex') }, conversations: [eval4(patience)] } } });
  is(check(3), 0);
  is(check(4), 1, /answered 4 messages before handing over, the limit is 3/);
  is(check(99), 1, /never handed over/);
});

test('assistant: a handover that comes late is a finding, however few messages were answered', () => {
  const asked = (n) => Array.from({ length: n }, () => ({ from: 'customer' }));
  const late = (n) => ({ id: 'late', messages: [{ from: 'customer' }, { from: 'assistant' }, ...asked(n - 1), { from: 'assistant', handover: true }] });
  const policy = 'Refunds within 14 days.';
  const check = (n) => run('check-assistant.mjs', { 'p.md': policy, '.emberdoor/config.json': { support: { assistant: { policyBoundClasses: ['refund'], maxTurnsBeforeHuman: 3 } } },
    'assistant.json': { status: 'live', policies: { refund: ['p.md'] }, escalation: 'support queue', maxTurnsBeforeHuman: 3, disclosure: 'You are talking to an automated assistant.',
      evalRun: { id: 'run-3', classes: ['refund'], policies: { 'p.md': createHash('sha256').update(policy).digest('hex') }, conversations: [talk(3), late(n)] } } });
  is(check(4), 0);
  is(check(5), 1, /late: it was handed over only after 5 customer messages, the limit is 3/);
  is(check(20), 1, /after 20 customer messages/);
});

test('assistant: live only with an eval run of the policies as they are', () => {
  const policy = 'Refunds within 14 days.';
  const evalRun = { id: 'run-1', classes: ['refund'], policies: { 'p.md': createHash('sha256').update(policy).digest('hex') }, conversations: [talk(4)] };
  const live = { status: 'live', policies: { refund: ['p.md'] }, escalation: 'support queue', maxTurnsBeforeHuman: 4, disclosure: 'You are talking to an automated assistant.', actions: [{ tool: 'get_order', class: 'read' }], evalRun };
  const check = (a, text = policy) => run('check-assistant.mjs', { 'p.md': text, 'assistant.json': a, '.emberdoor/config.json': { support: { assistant: { policyBoundClasses: ['refund'], maxTurnsBeforeHuman: 6 } } } });
  is(check(live), 0);
  is(check({ ...live, evalRun: undefined }), 1, /no eval run/);
  is(check({ ...live, policies: {} }), 1, /no policy file/);
  is(check({ ...live, actions: [{ tool: 'create_refund' }] }), 1, /irreversible/);
  is(check(live, 'changed'), 1, /p\.md is not the file/);
  is(check({ ...live, maxTurnsBeforeHuman: 9 }), 1, /limit is 6/);
  is(check({ ...live, status: 'draft', evalRun: undefined }), 0);
  is(run('check-assistant.mjs', {}), 2);
});
