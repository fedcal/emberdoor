# 0002. Draw the plugin map by owner: one plugin per recognisable department, no renames, no merges

<!-- adr.v1: number + title -->

- **Status:** accepted
- **Date:** 2026-11-29
- **Deciders:** maintainer
- **Decision class:** one-way door (plugin names are public surface and are never renamed)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the `0.6.0` gate, where the size risk of `emberdoor-dev` (R13) is re-tested

## Context

<!-- adr.v1: context -->

The tree holds 13 plugins, each listed in `.claude-plugin/marketplace.json`, and every vertical
depends on `emberdoor-core` alone. `ROADMAP.md` revision 2 expands Emberdoor toward accounting, finance,
sales, support, people, procurement, security, infrastructure, mobile, standards and a session
viewer. Each new domain must either join an existing plugin or become a new one, and the roadmap
plans 11 new plugins, which would take the map to 24 (§3.3). Without a rule, each of those placements
is argued from scratch, and a plugin name chosen wrongly cannot be fixed later, because plugin names
are part of the public surface (§2.1).

The maintainer adopted the coherence rule and the resulting map in `ROADMAP.md` §3.1–§3.4, including
a table of alternatives considered and rejected (§3.4). This ADR records that decision; it does not
create any of the new plugins, which arrive with their milestones.

Constraints treated as fixed (not decided here):

- Every new plugin is `incubating` and `defaultEnabled: false`, in lockstep (§2.5, §3.3, ADR-0001).
- Gates that must survive a vertical being disabled live in `emberdoor-core` (§3.2, `emberdoor-core` row).
- Decision D4 (`ROADMAP.md` §7.2): `emberdoor-support` is a separate plugin.

## Decision drivers

<!-- adr.v1: drivers[] -->

Weights are the author's retrospective assessment (solution-architect, 2026-11-29), not numbers set
by the maintainer.

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A new domain arrives → its placement is decided by a concrete test → plugins in the map whose table row names more than one owner or department: 0 | Maintainability | 30 |
| D2 | A plugin absorbs a neighbouring domain → installed users keep working → renames or removals of the 13 existing plugin names: 0 | Compatibility | 30 |
| D3 | A user disables a vertical → kernel gates stay in force → gates removed by disabling any vertical: 0 | Safety | 20 |
| D4 | The roadmap adds a department → it lands without touching other plugins' surfaces → existing plugin names or descriptions that must change per new plugin: 0 | Flexibility | 10 |
| D5 | A plugin ships packs or checks → it needs no other vertical → plugin dependencies naming anything other than `emberdoor-core`: 0 | Maintainability | 10 |
| | | **Total** | **100** |

## Considered options

<!-- adr.v1: options[] -->

### Option A — One plugin per recognisable owner (the coherence rule)

A domain joins an existing plugin only if the same owner would use it: would the person who opens
that plugin today run the new check as part of the same job? If not, it is a new plugin. Existing
plugins that absorb a domain keep their names, and small single-owner plugins are not merged for
neatness (§3.1).

- **Pros:**
  - Each placement is decided by one written test instead of a debate (D1).
  - Existing names never change, so installations and docs keep resolving (D2).
  - A person enables only the plugins for the jobs they actually do.
- **Cons:**
  - The plugin count grows to 24 planned, each needing a manifest, docs page and marketplace entry.
  - "Recognisable owner" needs judgement in small companies where one person holds several roles;
    the `solo` scale profile (M16) carries that instead.
- **Cost:** build: one marketplace entry, manifest and bilingual docs page per new plugin · run:
  lockstep bump of one more manifest per release · reverse in 12 months: a merge would need a
  deprecation cycle because names are public. Person-days are not estimated in the repository.

### Option B — Keep the 13 plugins and fold every new domain into the nearest one

Accounting goes into `emberdoor-economics`, marketing into `emberdoor-growth`, standards into
`emberdoor-legal`, offensive security into `emberdoor-dev`, and so on. No new plugin names are added.

- **Pros:**
  - No new names, manifests or marketplace entries.
  - Nothing to rename, so D2 holds trivially.
- **Cons:**
  - Plugins end up serving several owners: `emberdoor-economics` says of itself "Not a general
    ledger, not month-end close, not accruals" (`plugins/emberdoor-economics/skills/budget-tracking/SKILL.md:202`).
  - Every campaign check would point at a founder's personal-brand plugin (§3.4, marketing row).
  - Standards need `edition`, `normative` and `mapsTo` fields that law packs do not (§3.4).
- **Cost:** build: none for structure · run: growing plugins whose descriptions must keep changing ·
  reverse: splitting later is a rename-plus-deprecation for every moved asset.

### Option C — Consolidate by function into fewer, broader plugins

For example a single `emberdoor-finance` for accounting, controlling and procurement, and one customer
plugin for sales and support (§3.4, rows 1 and 3).

- **Pros:**
  - Fewer plugins to install, document and bump.
  - Related data (invoices, budgets, vendors) sits in one place.
- **Cons:**
  - Three owners in one plugin: the period lock, the variance and the renewal sweep are different
    jobs with different gates (§3.4).
  - Absorbing controlling would retire or rename `emberdoor-economics`, breaking D2.
  - Different clocks in one plugin: pipeline stage ageing versus SLA breach (§3.4; D4 decided).
- **Cost:** build: as A for the new plugins, plus a migration of `emberdoor-economics` · run: fewer
  manifests · reverse: splitting a merged plugin is a rename-plus-deprecation.

The other rows of §3.4 (standards inside `emberdoor-legal`, the engagement gate inside
`emberdoor-security`, splitting `emberdoor-dev` now, an `emberdoor-operations` plugin) are applications of
these three options and were rejected for the reasons that table gives.

## Scoring

Scores 0–5 are the author's assessment. 4 and 5 carry an evidence pointer.

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 30 | 5 | 1 | 2 |
| D2 | 30 | 5 | 5 | 1 |
| D3 | 20 | 4 | 3 | 3 |
| D4 | 10 | 3 | 3 | 2 |
| D5 | 10 | 4 | 3 | 3 |
| **Weighted total** | **100** | **450** | **300** | **200** |

Evidence: D1/A: every row of the §3.2 and §3.3 tables names a single owner or department · D2/A and
D2/B: the fitness function below exits 0 on the `0.2.2` tree with all 13 names present · D3/A:
§3.2 places every gate in `emberdoor-core`, and §3.4 rejects housing the engagement gate in
`emberdoor-security` for exactly this reason · D5/A: 12 of 12 vertical manifests declare a dependency
on `emberdoor-core` only, and §4.7 moves the pack loader into the kernel so packs need no cross-plugin
dependency · D1/B: `budget-tracking/SKILL.md:202` · D1/C and D2/C: §3.4 rows 1 and 3.

**Sensitivity:** D1 and D2 tie for the top weight, so moving one onto the other changes nothing;
moving D1's weight onto the next characteristic, Safety (D3), gives A 440, B 320, C 210: the winner
does not change. Lowering every unevidenced non-zero score by one gives A 440, B 260, C 160: the
winner does not change.

## Decision outcome

<!-- adr.v1: decision -->

We will draw the plugin map by owner, one plugin per recognisable department, with no renames and no
merges for neatness, because each placement must pass a single concrete owner test (D1: zero plugins
with two owners) without ever renaming one of the 13 existing plugins (D2: zero renames).

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- D1: placements are decided by the owner test in §3.1, recorded in the §3.2 and §3.3 tables.
- D2: the 13 existing names are frozen; absorbed domains appear in descriptions, not in new names.
- D3: the kernel stays the home of every gate, so disabling a vertical removes none.

**Negative**

- We accept Maintainability at "up to 24 plugins to version, document and keep coherent" in exchange
  for Maintainability and Compatibility at "one owner per plugin and zero renames".
- A large single-owner plugin is tolerated rather than split; `emberdoor-dev` carries risk R13.
- In small organisations one person may need several plugins enabled to do one person's work.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| A new plugin is added without earning its place | a plugin row whose owner duplicates another row's | apply the §3.1 owner test in the milestone that adds it; "no new plugin" is an acceptable outcome (§3.3, M33) | maintainer |
| `emberdoor-dev` outgrows one owner | agent count, and whether a single owner uses them (R13, `ROADMAP.md` §7.1) | re-test the split at `0.6.0` with `decompose-service` | maintainer |
| A plugin is renamed or removed to tidy the map | the fitness function names the missing plugin | deprecate first; a rename needs a superseding ADR | maintainer |

## Fitness function

The check that fails when this decision is silently violated (run from the repository root):

```bash
node -e '
const fs = require("fs");
const frozen = ["emberdoor-core","emberdoor-research","emberdoor-dev","emberdoor-quality","emberdoor-ai",
  "emberdoor-data","emberdoor-ops","emberdoor-pmo","emberdoor-business","emberdoor-economics",
  "emberdoor-legal","emberdoor-growth","emberdoor-oss"];
const dirs = fs.readdirSync("plugins").sort();
const listed = JSON.parse(fs.readFileSync(".claude-plugin/marketplace.json", "utf8")).plugins.map(p => p.name).sort();
const fail = m => { console.error(m); process.exit(1); };
if (dirs.join() !== listed.join()) fail("plugins/ and marketplace differ: " + dirs + " vs " + listed);
for (const n of frozen) if (!dirs.includes(n)) fail("renamed or removed: " + n);
for (const d of dirs) for (const dep of JSON.parse(fs.readFileSync(`plugins/${d}/.claude-plugin/plugin.json`, "utf8")).dependencies || [])
  if (dep.name !== "emberdoor-core") fail(d + " depends on " + dep.name);'
```

Wired into: not yet in CI; proposed for `scripts/validate-assets.mjs` alongside the M02 counts gate.
Failure means: restore the frozen name (or supersede this ADR), list every plugin directory in the
marketplace, and move a shared capability into `emberdoor-core` instead of depending on a vertical.

## Implementation notes

- Affected components: `plugins/*/`, `.claude-plugin/marketplace.json`, `ROADMAP.md` §3.
- Migration/rollout: none for the existing 13; each new plugin lands in its own milestone as
  `incubating`.
- Exit path if we are wrong: a superseding ADR, then a deprecation cycle for any merged or split
  plugin, because names cannot simply change.

## Related

- Supersedes / superseded by: —
- Depends on: ADR-0001 (lockstep versions every plugin, new ones included)
- Requirements: `ROADMAP.md` §2.1, §3.1–§3.4, decision D4 in §7.2
- Memory fact: none written for this ADR yet
