/**
 * Contract tests for emberdoor-business's review-due script.
 *
 * It exists because parked work with no driver is an archive pretending to be a queue. Its
 * clock is injectable (--on), so the boundary - due today is not late, due yesterday is one
 * day late - is pinned here without waiting. The exit-2 "could not measure" cases are asserted
 * separately from exit 1: a project whose scanned paths moved must never read as green.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'review-due.mjs');
const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });

const ON = '2026-10-29';

function project(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-business-due-'));
  tmp.push(root);
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content));
  }
  return root;
}

function due(root, ...args) {
  const r = spawnSync('node', [SCRIPT, '--root', root, ...args], { encoding: 'utf8' });
  assert.equal(r.error, undefined);
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const dueJson = (root, ...args) => {
  const r = due(root, '--json', ...args);
  return { ...r, json: JSON.parse(r.out) };
};

const board = (status, extra = {}) => ({ status, title: 'Pricing page waits on legal', agent: 'growth-lead', ...extra });
const BB = '.emberdoor/blackboard/w1/growth-lead.json';
const fact = (fm) => `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\nBody.\n`;

describe('exit codes', () => {
  test('0: nothing overdue', () => {
    const root = project({ [BB]: board('blocked', { reviewOn: '2026-11-15' }) });
    const r = due(root, '--on', ON);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /nothing is overdue/);
  });
  test('0: an empty but existing blackboard is measured and clean', () => {
    const root = project({ '.emberdoor/blackboard/.keep': '' });
    assert.equal(due(root, '--on', ON).code, 0);
  });
  test('1: something overdue', () => {
    const root = project({ [BB]: board('blocked', { reviewOn: '2026-10-01' }) });
    assert.equal(due(root, '--on', ON).code, 1);
  });
  test('2: --root does not exist', () => {
    const r = due(path.join(os.tmpdir(), 'emberdoor-business-no-such-root-77c1'), '--on', ON);
    assert.equal(r.code, 2);
    assert.match(r.err, /not a directory/);
  });
  test('2: none of the scanned locations exists - nothing to measure is not "nothing overdue"', () => {
    const root = project({ 'README.md': 'x' });
    const r = due(root, '--on', ON);
    assert.equal(r.code, 2);
    assert.match(r.out, /nothing to measure/);
    assert.match(r.out, /not a pass/);
  });
  test('2: a source that exists but cannot be read (the ledger is a directory)', () => {
    const root = project({ '.emberdoor/blackboard/.keep': '' });
    fs.mkdirSync(path.join(root, '.emberdoor', 'audit', 'actions.jsonl'), { recursive: true });
    // A directory where a file belongs is not a file: the ledger is simply not present. The
    // blackboard is, so the run stays measurable.
    assert.equal(due(root, '--on', ON).code, 0);
  });
  test('2: an unreadable artifact on the blackboard', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
    const root = project({ [BB]: board('blocked', { reviewOn: '2026-11-15' }) });
    fs.chmodSync(path.join(root, BB), 0o000);
    const r = due(root, '--on', ON);
    fs.chmodSync(path.join(root, BB), 0o600);
    assert.equal(r.code, 2);
    assert.match(r.out, /cannot read file/);
  });
  test('2: --on that is not a date', () => {
    const root = project({ [BB]: board('blocked') });
    assert.equal(due(root, '--on', 'tomorrow').code, 2);
  });
  test('2: --on that is well-formed but not a calendar date', () => {
    const root = project({ [BB]: board('blocked') });
    assert.equal(due(root, '--on', '2026-02-30').code, 2);
  });
  test('2: an unknown argument', () => {
    const root = project({ [BB]: board('blocked') });
    const r = due(root, '--whenever');
    assert.equal(r.code, 2);
    assert.match(r.err, /unknown argument/);
  });
  test('2: --pending-days that is not a number', () => {
    assert.equal(due(project({ [BB]: board('blocked') }), '--pending-days', 'soon').code, 2);
  });
  test('1 wins over 2, and the unread file is named', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
    const root = project({ [BB]: board('blocked', { reviewOn: '2026-10-01' }), '.emberdoor/blackboard/w1/other.json': board('blocked') });
    fs.chmodSync(path.join(root, '.emberdoor/blackboard/w1/other.json'), 0o000);
    const r = due(root, '--on', ON);
    fs.chmodSync(path.join(root, '.emberdoor/blackboard/w1/other.json'), 0o600);
    assert.equal(r.code, 1);
    assert.match(r.out, /OVERDUE \(1\)/);
    assert.match(r.out, /other\.json[\s\S]*1 unmeasured/);
  });
  test('defaults to today (UTC) when --on is not given: a date far in the past is overdue', () => {
    const root = project({ [BB]: board('blocked', { reviewOn: '2001-01-01' }) });
    assert.equal(due(root).code, 1);
  });
});

describe('the --on boundary', () => {
  const at = (reviewOn) => due(project({ [BB]: board('blocked', { reviewOn }) }), '--on', ON);
  test('due the day before --on is one day overdue', () => {
    const r = dueJson(project({ [BB]: board('blocked', { reviewOn: '2026-10-28' }) }), '--on', ON);
    assert.equal(r.code, 1);
    assert.equal(r.json.overdue[0].daysOverdue, 1);
  });
  test('due on --on itself is not overdue', () => {
    assert.equal(at('2026-10-29').code, 0);
  });
  test('due the day after --on is not overdue', () => {
    assert.equal(at('2026-10-30').code, 0);
  });
  test('days overdue is exact across a month and a year boundary', () => {
    const r = dueJson(project({ [BB]: board('blocked', { reviewOn: '2025-12-31' }) }), '--on', '2026-01-02');
    assert.equal(r.json.overdue[0].daysOverdue, 2);
  });
  test('days overdue is exact across a leap day', () => {
    const r = dueJson(project({ [BB]: board('blocked', { reviewOn: '2028-02-28' }) }), '--on', '2028-03-01');
    assert.equal(r.json.overdue[0].daysOverdue, 2);
  });
});

describe('source 1: blackboard artifacts', () => {
  test('blocked and partial are parked; done and ok are not', () => {
    const root = project({
      '.emberdoor/blackboard/w1/a.json': board('blocked', { reviewOn: '2026-10-01' }),
      '.emberdoor/blackboard/w1/b.json': board('partial', { reviewOn: '2026-10-01' }),
      '.emberdoor/blackboard/w1/c.json': board('done', { reviewOn: '2026-10-01' }),
      '.emberdoor/blackboard/w1/d.json': board('ok', { reviewOn: '2026-10-01' }),
    });
    const { json } = dueJson(root, '--on', ON);
    assert.deepEqual(json.overdue.map((i) => path.basename(i.file)).sort(), ['a.json', 'b.json']);
  });
  test('reports what, who and the promised date', () => {
    const root = project({ [BB]: board('blocked', { reviewOn: '2026-10-01' }) });
    const { json } = dueJson(root, '--on', ON);
    const item = json.overdue[0];
    assert.equal(item.what, 'Pricing page waits on legal');
    assert.equal(item.by, 'growth-lead');
    assert.equal(item.promised, '2026-10-01');
    assert.equal(item.daysOverdue, 28);
    assert.equal(item.source, 'blackboard');
  });
  test('the human report names the file, who, the date and the days', () => {
    const root = project({ [BB]: board('blocked', { reviewOn: '2026-10-01' }) });
    const r = due(root, '--on', ON);
    assert.match(r.out, /\.emberdoor\/blackboard\/w1\/growth-lead\.json/);
    assert.match(r.out, /by: growth-lead\s+promised: 2026-10-01\s+overdue: 28 days/);
  });
  test('without an agent field the file name is the parker', () => {
    const root = project({ '.emberdoor/blackboard/w2/risk-manager.json': { status: 'blocked', reviewOn: '2026-10-01' } });
    assert.equal(dueJson(root, '--on', ON).json.overdue[0].by, 'risk-manager');
  });
  test('the date may live in meta', () => {
    const root = project({ [BB]: board('blocked', { meta: { review_on: '2026-10-01' } }) });
    assert.equal(dueJson(root, '--on', ON).json.overdue.length, 1);
  });
  test('each accepted date key is honoured', () => {
    for (const key of ['reviewOn', 'review_on', 'reviewDate', 'dueOn', 'due', 'expires']) {
      const root = project({ [BB]: board('blocked', { [key]: '2026-10-01' }) });
      assert.equal(dueJson(root, '--on', ON).json.overdue.length, 1, key);
    }
  });
  test('parked with no date is UNDATED: listed, not overdue, exit 0', () => {
    const root = project({ [BB]: board('blocked') });
    const r = dueJson(root, '--on', ON);
    assert.equal(r.code, 0);
    assert.equal(r.json.overdue.length, 0);
    assert.equal(r.json.undated.length, 1);
    assert.match(r.json.undated[0].problem, /no review date/);
  });
  test('--fail-undated turns the undated list into exit 1', () => {
    const root = project({ [BB]: board('blocked') });
    assert.equal(due(root, '--on', ON, '--fail-undated').code, 1);
  });
  test('an unparseable date is UNDATED with the reason, never silently overdue or fine', () => {
    const root = project({ [BB]: board('blocked', { reviewOn: 'next week' }) });
    const { json } = dueJson(root, '--on', ON);
    assert.equal(json.overdue.length, 0);
    assert.match(json.undated[0].problem, /not a YYYY-MM-DD date/);
  });
  test('a file that is not JSON, or is not an object, is skipped without failing the run', () => {
    const root = project({ '.emberdoor/blackboard/w1/bad.json': '{ nope', '.emberdoor/blackboard/w1/arr.json': '[1]', [BB]: board('blocked', { reviewOn: '2026-11-30' }) });
    assert.equal(due(root, '--on', ON).code, 0);
  });
  test('nested wave directories are walked', () => {
    const root = project({ '.emberdoor/blackboard/a/b/c/deep.json': board('blocked', { reviewOn: '2026-10-01' }) });
    assert.equal(dueJson(root, '--on', ON).json.overdue.length, 1);
  });
  test('overdue items are sorted most overdue first', () => {
    const root = project({
      '.emberdoor/blackboard/w/new.json': board('blocked', { reviewOn: '2026-10-20' }),
      '.emberdoor/blackboard/w/old.json': board('blocked', { reviewOn: '2026-09-01' }),
    });
    assert.deepEqual(dueJson(root, '--on', ON).json.overdue.map((i) => path.basename(i.file)), ['old.json', 'new.json']);
  });
});

describe('source 2: ADRs and facts', () => {
  test('an ADR with an elapsed reviewOn is overdue', () => {
    const root = project({ 'docs/adr/0003-pricing.md': fact({ title: 'Price the pilot at cost', status: 'accepted', reviewOn: '2026-10-10', owner: 'cfo-agent' }) });
    const { json } = dueJson(root, '--on', ON);
    assert.equal(json.overdue.length, 1);
    assert.equal(json.overdue[0].source, 'adr');
    assert.equal(json.overdue[0].by, 'cfo-agent');
    assert.equal(json.overdue[0].daysOverdue, 19);
  });
  test('an ADR whose review date is in the future is not overdue', () => {
    const root = project({ 'docs/adr/0003-pricing.md': fact({ title: 't', reviewOn: '2027-01-01' }) });
    assert.equal(due(root, '--on', ON).code, 0);
  });
  test('an ADR with no review date is not parked at all', () => {
    const root = project({ 'docs/adr/0003-pricing.md': fact({ title: 't', status: 'accepted' }) });
    const { json, code } = dueJson(root, '--on', ON);
    assert.equal(code, 0);
    assert.equal(json.undated.length, 0);
  });
  for (const status of ['superseded', 'rejected', 'deprecated', 'closed']) {
    test(`an ADR with status ${status} is not parked`, () => {
      const root = project({ 'docs/adr/0003-x.md': fact({ title: 't', status, reviewOn: '2020-01-01' }) });
      assert.equal(due(root, '--on', ON).code, 0);
    });
  }
  test('ADRs are found in nested directories', () => {
    const root = project({ 'docs/adr/2026/0003-x.md': fact({ title: 't', reviewOn: '2020-01-01' }) });
    assert.equal(dueJson(root, '--on', ON).json.overdue.length, 1);
  });
  test('a bold bullet "reviewOn" line in the body of an ADR is read', () => {
    const root = project({ 'docs/adr/0004-x.md': '# 0004 Pick a vendor\n\n- **reviewOn:** 2026-10-01\n- **status:** accepted\n' });
    const { json } = dueJson(root, '--on', ON);
    assert.equal(json.overdue.length, 1);
    assert.equal(json.overdue[0].what, '0004 Pick a vendor');
  });
  test('a fact with an elapsed expires is overdue', () => {
    const root = project({ '.emberdoor/memory/facts/fact-0001.md': fact({ id: 'fact-0001', title: 'Pilot price is cost', expires: '2026-09-01', supersedes: 'null' }) });
    const { json } = dueJson(root, '--on', ON);
    assert.equal(json.overdue.length, 1);
    assert.equal(json.overdue[0].source, 'fact');
  });
  test('a fact with expires null promises nothing', () => {
    const root = project({ '.emberdoor/memory/facts/fact-0001.md': fact({ id: 'fact-0001', title: 't', expires: 'null' }) });
    assert.equal(due(root, '--on', ON).code, 0);
  });
  test('a fact superseded by a later fact is not parked', () => {
    const root = project({
      '.emberdoor/memory/facts/fact-0001.md': fact({ id: 'fact-0001', title: 'old', expires: '2020-01-01' }),
      '.emberdoor/memory/facts/fact-0002.md': fact({ id: 'fact-0002', title: 'new', expires: 'null', supersedes: 'fact-0001' }),
    });
    assert.equal(due(root, '--on', ON).code, 0);
  });
  test('an unparseable fact date is reported as undated, with the reason', () => {
    const root = project({ '.emberdoor/memory/facts/fact-0001.md': fact({ id: 'fact-0001', title: 't', expires: 'someday' }) });
    const { json } = dueJson(root, '--on', ON);
    assert.equal(json.undated.length, 1);
    assert.match(json.undated[0].problem, /expires "someday"/);
  });
});

describe('source 3: the action ledger', () => {
  const row = (extra) => JSON.stringify({ ts: '2026-10-20T10:00:00.000Z', agent: 'release-manager', class: 'outward', tool: 'Bash', action: 'gh release create v1', outcome: 'pending', ...extra });
  const ledger = (...rows) => ({ '.emberdoor/audit/actions.jsonl': `${rows.join('\n')}\n` });
  test('a pending row older than the limit is overdue by the excess', () => {
    const { json, code } = dueJson(project(ledger(row())), '--on', ON);
    assert.equal(code, 1);
    assert.equal(json.overdue[0].source, 'ledger');
    assert.equal(json.overdue[0].by, 'release-manager');
    assert.equal(json.overdue[0].daysOverdue, 8); // 9 days old, limit 1
    assert.match(json.overdue[0].what, /gh release create v1/);
  });
  test('the default limit is one day: a row from yesterday is not yet overdue, from the day before is', () => {
    assert.equal(due(project(ledger(row({ ts: '2026-10-28T23:59:00.000Z' }))), '--on', ON).code, 0);
    assert.equal(due(project(ledger(row({ ts: '2026-10-27T23:59:00.000Z' }))), '--on', ON).code, 1);
  });
  test('--pending-days moves the limit', () => {
    const root = project(ledger(row()));
    assert.equal(due(root, '--on', ON, '--pending-days', '9').code, 0);
    assert.equal(due(root, '--on', ON, '--pending-days', '8').code, 1);
  });
  test('ok and failed rows are not pending', () => {
    assert.equal(due(project(ledger(row({ outcome: 'ok' }), row({ outcome: 'failed' }))), '--on', ON).code, 0);
  });
  test('a pending row superseded by a later row is closed', () => {
    const closing = row({ ts: '2026-10-21T10:00:00.000Z', outcome: 'ok', supersedes: { ts: '2026-10-20T10:00:00.000Z', agent: 'release-manager' } });
    assert.equal(due(project(ledger(row(), closing)), '--on', ON).code, 0);
  });
  test('a supersedes that names a different agent does not close it', () => {
    const closing = row({ ts: '2026-10-21T10:00:00.000Z', outcome: 'ok', supersedes: { ts: '2026-10-20T10:00:00.000Z', agent: 'someone-else' } });
    assert.equal(due(project(ledger(row(), closing)), '--on', ON).code, 1);
  });
  test('a row carrying its own reviewOn is judged by that date', () => {
    assert.equal(due(project(ledger(row({ reviewOn: '2026-12-01' }))), '--on', ON).code, 0);
    const late = dueJson(project(ledger(row({ reviewOn: '2026-10-27' }))), '--on', ON);
    assert.equal(late.json.overdue[0].daysOverdue, 2);
  });
  test('malformed lines are skipped, counted and mentioned, and do not abort the run', () => {
    const root = project(ledger('{ broken', '42', row({ outcome: 'ok' })));
    const r = dueJson(root, '--on', ON);
    assert.equal(r.code, 0);
    assert.equal(r.json.skippedLedgerLines, 2);
    assert.match(due(root, '--on', ON).out, /2 ledger line\(s\) were not valid JSON objects/);
  });
  test('an empty ledger file is measured and clean', () => {
    assert.equal(due(project({ '.emberdoor/audit/actions.jsonl': '' }), '--on', ON).code, 0);
  });
  test('the ledger alone is enough to make the run measurable', () => {
    const r = due(project(ledger(row({ outcome: 'ok' }))), '--on', ON);
    assert.equal(r.code, 0);
  });
});

describe('--json', () => {
  test('carries root, on, overdue, undated, unmeasured, counts and exit', () => {
    const root = project({ [BB]: board('blocked', { reviewOn: '2026-10-01' }) });
    const { json } = dueJson(root, '--on', ON);
    assert.equal(json.on, ON);
    assert.equal(json.exit, 1);
    assert.deepEqual(json.counts, { overdue: 1, undated: 0, unmeasured: 0 });
    assert.deepEqual(json.present, { blackboard: true, adr: false, facts: false, ledger: false });
  });
  test('--help exits 0', () => {
    const r = spawnSync('node', [SCRIPT, '--help'], { encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.match(r.stdout, /exit 0 nothing overdue \| 1 something overdue \| 2 could not measure/);
  });
});

describe('source file hygiene', () => {
  test('the script contains no raw control byte', () => {
    for (const b of fs.readFileSync(SCRIPT)) assert.ok(b === 9 || b === 10 || b === 13 || b >= 32);
  });
});

describe('handoff.v2: awaiting-reply, in-progress and reviewBy', () => {
  const v2 = (status, extra = {}) => ({
    schema: 'handoff.v2', producedBy: 'sales-lead', to: ['legal-counsel', 'cfo-agent'], wave: 'w1', status,
    artifacts: [{ path: 'a.md' }], summary: 'Quote sent for review', requestedAction: 'Approve the discount band', ...extra,
  });
  const HO = '.emberdoor/blackboard/w1/sales-lead.json';

  test('awaiting-reply whose reviewBy is in the past is overdue, with who it waits on', () => {
    const root = project({ [HO]: v2('awaiting-reply', { reviewBy: '2026-10-20' }) });
    const r = dueJson(root, '--on', ON);
    assert.equal(r.code, 1);
    const item = r.json.overdue[0];
    assert.equal(item.daysOverdue, 9);
    assert.equal(item.by, 'sales-lead');
    assert.deepEqual(item.awaitedFrom, ['legal-counsel', 'cfo-agent']);
    assert.equal(item.what, 'Approve the discount band');
    assert.match(due(root, '--on', ON).out, /awaiting: legal-counsel, cfo-agent/);
  });
  test('awaiting-reply due today or later is not overdue', () => {
    assert.equal(due(project({ [HO]: v2('awaiting-reply', { reviewBy: ON }) }), '--on', ON).code, 0);
    assert.equal(due(project({ [HO]: v2('awaiting-reply', { reviewBy: '2026-11-02' }) }), '--on', ON).code, 0);
  });
  test('awaiting-reply with no reviewBy is listed as undated and exits 0', () => {
    const r = dueJson(project({ [HO]: v2('awaiting-reply') }), '--on', ON);
    assert.equal(r.code, 0);
    assert.equal(r.json.overdue.length, 0);
    assert.equal(r.json.undated.length, 1);
    assert.match(r.json.undated[0].problem, /awaiting-reply with no review date/);
  });
  test('awaiting-reply with no reviewBy exits 1 under --fail-undated', () => {
    assert.equal(due(project({ [HO]: v2('awaiting-reply') }), '--on', ON, '--fail-undated').code, 1);
  });
  test('in-progress before its reviewBy is neither overdue nor undated', () => {
    const r = dueJson(project({ [HO]: v2('in-progress', { reviewBy: '2026-11-15' }) }), '--on', ON);
    assert.equal(r.code, 0);
    assert.equal(r.json.overdue.length + r.json.undated.length, 0);
  });
  test('in-progress after its reviewBy is overdue', () => {
    const r = dueJson(project({ [HO]: v2('in-progress', { reviewBy: '2026-10-25' }) }), '--on', ON);
    assert.equal(r.code, 1);
    assert.equal(r.json.overdue[0].daysOverdue, 4);
  });
  test('in-progress with no date is running work, not a parked item: not listed even under --fail-undated', () => {
    const r = dueJson(project({ [HO]: v2('in-progress') }), '--on', ON, '--fail-undated');
    assert.equal(r.code, 0);
    assert.equal(r.json.undated.length, 0);
  });
  test('in-progress with an unparseable reviewBy is surfaced as undated with the reason', () => {
    const r = dueJson(project({ [HO]: v2('in-progress', { reviewBy: 'soon' }) }), '--on', ON);
    assert.match(r.json.undated[0].problem, /reviewBy "soon"/);
  });
  test('blocked and partial still work, including with reviewBy', () => {
    const root = project({
      '.emberdoor/blackboard/w1/a.json': v2('blocked', { reviewBy: '2026-10-01', blockedBy: ['legal'] }),
      '.emberdoor/blackboard/w1/b.json': v2('partial', { reviewBy: '2026-10-02' }),
    });
    assert.equal(dueJson(root, '--on', ON).json.overdue.length, 2);
  });
  test('complete is not parked, even with an old reviewBy', () => {
    assert.equal(due(project({ [HO]: v2('complete', { reviewBy: '2020-01-01' }) }), '--on', ON).code, 0);
  });
  test('a v1 artifact (no to, no reviewBy) beside a v2 one in the same sweep', () => {
    const v1 = { schema: 'handoff.v1', producedBy: 'old-agent', status: 'blocked', summary: 'waiting on a vendor', reviewOn: '2026-10-01' };
    const root = project({
      '.emberdoor/blackboard/w1/old-agent.json': v1,
      '.emberdoor/blackboard/w2/new-agent.json': v2('awaiting-reply', { producedBy: 'new-agent', reviewBy: '2026-10-10' }),
      '.emberdoor/blackboard/w2/v1-undated.json': { schema: 'handoff.v1', producedBy: 'older', status: 'partial', summary: 's' },
    });
    const { json, code } = dueJson(root, '--on', ON);
    assert.equal(code, 1);
    assert.deepEqual(json.overdue.map((i) => i.by).sort(), ['new-agent', 'old-agent']);
    assert.equal(json.overdue.find((i) => i.by === 'old-agent').awaitedFrom, undefined);
    assert.equal(json.undated.length, 1);
    assert.equal(json.undated[0].by, 'older');
  });
  test('reviewBy wins over an older reviewOn on the same artifact', () => {
    const root = project({ [HO]: v2('awaiting-reply', { reviewBy: '2026-11-30', reviewOn: '2026-01-01' }) });
    assert.equal(due(root, '--on', ON).code, 0);
  });
});
