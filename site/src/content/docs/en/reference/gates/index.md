---
title: Gate reference
description: "One page per Emberdoor gate: when it fires, what it decides, how to configure or override it, and what it does not catch."
sidebar:
  order: 1
last_reviewed: "2026-12-31"
---

Each page below is generated from `hooks.json`, `guard-bash.mjs`, `lib/secrets.mjs` and `gates-prose.mjs` by `site/scripts/gen-gates.mjs`; the example output is captured from the real hook. The concept page [Gates](/en/concepts/gates/) explains how they fit together.

| Gate | Hook | Decision |
|---|---|---|
| [`emberdoor-config-write`](/en/reference/gates/emberdoor-config-write/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`rm-recursive-force`](/en/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`git-push-force`](/en/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`git-reset-hard-remote`](/en/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`git-clean-force`](/en/reference/gates/git-clean-force/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`db-drop`](/en/reference/gates/db-drop/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`chmod-777`](/en/reference/gates/chmod-777/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`curl-pipe-shell`](/en/reference/gates/curl-pipe-shell/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`history-rewrite`](/en/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; at `warn` ask (a skill-injected command: deny) |
| [`command-too-long`](/en/reference/gates/command-too-long/) | `guard-bash.mjs` | deny |
| [`skill-shell-command`](/en/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny at `gate` and at `warn` |
| [`unreadable-input`](/en/reference/gates/unreadable-input/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | deny at `gate` and at `warn` |
| [`secrets`](/en/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny at `gate` and at `warn` |
| [`protected-path`](/en/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask at `gate` and at `warn` |
| [`person-decision`](/en/reference/gates/person-decision/) | `guard-bash.mjs` | ask at `gate` and at `warn` |
| [`git-discard-work`](/en/reference/gates/git-discard-work/) | `guard-bash.mjs` | ask at `gate` and at `warn` (a skill-injected command: deny) |
| [`git-commit-default-branch`](/en/reference/gates/git-commit-default-branch/) | `guard-bash.mjs` | by `defaultBranchCommit`: ask (default) or deny (a skill-injected command: deny) |
| [`project-folder-removal`](/en/reference/gates/project-folder-removal/) | `guard-bash.mjs` | ask at `gate` and at `warn` (a skill-injected command: deny) |
| [`physical-actuation`](/en/reference/gates/physical-actuation/) | `guard-bash.mjs` | ask at every `enforcement` level; deny with `industry.actuation: "deny"` |
| [`protected-data-path`](/en/reference/gates/protected-data-path/) | `guard-read.mjs`, `guard-bash.mjs` | deny |
| [`open-decision`](/en/reference/gates/open-decision/) | `guard-bash.mjs` | ask at `gate` and at `warn` |
| [`read-before-write`](/en/reference/gates/read-before-write/) | `guard-write.mjs` | ask at `gate` and at `warn` |
| [`second-state-folder`](/en/reference/gates/second-state-folder/) | `guard-write.mjs`, `guard-bash.mjs` | deny |
| [`hooks-off`](/en/reference/gates/hooks-off/) | `guard-write.mjs`, `guard-bash.mjs` | ask at `gate` and at `warn` (a skill-injected command: deny) |
| [`emberdoor-config`](/en/reference/gates/emberdoor-config/) | `guard-write.mjs` | ask at `gate` and at `warn` |
| [`verify-before-claiming`](/en/reference/gates/verify-before-claiming/) | `stop-verify.mjs` | block at `gate` and at `warn` |
| [`subagent-firewall`](/en/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block at `gate` and at `warn` |
| [`connector`](/en/reference/gates/connector/) | `connector-gate.mjs` | ask at `gate` and at `warn`; deny under `scale: enterprise` without an approver |
| [`strike-check`](/en/reference/gates/strike-check/) | `strike-check.mjs` | by `lateralStrike`: `block` blocks, `warn` adds context |
