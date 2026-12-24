// Tests for site/scripts/gen-roadmap.mjs and gen-decisions.mjs: the parsers and renderers they share, run on a
// small synthetic roadmap. Pure functions of text, so nothing here touches the real ROADMAP.md, a shell or a
// POSIX-only path.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const lib = (name) => import(pathToFileURL(path.resolve(HERE, '..', '..', '..', 'site', 'scripts', 'lib', name)).href);
const site = await lib('roadmap-site.mjs');
const pages = await lib('roadmap-pages.mjs');

const ROADMAP = `# Roadmap

**Revision 2f, 2026-12-08: decided.** Decisions D2 and D3.

**Status by exit-criteria checkboxes** (recounted).

| Stage | Boxes ticked | Share | Note |
|---|---|---|---|
| **Phase 1 · Foundation** | 3 of 5 | 60% | |
| **Revision milestones** (§5.14, M3–M4) | 0 of 3 | 0% | |
| **All of §5** | 3 of 8 | 38% | |

## 5. Phases and milestones

### 5.3 Phase 1: Foundation (\`0.2.2\` → \`0.3.0\`)

#### M01 · First thing · target \`0.2.2\`

**Outcome.** One.

**Exit criteria:**

- [x] Done one.
- [x] Done two.

**Depends on:** nothing.

#### M02 · Second thing · target \`0.2.3\`

**Outcome.** Two.

**Exit criteria:**

- [x] Done.
- [ ] Not done.
- [ ] Not done either (a pipe \\| in text).

**Depends on:** M01 (the first thing), the Track V gate.

### 5.12 Target GitHub milestones

| GitHub milestone title | Action | Issues |
|---|---|---|
| \`0.2.2\` | create | M01, M02 |

### 5.14 Revision milestones

#### M03 · Third thing · target: unassigned (D2: starts now) · P0

**Outcome.** Three.

**Exit criteria:**

- [ ] Open.
- [ ] Open.

**Depends on:** M01 and M02.

#### M04 · Fourth thing · target: unassigned (D3: after M03's measurement)

**Outcome.** Four.

**Depends on:** M03.

#### 5.14.1 What starts now

| Id | State | Decision | Note |
|---|---|---|---|
| M01 | now | — | Phase 1 |
| M02 | now | D2 | Phase 1 |
| M03 | now | D2 | |
| M04 | after-m03-measurement | D3 | |

## 7. Risks and open questions

### 7.2 Maintainer decisions and remaining open questions

| # | Was | Decision | Applied in |
|---|---|---|---|
| D2 | Order (revision 2d, 2026-12-05) | **Validation first.** | §5.1 |
| D3 | Order again (revision 2f) | **Everything now.** Supersedes the breadth clause of D2. | §5.1 |

| Earlier decision | Where | Superseded by | What still holds |
|---|---|---|---|
| D2, breadth clause | §5.1 | **D3**, for the phases | the rest of D2 |

**Closed:**

| # | Question | Closed by | Answer |
|---|---|---|---|
| Q1 | Old? | D2 | Yes |

**Open:**

| # | Question | Blocks | The planner's view |
|---|---|---|---|
| Q2 | Is it open? | M03 | Yes |
| Q3 | Another? | M04 | No |

## 9. Not now

| Item | Not now because… | Revisit when… |
|---|---|---|
| A thing | it is large | it is small |

## 11. Revision log

### Revision 2, 2026-11-29: the start

Text.

### Revision 2f, 2026-12-08: decided

Mentions D3.
`;

const ADR = `# ADRs

| # | Title | Status | Date | Supersedes |
|---|-------|--------|------|------------|
| [0001](0001-first.md) | First | accepted | 2026-11-29 | — |
| [0002](0002-second.md) | Second | proposed | 2026-12-01 | — |
`;

const model = site.buildRoadmapModel(ROADMAP);

describe('recount', () => {
  test('counts boxes per section by the roadmap rule', () => {
    const s = Object.fromEntries(site.countSections(ROADMAP).map((x) => [x.number, [x.ticked, x.total]]));
    assert.deepEqual(s['5.3'], [3, 5]);
    assert.deepEqual(s['5.14'], [0, 2]);
  });

  test('the table is checked: a wrong row and a wrong total are both reported', () => {
    const problems = site.checkProgress(ROADMAP);
    assert.ok(problems.some((p) => /Revision milestones/.test(p) && /0 of 3/.test(p) && /0 of 2/.test(p)), problems.join('\n'));
    assert.ok(problems.some((p) => /All of §5/.test(p) && /3 of 8/.test(p) && /3 of 7/.test(p)), problems.join('\n'));
  });

  test('a corrected table passes', () => {
    const fixed = ROADMAP.replace('| 0 of 3 | 0% |', '| 0 of 2 | 0% |').replace('| 3 of 8 | 38% |', '| 3 of 7 | 43% |');
    assert.deepEqual(site.checkProgress(fixed), []);
    assert.deepEqual(site.modelProblems(site.buildRoadmapModel(fixed)), []);
  });
});

describe('start-now table and milestones', () => {
  test('ids are read from the file and compressed into ranges', () => {
    assert.equal(site.compressIds(['M01', 'M02', 'M03', 'M07', 'M09', 'M10']), 'M01–M03, M07, M09, M10');
    assert.deepEqual(model.startNow.map((r) => r.id), ['M01', 'M02', 'M03', 'M04']);
  });

  test('a milestone missing from the start-now table is reported', () => {
    const broken = site.buildRoadmapModel(ROADMAP.replace('| M04 | after-m03-measurement | D3 | |\n', ''));
    assert.ok(site.modelProblems(broken).some((p) => /M04 is missing/.test(p)));
  });

  test('status comes from boxes only', () => {
    const by = Object.fromEntries(model.milestones.map((m) => [m.id, m.status.kind]));
    assert.deepEqual(by, { M01: 'done', M02: 'in-progress', M03: 'not-started', M04: 'reserved' });
  });

  test('dependencies ignore parenthetical text', () => {
    assert.deepEqual(site.dependencyIds('M01 (the first M09 thing), the Track V gate, M03–M04'), ['M01', 'M03', 'M04']);
  });
});

describe('decisions', () => {
  const log = site.decisionLog(ROADMAP);
  test('dates, supersession and state are parsed', () => {
    const [d2, d3] = log.decisions;
    assert.equal(d2.date, '2026-12-05');
    assert.equal(d3.date, '2026-12-08');
    assert.deepEqual(d2.supersededBy, ['D3']);
    assert.deepEqual(d3.supersedes, ['D2']);
    assert.equal(d2.state, 'partial');
    assert.equal(d3.state, 'current');
  });

  test('open questions exclude the closed table', () => {
    assert.deepEqual(site.openQuestions(ROADMAP).ids, ['Q2', 'Q3']);
  });

  test('the ADR index is parsed', () => {
    const adrs = site.adrIndex(ADR);
    assert.deepEqual(adrs.map((a) => [a.number, a.status]), [['0001', 'accepted'], ['0002', 'proposed']]);
  });
});

describe('pages', () => {
  for (const lang of ['en', 'it']) {
    test(`${lang}: every milestone appears once as a row and the data is identical`, () => {
      const page = pages.renderRoadmap(model, lang);
      for (const id of ['M01', 'M02', 'M03', 'M04']) {
        assert.equal(page.split(`<a id="${id.toLowerCase()}"></a>`).length - 1, 1, id);
      }
      assert.match(page, /issues\?q=in%3Atitle\+%22M03\+%C2%B7%22/);
      assert.match(page, /ROADMAP\.md#m03-/);
    });
  }

  test('the Italian page keeps roadmap text in English and translates the chrome', () => {
    const it = pages.renderRoadmap(model, 'it');
    assert.match(it, /<span lang="en">Third thing<\/span>/);
    assert.match(it, /^## Come leggere questa roadmap$/m);
    const en = pages.renderRoadmap(model, 'en');
    assert.match(en, /^## How to read this roadmap$/m);
    assert.doesNotMatch(en, /<span lang="en">/);
  });

  test('the decision log marks a superseded decision and lists the ADRs', () => {
    const log = site.decisionLog(ROADMAP);
    const page = pages.renderDecisions(model, log, site.adrIndex(ADR), 'en');
    assert.match(page, /superseded or narrowed in part/);
    assert.match(page, /Superseded by \[D3\]\(#d3\)/);
    assert.match(page, /1 of 2 records are accepted/);
  });

  test('a pipe inside roadmap text cannot break a table row', () => {
    assert.equal(site.cellText('a | b `c|d` <x>'), 'a \\| b `c\\|d` &lt;x&gt;'.replace('&lt;x&gt;', '&lt;x>'));
  });
});
