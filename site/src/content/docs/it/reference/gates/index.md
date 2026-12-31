---
title: Riferimento dei gate
description: "Una pagina per ogni gate di Emberdoor: quando scatta, cosa decide, come configurarlo o aggirarlo e cosa non intercetta."
sidebar:
  order: 1
last_reviewed: "2026-12-31"
---

Ogni pagina qui sotto è generata da `hooks.json`, `guard-bash.mjs`, `lib/secrets.mjs` e `gates-prose.mjs` con `site/scripts/gen-gates.mjs`; l'output dell'esempio è catturato dall'hook reale. La pagina concettuale [Gate](/it/concepts/gates/) spiega come si compongono.

| Gate | Hook | Decisione |
|---|---|---|
| [`emberdoor-config-write`](/it/reference/gates/emberdoor-config-write/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`rm-recursive-force`](/it/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`git-push-force`](/it/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`git-reset-hard-remote`](/it/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`git-clean-force`](/it/reference/gates/git-clean-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`db-drop`](/it/reference/gates/db-drop/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`chmod-777`](/it/reference/gates/chmod-777/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`curl-pipe-shell`](/it/reference/gates/curl-pipe-shell/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`history-rewrite`](/it/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`command-too-long`](/it/reference/gates/command-too-long/) | `guard-bash.mjs` | deny |
| [`skill-shell-command`](/it/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny con `gate` e con `warn` |
| [`unreadable-input`](/it/reference/gates/unreadable-input/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | deny con `gate` e con `warn` |
| [`secrets`](/it/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny con `gate` e con `warn` |
| [`protected-path`](/it/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask con `gate` e con `warn` |
| [`person-decision`](/it/reference/gates/person-decision/) | `guard-bash.mjs` | ask con `gate` e con `warn` |
| [`git-discard-work`](/it/reference/gates/git-discard-work/) | `guard-bash.mjs` | ask con `gate` e con `warn` (comando iniettato da una skill: deny) |
| [`git-commit-default-branch`](/it/reference/gates/git-commit-default-branch/) | `guard-bash.mjs` | secondo `defaultBranchCommit`: ask (predefinito) o deny (comando iniettato da una skill: deny) |
| [`project-folder-removal`](/it/reference/gates/project-folder-removal/) | `guard-bash.mjs` | ask con `gate` e con `warn` (comando iniettato da una skill: deny) |
| [`physical-actuation`](/it/reference/gates/physical-actuation/) | `guard-bash.mjs` | ask a ogni livello di `enforcement`; deny con `industry.actuation: "deny"` |
| [`protected-data-path`](/it/reference/gates/protected-data-path/) | `guard-read.mjs`, `guard-bash.mjs` | deny |
| [`open-decision`](/it/reference/gates/open-decision/) | `guard-bash.mjs` | ask con `gate` e con `warn` |
| [`read-before-write`](/it/reference/gates/read-before-write/) | `guard-write.mjs` | ask con `gate` e con `warn` |
| [`second-state-folder`](/it/reference/gates/second-state-folder/) | `guard-write.mjs`, `guard-bash.mjs` | deny |
| [`hooks-off`](/it/reference/gates/hooks-off/) | `guard-write.mjs`, `guard-bash.mjs` | ask con `gate` e con `warn` (comando iniettato da una skill: deny) |
| [`emberdoor-config`](/it/reference/gates/emberdoor-config/) | `guard-write.mjs` | ask con `gate` e con `warn` |
| [`verify-before-claiming`](/it/reference/gates/verify-before-claiming/) | `stop-verify.mjs` | block con `gate` e con `warn` |
| [`subagent-firewall`](/it/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block con `gate` e con `warn` |
| [`connector`](/it/reference/gates/connector/) | `connector-gate.mjs` | ask con `gate` e con `warn`; deny con `scale: enterprise` senza approvatore |
| [`strike-check`](/it/reference/gates/strike-check/) | `strike-check.mjs` | secondo `lateralStrike`: `block` blocca, `warn` aggiunge contesto |
