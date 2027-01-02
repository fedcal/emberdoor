# Security policy

## Reporting a vulnerability

Report privately through **GitHub Security Advisories** on this repository
(`Security` → `Report a vulnerability`). If that is not available to you, contact the maintainer
through https://federicocalo.dev.

Do not open a public issue for a vulnerability.

Include: what the issue is, how to reproduce it, which files or components are affected, and the
impact you believe it has. A proof of concept helps; a weaponised exploit is not required and is
not wanted.

## Supported versions

Security fixes land in the latest released version only. All plugins share one version
([ADR-0001](./docs/adr/0001-lockstep-versioning.md)), so to get a fix, update to the newest release.
Older versions receive no fixes.

## How a change reaches the released code

| Branch or ref | What GitHub requires | What it does not require |
|---|---|---|
| `main` | A pull request with green required checks. It cannot be force-pushed or deleted | The approval of a second person. The maintainer can merge a pull request before the checks end |
| Release tags `v*`, `*--v*`, `desktop-v*` | They cannot be moved or deleted | A signature |

Workflows may use only actions owned by GitHub, pinned by commit SHA, and workflows from any outside
contributor wait for approval. These settings were read on 2026-12-24.

## What to expect

| Stage | Target |
|---|---|
| First response | within 7 days |
| Public advisory | after a fix is available, crediting you unless you prefer otherwise |

This is a personal open source project, not a funded security team. These are honest targets, not
a contractual SLA.

## How this repository is protected

These settings are on in GitHub. They were read with `gh api` on 2026-12-24.

| What | How it works |
|---|---|
| Release tags | the tags of the releases (`v*`, `<plugin>--v*`, `desktop-v*`) cannot be moved or deleted |
| `main` | a change enters only through a pull request, on which the required checks run. No second person has to approve it, and the maintainer can merge before the checks pass. The branch cannot be deleted and its history cannot be rewritten |
| GitHub Actions | only actions published by GitHub run, and each one is pinned by its commit SHA |
| Code analysis | GitHub's code scanning reads the JavaScript, the TypeScript and the workflows |
| Dependencies | GitHub opens a pull request when a dependency has a known vulnerability and a fix |
| Secrets | secret scanning is on, and a push that contains a secret it recognises is refused |

## Scope

In scope:

- the kernel: `plugins/emberdoor-core/lib/`, `mcp/`, `hooks/`, `bin/`;
- gate bypasses — a way to make any gate in [the gate list](#the-gates) fail open when it should
  block;
- contract validation bypasses that let a non-conforming artifact through;
- anything in this repository that causes credential disclosure, arbitrary file write outside the
  project, or command execution the user did not authorise.

Out of scope:

- vulnerabilities in Claude Code itself — report those to Anthropic;
- vulnerabilities in third-party MCP servers this repository merely documents;
- the deliberate design decision that most gates can be overridden through
  `.emberdoor/overrides.json` (see [Which gates have no override](#which-gates-have-no-override)).
  An override is explicit and expiring, and a Bash-rule override is recorded as a
  `gate_override_used` event. That is the intended behaviour;
- advice quality. A prompt that gives imperfect guidance is a bug, not a vulnerability.

## The gates

Emberdoor registers 21 hook scripts across four plugins (`plugins/*/hooks/hooks.json`). Eight of
them can deny a call or ask before it runs:

| Script | Plugin | Event | What it gates |
|---|---|---|---|
| `guard-bash.mjs` | emberdoor-core | `PreToolUse` and `PreSkillShellCommand` (Bash, PowerShell) | Nine destructive-command rules, including writes to Emberdoor's own configuration |
| `guard-write.mjs` | emberdoor-core | `PreToolUse` (Write, Edit, NotebookEdit) | Credentials in written content, protected paths, first write to a file never read |
| `guard-test-authorization.mjs` | emberdoor-core | `PreToolUse` (Bash, Monitor, PowerShell) and `PreSkillShellCommand` (Bash, PowerShell) | Commands that start a known security testing program with no permission that covers them; a change in production, when you switch that question on |
| `connector-gate.mjs` | emberdoor-core | `PreToolUse` (`mcp__.*`) | MCP tools classified outward or irreversible |
| `subagent-firewall.mjs` | emberdoor-core | `SubagentStop` | Subagent replies over the token budget |
| `strike-check.mjs` | emberdoor-core | `SubagentStop` | Pilot agents that omit the `STRIKE:` line (off by default) |
| `stop-verify.mjs` | emberdoor-core | `Stop`, `SubagentStop` | Refuses a turn that says one of a short list of phrases, such as "all tests pass", with no passing check it knows; records every other claim in a receipt |
| `guard-claims.mjs` | emberdoor-growth | `PreToolUse` (Write, Edit) | Outbound copy carrying an unsourced claim |

The other thirteen scripts do not gate: `session-start.mjs`, `announce-test-authorization.mjs`, `prompt-context.mjs`,
`validate-contract.mjs` (reports contract errors back to the agent), `track-read.mjs`,
`lateral-inject.mjs`, `precompact-persist.mjs`, `session-end.mjs`, `model-switch.mjs`,
`permission-outcome.mjs` and `receipt-relay.mjs` in emberdoor-core, `action-ledger.mjs` in
emberdoor-business and `record.mjs` in emberdoor-office. Per-gate behaviour is on the site under
[Gates](https://emberdoor.federicocalo.dev/en/reference/gates/).

## Which gates have no override

An entry in `.emberdoor/overrides.json` releases only these gates: the nine `guard-bash` rules,
`protected-path`, `read-before-write`, `growth-claim-substantiation` and `runtime-unsupported` (the denial
that `runtime.unsupported: "block"` turns on for an unchecked Claude Code version). These have no override id:
credential detection in `guard-write`, `stop-verify`, `subagent-firewall`, `connector-gate`,
`strike-check`, `guard-test-authorization`, `production-change`, and the denial of unreadable hook input. Writes to Emberdoor's own configuration
files are always escalated to you, and no override covers them.

"No override" does not mean "cannot be disabled". Whoever edits `.emberdoor/config.json` can set
`secretScan: false`, `verifyOnStop: false`, `connectors.gate: false` or `enforcement: "off"`, and
`testAuthorizationGate.disabled` with a reason for the gate of active tests, which does not read `enforcement`. The
gates constrain the agent, not the project owner. See
[Override or disable a gate](https://emberdoor.federicocalo.dev/en/how-to/override-a-gate/).

## A note on what Emberdoor is

Emberdoor configures an AI agent that runs commands on your machine. Its gates reduce the chance of a
destructive action; they do not make an agent safe to run unattended on a system you care about.
Most gates match patterns in command text, so a command the pattern does not describe passes.

The hook scripts total about 3,300 lines, and most of the logic sits in `plugins/emberdoor-core/lib/`.
Read both before you trust them.
