# 0001. Version every plugin in lockstep, a patch per milestone and a minor per phase

<!-- adr.v1: number + title -->

- **Status:** accepted; the rule that a minor is cut only when a phase is complete is superseded by ADR-0007
- **Date:** 2026-11-29
- **Deciders:** maintainer
- **Decision class:** two-way door for future releases; versions already published cannot be withdrawn
- **Supersedes:** —
- **Superseded by:** ADR-0007, in part (2026-12-08): a minor is no longer tied to a phase; lockstep, one tag and the range rewrite at each minor stand
- **Review by:** the Phase 1 gate (`0.3.0`), when the first minor bump rewrites every range

## Context

<!-- adr.v1: context -->

The repository ships 13 plugins and one marketplace entry. Until `0.2.0` each plugin carried its
own version: at the `0.2.0` commit the kernel was `0.2.0` while the verticals were still `0.1.1`,
and the verticals declared `emberdoor-core` `^0.1.0`, which the `0.2.0` kernel does not satisfy
(`CHANGELOG.md`, `[0.2.1]`, "Fixed"). `ROADMAP.md` now schedules 20 patch targets in Phase 1 alone
(`0.2.2` to `0.2.21`, §5.3) and adds 11 plugins over later phases (§3.3), so the release mechanics
have to be fixed before that volume of releases starts.

The maintainer decided the policy on 2026-11-29 (`ROADMAP.md` §2.4; `.foundry/runbooks/publish-release.md`,
"Versioning policy"), and `0.2.1` was the first release cut under it. This ADR records that decision.

Constraints treated as fixed (not decided here):

- A caret range on `0.x` pins the minor under SemVer, so `^0.2.0` accepts every `0.2.x` and no
  `0.3.x` (`ROADMAP.md` §2.4).
- Plugin maturity is expressed by a separate `incubating` / `stable` status marker (`ROADMAP.md` §2.5,
  enforced from M11), not by the version number.
- Every release follows the `publish-release` runbook.

## Decision drivers

<!-- adr.v1: drivers[] -->

Weights are the author's retrospective assessment (solution-architect, 2026-11-29), not numbers set
by the maintainer.

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A user or a bug report quotes one version number → it must identify the version of every installed Emberdoor plugin → distinct version strings across the 13 manifests plus the marketplace `metadata.version`: exactly 1 | Compatibility | 35 |
| D2 | The maintainer cuts a release → the bump is mechanical and checkable → 14 version fields set by one checklist and verified by 1 command, 0 per-plugin judgement calls | Maintainability | 25 |
| D3 | A patch ships → vertical dependency ranges stay valid → edits to the 12 `emberdoor-core` ranges per patch release: 0 | Compatibility | 20 |
| D4 | A reader looks at a version → it says how far the roadmap has gone → 1 patch per milestone, 1 minor per completed phase | Interaction capability | 10 |
| D5 | A release is tagged → one tag names the whole repository → tags per release: 1 (`vX.Y.Z`) | Maintainability | 10 |
| | | **Total** | **100** |

## Considered options

<!-- adr.v1: options[] -->

### Option A — Lockstep, patch per milestone, minor per phase

Every `plugins/*/.claude-plugin/plugin.json` and the marketplace `metadata.version` carry the same
number under one tag. Each milestone or verified improvement is a patch; a minor ships only when all
of a phase's exit criteria hold, and that minor rewrites every `emberdoor-core` range in the same
commit.

- **Pros:**
  - One number identifies the whole installed set (D1).
  - Ranges are touched only at phase boundaries, so a patch can never strand a vertical (D3).
  - The version reads as roadmap progress (D4).
- **Cons:**
  - A plugin that did not change still gets a new version.
  - The number cannot say whether a plugin is mature; a separate status marker is required (§2.5).
  - A patch may carry new features, which differs from the common reading of a patch as fixes only.
- **Cost:** build: one checklist in the runbook (done in `0.2.1`) · run: 14 fields per release ·
  reverse in 12 months: return to per-plugin versions from the next release; published numbers stay
  as history. Person-days are not estimated in the repository.

### Option B — Keep independent per-plugin versions (what existed until `0.2.0`)

Each plugin bumps its own version when it changes, under SemVer, and declares the kernel range it
needs.

- **Pros:**
  - A version change means the plugin itself changed.
  - A release touches only the plugins that changed.
- **Cons:**
  - Several numbers must be quoted to describe one installation (D1 structurally fails).
  - Kernel and vertical ranges drift apart unnoticed: `0.2.0` shipped verticals whose `^0.1.0` range
    the `0.2.0` kernel did not satisfy.
  - No single tag names a repository state.
- **Cost:** build 0 · run: one version decision per changed plugin per release · reverse 0.

### Option C — Lockstep, but a minor for every release that adds a feature

All plugins share one number, as in A, but the number follows the usual SemVer reading: a feature
release is a minor, a fix release is a patch.

- **Pros:**
  - One number identifies the installed set, as in A.
  - Patch keeps its fixes-only meaning.
- **Cons:**
  - On `0.x` every minor breaks every caret range, so most releases must rewrite all 12 ranges.
  - The version stops tracking roadmap phases; `0.3.0` would no longer mean "Phase 1 complete".
- **Cost:** build: as A · run: 14 version fields plus 12 range edits per feature release ·
  reverse: as A.

## Scoring

Scores 0–5 are the author's assessment. 4 and 5 carry an evidence pointer.

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 35 | 5 | 0 | 5 |
| D2 | 25 | 4 | 3 | 2 |
| D3 | 20 | 5 | 1 | 1 |
| D4 | 10 | 4 | 1 | 2 |
| D5 | 10 | 4 | 1 | 4 |
| **Weighted total** | **100** | **455** | **115** | **305** |

Evidence: D1/A and D1/C: the fitness function below exits 0 on the `0.2.2` tree (13 manifests and
the marketplace all read `0.2.2`) · D2/A: `.foundry/runbooks/publish-release.md`, "Lockstep bump
checklist" · D3/A: all 12 vertical ranges read `^0.2.0` and are valid for every `0.2.x`
(`CHANGELOG.md` `[0.2.1]`, "Versioning") · D4/A: `ROADMAP.md` §5.3 assigns one patch target per
milestone · D5/A and D5/C: tags `v0.2.0` and `v0.2.1` each name the whole repository.

**Sensitivity:** moving the top weight (35, Compatibility D1) to the runner-up (25, Maintainability
D2) gives A 445, C 275, B 145: the winner does not change. Lowering every unevidenced non-zero
score by one gives A 455, C 250, B 50: the winner does not change. The decision is robust, not weight-driven.

## Decision outcome

<!-- adr.v1: decision -->

We will version every plugin and the marketplace in lockstep under one tag, with a patch per
milestone and a minor only when a whole phase's exit criteria hold, because one number must identify
the full installed set (D1: exactly one distinct version) without a patch ever invalidating a
vertical's `emberdoor-core` range (D3: zero range edits per patch).

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- D1: a single version string describes any installation; the `0.2.2` tree has exactly one.
- D3: the 12 `^0.2.0` ranges stay valid through every Phase 1 patch; they change once, at `0.3.0`.
- D5: one tag `vX.Y.Z` per release, cut by one runbook.

**Negative**

- We accept Interaction capability at "the version says nothing about a plugin's maturity" in
  exchange for Compatibility at "one number identifies every installed plugin"; the status marker of
  §2.5 has to carry maturity instead.
- Unchanged plugins receive new version numbers, so a version bump is not evidence of change.
- A patch can carry features, so downstream users cannot treat a patch as fixes only.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| A release bumps some manifests and not others | the fitness function prints more than one version | run it before tagging; add it to `validate-assets` | maintainer |
| A minor bump forgets to rewrite an `emberdoor-core` range | the range grep prints more than one line | the §2.4 check is part of every phase gate | maintainer |
| Users read maturity from the version before the status marker exists (M11) | a plugin is described as stable because of its number | land the §2.5 marker in M11 | maintainer |

## Fitness function

The check that fails when this decision is silently violated (run from the repository root):

```bash
node -e '
const fs = require("fs");
const market = JSON.parse(fs.readFileSync(".claude-plugin/marketplace.json", "utf8")).metadata.version;
const versions = new Set(fs.readdirSync("plugins").map(p =>
  JSON.parse(fs.readFileSync(`plugins/${p}/.claude-plugin/plugin.json`, "utf8")).version));
if (versions.size !== 1 || !versions.has(market)) {
  console.error("lockstep broken:", [...versions], "marketplace:", market); process.exit(1);
}' && test "$(grep -h '"version": "\^' plugins/*/.claude-plugin/plugin.json | sort -u | wc -l)" -eq 1
```

Wired into: not yet in CI. Until the M02 counts gate in `scripts/validate-assets.mjs` absorbs it, run
it by hand before every release and at every phase gate. Failure means: set every manifest and the
marketplace to the release number, and rewrite every `emberdoor-core` range to the same minor.

## Implementation notes

- Affected components: `plugins/*/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`,
  `CHANGELOG.md`, `.foundry/runbooks/publish-release.md`.
- Migration/rollout: done in `0.2.1`; `0.2.0` predates lockstep and is not rewritten.
- Exit path if we are wrong: write a superseding ADR, then let each plugin bump independently from
  the next release; no published number changes.

## Related

- Supersedes / superseded by: —
- Depends on: —
- Requirements: `ROADMAP.md` §2.4, §2.5; M02 "ADRs"
- Memory fact: none written for this ADR yet
