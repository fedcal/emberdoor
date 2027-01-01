# 0004. Never let overrides bypass the test-authorization gate; allow disabling only by one explicit, reasoned, recorded key

<!-- adr.v1: number + title -->

- **Status:** accepted
- **Date:** 2026-11-29
- **Deciders:** maintainer (decision D1 in `ROADMAP.md` §7.2)
- **Decision class:** one-way door (once projects rely on the gate, loosening it silently is the failure this ADR exists to prevent)
- **Supersedes:** —
- **Superseded by:** —
- **Renamed:** 2026-12-31, maintainer (Q151): the signed authorization is `test-authorization`; "engagement" names only the firm's work record (D94). Names in this file follow; the decision and its number do not change. The file keeps its published address
- **Clarified:** 2026-12-31, review of M34: "does not block" has one exception. While the gate is disabled, a run whose audit row cannot be written (no space, no right to write, a link or a folder in the place of the file) is refused, because D2 wants no such run without a row. The message says that the record could not be written
- **Review by:** M34 (`0.4.1`), when the gate and its D1 tests land

## Context

<!-- adr.v1: context -->

Emberdoor plans offensive tooling in `emberdoor-security` (Phase 3). `ROADMAP.md` §4.6 specifies an
test-authorization gate, `hooks/guard-test-authorization.mjs` in `emberdoor-core`, that will deny any command in an
offensive category (6 categories: network scanning, web scanning, credential attack, exploitation
framework, wireless or packet injection, post-exploitation) unless a valid, signed, in-window,
in-scope `test-authorization.v1` record exists. Neither the hook nor the contract exists in the tree yet;
both arrive in M34.

The existing guard hooks can be loosened today. `guard-bash` and `guard-write` consult
`.emberdoor/overrides.json` through `activeOverride` (`plugins/emberdoor-core/hooks/guard-bash.mjs:180`,
`plugins/emberdoor-core/hooks/guard-write.mjs:70`), and `enforcement: off` switches gates off (memory
fact-0009). If the test-authorization gate inherited those paths, a developer opt-out would stand in for a
client's authorization. `ROADMAP.md` §4.6 records, from research-02, that a Rules of Engagement is
the client's legal authorization and that acting outside one is access "without right" (C05, rated
`high` there; legal sufficiency is for a lawyer, not this ADR). Open question Q1 asked whether a
project may disable the gate at all, for example for a personal CTF lab on an isolated network; the
maintainer answered it as decision D1 on 2026-11-29. This ADR records that decision before M34
builds it.

Constraints treated as fixed (not decided here):

- The gate lives in `emberdoor-core`, so disabling `emberdoor-security` cannot remove it (ADR-0002;
  `ROADMAP.md` §3.4, engagement row).
- The gate fails closed and matches command position only (§4.6).
- The hook header states its limits: it is a seatbelt, not a legal control (§4.6, "Known limits").

## Decision drivers

<!-- adr.v1: drivers[] -->

Weights are the author's retrospective assessment (solution-architect, 2026-11-29), not numbers set
by the maintainer.

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A session runs an offensive-category command with no valid authorization record while the gate is on → it is denied whatever `overrides.json` or `enforcement` say → categories that any override or enforcement level can open: 0 of 6 | Safety | 40 |
| D2 | A project runs with the gate disabled → every offensive-category command stays traceable → such commands that leave no row in `.emberdoor/audit/actions.jsonl`: 0 | Security | 25 |
| D3 | A session starts or `emberdoor doctor` runs while the gate is disabled → the state is visible → sessions or doctor runs that do not report it: 0 | Interaction capability | 20 |
| D4 | A maintainer works in an isolated lab with no client → the gate can be turned off deliberately → configuration keys that can disable it: exactly 1, and only with a non-empty reason | Flexibility | 15 |
| | | **Total** | **100** |

## Considered options

<!-- adr.v1: options[] -->

### Option A — Treat it like every other gate (extend what exists)

The test-authorization gate honours `.emberdoor/overrides.json` entries and `enforcement: warn` / `off`, exactly
as `guard-bash` does today.

- **Pros:**
  - One override mechanism for every gate, already implemented and documented.
  - No new configuration key, audit path or doctor line to build.
- **Cons:**
  - An unexpired override or `enforcement: off` would run offensive tools with no authorization
    record (D1 structurally fails).
  - Override use leaves no per-command evidence of what ran while the gate was open.
- **Cost:** build: lowest, it reuses `activeOverride` · run: none extra · reverse in 12 months:
  tightening a gate users already bypass breaks their workflows. Person-days are not estimated in
  the repository.

### Option B — Make the gate impossible to disable

No override, no enforcement level and no configuration key can turn the gate off. The only way out is
writing or renewing an authorization record (the strict answer to open question Q1).

- **Pros:**
  - The strongest possible guarantee: there is no disable path to misuse.
  - Nothing to record or report, because the gate is never off.
- **Cons:**
  - A personal CTF lab needs a fabricated authorization record, which teaches users to forge the very
    document the gate trusts.
  - Users who find the gate unusable may uninstall the kernel or patch the hook, losing all evidence.
- **Cost:** build: as the M34 gate without the D1 path · run: none extra · reverse: loosening later
  needs this same decision anyway.

### Option C — Never bypassed by overrides; disabled only by one explicit, reasoned key that is recorded and reported (D1)

`overrideStatus`, `activeOverride` and every `enforcement` value are ignored by this gate. One key in
`.emberdoor/config.json`, `"testAuthorizationGate": { "disabled": true, "reason": "…", "since": "YYYY-MM-DD" }`,
disables it, and only when `reason` is non-empty; otherwise the gate stays on. While disabled, the
gate appends one row per offensive-category command to `.emberdoor/audit/actions.jsonl` with
`testAuthorizationGate: "disabled"`, the reason and the category, and `emberdoor doctor` and `session-start`
report the disabled state each time. Re-enabling is deleting the key or setting `disabled: false`.

- **Pros:**
  - No override path opens the gate (D1), and the lab case is served honestly (D4).
  - A disabled gate is never silent: it is recorded per command and announced per session (D2, D3).
- **Cons:**
  - While disabled, the gate records but does not block.
  - One more configuration key, audit path, doctor line and session-start line to build and test.
- **Cost:** build: the M34 gate plus the D1 path and its tests · run: one audit row per
  offensive-category command while disabled · reverse: removing the key later is Option B.

## Scoring

Scores 0–5 are the author's assessment. 4 and 5 carry an evidence pointer.

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 40 | 0 | 3 | 3 |
| D2 | 25 | 1 | 3 | 3 |
| D3 | 20 | 1 | 3 | 3 |
| D4 | 15 | 4 | 0 | 3 |
| **Weighted total** | **100** | **105** | **255** | **300** |

Evidence: D4/A: the override path exists and works today (`plugins/emberdoor-core/lib/emberdoor.mjs:915`,
`overrideStatus`; `guard-bash.mjs:180`). B and C score 3, not higher, on D1–D3 because the gate is
not built yet; the M34 exit tests listed below are the spike. A scores 0 on D1 because an override
opens the gate by construction.

**Sensitivity:** moving the top weight (40, Safety D1) to the runner-up (25, Security D2) leaves
C 300, B 255, A 120: the winner does not change. Lowering every unevidenced non-zero score by one
gives C 200, B 170, A 60: the winner does not change. B and C are not within 10% (B is 85% of C),
but the whole gap is D4: with Flexibility at weight 0 they tie. This is therefore a values decision
about whether an isolated lab may opt out, and the maintainer took it explicitly as D1.

## Decision outcome

<!-- adr.v1: decision -->

We will make the test-authorization gate ignore every override and enforcement level and allow it to be
disabled only by one explicit `testAuthorizationGate` key with a non-empty reason, with every
offensive-category command recorded and the disabled state reported by `emberdoor doctor` and
`session-start`, because no override may open any of the 6 offensive categories (D1) while an
isolated lab still needs one honest way to opt out (D4).

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- D1: from M34, a test proves that an unexpired `overrides.json` entry and `enforcement: warn` or
  `off` change nothing.
- D2: while disabled, each offensive-category run writes one audit row carrying the reason.
- D3: `emberdoor doctor` prints a line of the form `test-authorization gate DISABLED: REASON (since DATE, N
  runs recorded)`, and `session-start` announces it in every session.

**Negative**

- We accept Safety at "records but does not block while explicitly disabled" in exchange for
  Flexibility at "one honest, reasoned opt-out for isolated labs".
- The test-authorization gate behaves differently from every other Emberdoor gate, so `enforcement: off` no
  longer means "all gates off"; the docs must say so.
- More to build and test in M34: the key, the audit rows, the doctor line and the session-start line.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| A project disables the gate with a throwaway reason and forgets it | `emberdoor doctor` shows the disabled line with a growing run count and an old `since` date | the line is shown every session; reviewers check `.emberdoor/config.json` | maintainer |
| A later change routes the gate through `activeOverride` or `overrideStatus` | the fitness function below fails | keep the grep and the M34 override test in CI | maintainer |
| A renamed binary or a script wrapper evades a command-word match | an offensive run with no ledger row | stated in the hook header as a known limit (§4.6); the gate is a seatbelt, not a legal control | maintainer |

## Fitness function

The check that fails when this decision is silently violated (run from the repository root). It
holds today and keeps holding after M34:

```bash
test -z "$(find plugins -name guard-test-authorization.mjs ! -path 'plugins/emberdoor-core/hooks/*')" \
  && ! grep -nE 'activeOverride|overrideStatus' plugins/emberdoor-core/hooks/guard-test-authorization.mjs 2>/dev/null
```

The first line fails if the gate appears anywhere outside the kernel. The second fails if the hook
ever consults the override machinery. Before M34 the hook does not exist, so the second line passes
trivially; that is expected, not evidence that the decision is implemented. From M34, the D1 tests
listed in M34's exit criteria (empty or missing `reason` still denies; each run while disabled writes
one audit row; `doctor` prints the disabled line with the run count; `session-start` announces it;
an override and `enforcement: warn` / `off` change nothing) run under
`node --test 'plugins/*/test/*.test.mjs'`, and they are the full fitness function.

Wired into: not yet in CI. Failure means: move the gate back into `emberdoor-core` and remove every
override lookup from it; if the behaviour should change, supersede this ADR instead.

## Implementation notes

- Affected components (M34): `plugins/emberdoor-core/hooks/guard-test-authorization.mjs`, the `test-authorization.v1`
  schema, `.emberdoor/config.json` (`testAuthorizationGate`), `.emberdoor/audit/actions.jsonl`, `emberdoor doctor`,
  `session-start`.
- Migration/rollout: M34 (`0.4.1`), after M05 (PowerShell gate) and M10 (stdlib parsers).
- Exit path if we are wrong: a superseding ADR; removing the key returns the gate to Option B, the
  stricter state.

## Related

- Supersedes / superseded by: —
- Depends on: ADR-0002 (the gate lives in the kernel, not in `emberdoor-security`)
- Requirements: `ROADMAP.md` §4.6, M34, decision D1 in §7.2
- Memory fact: none written for this ADR yet; related fact-0009 and fact-0013
