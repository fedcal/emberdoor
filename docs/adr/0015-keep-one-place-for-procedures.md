# 0015. Keep one place for procedures: a runbook is the SOP

<!-- adr.v1: number + title -->

- **Status:** proposed
- **Date:** 2026-12-31
- **Deciders:** maintainer
- **Decision class:** two-way door (no contract changes; the registers are project files)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the first user with more than one person who keeps procedures

## Context

<!-- adr.v1: context -->

M33 asks where business processes and their procedures live. The [brief](../research/business-operations.md) finds the same needs in every
source it could read: one named person for each process, the text at hand where the work is done, a day to review it, and a way to withdraw
it. No practitioner was asked, and the ISO standards were not read.

What exists already: runbooks in `.emberdoor/runbooks/` (memory tier T2), with `trigger`, `owner` and `lastVerified`; the registers
`processes` and `process-steps` in `emberdoor-business`; `review-due.mjs`, which reads dates to review.

Fixed, not decided here: `AUTHORING.md` section 3 allows no fifth memory tier; the kernel has no runtime dependencies.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | Somebody looks for how a task is done → one place holds the text, never two that can disagree | Maintainability | 40 |
| D2 | A review day passes → one command names it | Reliability | 30 |
| D3 | A person who does not program keeps a process → no new format to learn for the text | Usability | 20 |
| D4 | Emberdoor maintains it → no new plugin, schema or agent | Maintainability | 10 |

## Considered options

<!-- adr.v1: options[] -->

### Option A — A runbook is the SOP, and the register points at it

`processes` holds who answers, how often, the review day and the path of the runbook. The steps to follow are only in the runbook.
Against it: the word "runbook" is an engineer's word, and `process-steps` also lists steps, as a map of where time goes.

### Option B — A separate SOP store in `emberdoor-business`

A folder `sops/` with its own format, approval and version fields. It speaks the language of quality managers. Against it: the same procedure
would be written twice, once for agents and once for people, and it is a fifth tier in all but name.

### Option C — Ship nothing, and leave procedures to other tools

Nothing to maintain. Against it: the check exists and has fixtures since 2026-12-25, and the owner and the review day would be lost.

## Scoring

From 0 to 5, by the author of this record. These are judgements, not measurements.

| Driver | Weight | A | B | C |
|---|---|---|---|---|
| D1 | 40 | 5 | 1 | 2 |
| D2 | 30 | 5 | 4 | 0 |
| D3 | 20 | 3 | 4 | 3 |
| D4 | 10 | 5 | 1 | 5 |
| Total of 500 | | **460** | 250 | 190 |

## Decision outcome

<!-- adr.v1: decision -->

Proposed: **option A**. The home is `emberdoor-business`. An Emberdoor runbook is an SOP. A process points at it. Review days of the register
are read by `review-due.mjs`. There is no SOP format, no fifth tier and no new agent.

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

- **Good:** one text for each procedure, read by people and by agents. A frequent process with no runbook is reported.
- **Bad:** there is no approval step and no record of deviations. A company under a rule such as 21 CFR 211.100 needs both, and Emberdoor does
  not claim to give them. A plugin for management systems (`emberdoor-standards`) is the place to look at that.
- **Risk:** a review day says that somebody looked, not that the steps ran. `lastVerified` in the runbook is the day it was really followed,
  and the two must not be mixed.

## Fitness function

- `node --test plugins/emberdoor-business/test/process-registers.test.mjs plugins/emberdoor-business/test/department.test.mjs`: a frequent
  process with no runbook exits 1, and a review day that passed is named.
- No file under `plugins/` creates a folder for procedures other than `runbooks/`.

## Related

- `ROADMAP.md`, M33; [business operations brief](../research/business-operations.md); `AUTHORING.md` section 3
