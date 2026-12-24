---
title: Gate reference
description: "One page per Foundry gate: when it fires, what it decides, how to configure or override it, and what it does not catch."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

Each page below is generated from `hooks.json`, `guard-bash.mjs`, `lib/secrets.mjs` and `gates-prose.mjs` by `site/scripts/gen-gates.mjs`; the example output is captured from the real hook. The concept page [Gates](/foundry/en/concepts/gates/) explains how they fit together.

| Gate | Hook | Decision |
|---|---|---|
| [`foundry-config-write`](/foundry/en/reference/gates/foundry-config-write/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`rm-recursive-force`](/foundry/en/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`git-push-force`](/foundry/en/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`git-reset-hard-remote`](/foundry/en/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`git-clean-force`](/foundry/en/reference/gates/git-clean-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`db-drop`](/foundry/en/reference/gates/db-drop/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`chmod-777`](/foundry/en/reference/gates/chmod-777/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`curl-pipe-shell`](/foundry/en/reference/gates/curl-pipe-shell/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`history-rewrite`](/foundry/en/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`command-too-long`](/foundry/en/reference/gates/command-too-long/) | `guard-bash.mjs` | deny |
| [`skill-shell-command`](/foundry/en/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny at `gate` and at `warn` |
| [`unreadable-input`](/foundry/en/reference/gates/unreadable-input/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | deny at `gate` and at `warn` |
| [`secrets`](/foundry/en/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny at `gate` and at `warn` |
| [`protected-path`](/foundry/en/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask at `gate` and at `warn` |
| [`person-decision`](/foundry/en/reference/gates/person-decision/) | `guard-bash.mjs` | ask at `gate` and at `warn` |
| [`read-before-write`](/foundry/en/reference/gates/read-before-write/) | `guard-write.mjs` | ask at `gate` and at `warn` |
| [`foundry-config`](/foundry/en/reference/gates/foundry-config/) | `guard-write.mjs` | ask at `gate` and at `warn` |
| [`verify-before-claiming`](/foundry/en/reference/gates/verify-before-claiming/) | `stop-verify.mjs` | block (strike-check: add context at `warn`) |
| [`subagent-firewall`](/foundry/en/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block (strike-check: add context at `warn`) |
| [`connector`](/foundry/en/reference/gates/connector/) | `connector-gate.mjs` | ask at `gate` and at `warn`; deny under `scale: enterprise` without an approver |
| [`strike-check`](/foundry/en/reference/gates/strike-check/) | `strike-check.mjs` | block (strike-check: add context at `warn`) |
