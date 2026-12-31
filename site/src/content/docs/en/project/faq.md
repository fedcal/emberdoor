---
title: FAQ
description: Straight answers about production readiness, the maintainer, data, paid versions, cost, language, affiliation, partial installs and turning gates off.
sidebar:
  order: 4
last_reviewed: "2026-12-25"
---

## Is Emberdoor ready for production?

Not yet. Emberdoor is at 0.3.10, which is pre-1.0, and its interfaces can change between releases. One maintainer builds it, no external users are evidenced, and the outcome evaluation has not run, so nothing shows that it improves the work. The gates are a seatbelt, not a sandbox or a certified control. Read [Limits](/en/start/limits/) and [About Emberdoor](/en/project/) before you rely on it.

## What happens if the maintainer stops?

There is no succession plan. Emberdoor has one maintainer, and the roadmap rates the loss of that person as risk R1, "existential": every milestone stops and nobody can review a gate. The licence is Apache-2.0, so anyone may fork the repository. A human-in-the-loop decision plan is not defined yet, and no date is promised. See [Governance](/en/project/governance/).

## Does Emberdoor send any data?

No telemetry: Emberdoor sends its records nowhere. Its plugins reach the network only when a person asks: `jira-read.mjs` reads Jira, `emberdoor delivery check --online` reads GitHub, the latency probe sends requests to the address you give it, `live-verify.mjs`, once you turn it on, asks the hosts you declare, and the page check opens in your browser the address you give it. [A test](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-core/test/published-limits.test.mjs) lists the scripts that use the network. What Emberdoor records stays on your machine, in `.emberdoor/metrics/events.jsonl` and `.emberdoor/audit/`. This covers Emberdoor's own code only: Claude Code, and any tool or connector you ask an agent to use, have their own network behaviour.

## Is there a paid version?

No paid version exists and none is planned.

## Does Emberdoor need another plugin?

No. Emberdoor is self-contained: test-first, debugging, design, planning, review and completion are its own disciplines. They are advice and block nothing; the order of tests is only recorded, at `warn`. How it differs from similar tools is on [Why Emberdoor](/en/start/why-emberdoor/).

## Why are the assets in English when the docs are bilingual?

Because agents and documentation have different readers.

Rule 1 of the authoring contract is *English only in every asset* — agents, skills, hooks,
commands, workflows, code comments. Plugins written by different authors have to behave like
one system, and a mixed-language corpus of agent descriptions makes routing worse: the
`description` field is the retrieval key that decides which agent Claude delegates to.

User-facing documentation is bilingual EN/IT and lives in `site/`, never inside a plugin.
`scripts/validate-assets.mjs` scans every asset for Italian markers and prints a warning when it
finds one, but a warning does not fail the run as CI invokes it — the marker list is a heuristic,
so the check flags rather than blocks, and a reviewer decides. (`--strict` turns every warning into
a failure; the workflow does not pass it.) The split is the one `CONTRIBUTING.md` states: CI
enforces most of the contract mechanically, a reviewer enforces the rest.

## What happened to Foundry?

Emberdoor is the new name of Foundry, from release 0.3.5: same project, maintainer, licence and history. [If you used the earlier name](/en/start/upgrade/).

## How much does it cost?

Emberdoor is free, under Apache-2.0. You pay your own Claude usage, and Emberdoor adds to it: every enabled plugin puts the descriptions of its agents and skills into each session. The [quickstart](/en/start/quickstart/) shows the estimate that `emberdoor tokens` prints. No run compares a session with Emberdoor and one without, so no saving is claimed. Enable only the plugins you use. The table lists what keeps loading small, how models are chosen and how use is measured:

| Mechanism | Effect |
|---|---|
| Index-first memory | Only a 4000-token index is loaded per session; facts, runbooks and artifacts are retrieved on demand |
| Context firewall | A subagent that returns more than three times the 300-token handoff budget is sent back to write an artifact instead |
| Model and effort routing | `haiku`/`low` for extraction and classification, `sonnet`/`medium` for implementation, `opus`/`high` for architecture and analysis |
| Measurement | `emberdoor tokens` and the `token_report` MCP tool print what the configuration costs |

Run `emberdoor tokens` on your own project for a real number. It prints what eager loading would cost
against what index-first costs, and the difference.

Two caveats. Figures are estimated at roughly four characters per token, not tokenizer output — use
`/cost` and `/usage` for billed amounts. And installing plugins you do not need costs discovery
tokens at session start, which is why the `full` profile says in its own description to pick
something narrower for real work.

## Is it affiliated with Anthropic?

No.

Emberdoor is an independent open source project by Federico Calò. It is not affiliated with, endorsed
by, or sponsored by Anthropic. It is a plugin marketplace that runs inside Claude Code; that is the
whole relationship.

## Can I install only one plugin?

Yes — plus the kernel, which comes automatically.

Every vertical declares `"dependencies": [{ "name": "emberdoor-core", "version": "^0.3.0" }]`, so
installing one pulls `emberdoor-core` with it. There is no other coupling: verticals do not depend on
each other.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-legal@emberdoor     # pulls emberdoor-core
```

Installing narrowly is the recommended approach. The kernel on its own — memory, contracts, gates,
CLI — is also useful with zero verticals.

If you want a curated set instead, apply a profile:

```bash
emberdoor profile oss-library
```

## How do I disable a gate?

The step-by-step version, with every setting, type and default, is [Override or disable a gate](/en/how-to/override-a-gate/). Three levels, from narrowest to broadest.

### One rule, temporarily

Add an entry to `.emberdoor/overrides.json`. Every block message tells you the exact shape:

```json
{
  "overrides": [
    { "gate": "git-push-force", "reason": "Rewriting a botched tag on a private fork", "expires": "<YYYY-MM-DD>" }
  ]
}
```

An override with a past `expires` date stops applying on its own. Using one records a
`gate_override_used` metric with your reason, so the decision stays auditable.

Overridable ids: `rm-recursive-force`, `git-push-force`, `git-reset-hard-remote`,
`git-clean-force`, `db-drop`, `chmod-777`, `curl-pipe-shell`, `history-rewrite`,
`git-discard-work`, `git-commit-default-branch`, `protected-path`, `read-before-write`, `growth-claim-substantiation` and `runtime-unsupported`.

### One category, permanently

Edit `.emberdoor/config.json`:

| Want | Change |
|---|---|
| Drop credential scanning | `"secretScan": false` |
| Drop the completion check | `"verifyOnStop": false` |
| Different protected paths | replace `protectedPaths` |
| Allow larger subagent returns | raise `handoffSummaryTokenBudget` |

### Everything

```json
{ "enforcement": "warn" }
```

`warn` turns Bash denials into prompts. It does **not** switch off the context firewall or the
verify-before-claiming gate: those have their own settings, and a level called "warn" should not
silently disable a gate whose own flag says it is on.

```json
{ "enforcement": "off" }
```

`off` disables the Bash rules, the write gate, the completion check, the subagent firewall and the connector gate. Context injection, contract validation and metrics keep running
regardless — they never block anything.

Some gates have no per-rule override by design, among them credential detection (fix the value, or make
the placeholder obviously fake), the context firewall (raise the budget instead) and
verify-before-claiming (set `verifyOnStop: false`). The [Limits](/en/start/limits/) table marks
each rule.

Full details, including every rule and every message, are in
[Hooks and gates](/en/reference/hooks/).

## What if a gate blocks something and I do not understand why?

Every block states the reason and the way out in the same message; the Bash gates also name the
rule id and the override to add. Then run:

```bash
emberdoor doctor
```

It reports expired overrides still sitting in the file, invalid blackboard artifacts, and whether
the memory index is over budget — which covers most of the confusing cases.
