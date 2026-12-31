---
title: Mission and vision
description: Why Emberdoor exists, how its departments work together, the aim it holds, what would show it works, and what it is not. No result has been measured yet.
sidebar:
  order: 2
last_reviewed: "2026-12-08"
---

## Mission

Emberdoor was born as a framework that reproduces all the departments of a large IT consulting company, the technical, economic, social and other departments, and makes them communicate with one another to develop and strengthen personal projects. It is built on Claude and integrates ideas from other plugins.

## What the mission means in practice

Each department is a plugin with its own agents and skills. Today's departments are listed on [About Emberdoor](/en/project/). Four mechanisms make them work as one organisation instead of unrelated tool sets:

- **Contracts.** An agent hands work to another as an artifact checked against a versioned JSON Schema. An artifact that fails the schema is not written. See [Contracts](/en/concepts/contracts/).
- **Handoffs and the blackboard.** Agents exchange short summaries and put the full artifact on a shared blackboard, one directory per wave of work. See [Orchestration](/en/concepts/orchestration/).
- **Governed memory.** Decisions, conventions and facts are stored with a type, a source and an expiry, and only an index is loaded into each session. See [Memory](/en/concepts/memory/).
- **Gates.** Hooks deny "all tests pass" and a few phrases like it when no check passed. A department's work counts only after the gates let it through. See [Gates](/en/concepts/gates/).

The roadmap sets the long-term scope wider than what exists: every stack, servers, offensive and defensive security, every company department and the standards bodies. More departments of that scope are planned and not built, and they wait on the validation track described below.

## Vision

The aim is the framework that makes every project stronger.

This is an aim, not a result. No outcome has been measured: the outcome evaluation, milestone M84, has not run, and until it does Emberdoor claims mechanisms only (decision D22). A mechanism claim says what a hook does. It does not say that the work is better.

## What would show this is working

The roadmap pre-registers its tests before any data exists. Each has a confirm band, a kill band and an inconclusive band, and may change only before its first datum.

| Test | What it asks |
|---|---|
| V1 | Do ten Claude Code users volunteer, unprompted, a rule the agent ignored or a "done" with no passing test? |
| V2 | Do they restate the headline as "it enforces my rules" when shown it cold? |
| V3 | Do five external people see a gate fire, or `emberdoor doctor` pass, within 30 minutes of installing from the README alone? |
| V4 | Are three of those five still enabled after 14 days, with a gate fire in real use? |
| V5 | Can fewer than two first-party or third-party plugins sign the same headline, slot by slot? |
| V6 | Does the outcome run (M84) produce a published verdict, and is Emberdoor no worse than plain Claude Code on every stratum? |
| V7 | Do the gates deny at least 80% of 30 realistic completion-claim phrasings? |
| V8 | Do the Bash rules block at least 90% of a 50-command bypass corpus? |
| V9 | Does Emberdoor prevent at least 90% of the mechanisable CLAUDE.md rules that plain Claude Code ignores? |
| V10 | Are at least 95% of shell-write forms judged like Write and Edit? |
| V11 | Does attention reach 5 stars and 2 external issues or discussions within 14 days of a distribution event? |
| V12 | Does the showcase set stay within its published token budget? |

Track E is the second source: nine items of real-world evidence, such as practitioner reviews, that the maintainer cannot produce alone. One of the nine is met.

As of 2026-12-08 none of the twelve tests had produced a result. V8 has one since 2026-12-31: the Bash rules refused, or asked about, 30 of 50 disguised destructive commands, 60% (95% interval 46% to 72%). That is under the 70% line set before the test, so Emberdoor no longer gives security as a reason to choose it (`ROADMAP.md`, decision D169). On 2026-12-05 the roadmap recorded no observed users, so V1 to V4 have no data to read. The sources are `ROADMAP.md` section 5.13.1 for V1 to V12 and section 5.9 for Track E.

## What Emberdoor is not

- Not a tool for Cursor, Codex, Gemini CLI or Copilot. It targets Claude Code only, and multi-harness support is deferred until `1.0.0` has shipped and external issues ask for it.
- Not a sandbox or a certified control. Hooks are a seatbelt.
- Not a project with more than one maintainer.
- Not proof that sessions produce better work.
- Not a source of legal rulings, compliance certificates or payroll computation. The roadmap defers payroll, physical penetration testing and a hosted dashboard, each with a stated reason.
- Not a system that turns the text of your `CLAUDE.md` into rules. It enforces its own gates.

The first four items come from the README's "not for" list. The rest come from the roadmap's "Not now" table, section 9, reproduced on the [roadmap page](/en/project/roadmap/#not-now).
