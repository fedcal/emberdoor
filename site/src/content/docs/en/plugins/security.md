---
title: foundry-security
description: "Defensive security operations: the alert queue, vulnerability triage, and the written permission for an active security test."
sidebar:
  order: 11
last_reviewed: "2026-12-24"
---

`foundry-security` is `incubating` and off by default. It holds three things: the alert queue, the triage of reported
vulnerabilities, and the written permission without which no active test is prepared. It contains no offensive tool and
no offensive skill.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-security@foundry
/plugin enable foundry-security@foundry
```
<!-- gen:enable:end -->

## Triage your alerts

Run `/foundry-security:triage-alerts` with the alerts you saved or pasted. Each alert ends as `true-positive`,
`benign-true-positive`, `false-positive`, `duplicate` or `escalated`, with one line saying what was looked at.

First choose three limits under `security.alertQueue` in your project configuration: `maxOpenAgeHours`,
`maxFalsePositives` and `escalationMaxHours`. There is no default. Then:

```bash
foundry.mjs register check alert-queue
```

| Finding | Meaning |
|---|---|
| `open-too-long` | no disposition within your limit |
| `disposed-without-evidence` | closed with nothing that says why |
| `rule-needs-tuning` | the same rule was a false positive more often than your limit, with no change recorded |
| `escalation-incomplete` | missing who has it, what is affected, what was collected or what was not done |
| `escalation-unanswered` | escalated longer ago than your limit, with no incident record and not closed |

The check exits 0 when clean, 1 with findings and 2 when it cannot measure.

## Sort reported vulnerabilities

A scanner report or a provider notice lists many entries. `/foundry-security:triage-vulnerabilities` puts each one in one
of three groups: can be reached, nobody knows yet, cannot be reached. The last one needs evidence, a reason and a day to
look again; when the evidence is gone or the day has passed, the row counts as "nobody knows yet".

It covers hosts, operating-system packages and edge devices. Dependencies of your own code belong to the
`supply-chain-guardian` agent of `foundry-dev`.

You download two public lists and record each copy, with the last day you trust it, in the register
`vulnerability-snapshots`. Nothing is downloaded for you:

- [KEV](https://www.cisa.gov/known-exploited-vulnerabilities-catalog), the CISA catalogue of vulnerabilities known to be
  exploited, as JSON;
- [EPSS](https://www.first.org/epss/data), the FIRST estimate of the probability of exploitation in the next 30 days, as
  CSV, packed or not.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/triage-vulnerabilities.mjs"
```

| Exit | Meaning |
|---|---|
| `0` | each row has an answer with evidence, or a person and a day for finding it |
| `1` | findings, for example `answer-without-evidence`, `nobody-has-it`, `exploited-and-nobody-looked` |
| `2` | could not measure: no rows, or a list that is absent, past its day, cut or unreadable |

Rows are ordered by known exploitation, public exposure and EPSS probability. The CVSS score is printed with its suffix
(`CVSS-B` when it has none) and changes neither the order nor the severity: a person writes the severity and says what
it rests on. With `--json` you also get a `finding.v1` for each reachable row still open.

## Record the permission for an active test

Before anybody prepares a scan or a penetration test, run `/foundry-security:authorise-security-test`. It copies the
signed document into the register `test-authorisations` and the planned test into `security-tests`, then compares them:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-test-authorisation.mjs" --test test-1
```

| Exit | Meaning |
|---|---|
| `0` | the permission covers this test. It prints when to stop and whom to call |
| `1` | not covered, with every reason |
| `2` | could not measure: no permission, no planned test, an unreadable file. It is not a permission |

A test is covered only when all of this holds:

- the permission is in force, its window is not over, and the whole test is inside the window, the allowed days and the
  allowed hours of the place;
- the signed file is there and has the recorded `sha256`;
- the activity is one the document names;
- every target is inside something written in scope and touches nothing written out of scope;
- the owner, the tester and the emergency contact are recorded, with the rule that stops the test and, for hosted
  systems, what the provider said.

Targets are addresses, blocks, full host names or web addresses. A wildcard, a range or a path that can be read in two
ways is refused. Names are never looked up: when a target is a name and an exclusion is an address, the check asks you to
ask the owner. The time is that of your computer, and there is no option to judge at another time.

The check runs when you or the skill call it. It does not stop a command somebody types without it. It does not say that
the signature is genuine, that the signer had the right to sign, or that a test is lawful: a person reads the document,
and a lawyer where needed.

These registers name people and say where systems are weak: keep `.foundry/registers/` out of git, as
[Registers](/foundry/en/reference/registers/) explains.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|

| Agent | Use it when | Writes |
|---|---|---|
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `authorise-security-test` | `/foundry-security:authorise-security-test` (no arguments) | `/foundry-security:authorise-security-test` |
| `triage-alerts` | `/foundry-security:triage-alerts` (no arguments) | `/foundry-security:triage-alerts` |
| `triage-vulnerabilities` | `/foundry-security:triage-vulnerabilities` (no arguments) | `/foundry-security:triage-vulnerabilities` |

| Skill | Use it when | Input → output |
|---|---|---|
| `authorise-security-test` | Use before anybody prepares a scan, a penetration test or any test that touches a running system, and when someone asks "may we test this". Without a covered test it stops. It prepares no test, runs none and contacts nothing. Not for reviewing source code or saved files, which need no permission. | signed document, planned test -> test-authorisations and security-tests registers, covered or not with reasons |
| `triage-alerts` | Use when alerts arrive and nobody can tell the ignored ones from the judged ones. Defensive only, it reads saved alerts and logs, changes nothing and probes nothing. Not for writing detection rules or running an incident. | saved alerts -> alert-queue register, escalations as handoffs |
| `triage-vulnerabilities` | Use when a scanner report, a provider notice or an advisory arrives and nobody can tell which entries matter. It scans nothing, downloads nothing and changes no machine. Not for dependencies of your own code, which foundry-dev's supply-chain-guardian triages. | saved vulnerability report, saved KEV and EPSS lists -> vulnerabilities register, three groups, finding.v1 for what can be reached |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `authorise-security-test` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)` |  | no |
| `triage-alerts` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `mcp:blackboard_write`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)` |  | no |
| `triage-vulnerabilities` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs`, `register`, `show`, `*)`, `Bash(foundry.mjs`, `register`, `check`, `*)`, `Bash(foundry.mjs`, `register`, `example`, `*)` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Never

It never claims that a system is secure, monitored or free of compromise. A clean check does not say a disposition
is correct or that every alert reached the queue. It never scans, tests or contacts a machine, and never writes or signs
a permission.

Not there yet: a gate that stops an offensive command outside a written permission, incident clocks and evidence
preservation, detection rules, the security programme plan, the cloud posture check, hunt and tabletop records, the purple loop and
the cryptographic inventory.
