---
title: Security
description: What is in scope for a Foundry security report, what is not, and how to report it.
sidebar:
  order: 2
last_reviewed: "2026-12-24"
---

[`SECURITY.md`](https://github.com/fedcal/foundry/blob/main/SECURITY.md) in the repository is the
authoritative policy. This page summarises it.

## Reporting

Report privately, not in a public issue. Use GitHub's private vulnerability reporting on the
[repository](https://github.com/fedcal/foundry) — the *Security* tab, *Report a vulnerability*.

Include, where you can:

- what an attacker gains;
- the exact steps or the input that triggers it;
- the affected file and version;
- whether it requires the user to already have accepted a tool call.

The last point matters more here than in most projects: Foundry runs inside Claude Code, where the
user is already granting a model the ability to run commands. A report should say what Foundry adds
to that exposure.

## What is in scope

| Area | Examples |
|---|---|
| Guard hooks | A destructive command pattern that bypasses `guard-bash`; a credential format that slips past `guard-write`; a way to make a gate return *allow* when it should deny |
| Path handling | Escaping `.foundry/blackboard/` through a crafted `wave` or `agent` argument to `blackboard_write`; writing outside the project root |
| The MCP server | Reading a file outside the project through `contract_validate`'s `path` argument or a resource URI; crashing the server in a way that disables the gates |
| Contract validation | An artifact that validates but should not, in a way that lets a downstream agent act on unchecked data |
| Overrides | Making an expired override apply, or an override apply to a gate it does not name |
| Worktree preparation | Linking or writing outside the intended worktree |
| Supply chain of this repository | Anything in a workflow under `.github/workflows/` that could execute untrusted input with elevated permissions |

## What is not in scope

- **The behaviour of the model.** Prompt injection against Claude, an agent being talked into a bad
  decision, or a model producing insecure code are Claude Code and model concerns, not Foundry
  vulnerabilities. Report those to Anthropic.
- **Advice quality.** An agent giving a wrong architectural, legal or security recommendation is a
  bug, not a vulnerability. Open a normal issue.
- **Jurisdiction pack accuracy.** Every pack ships with `lastReviewed: null` and unverified
  citations, by design and by declaration. A wrong citation is an accuracy issue; open a normal
  issue with the official text.
- **The gates being bypassable by the user.** `enforcement: off` and `.foundry/overrides.json`
  exist deliberately. A user disabling their own gates is the documented behaviour, not a
  vulnerability.
- **Third-party plugins.** Report those upstream.

## Design decisions relevant to security

Some behaviours look like weaknesses and are deliberate. They are documented so that a report can
be about whether the trade-off is right, rather than about whether it exists.

| Behaviour | Reason |
|---|---|
| The `PreToolUse` gates (`guard-bash`, `guard-write`, `connector-gate`, and `guard-claims` in `foundry-growth`) deny a call whose hook input is unreadable, once `foundry init` has run and the gate is on | They fail closed, because a gate that fails open protects nothing. Other hooks give *no opinion* on unreadable input, so a malformed payload does not stop a session. See [Hooks](/foundry/en/reference/hooks/). |
| The secret and protected-path checks judge writes made by the Write, Edit and NotebookEdit tools, and shell writes only when the command string names the target and the content | A hook receives the command string and nothing else. A write made by a child process (`npm install`, a script, `make`), by another program's inline code or through a variable is not judged. Read-before-write is not applied to shell writes. See [Limits](/foundry/en/start/limits/) and the residual list in [Gates](/foundry/en/concepts/gates/). |
| The gates are a seatbelt, not a sandbox | They match patterns on command text and cannot see child processes. See [Limits](/foundry/en/start/limits/). |
| The `Stop` gate reads the last 64 KiB of the transcript, and up to 4 MiB before it blocks | A bounded read on every turn. A claim whose run lies further back is recorded as could-not-measure, not blocked. |
| The `Stop` gate abstains when the transcript cannot be read | It never blocks on missing evidence: `stop-verify.mjs` gives no opinion if it cannot open `transcript_path`. |
| Credential detection has no override | If it is real, it should not be in a tracked file; if it is a placeholder, make it obviously fake. |
| Protected paths escalate rather than deny | Editing CI or a lockfile is legitimate; doing it unnoticed is not. |
| `.foundry/metrics/` is gitignored | Event logs record queries and gate reasons and stay on the machine that produced them. |

## How a change reaches the released code

| Branch or ref | What GitHub requires | What it does not require |
|---|---|---|
| `main` | A pull request with green required checks. It cannot be force-pushed or deleted | The approval of a second person. The maintainer can merge a pull request before the checks end |
| Release tags `v*`, `*--v*`, `desktop-v*` | They cannot be moved or deleted | A signature |

Workflows may use only actions owned by GitHub, pinned by commit SHA, and workflows from any outside
contributor wait for approval. These settings were read on 2026-12-24.

## Current release and response targets

The current release is 0.3.4 (`version` in `plugins/foundry-core/.claude-plugin/plugin.json`; all fourteen plugins share it). Security fixes land in the latest released version only; there is no long-term-support branch. `SECURITY.md` states these targets, which it calls honest targets and not a contractual SLA:

| Stage | Target |
|---|---|
| First response | within 7 days |
| Public advisory | after a fix is available |

## Disclosure

Reports are acknowledged and handled privately. A fix is published as a release together with a
GitHub Security Advisory, crediting the reporter unless they ask otherwise.

`foundry-oss` ships the `security-advisory` skill that runs this same process — intake, CVSS
scoring, fix and backport planning, embargo, GHSA publication, CVE request and reporter credit —
for projects that adopt Foundry.

## Licence and independence

Apache-2.0. Foundry is an independent open source project. It is not affiliated with, endorsed by,
or sponsored by Anthropic.
