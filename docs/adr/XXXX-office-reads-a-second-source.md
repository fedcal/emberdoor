# XXXX. The agent office reads a second source, and every view shares one state

<!-- adr.v1: number + title. The integrator gives the number. -->

- **Status:** proposed
- **Date:** 2026-12-31
- **Deciders:** maintainer
- **Decision class:** two-way door (the panels can be removed without touching the record)
- **Supersedes:** the words "one event stream" of decision D5 in `ROADMAP.md`, M66, for the panels only
- **Superseded by:** —
- **Review by:** when the desktop application is joined to the same format

## Context

<!-- adr.v1: context -->

Decision D5 gave the office one source, the record that its own hooks write. REQ-ECCP-020 to 022 ask for things
that record cannot hold: which gate stopped whom, tokens and cost, handoffs. Emberdoor already writes them in the
state folder of the project. REQ-ECCP-020 says that a second source must be recorded as a revision of D5, not assumed.

The kernel already stamps each gate event with the session, the kind of agent and the identifier of the call.

## Decision drivers

<!-- adr.v1: drivers -->

The weights are the author's assumption; no one has confirmed them. They add up to 100.

| Driver | Measure | ISO/IEC 25010:2023 | Weight |
|---|---|---|---|
| No private text reaches a screen | 0 markers of the fixtures on the page, in the pane or in an export | Security | 35 |
| Every view says the same | 0 differences between reducer, page and pane on one session | Functional suitability | 25 |
| An event is seen soon | p95 from hook to screen 2 s or less | Performance efficiency | 10 |
| The hooks stay as light as they are | 0 new hooks, 0 new fields in the record | Maintainability | 15 |
| A missing source is not a zero | 0 figures shown for a source that is absent | Reliability | 15 |

Compatibility, interaction capability, flexibility and safety were considered and weigh 0 here.

## Options

<!-- adr.v1: options -->

| Option | What differs | Security | Suitability | Speed | Upkeep | Reliability | Total |
|---|---|---|---|---|---|---|---|
| A. Extend what exists: no panels | one source; the user does not see the gates | 5 | 0 | 5 | 5 | 3 | 345 |
| B. The hooks of the office also record gates and tokens | one source, two writers of the same fact | 3 | 3 | 3 | 1 | 3 | 270 |
| C. The views read the project's files too, through a closed list of fields | two sources, each with one writer, joined by the call | 4 | 4 | 5 | 4 | 4 | 410 |

Evidence for the scores of 4 and 5 of option C: `plugins/emberdoor-office/test/panels.test.mjs`, `pane.test.ts`,
`page.test.mjs` (65 to 319 ms at p95 over several runs on macOS, the slowest on a busy machine). Option A keeps what `v0.3.9` does.

**Sensitivity.** With the highest weight moved to functional suitability, C still wins (410 to 295 for A). With each
score of 3 lowered by one, C still wins (410 to 330). B would cost about as much to build and more to undo, because a
wider record is harder to take back than a panel.

## Decision

<!-- adr.v1: decision -->

Option C. The office keeps its record as it is. The page and the pane also read, and never write, four things of the
project they were opened for: the metrics, the blackboard, the count of lessons, and the user's own price list.
`lib/project.mjs` holds the closed list of fields. A gate is put on a desk by the identifier of the call; without it, by
the kind of agent, and only when one agent fits.

All views import the same modules for the state, the floor and the words. None has a state of its own.

## Consequences

<!-- adr.v1: consequences -->

- **Positive:** the office shows what Emberdoor stopped; no hook was added; a view cannot disagree with another.
- **Negative:** we accept maintainability at a lower level (the office now depends on the shape of files another plugin
  writes) in exchange for functional suitability at a higher one. The panels exist only for the project the page
  was opened for.
- **Risks:** the kernel renames a metric and a panel goes silent. Signal: `panels.test.mjs` uses lines shaped as the kernel
  writes them today, but does not call the kernel, so a rename there is not caught. Exposure: a panel that says "not
  measured", never a wrong figure.

## Fitness function

```bash
node --test plugins/emberdoor-office/test/panels.test.mjs plugins/emberdoor-office/test/pane-calls.test.mjs
```

It fails when a private text gets through, when a view stops sharing the state, or when the pane asks Claude Code for
anything outside its list.
