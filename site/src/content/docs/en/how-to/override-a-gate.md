---
title: Override or disable a gate
description: Allow one blocked command, path or write with an expiring override, or switch a gate off with its own setting, and what each choice leaves unprotected.
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

Use this page when a Foundry gate blocked something you need to do. Pick the narrowest option that
works. To find which gate fired, search the message in [Troubleshoot a Foundry error](/foundry/en/how-to/troubleshooting/).

Prerequisites: a project with `.foundry/` (run `foundry init`), and a text editor. You make every
change below yourself. Foundry's `foundry-config-write` rule blocks Claude from writing
`.foundry/config.json`, `overrides.json`, `approvals.json` and `rules.json` through Bash, and the write gate
escalates an Edit of them to you as a prompt.

## Choose an option

| Goal | Option |
|---|---|
| Allow one kind of blocked Bash or PowerShell command | [Add an expiring override](#add-an-expiring-override) with the rule id |
| Allow writes to a protected path | override id `protected-path`, or remove the glob from `protectedPaths` |
| Allow a first write to a file the session never read | override id `read-before-write`, or `readBeforeWrite: false` |
| Stop scanning for secrets | `secretScan: false` (no override exists) |
| Stop the completion-claim check | `verifyOnStop: false` (no override exists) |
| Allow larger subagent returns | raise `handoffSummaryTokenBudget` (default `300`) |
| Stop the connector gate | `connectors.gate: false` |
| Release one of your own rules | override id `rule:<id>`, or change `.foundry/rules.json` |
| Soften Bash denials to prompts | `enforcement: "warn"` |
| Switch off the gates | `enforcement: "off"` |

## Add an expiring override

Overridable ids are eight of the nine Bash rules (`rm-recursive-force`,
`git-push-force`, `git-reset-hard-remote`, `git-clean-force`, `db-drop`, `chmod-777`,
`curl-pipe-shell`, `history-rewrite`) plus `protected-path`, `read-before-write` and `rule:<id>` for a rule of your own. The ninth,
`foundry-config-write`, has no override: it guards `overrides.json` itself, so an entry naming it
has no effect. Secret
detection, the completion-claim check, the subagent firewall and the connector gate have no override id.

1. Open `.foundry/overrides.json` in your editor. Create it if it does not exist.
2. Add one entry with the id from the block message. All three fields are required in practice:

   ```json
   {"overrides":[{"gate":"git-push-force","reason":"release branch rewrite agreed in #123","expires":"2026-12-31"}]}
   ```

   `expires` is a `YYYY-MM-DD` date. An entry with no `expires` is invalid and is not honoured. An
   entry whose date is before today is expired and not honoured, and `foundry doctor` fails with
   `no expired gate overrides still in the file`.
3. Rerun the blocked command. The gate lets it through. For a Bash rule it also records a
   `gate_override_used` event in `.foundry/metrics/events.jsonl`.
4. Delete the entry when you are done. Nested projects: the override must be active in every
   `.foundry/` directory between the working directory and the top of the policy chain, so an
   override in the inner project alone does not release a gate the outer project enforces.

An override releases the rule for every command that matches it until `expires`, not for one
command. It does not release other rules the same command also matches.

## Change a setting instead

Edit `.foundry/config.json`. A value of the wrong type is ignored with a message from
`foundry doctor`, and the default stays in force.

| Key | Type | Default | Effect |
|---|---|---|---|
| `enforcement` | `"gate"`, `"warn"`, `"off"` | `"gate"` | `warn` turns Bash rule denials into prompts; it still denies secret writes and does not touch the completion check or the firewall. `off` disables the Bash rules, the write gate (secrets, protected paths, read-before-write), the completion check, the subagent firewall and the connector gate. |
| `secretScan` | boolean | `true` | `false` turns every secret detector off. |
| `verifyOnStop` | boolean | `true` | `false` turns the completion-claim check off. |
| `readBeforeWrite` | boolean | `true` | `false` turns the read-before-write escalation off. |
| `protectedPaths` | array of globs | about 40 built-in globs | Replace the list. A profile can add but never remove defaults. |
| `handoffSummaryTokenBudget` | positive number | `300` | A subagent reply above three times this value is rejected. |
| `connectors.gate` | boolean | on when absent | `false` switches the connector gate off. |
| `lateralStrike` | `"off"`, `"warn"`, `"block"` | `"off"` | Strike check mode. It acts only with `lateral.enabled: true`, and `enforcement: "off"` does not switch it off. |

## What each choice leaves unprotected

- An override or `off` makes the matching pattern checks stop. They were pattern matches on command
  text to begin with; see [Limits](/foundry/en/start/limits/).
- `enforcement: "off"` also silences the subagent firewall and the connector gate, which a reader
  of the name "enforcement" might not expect.
- `secretScan: false` removes the only credential check on Write and Edit.

## Verify

Run `foundry doctor`. Check that `no expired gate overrides still in the file` and
`every setting in config.json has the right type` pass; it exits `0` only when every check passes.
