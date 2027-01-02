// Tests for scripts/github-roadmap-sync.mjs and its parser and planner (scripts/lib/roadmap-*.mjs).
// No test calls `gh`: GitHub state is a plain list, or a --existing file for the CLI.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { slugify, parseHeadings, parseBoxes, expandIds, parseRoadmap, RoadmapError } from '../../../scripts/lib/roadmap-parse.mjs';
import { desiredState, planSync, isNoop, renderBody, FOOTER } from '../../../scripts/lib/roadmap-plan.mjs';
import { parseArgs, normaliseExisting, MeasureError } from '../../../scripts/github-roadmap-sync.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(HERE, '../../../scripts/github-roadmap-sync.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-sync-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const ROADMAP = `# Roadmap

## 5. Phases and milestones

### 5.3 Phase 1: Foundation (\`0.2.2\` → \`0.3.0\`)

#### M01 · Truthful surface · target \`0.2.2\`

**Outcome.** By M01, a reader can trust the tree.
It continues on a second line.

**Exit criteria:**

- [x] First box, done.
- [x] Second box
      with a continuation line.

**Agents:** \`evidence-verifier\`.

**Depends on:** nothing.

#### M02 · Drift gates · target \`0.2.3\`

**Outcome.** By M02, drift fails CI.

**Exit criteria:**

- [x] Ticked.
- [ ] Not ticked.

**Depends on:** M01.

#### Phase 1 gate → \`0.3.0\`

- [ ] All of Phase 1.

### 5.9 Track E: real-world evidence (parallel)

- [ ] **E1. Real projects.** Installed on three projects. Each run is a row.
- [x] **E2. Contracts re-read.** Read field by field.
      A second line.

### 5.12 Target GitHub milestones (for \`github-operator\`)

| GitHub milestone title | Action | Issues |
|---|---|---|
| \`0.2.0 — Earn confidence\` | close | close #8, #9 as met |
| \`0.3.0 — Foundation\` | retitle the existing "0.3.0 — Survive contact" | M01–M02, M04; move #11 and #12 to Track E |
| \`Track E — Evidence\` | create, no due date | E1–E2; #11 becomes E1, #12 becomes E2 |
| \`Track V — Validation\` | create, no due date | one issue per test V1–V2; M05 labelled \`sev:1\`; no issue for M06 until it has requirements |

### 5.13 Track V: validation

#### 5.13.1 Pre-registered thresholds

| # | Test | Confirm | Kill |
|---|---|---|---|
| V1 | Problem | ≥ 6 of 10 | ≤ 2 of 10 |
| V2 | Message (new, D22) | ≥ 7 of 10 | ≤ 4 of 10 |

#### M05 · Shell writes · target: the first patch (an earlier patch is proposed, §5.13.2)

**Outcome.** By M05, shell writes are judged.

**Exit criteria:**

- [ ] One box.

#### M06 · Reserved · target: unassigned

**Outcome.** Nothing yet.

**Exit criteria:**

- [ ] A box.
`;

const parsed = parseRoadmap(ROADMAP);
const desired = desiredState(parsed, { file: 'ROADMAP.md', repo: 'o/r', branch: 'main' });
const byId = (id) => desired.issues.find((i) => i.id === id);

describe('anchors', () => {
  test('GitHub heading rule: punctuation dropped, spaces become hyphens, middle dot leaves a double hyphen', () => {
    assert.equal(slugify('M01 · Truthful surface · target `0.2.2`'), 'm01--truthful-surface--target-022');
    assert.equal(slugify('5.13.1 Pre-registered thresholds (frozen before any data)'), '5131-pre-registered-thresholds-frozen-before-any-data');
    assert.equal(slugify('Write/Edit and `guard-bash` [link](http://x)'), 'writeedit-and-guard-bash-link');
  });
  test('repeated headings get -1, -2 and headings in code fences are ignored', () => {
    const lines = ['# A', '## A', '```', '# not a heading', '```', '### A'];
    assert.deepEqual(parseHeadings(lines).map((h) => h.anchor), ['a', 'a-1', 'a-2']);
  });
});

describe('parser', () => {
  test('boxes keep their state, their continuation lines and nothing after the block', () => {
    const boxes = parseBoxes(['- [x] one', '      cont', '', '- [ ] two', '', 'text at column 0']);
    assert.deepEqual(boxes.map((b) => b.checked), [true, false]);
    assert.equal(boxes[0].text, '- [x] one\n      cont');
  });
  test('ranges keep zero padding and de-duplicate', () => {
    assert.deepEqual(expandIds('M01–M03 and M03, V1-V2'), ['M01', 'M02', 'M03', 'V1', 'V2']);
  });
  test('milestones, evidence items and tests are all found, with their phase or track', () => {
    const kinds = parsed.items.map((i) => `${i.kind}:${i.id}`);
    assert.deepEqual(kinds, ['milestone:M01', 'milestone:M02', 'milestone:M05', 'milestone:M06', 'evidence:E1', 'evidence:E2', 'test:V1', 'test:V2']);
    assert.equal(parsed.items.find((i) => i.id === 'M01').group.key, 'phase:1');
    assert.equal(parsed.items.find((i) => i.id === 'M05').group.key, 'track:v');
    assert.equal(parsed.items.find((i) => i.id === 'V2').name, 'Message');
  });
  test('outcome, dependencies, target and exit boxes come from the section', () => {
    const m = parsed.items.find((i) => i.id === 'M01');
    assert.equal(m.outcome, 'By M01, a reader can trust the tree. It continues on a second line.');
    assert.equal(m.dependsOn, 'nothing.');
    assert.equal(m.target, '`0.2.2`');
    assert.equal(m.boxes.length, 2);
    assert.match(m.boxes[1].text, /continuation line/);
  });
  test('the section 5.12 table: actions, old titles, issue hints, labels, and clauses that must not create issues', () => {
    const [close, retitle, trackE, trackV] = parsed.table;
    assert.equal(close.close, true);
    assert.deepEqual(close.closeIssues, [8, 9]);
    assert.equal(retitle.oldTitle, '0.3.0 — Survive contact');
    assert.deepEqual(retitle.ids, ['M01', 'M02', 'M04']);
    assert.deepEqual(trackE.existingIssues, [{ number: 11, id: 'E1' }, { number: 12, id: 'E2' }]);
    assert.deepEqual(trackV.labelled, [{ id: 'M05', label: 'sev:1' }]);
    assert.ok(!trackV.ids.includes('M06'), 'a "no issue for M06" clause must not list M06');
  });
  test('an unparsable roadmap is a RoadmapError', () => {
    assert.throws(() => parseRoadmap('# nothing here'), RoadmapError);
    assert.throws(() => parseRoadmap(''), RoadmapError);
  });
  test('a revision that adds milestone ids needs no code change', () => {
    const extra = ROADMAP.replace('M01–M02, M04;', 'M01–M02, M04, M07;')
      + '\n#### M07 · Brand new · target `0.9.9`\n\n**Outcome.** New.\n\n**Exit criteria:**\n\n- [ ] x\n';
    const p = desiredState(parseRoadmap(extra), { file: 'ROADMAP.md', repo: 'o/r', branch: 'main' });
    assert.ok(p.issues.some((i) => i.id === 'M07' && i.milestone === '0.3.0 — Foundation'));
  });
});

describe('desired state', () => {
  test('title, state, labels and milestone', () => {
    assert.equal(byId('M01').title, 'M01 · Truthful surface');
    assert.equal(byId('M01').state, 'closed');
    assert.equal(byId('M02').state, 'open');
    assert.equal(byId('V1').state, null, 'a test has no boxes: the sync never opens or closes it');
    assert.deepEqual(byId('M05').labels, ['roadmap', 'type:milestone', 'track:v', 'status:proposed', 'sev:1']);
    assert.equal(byId('E1').milestone, 'Track E — Evidence');
    assert.equal(byId('M01').milestone, '0.3.0 — Foundation');
  });
  test('a section without a row in 5.12 gets no issue and is reported', () => {
    assert.equal(byId('M06'), undefined);
    assert.ok(desired.unmapped.some((u) => u.startsWith('M06:')));
  });
  test('body: verbatim boxes, footer, marker and a link built with GitHub anchor rules', () => {
    const b = byId('M02').body;
    assert.match(b, /- \[x\] Ticked\./);
    assert.match(b, /- \[ \] Not ticked\./);
    assert.match(b, /Depends on: M01\./);
    assert.match(b, /Target: `0\.2\.3`/);
    assert.match(b, /blob\/main\/ROADMAP\.md#m02--drift-gates--target-023/);
    assert.ok(b.includes(FOOTER));
    assert.match(b, /<!-- roadmap-sync:M02 -->/);
  });
  test('a test body carries the thresholds verbatim', () => {
    assert.match(byId('V1').body, /\*\*Confirm:\*\* ≥ 6 of 10/);
    assert.match(byId('V1').body, /#511-pre-registered-thresholds|#5131-pre-registered-thresholds|#pre-registered/);
  });
  test('renderBody tolerates an item with no boxes', () => {
    const b = renderBody({ id: 'M99', kind: 'milestone', outcome: null, boxes: [], dependsOn: null, target: null }, 'http://x');
    assert.match(b, /states no exit-criteria checkboxes/);
  });
});

/** What GitHub would hold after a successful apply of `plan`. */
function applied(plan) {
  let n = 100;
  const milestones = plan.milestones.map((m, i) => ({ number: m.number ?? i + 1, title: m.title, state: desired.milestones.find((r) => r.title === m.title).close ? 'closed' : 'open' }));
  return {
    milestones,
    labels: plan.labels.map((l) => ({ name: l.name, color: l.color, description: l.description })),
    issues: plan.issues.filter((i) => i.action !== 'skip').map((i) => ({
      number: i.number ?? (n += 1),
      title: i.desired.title,
      state: i.desired.state === 'closed' ? 'closed' : 'open',
      body: i.desired.body,
      labels: i.desired.labels,
      milestone: { number: milestones.find((m) => m.title === i.desired.milestone).number, title: i.desired.milestone },
    })),
  };
}

const FRESH = normaliseExisting({
  milestones: [{ number: 1, title: '0.2.0 — Earn confidence', state: 'closed' }, { number: 2, title: '0.3.0 — Survive contact', state: 'open' }, { number: 3, title: 'Track E — Evidence', state: 'open' }],
  labels: [{ name: 'bug', color: 'd73a4a', description: 'Something isn\'t working' }],
  issues: [
    { number: 8, title: 'Old closed issue', state: 'CLOSED', labels: [], milestone: { number: 1, title: '0.2.0 — Earn confidence' } },
    { number: 11, title: 'Install Emberdoor on three projects', state: 'OPEN', body: 'old', labels: [], milestone: { number: 3, title: 'Track E — Evidence' } },
  ],
});

describe('plan', () => {
  const plan = planSync(desired, FRESH);
  test('milestones: retitle the old one, create the missing, leave the rest', () => {
    const act = Object.fromEntries(plan.milestones.map((m) => [m.title, m.action]));
    assert.equal(act['0.3.0 — Foundation'], 'retitle');
    assert.equal(act['Track V — Validation'], 'create');
    assert.equal(act['Track E — Evidence'], 'unchanged');
    assert.equal(act['0.2.0 — Earn confidence'], 'unchanged');
  });
  test('labels: existing labels are kept and never listed for removal', () => {
    assert.ok(plan.labels.every((l) => l.name !== 'bug'));
    assert.ok(plan.labels.every((l) => l.action === 'create'));
  });
  test('issues: #11 becomes E1 by hint, everything else is created, ticked ones close', () => {
    const e1 = plan.issues.find((i) => i.id === 'E1');
    assert.equal(e1.action, 'update');
    assert.equal(e1.number, 11);
    assert.deepEqual(e1.changes.sort(), ['body', 'labels', 'title']);
    assert.equal(plan.issues.filter((i) => i.action === 'create').length, desired.issues.length - 1);
    assert.deepEqual(plan.issues.filter((i) => i.desired.state === 'closed').map((i) => i.id), ['M01', 'E2']);
  });
  test('a closed issue in a close row is not listed again; an open one is', () => {
    assert.deepEqual(plan.closeIssues, []);
    const open8 = normaliseExisting({ ...{ milestones: [], labels: [] }, issues: [{ number: 8, title: 'x', state: 'OPEN' }] });
    assert.deepEqual(planSync(desired, open8).closeIssues.map((c) => c.number), [8]);
  });
  test('idempotent: the plan computed against the applied state changes nothing', () => {
    const second = planSync(desired, applied(plan));
    assert.equal(isNoop(second), true, JSON.stringify(second.totals));
    assert.deepEqual(second.drift, []);
    assert.ok(second.issues.every((i) => i.action === 'unchanged'));
  });
  test('a roadmap change updates the body and closes the issue; the ticked box flips', () => {
    const state = applied(plan);
    const changed = parseRoadmap(ROADMAP.replace('- [ ] Not ticked.', '- [x] Not ticked.'));
    const next = planSync(desiredState(changed, { file: 'ROADMAP.md', repo: 'o/r', branch: 'main' }), state);
    const m02 = next.issues.find((i) => i.id === 'M02');
    assert.equal(m02.action, 'update');
    assert.deepEqual(m02.changes.sort(), ['body', 'close']);
    assert.equal(next.issues.filter((i) => i.action !== 'unchanged' && i.id !== 'M02').length, 0);
  });
  test('managed labels that no longer apply are removed; foreign labels are kept', () => {
    const state = applied(plan);
    const i = state.issues.find((x) => x.title.startsWith('M02'));
    i.labels = [...i.labels, 'phase:9', 'good first issue'];
    const m02 = planSync(desired, state).issues.find((x) => x.id === 'M02');
    assert.deepEqual(m02.labelsRemove, ['phase:9']);
  });
});

describe('drift guard', () => {
  const state = () => applied(planSync(desired, FRESH));
  test('an issue whose roadmap id no longer exists is an orphan', () => {
    const s = state();
    s.issues.push({ number: 900, title: 'M77 · Gone', state: 'open', body: '', labels: ['roadmap'], milestone: null });
    const p = planSync(desired, s);
    assert.deepEqual(p.drift.map((d) => [d.kind, d.id]), [['orphan', 'M77']]);
  });
  test('closed on GitHub with unticked boxes is drift, and the sync does not reopen it', () => {
    const s = state();
    s.issues.find((i) => i.title.startsWith('M02')).state = 'closed';
    const p = planSync(desired, s);
    assert.deepEqual(p.drift.map((d) => d.kind), ['closed-unticked']);
    assert.equal(p.issues.find((i) => i.id === 'M02').action, 'unchanged');
  });
  test('two issues with the same id are drift and neither is touched', () => {
    const s = state();
    s.issues.push({ ...s.issues.find((i) => i.title.startsWith('M02')), number: 901 });
    const p = planSync(desired, s);
    assert.deepEqual(p.drift.map((d) => d.kind), ['duplicate-id']);
    assert.equal(p.issues.find((i) => i.id === 'M02').action, 'skip');
  });
  test('a roadmap-hinted issue that already carries another id is a conflict, not a hijack', () => {
    const s = normaliseExisting({ milestones: [], labels: [], issues: [{ number: 11, title: 'M09 · Something else', state: 'OPEN', labels: ['roadmap'] }] });
    assert.deepEqual(planSync(desired, s).drift.map((d) => d.kind), ['id-conflict', 'orphan']);
  });
});

describe('arguments and CLI', () => {
  test('parseArgs', () => {
    assert.deepEqual(parseArgs([]).file, 'ROADMAP.md');
    assert.equal(parseArgs(['x.md', '--apply']).apply, true);
    assert.equal(parseArgs(['--delay', '0']).delay, 0);
    assert.throws(() => parseArgs(['--nope']), MeasureError);
    assert.throws(() => parseArgs(['--show']), MeasureError);
    assert.throws(() => parseArgs(['--apply', '--existing', 'x.json']), MeasureError);
    assert.throws(() => parseArgs(['--apply', '--json']), MeasureError);
  });

  const write = (name, text) => { const f = path.join(tmp, name); fs.writeFileSync(f, text); return f; };
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

  test('dry run against an offline state exits 0 and writes nothing', () => {
    const rm = write('r.md', ROADMAP);
    const ex = write('e.json', JSON.stringify({ milestones: [], labels: [], issues: [] }));
    const r = run(rm, '--existing', ex);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /dry run/);
    assert.match(r.stdout, /Nothing was written/);
  });
  test('--json prints the plan', () => {
    const r = run(write('r2.md', ROADMAP), '--existing', write('e2.json', '{}'), '--json');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).plan.issues.length, 7);
  });
  test('drift makes the dry run exit 1 and names the issue', () => {
    const ex = write('e3.json', JSON.stringify({ issues: [{ number: 5, title: 'M77 · Gone', state: 'OPEN', labels: ['roadmap'] }] }));
    const r = run(write('r3.md', ROADMAP), '--existing', ex);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /orphan: #5/);
  });
  test('an unparsable or missing roadmap exits 2', () => {
    assert.equal(run(write('bad.md', '# nothing'), '--existing', write('e4.json', '{}')).status, 2);
    assert.equal(run(path.join(tmp, 'missing.md'), '--existing', write('e5.json', '{}')).status, 2);
    assert.equal(run('--bogus').status, 2);
  });
  test('the real ROADMAP.md parses and maps every item', () => {
    const real = path.resolve(HERE, '../../../ROADMAP.md');
    const r = run(real, '--existing', write('e6.json', '{}'), '--json');
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.ok(out.counts.milestone >= 91 && out.counts.evidence === 9 && out.counts.test === 12);
    assert.equal(out.plan.issues.filter((i) => i.action === 'create').length, out.plan.issues.length);
  });
});

/* ------------------------------------------------------------------ hardening (security review R1-R5) */

import { writeCount, trustedAuthors, isTrustedAuthor } from '../../../scripts/lib/roadmap-plan.mjs';

describe('R1 trusted authors', () => {
  const trusted = ['fedcal', 'github-actions'];
  const mk = (issues) => ({ ...normaliseExisting({ milestones: [], labels: [], issues }), trusted });
  const own = (n, title, extra = {}) => ({ number: n, title, state: 'OPEN', body: '', labels: [{ name: 'roadmap' }], author: { login: 'fedcal' }, ...extra });
  const out = (n, title, extra = {}) => ({ number: n, title, state: 'OPEN', body: '', labels: [{ name: 'roadmap' }], author: { login: 'mallory' }, ...extra });

  test('author names are normalised: app/github-actions, github-actions[bot] and case', () => {
    assert.equal(isTrustedAuthor('app/github-actions', ['github-actions']), true);
    assert.equal(isTrustedAuthor('GitHub-Actions[bot]', ['github-actions']), true);
    assert.equal(isTrustedAuthor('mallory', ['github-actions']), false);
    assert.equal(isTrustedAuthor(undefined, ['fedcal']), false);
    assert.deepEqual(trustedAuthors('Owner', ['x']), ['owner', 'github-actions', 'x']);
  });
  test('an outsider issue with an existing id is ignored and the real one still syncs', () => {
    const real = planSync(desired, mk([own(1, 'M01 · Truthful surface', { state: 'CLOSED' })]));
    const hijack = planSync(desired, mk([out(2, 'M01 · anything'), own(1, 'M01 · Truthful surface', { state: 'CLOSED' })]));
    assert.equal(hijack.issues.find((i) => i.id === 'M01').number, 1);
    assert.deepEqual(hijack.drift, []);
    assert.deepEqual(hijack.foreign.map((f) => f.number), [2]);
    assert.equal(real.foreign.length, 0);
  });
  test('an outsider alone does not suppress creation of the roadmap issue', () => {
    const p = planSync(desired, mk([out(2, 'M01 · anything')]));
    assert.equal(p.issues.find((i) => i.id === 'M01').action, 'create');
  });
  test('a duplicate by an outsider does not block; a duplicate by a trusted author still reports drift', () => {
    const base = [own(1, 'M02 · Drift gates')];
    assert.deepEqual(planSync(desired, mk([...base, out(2, 'M02 · Drift gates')])).drift, []);
    const dup = planSync(desired, mk([...base, own(3, 'M02 · Drift gates')]));
    assert.deepEqual(dup.drift.map((d) => d.kind), ['duplicate-id']);
  });
  test('an outsider orphan does not fail the run; a trusted orphan does', () => {
    assert.deepEqual(planSync(desired, mk([out(9, 'M9999 · x', { state: 'CLOSED' })])).drift, []);
    assert.deepEqual(planSync(desired, mk([own(9, 'M9999 · x')])).drift.map((d) => d.kind), ['orphan']);
  });
  test('the hand-made hinted issue (#11, by the maintainer) is matched; by an outsider it is not', () => {
    const mine = planSync(desired, mk([own(11, 'Install Emberdoor on three projects')]));
    assert.equal(mine.issues.find((i) => i.id === 'E1').number, 11);
    const theirs = planSync(desired, mk([out(11, 'Install Emberdoor on three projects')]));
    assert.equal(theirs.issues.find((i) => i.id === 'E1').action, 'create');
  });
  test('a marker in an outsider body is not proof', () => {
    const p = planSync(desired, mk([out(5, 'whatever', { body: '<!-- roadmap-sync:M01 -->', labels: [{ name: 'roadmap' }] })]));
    assert.equal(p.issues.find((i) => i.id === 'M01').action, 'create');
  });
  test('a close row never closes an outsider issue', () => {
    assert.deepEqual(planSync(desired, mk([out(8, 'x')])).closeIssues, []);
  });
  test('CLI: foreign issues are listed under their own non-failing heading', () => {
    const f = path.join(tmp, 'rf.md'); fs.writeFileSync(f, ROADMAP);
    const e = path.join(tmp, 'ef.json');
    fs.writeFileSync(e, JSON.stringify({ issues: [{ number: 5, title: 'M77 · Gone', state: 'OPEN', labels: [{ name: 'roadmap' }], author: { login: 'mallory' } }] }));
    const r = spawnSync(process.execPath, [SCRIPT, f, '--existing', e, '--trusted-author', 'fedcal'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /FOREIGN ISSUES USING A ROADMAP ID \(ignored\): 1/);
    assert.match(r.stdout, /#5 M77/);
  });
});

describe('R2 write ceiling', () => {
  test('writeCount adds every planned write', () => {
    const p = planSync(desired, FRESH);
    assert.ok(writeCount(p) > 10);
    assert.equal(writeCount(planSync(desired, applied(p))), 0);
  });
  test('parseArgs: --max-writes default 25, --allow-bulk, validation', () => {
    assert.equal(parseArgs([]).maxWrites, 25);
    assert.equal(parseArgs(['--max-writes', '60']).maxWrites, 60);
    assert.equal(parseArgs(['--allow-bulk']).allowBulk, true);
    assert.throws(() => parseArgs(['--max-writes', 'x']), MeasureError);
    assert.deepEqual(parseArgs(['--trusted-author', 'a,b', '--trusted-author', 'c']).trustedAuthors, ['a', 'b', 'c']);
  });
  // The stub that stands in for `gh` is a POSIX shell script found through PATH. Windows cannot run
  // it, and the script under test must keep calling the real `gh` by name, so this end-to-end case
  // runs on POSIX only; `writeCount` and `parseArgs` above cover the ceiling on every platform.
  const posixOnly = process.platform === 'win32' ? { skip: 'the gh stub is a POSIX shell script' } : {};
  test('--apply refuses a plan over the ceiling with exit 2 before any gh call', posixOnly, () => {
    const f = path.join(tmp, 'rc.md'); fs.writeFileSync(f, ROADMAP);
    const bin = path.join(tmp, 'bin'); fs.mkdirSync(bin, { recursive: true });
    const ghLog = path.join(tmp, 'gh.log');
    fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\necho "$@" >> ${ghLog}\ncase "$*" in\n"auth status") exit 0;;\n"repo view"*) echo '{"nameWithOwner":"o/r","defaultBranchRef":{"name":"main"},"isArchived":false,"isFork":false,"viewerPermission":"ADMIN","owner":{"login":"o"}}';;\n"api repos/o/r/milestones"*) echo '[]';;\n"label list"*) echo '[]';;\n"issue list"*) echo '[]';;\nesac\n`, { mode: 0o755 });
    const r = spawnSync(process.execPath, [SCRIPT, f, '--apply', '--max-writes', '3'], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /exceeds --max-writes 3/);
    assert.ok(!/create|edit|close|POST|PATCH/.test(fs.readFileSync(ghLog, 'utf8')), 'no write call was made');
  });
});

describe('R3 workflow and R4/R5', () => {
  const wf = fs.readFileSync(path.resolve(HERE, '../../../.github/workflows/roadmap-sync.yml'), 'utf8');
  test('apply runs only on main and both jobs have a timeout', () => {
    assert.match(wf, /if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);
    assert.equal((wf.match(/timeout-minutes: 15/g) ?? []).length, 2);
    assert.match(wf, /--max-writes/);
  });
  test('the workflow ceiling is 300, and a dispatch input above 300 is refused before the script runs', () => {
    assert.match(wf, /MAX_WRITES: \$\{\{ inputs\.max_writes \|\| '300' \}\}/);
    assert.match(wf, /default: '300'/);
    assert.match(wf, /\[ "\$MAX_WRITES" -gt 300 \]/);
    assert.ok(wf.indexOf('-gt 300') < wf.indexOf('--apply --max-writes'));
  });
  test('the job summary fence is longer than any backtick run in the text', () => {
    assert.match(wf, /fence=/);
    assert.ok(!/echo '```text'/.test(wf));
  });
  test('a label name that gh would read as a flag is rejected with its line', () => {
    const bad = ROADMAP.replace('M05 labelled `sev:1`', 'M05 labelled `--force`');
    assert.throws(() => parseRoadmap(bad), (e) => e instanceof RoadmapError && /label "--force"/.test(e.message) && /line \d+/.test(e.message));
  });
});

/* ------------------------------------------------------------------ identity (#254) */

describe('a title prefix is not an identity', () => {
  const synced = () => applied(planSync(desired, FRESH));
  const bug = (number, title, extra = {}) => ({ number, title, state: 'open', body: 'Steps to reproduce', labels: ['bug'], milestone: null, ...extra });

  test('a bug titled with a roadmap id is not a duplicate of the roadmap issue', () => {
    const s = synced();
    s.issues.push(bug(901, 'M02: the drift gate misses a file'));
    const p = planSync(desired, s);
    assert.deepEqual(p.drift, []);
    assert.equal(isNoop(p), true);
    assert.deepEqual(p.unmarked.map((u) => u.number), [901]);
  });
  test('a bug alone is neither adopted nor rewritten; the roadmap issue is created', () => {
    const p = planSync(desired, normaliseExisting({ milestones: [], labels: [], issues: [bug(901, 'M02 · a bug about M02')] }));
    assert.equal(p.issues.find((i) => i.id === 'M02').action, 'create');
  });
  test('a bug titled with an id the roadmap does not have is not an orphan', () => {
    const s = synced();
    s.issues.push(bug(901, 'M9999 follow-up'), bug(902, 'V7 flakes on Windows'));
    assert.deepEqual(planSync(desired, s).drift, []);
  });
  test('the body marker alone identifies the issue, and only for its own id', () => {
    const own = synced().issues.map((i) => ({ ...i, labels: [] }));
    const p = planSync(desired, { ...synced(), issues: own });
    assert.equal(p.issues.filter((i) => i.action === 'create').length, 0);
    const quoting = bug(901, 'M02 · quotes a marker', { body: 'see <!-- roadmap-sync:M01 -->' });
    assert.equal(planSync(desired, { ...synced(), issues: [...synced().issues, quoting] }).drift.length, 0);
  });
  test('the roadmap label identifies the issue when the body was edited by hand', () => {
    const s = synced();
    s.issues.find((i) => i.title.startsWith('M02')).body = 'edited by hand';
    const m02 = planSync(desired, s).issues.find((i) => i.id === 'M02');
    assert.equal(m02.action, 'update');
    assert.deepEqual(m02.changes, ['body']);
  });
  test('CLI: ignored look-alikes are listed under a heading that does not fail the run', () => {
    const f = path.join(tmp, 'ru.md'); fs.writeFileSync(f, ROADMAP);
    const e = path.join(tmp, 'eu.json');
    fs.writeFileSync(e, JSON.stringify({ issues: [{ number: 5, title: 'M02: a bug', state: 'OPEN' }] }));
    const r = spawnSync(process.execPath, [SCRIPT, f, '--existing', e], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /NOT THE SYNC'S \(ignored\): 1\n {2}#5 M02: a bug/);
  });
});

test('a revision in several sections takes its name from the §5.12 table, and one with no row keeps its heading (#352)', () => {
  const section = (n, rev, name, id) => [`### 5.${n} Revision ${rev} milestones: ${name}`, '', `#### ${id} · Title of ${id}`, '', '- [ ] done', ''];
  const parsed = parseRoadmap([
    '## 5. Milestones', '', '### 5.12 Target GitHub milestones', '',
    '| GitHub milestone title | Action | Issues |', '|---|---|---|', '| `Revision 2o — Delivery and application` | create | M01, M02 |', '',
    ...section(13, '2o', 'the delivery cycle', 'M01'), ...section(14, '2o', 'a direction before the code', 'M02'), ...section(15, '2p', 'the preview', 'M03'),
  ].join('\n'));
  const names = Object.fromEntries(parsed.groups.map((g) => [g.key, g.name]));
  assert.equal(names['rev:2o'], 'Revision 2o — Delivery and application');
  assert.equal(names['rev:2p'], 'Revision 2p: the preview');
});
