---
title: Riferimento dei gate
description: "Una pagina per ogni gate di Foundry: quando scatta, cosa decide, come configurarlo o aggirarlo e cosa non intercetta."
sidebar:
  order: 1
last_reviewed: "2026-12-24"
---

Ogni pagina qui sotto è generata da `hooks.json`, `guard-bash.mjs`, `lib/secrets.mjs` e `gates-prose.mjs` con `site/scripts/gen-gates.mjs`; l'output dell'esempio è catturato dall'hook reale. La pagina concettuale [Gate](/foundry/it/concepts/gates/) spiega come si compongono.

| Gate | Hook | Decisione |
|---|---|---|
| [`foundry-config-write`](/foundry/it/reference/gates/foundry-config-write/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`rm-recursive-force`](/foundry/it/reference/gates/rm-recursive-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`git-push-force`](/foundry/it/reference/gates/git-push-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`git-reset-hard-remote`](/foundry/it/reference/gates/git-reset-hard-remote/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`git-clean-force`](/foundry/it/reference/gates/git-clean-force/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`db-drop`](/foundry/it/reference/gates/db-drop/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`chmod-777`](/foundry/it/reference/gates/chmod-777/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`curl-pipe-shell`](/foundry/it/reference/gates/curl-pipe-shell/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`history-rewrite`](/foundry/it/reference/gates/history-rewrite/) | `guard-bash.mjs` | deny; con `warn` ask (comando iniettato da una skill: deny) |
| [`command-too-long`](/foundry/it/reference/gates/command-too-long/) | `guard-bash.mjs` | deny |
| [`skill-shell-command`](/foundry/it/reference/gates/skill-shell-command/) | `guard-bash.mjs` | deny con `gate` e con `warn` |
| [`unreadable-input`](/foundry/it/reference/gates/unreadable-input/) | `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs` | deny con `gate` e con `warn` |
| [`secrets`](/foundry/it/reference/gates/secrets/) | `guard-write.mjs`, `guard-bash.mjs` | deny con `gate` e con `warn` |
| [`protected-path`](/foundry/it/reference/gates/protected-path/) | `guard-write.mjs`, `guard-bash.mjs` | ask con `gate` e con `warn` |
| [`person-decision`](/foundry/it/reference/gates/person-decision/) | `guard-bash.mjs` | ask con `gate` e con `warn` |
| [`read-before-write`](/foundry/it/reference/gates/read-before-write/) | `guard-write.mjs` | ask con `gate` e con `warn` |
| [`foundry-config`](/foundry/it/reference/gates/foundry-config/) | `guard-write.mjs` | ask con `gate` e con `warn` |
| [`verify-before-claiming`](/foundry/it/reference/gates/verify-before-claiming/) | `stop-verify.mjs` | block (strike-check: aggiunge contesto con `warn`) |
| [`subagent-firewall`](/foundry/it/reference/gates/subagent-firewall/) | `subagent-firewall.mjs` | block (strike-check: aggiunge contesto con `warn`) |
| [`connector`](/foundry/it/reference/gates/connector/) | `connector-gate.mjs` | ask con `gate` e con `warn`; deny con `scale: enterprise` senza approvatore |
| [`strike-check`](/foundry/it/reference/gates/strike-check/) | `strike-check.mjs` | block (strike-check: aggiunge contesto con `warn`) |
