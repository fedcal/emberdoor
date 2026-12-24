---
title: Why Emberdoor
description: Why Emberdoor enforces rules with hooks and schemas instead of prompts, how that relates to other plugins, and what is and is not measured.
sidebar:
  order: 4
last_reviewed: "2026-12-24"
---

This page answers one question: why enforce rules with hooks instead of asking for them in a
prompt. For what the enforcement cannot do, read [Limits](/en/start/limits/).

## The position

A prompt asks the model to follow a rule. Claude Code users report that a mandatory `CLAUDE.md`
rule does not reliably suppress the behaviour it names
([anthropics/claude-code#65961](https://github.com/anthropics/claude-code/issues/65961)). A hook
runs whether or not the model remembers the rule.

Emberdoor applies a fixed set of rules this way. A `Stop` hook denies a short list of English
phrases, such as "all tests pass", when no check it knows passed in that turn, and records what ran in a receipt. `blackboard_write` rejects a handoff between
agents that fails its versioned JSON Schema. Emberdoor does not enforce arbitrary text from your
`CLAUDE.md`; [Limits](/en/start/limits/) lists the rules and where each stops.

This is a claim about mechanism. It is not a claim that sessions produce better work.

## When a prompt is enough

A prompt or a methodology is enough when you have watched the agent follow the rule in your own sessions every time, and a miss costs little. If a skipped test costs more than a re-run, or you have seen the rule ignored, a hook is the right tool. Writing your own 30-line `Stop` hook is also valid, and the completion gate alone is that. The claim phrases it refuses by default are: `all tests pass`, `tests are passing`, `everything works`, `it works now`, `fixed the bug`, `fixed the issue`, `build is green`, `build green`, `build is passing`, `build passing`, `verified and working`, `verified and passing`, `verified that it works`, `verified that they pass`, `verified that everything works`, `ready to merge`, `ready to ship`, `ready to deploy`, `fully working` and `done and tested`. Emberdoor's value is the set: gates, contracts and governed memory that work together.

## How it relates to superpowers and ECC

Emberdoor has adopted the capabilities of superpowers as its own requirements, and most are not built yet; the requirement-by-requirement comparison is on [Emberdoor and superpowers](/en/project/emberdoor-and-superpowers/).

[ECC](https://github.com/affaan-m/ECC) is a larger harness pack with a bigger catalogue and
adapters for other tools. If you need Cursor, Codex or Gemini CLI, or a catalogue to copy from,
use ECC. Emberdoor targets Claude Code only. This page cites no competitor figures, because they go
stale; read each project's repository for its current numbers.

## What is measured, and what is not

Measured:

- Asset counts and review dates on this site. `node scripts/validate-assets.mjs` fails when a
  figure drifts.
- The machinery. The repository's test suite held 5218 passing tests and 0 failures on 2026-12-24
  (`node --test 'plugins/*/test/*.test.mjs'`, macOS). That says the gates do what they are coded to
  do. It says nothing about whether they help.
- CI runs on Linux, Windows and macOS (`.github/workflows/validate.yml`).

Not measured, as of 2026-12-05:

- Task outcomes. No run compares an Emberdoor session with a session without it. The outcome
  evaluation is designed and has not been run. This is the strongest argument against Emberdoor.
- Adoption. No outside user has been measured.
- The quickstart's "ten minutes" on a clean machine for each operating system.

## Weaknesses

- One maintainer, so the bus factor is one.
- Adoption is unproven.
- Emberdoor is not in Anthropic's official directory, so installation takes a marketplace add.
- A larger surface to maintain than a small methodology, while Claude Code's plugin schema keeps
  changing.

## Next

[Install it](/en/start/installation/), or read the [quickstart](/en/start/quickstart/).
