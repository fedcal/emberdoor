# 0007. Roll version numbers over after patch 10 and stop using them to mark phases

<!-- adr.v1: number + title -->

- **Status:** accepted
- **Date:** 2026-12-08
- **Deciders:** maintainer
- **Decision class:** two-way door for future releases; versions already published cannot be withdrawn
- **Supersedes:** — (ADR-0001 is superseded in part: its rule that a minor is cut only when a phase is complete, and that the version tracks roadmap progress)
- **Superseded by:** —
- **Review by:** the first release after `0.4.0`, when the second minor rewrites every range under this rule

## Context

<!-- adr.v1: context -->

ADR-0001 (2026-11-29) set lockstep versioning with a patch per milestone and a minor per completed
phase. The release merged on 2026-12-08 was numbered `0.2.11` and had not been tagged. The roadmap
(`ROADMAP.md` §5.3) still printed twenty-one patch targets in Phase 1 alone (`0.2.2` to `0.2.22`),
so a minor would have waited for a phase gate that no release could reach on a known date, while the
number kept growing.

The maintainer decided on 2026-12-08: the numbering is `0.2.9`, `0.2.10`, then `0.3.0`, and the minor
rolls over after patch 10 (`0.3.0` to `0.3.10`, then `0.4.0`). Phases are named, never numbered.

Constraints treated as fixed (not decided here):

- Lockstep: every manifest and the marketplace carry one number under one tag `vX.Y.Z` (ADR-0001).
- A caret range on `0.x` pins the minor under SemVer: `^0.3.0` accepts `0.3.x` and not `0.4.0`.
- Per-plugin tags `<plugin>--vX.Y.Z` are what Claude Code resolves a dependency range against
  (`scripts/release-tags.mjs`).
- Before `1.0.0` SemVer guarantees nothing about `0.y.z` (SemVer 2.0.0, item 4); the policy here is a
  convention and is written down for that reason.

## Decision drivers

<!-- adr.v1: drivers[] -->

Weights are the author's assessment, not numbers set by the maintainer, who chose the rule directly.

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A user or a bug report quotes one version → it identifies every installed plugin → distinct version strings across the 13 manifests and the marketplace: exactly 1 | Compatibility | 35 |
| D2 | A release is cut → the number follows from a rule that needs no judgement about phase completion → releases blocked on a phase gate: 0 | Maintainability | 30 |
| D3 | A minor ships → every vertical keeps a satisfiable `emberdoor-core` range → distinct range lines after the bump: exactly 1 | Compatibility | 25 |
| D4 | A reader looks at the roadmap → phases are identifiable without decoding a version → phase references that are version numbers: 0 | Interaction capability | 10 |
| | | **Total** | **100** |

## Considered options

<!-- adr.v1: options[] -->

### Option A — Keep ADR-0001 unchanged

A minor only at a phase gate; `0.2.x` grows without bound.

- **Pros:**
  - No change to documents, ranges or the roadmap.
  - The version reads as roadmap progress.
- **Cons:**
  - The patch number has no ceiling and a minor depends on an event that is not scheduled.
  - A release already merged as `0.2.11` would stand, against the maintainer's numbering.
- **Cost:** build: none · run: none · reverse: none.

### Option B — Roll the minor over after patch 10; name the phases (decided)

The sequence is `0.2.9`, `0.2.10`, `0.3.0` … `0.3.10`, `0.4.0`. A minor holds at most eleven releases.
Phases are cited by name. Every range is rewritten at each minor in the bump commit.

- **Pros:**
  - The number is a plain sequence: the next release is computed, not argued (D2).
  - Lockstep and one tag stay (D1).
  - Ranges change at a known interval, so the rewrite is routine (D3).
- **Cons:**
  - The version no longer says "Phase N is complete".
  - Ranges are rewritten roughly every eleven releases instead of once per phase.
- **Cost:** build: this record, the runbook and the roadmap rewrite (done in `0.3.0`) · run: 12 range
  edits per minor · reverse: return to a phase rule from the next release; published numbers stay.

### Option C — Independent per-plugin versions

- **Pros:** a version change means the plugin changed.
- **Cons:** several numbers describe one installation (D1 fails); kernel and vertical ranges drift,
  as they did at `0.2.0`.
- **Cost:** build: none · run: one decision per changed plugin per release · reverse: none.

## Scoring

Scores 0–5 are the author's assessment.

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 35 | 5 | 5 | 0 |
| D2 | 30 | 1 | 5 | 2 |
| D3 | 25 | 5 | 4 | 1 |
| D4 | 10 | 1 | 5 | 3 |
| **Weighted total** | **100** | **360** | **475** | **105** |

Evidence: D1/B: the fitness function below exits 0 on the `0.3.0` tree · D3/B: the 12 vertical ranges
read `^0.3.0`, one line. Sensitivity: giving D2 and D1 equal weight (32.5 each) leaves B first (A 365,
B 478). The ranking does not depend on the weights.

## Decision outcome

<!-- adr.v1: decision -->

We will number releases `0.2.9`, `0.2.10`, `0.3.0` and onward, rolling the minor over after patch 10,
keep lockstep, cite phases by name instead of by version, and rewrite every `emberdoor-core` range at
every minor in the same commit as the bump, because the number should be a computable sequence (D2)
that still names one installed set (D1) with ranges that always resolve (D3).

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- D2: the next number follows from the last; no phase gate blocks a minor.
- D1: still one number and one tag for the whole repository.
- D4: the roadmap names phases ("Phase 1 · Foundation"), so a renumbering never rewrites a phase.

**Negative**

- The version stops saying "Phase N complete". Whether a phase is closed is read from its gate in
  `ROADMAP.md`, not from the number.
- Ranges are rewritten roughly every eleven releases (twelve manifests per minor).
- A vertical pinned `^0.2.0` does not accept kernel `0.3.0`: a user must update the kernel and the
  verticals together at every minor. Updating only the kernel leaves the verticals unsatisfied.
- A minor is cut by count, so it may carry no breaking change, and a patch may carry features, as under
  ADR-0001. The version still does not state compatibility; the changelog does.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| A minor bump forgets a range | the range grep prints more than one line | `scripts/release-tags.mjs --check` and the runbook checklist | maintainer |
| A release is merged under a number the rule does not give (`0.2.11`) | the number differs from the computed next one | decide the number from the rule before the bump commit (runbook trap) | maintainer |
| A document keeps citing a version as a phase | `git grep` for a version beside "Phase" | the roadmap and site name phases only | maintainer |

## Fitness function

<!-- not an adr.v1 field -->

```bash
node scripts/release-tags.mjs --check            # 13 plugins, marketplace and CHANGELOG agree
grep -h '"version": "\^' plugins/*/.claude-plugin/plugin.json | sort -u   # exactly one line, the current minor
```

## Related

- Supersedes / superseded by: ADR-0001, in part (the phase-tracking rule)
- `ROADMAP.md` §2.4, D46, revision 2h; `.foundry/runbooks/publish-release.md`, "Versioning policy"
