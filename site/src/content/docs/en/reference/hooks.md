---
title: Hooks and gates
description: Every Foundry hook — event, matcher, what it blocks, the exact message it returns and the documented override path.
sidebar:
  order: 3
last_reviewed: "2026-12-08"
---

<!-- gen:summary -->
`foundry-core` registers 14 hook scripts on 11 events in `plugins/foundry-core/hooks/hooks.json`, in 17 entries (`guard-bash.mjs` is registered four times: `Bash` and `PowerShell`, each on `PreToolUse` and `PreSkillShellCommand`). Every entry that sets `onFailure: "block"` is a gate: `guard-bash.mjs`, `guard-write.mjs`, `connector-gate.mjs`.
<!-- /gen:summary -->

All entries use hook *exec form* (`command` + `args`, never a shell pipeline), so they run unmodified on Linux, macOS and Windows.

Five of them can block. The rest inject context or record a metric.

## All hooks

<!-- gen:events -->
| Event | Matcher | Script | Timeout | `onFailure` |
|---|---|---|---|---|
| `SessionStart` | `startup\|resume\|clear\|compact\|fork` | `session-start.mjs` | 15 s | — |
| `UserPromptSubmit` | all | `prompt-context.mjs` | 20 s | — |
| `PreToolUse` | `Bash` | `guard-bash.mjs` | 15 s | `block` |
| `PreToolUse` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` |
| `PreToolUse` | `Write\|Edit\|NotebookEdit` | `guard-write.mjs` | 15 s | `block` |
| `PreToolUse` | `mcp__.*` | `connector-gate.mjs` | 15 s | `block` |
| `PreSkillShellCommand` | `Bash` | `guard-bash.mjs` | 15 s | `block` |
| `PreSkillShellCommand` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` |
| `PostToolUse` | `Write\|Edit` | `validate-contract.mjs` | 20 s | — |
| `PostToolUse` | `Read\|Grep\|Write\|Edit\|NotebookEdit` | `track-read.mjs` | 10 s | — |
| `SubagentStart` | all | `lateral-inject.mjs` | 10 s | — |
| `SubagentStop` | all | `subagent-firewall.mjs` | 15 s | — |
| `SubagentStop` | all | `strike-check.mjs` | 10 s | — |
| `Stop` | all | `stop-verify.mjs` | 25 s | — |
| `PreCompact` | all | `precompact-persist.mjs` | 20 s | — |
| `SessionEnd` | all | `session-end.mjs` | 5 s | — |
| `PostModelSwitch` | all | `model-switch.mjs` | 5 s | — |
<!-- /gen:events -->

Every guard reads `.foundry/config.json`. When `enforcement` is `off`, every guard returns no
opinion immediately, except for a write to a Foundry configuration file, which `guard-write` still
asks about and `guard-bash` still denies
([why](/foundry/en/concepts/gates/#configuration-layer-files-are-always-gated)). When it is `warn`, `guard-bash` downgrades a denial to an `ask` on
`PreToolUse` — but not on `PreSkillShellCommand`, where an injected command cannot prompt and
Claude Code treats `ask` as deny, so it denies and says why. The secret detectors still deny. `subagent-firewall` and `stop-verify` are governed by their own settings —
`handoffSummaryTokenBudget` and `verifyOnStop` — and are switched off only by `enforcement: off`.

**Unreadable input is denied.** `guard-bash`, `guard-write`, `connector-gate` and
`foundry-growth`'s `guard-claims` fail closed. Once `foundry init` has run and the gate is on, they
deny a call whose hook input is empty, not valid JSON, not a JSON object, or missing the field the
gate reads (`tool_input.command`, the file path, or `tool_name`). The reason starts
``Foundry gate `<name>` denied this tool call because its hook input was unreadable:``. It lists at
most twelve top-level field names to help diagnose a payload from another tool that imports
`.claude/` hooks, and never a value. `enforcement: "warn"` does not soften this deny. To work without
the gates, set `"enforcement": "off"`. The other hooks never block on unreadable input.

**Which project a gate obeys.** A gate does not stop at the first `.git` above the working
directory: a nested clone, a submodule or a `mkdir x/.git` used to resolve to a root with no
`.foundry/` and switch every gate off. Every `.foundry/` up to the outermost repository governs the
gate, and combining them never weakens a gate, because a nested `.foundry/` may have been planted by
anyone who can create a directory:

- the strictest `enforcement` applies, and a gate's own switch (`secretScan`, `readBeforeWrite`,
  `connectors.gate`, `growth.claimGuard`) is off only when all of them turn it off;
- `protectedPaths` are combined, and a path is matched relative to every governing project, so a
  nested project cannot move the outer `.github/workflows/` out of reach;
- `connectors.toolClasses`: `outward` and `irreversible` entries from any of them apply; a `read` or
  `local` entry, which exempts a tool from the connector gate, applies only when every one of them
  lists the same pattern;
- two different `scale` values resolve to the strictest scale;
- an override in `overrides.json`, or an attestation in `approvals.json`, counts only when every one
  of them has it.

A project that never ran `foundry init` inside a repository that did is therefore gated.

**When a gate fails.** Every gate entry in `hooks.json` sets `onFailure: "block"`, so a gate that
crashes or times out blocks the call instead of letting it through (Claude Code 2.1.295 or later).
Before `foundry init` or under `enforcement: "off"` a crashing gate still gives no opinion.

**When a stop gate fails.** `stop-verify`, `subagent-firewall` and `strike-check` cannot deny a call: they can only
send a turn back. When one of them crashes or cannot read its payload it blocks once, with a reason
that says the check did not run and where to look, and passes the next time (`block-once`). It blocks
only after creating a marker in `.foundry/scratch/`, named after the gate, the session and, when the
runtime names it, the subagent; a marker already there is removed and the call passes. For failures
whose payload it can read, a gate therefore never sends the same session back twice in a row. A
payload that cannot be read names no session and has one marker per gate and project, so one gate can
send a session back at most twice in a row. It never blocks a continuation marked `stop_hook_active`, a
project that never ran `foundry init`, or a gate that is switched off. Each failure is a
`gate_could_not_measure` event in the metrics log with its cause, and `foundry gates report` prints
their count. A payload at a stdin limit gives no opinion and is recorded the same way.

:::caution[If `node` cannot start, every gated call is blocked]
The gates run `node` from your `PATH`. If it is missing, broken or too old to start, the hook
itself fails before any Foundry code runs, and `onFailure: "block"` then blocks **every Bash, Write,
Edit, NotebookEdit and MCP call in every project on the machine**, including projects that never ran
`foundry init`. This is deliberate: a gate that fails open protects nothing. To recover, disable
the plugin: run `/plugin`, open the **Installed** tab and disable `foundry-core` (and
`foundry-growth`), or run `/plugin disable`. Slash commands are not tool calls, so the gates do not
block them. Then fix `node` (Node 22 is the tested floor) and enable the plugin again.
`foundry doctor` reports the `node` path and version as its first check.
:::

**How a deny is sent.** A deny is exit code 2 with the reason on stderr and nothing on stdout. Claude
Code's hooks reference ("Exit code 2", "PreToolUse decision control") documents that this blocks
the call and that Claude reads stderr as the reason. Other harnesses document the same channel. An
`ask` is exit 0 with `hookSpecificOutput.permissionDecision: "ask"` on stdout.

---

## Gate: destructive Bash commands

`PreToolUse` on `Bash`, and `PreSkillShellCommand` on `Bash`. Nine named rules, each with a
stated reason and a way out. Commands longer than 100,000 characters are denied unread: write
them to a script file and run the script.

The second event matters because `PreToolUse` never fires for a command that a skill injects while
it loads (`` !`cmd` `` in a `SKILL.md`). Without it, a destructive command inside any installed
third-party skill would bypass every rule below. The event exists from Claude Code 2.1.332; on
older versions injected commands run ungated. Commands from the `Bash` tool and from the `PowerShell` tool are both checked: the entries with matcher `PowerShell` run the same script, which normalises PowerShell syntax before applying the rules (and adds PowerShell-specific equivalents for some of them).

<!-- gen:rules -->
| Rule id | Reason shown to the model | Gate page |
|---|---|---|
| `foundry-config-write` | Writes Foundry's own configuration (.foundry/config.json, the local layer beside it, overrides.json or approvals.json, the .foundry directory itself, or the global or managed configuration file outside the project), which decides whether every gate is on and what it lets through. Change it yourself, in an editor or in a reviewed commit. A command that names one of these files and is not known to only read counts as a write: to look at one, use cat, jq, grep, git diff or the Read tool; to create a file whose text only mentions one, use the Write tool; with a variable in the path of a copy, run the read and the write as two commands. A git command that would put back or remove one of these files is denied too: name the other paths, or leave the directory out with `git checkout -- . ':!.foundry'`. | [gate page](/foundry/en/reference/gates/foundry-config-write/) |
| `rm-recursive-force` | Recursive forced delete. Delete specific paths, or move them to a scratch directory first. | [gate page](/foundry/en/reference/gates/rm-recursive-force/) |
| `git-push-force` | Force push rewrites shared history. Use --force-with-lease, and never on the default branch. | [gate page](/foundry/en/reference/gates/git-push-force/) |
| `git-reset-hard-remote` | Discards every local commit and working change down to that ref. Stash or branch first. | [gate page](/foundry/en/reference/gates/git-reset-hard-remote/) |
| `git-clean-force` | Deletes untracked and ignored files, including .env files. List them with `git clean -n` first. | [gate page](/foundry/en/reference/gates/git-clean-force/) |
| `db-drop` | Destructive schema change. Route it through a reviewed migration. | [gate page](/foundry/en/reference/gates/db-drop/) |
| `chmod-777` | World-writable permissions. Grant the narrowest mode that works. | [gate page](/foundry/en/reference/gates/chmod-777/) |
| `curl-pipe-shell` | Executes code nobody has read: a download piped into a shell or evaluator, or (PowerShell) an encoded command that cannot be decoded. Download or decode it, read it, then run it. | [gate page](/foundry/en/reference/gates/curl-pipe-shell/) |
| `history-rewrite` | Rewrites the whole repository history. Coordinate with every collaborator first. | [gate page](/foundry/en/reference/gates/history-rewrite/) |
<!-- /gen:rules -->

The message is always the same shape:

```
Foundry gate `git-push-force` blocked this command.
Force push rewrites shared history. Use --force-with-lease, and never on the default branch.

If it is genuinely required, add an override to `.foundry/overrides.json`:
{"overrides":[{"gate":"git-push-force","reason":"<why>","expires":"<YYYY-MM-DD>"}]}
```

When the command came from a skill, the first line names it — ``Foundry gate `git-push-force`
blocked a shell command that skill `acme-tools:deploy` injected while loading.`` — with the
skill name reduced to letters, digits, `_`, `:`, `.` and `-` and capped at 80 characters, since it
is third-party text that Claude reads.

The decision is `deny` under `enforcement: gate` and `ask` under `enforcement: warn` — except for a
skill-injected command, which is always `deny`: it cannot prompt, and Claude Code treats `ask` on
`PreSkillShellCommand` as deny anyway. The reason then says so. Overrides work the same on both
events.

## Gate: secrets and protected paths

`PreToolUse` on `Write`, `Edit` and `NotebookEdit`. Two separate gates in one script.

The same two rules, from the same list (`lib/write-rules.mjs`), are applied by `guard-bash.mjs` to
the files a `Bash` or `PowerShell` command writes, when the command string names the target and
the content: a secret in inline content is denied with no override, and a protected target
escalates under `protected-path` (a deny for a skill-injected command, which cannot prompt).
Read-before-write is not applied there. [Gates](/foundry/en/concepts/gates/) lists what was
measured and every form that is not judged, child processes first among them.

### Credential detection — hard deny

Runs only when `secretScan` is `true`. Two exemptions, and no directory is exempt:

- files ending in `.example`, `.sample` or `.template` are skipped;
- and three credential values published by vendors purely as documentation examples
  (`DOCUMENTED_EXAMPLES` in `guard-write.mjs`: `AKIAIOSFODNN7EXAMPLE`, `AKIAI44QH8DHBEXAMPLE` and
  the matching AWS example secret key) are allowed **by value**, at any path. Writing one of them
  anywhere in the project does not fire the gate.

<!-- gen:secrets -->
| Detector id | Detects | Pattern |
|---|---|---|
| `aws-access-key` | AWS access key id | `\bAKIA[0-9A-Z]{16}\b` |
| `aws-secret-key` | AWS secret access key | `\baws_secret_access_key\s*[:=]\s*["']?[A-Za-z0-9/+=]{40,}` |
| `github-token` | GitHub token | `\b(?:gh[pousr]_[A-Za-z0-9]{36,}\|github_pat_[A-Za-z0-9_]{40,})\b` |
| `anthropic-key` | Anthropic API key | `\bsk-ant-[A-Za-z0-9_-]{20,}\b` |
| `openai-key` | OpenAI-style API key | `\bsk-(?:(?:proj\|svcacct\|admin)-[A-Za-z0-9_-]{20,}\|[A-Za-z0-9]{32,})\b` |
| `stripe-key` | Stripe secret key | `\b(?:sk\|rk)_(?:live\|test)_[A-Za-z0-9]{16,}\b` |
| `slack-token` | Slack token | `\bxox[baprs]-[A-Za-z0-9-]{10,}\b` |
| `private-key` | private key block | `-----BEGIN (RSA \|EC \|OPENSSH \|PGP )?PRIVATE KEY-----` |
| `jwt` | JWT | `\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b` |
| `connection-string` | database URL with inline password | `\b(postgres(ql)?\|mysql\|mongodb(\+srv)?):\/\/[^\s:@/]+:[^\s:@/]+@` |

Values allowed by exact match at any path (`DOCUMENTED_EXAMPLES`): `AKIAIOSFODNN7EXAMPLE`, `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY`, `AKIAI44QH8DHBEXAMPLE`.
<!-- /gen:secrets -->

```
Foundry blocked this write: it contains what looks like a GitHub token.
Move the value to an environment variable or a secret manager and reference it by name.
If this is a placeholder, make it obviously fake (e.g. "REDACTED") or use a .example file.
```

This gate has **no override**. If the value is a placeholder, make it obviously fake or move it to
a `.example` file; if it is real, it should not be in a tracked file at all.

### Protected paths — escalate

Paths matching `config.protectedPaths` escalate to the user rather than denying. The defaults are the full list in [Configuration](/foundry/en/reference/configuration/#default-protected-paths): CI workflows, lockfiles, applied migrations, lint, formatter and coverage-threshold configs, and Foundry's own switchboard. Those three Foundry files Foundry files are always
asked, even when a project's own `protectedPaths` leaves them out or a `protected-path` override is
active: they decide whether every gate is on and what it lets through.

```
`.github/workflows/ci.yml` matches the protected pattern `.github/workflows/**`.
Changes here affect CI, dependency integrity or applied migrations. Confirm this is intended.
```

Overridable with the gate id `protected-path`.

## Gate: connector actions (Tier 2)

`connector-gate.mjs` runs on `PreToolUse` with the regex matcher `mcp__.*` (ROADMAP M17). It
classifies the MCP tool **name** with `plugins/foundry-core/data/outward-tools.json`, never its
arguments:

| Class | Example | What happens |
|---|---|---|
| `local` | `mcp__plugin_foundry-core_foundry__memory_write` (Foundry's own server) | nothing |
| `read` | `mcp__acme__list_invoices` (a leading read verb) | nothing: a Tier 1 read |
| `outward` | `mcp__acme__send_invoice`, and **every name the table does not know** | `ask` |
| `irreversible` | `mcp__stripe__create_refund`, a delete, a publish or a release | `ask` |

When an outward or irreversible call runs, `foundry-business` writes one row to
`.foundry/audit/actions.jsonl` with the tool name, the server, the class and the outcome. It never
records the tool's input or output. A call that was denied or declined never runs and leaves no row.

**Headless mode.** Measured on Claude Code 2.1.337 (2026-12-05): in `claude -p`, both the
`default` and the `dontAsk` permission modes turn this `ask` into a denial. The reason reaches the
model in the tool result, and the call appears under `permission_denials`. `bypassPermissions` was
not measured. To let a tool that only reads run unattended, classify it in `.foundry/config.json`:

```json
{ "connectors": { "toolClasses": { "read": ["^mcp__analytics__run_report$"] } } }
```

**`scale: enterprise`.** The call also needs an approver who is not the preparer. The hook payload
carries no user identity, so the approver is an attestation in `.foundry/approvals.json`:

```json
{ "approvals": [{ "tool": "mcp__acme__send_invoice", "preparer": "alice", "approver": "bob",
                  "expires": "2026-12-31", "ref": "TICKET-42" }] }
```

Without an active entry (unexpired, preparer and approver named and different) the call is
**denied**. With one it is still asked. An attestation is a record reviewed in git, not
authentication.

**Switches.** Off only under `enforcement: "off"` or `connectors.gate: false`. `enforcement: "warn"`
still asks (fact-0009). `foundry doctor` prints a connector-tier line: Tier 1 reads and Tier 2 tools
per healthy MCP server, `FAIL` when the gate is unregistered or off while Tier 2 tools are exposed,
`could-not-measure` when the table cannot be read.

## Gate: context firewall on subagent returns

`SubagentStop`, no matcher. Active at every enforcement level except `off`.

Measures the subagent's returned message. The target is `handoffSummaryTokenBudget` (default 300);
the hard limit at which it denies is **three times** that, so 900 tokens by default. Every return
is recorded as a `subagent_return` metric regardless of whether it passed.

```
Foundry context firewall: this subagent returned ~1420 tokens, over the 900-token hard limit
(target: 300).

Write the full output to the blackboard with the `blackboard_write` tool of the `foundry` MCP
server, then reply with only:
- the artifact path
- a summary of at most 300 tokens
- any blocking question

Do not paste file contents, diffs or long listings into your reply.
```

There is no per-rule override. Raise `handoffSummaryTokenBudget` in `.foundry/config.json`, or set
`enforcement` to `off`.

## Gate: verify before claiming

`Stop`, no matcher. Active when `verifyOnStop` is `true` and `enforcement` is not `off`.

The hook does nothing unless the last assistant message contains a completion claim: *all tests
pass*, *tests are passing*, *everything works*, *it works now*, *fixed the bug*, *fixed the issue*,
*build is green*, *build passing*, *verified*, *ready to merge*, *ready to ship*, *ready to
deploy*, *fully working*, *done and tested*.

If it does, the hook reads at most the last 400 lines of the transcript — stopping at the user
message that opened the turn — looking for a `Bash` call matching a verification pattern: `npm`,
`pnpm`, `yarn`, `mvn`, `gradle`, `cargo` or `make` combined with `test`, `verify`, `check`, `build`,
`lint`, `e2e` or `ci`; or `pytest`, `go test`, `dotnet test`, `ng test`, `bun test`, `node --test`,
`./gradlew`, `./mvnw` or `npx jest|vitest|playwright` on its own. A command that merely echoes,
greps or commits the name of a runner is excluded, and a call whose `tool_result` came back with
`is_error: true` — a failed run, or one the user rejected at the permission prompt — is not
evidence.

```
Foundry gate `verify-before-claiming`: this turn states the work is complete or passing, but no
test, build or lint command completed successfully in it.
Run the project verification command and report its real output — including failures — or restate
the claim as unverified.
```

If the transcript cannot be read, the hook returns no opinion. It never blocks on missing evidence
of evidence. The unreadable transcript is recorded as
`gate_could_not_measure` whenever the gate is on, whether or not the turn made a claim.

Disable with `"verifyOnStop": false` in `.foundry/config.json`.

## Contract validation

`PostToolUse` on `Write` and `Edit`. Non-blocking by event type: it returns
`additionalContext`, which the model reads and acts on.

It only inspects `.json` files under `.foundry/blackboard/`. Four messages, in order of checking:

| Situation | Message |
|---|---|
| Not parseable JSON | `Foundry: <file> is not valid JSON (<error>). Blackboard artifacts must be parseable JSON — rewrite it.` |
| No `schema` field | `Foundry: this blackboard artifact has no \`schema\` field. Every artifact must declare its contract id (e.g. "finding.v1") and \`producedBy\`.` |
| Unknown contract | `Foundry: unknown contract "<id>". Available contracts: adr.v1, compliance-check.v1, …` |
| Fails validation | `Foundry: <file> violates <schema>. Fix it before continuing:` followed by one `- ` line per violation |

Violations are recorded as a `contract_violation` metric; a clean artifact records
`contract_valid`. This is the loop that lets an agent correct itself with no human involved.

## Context injection

### `SessionStart`

Matcher `startup|resume|clear|compact|fork`. Does nothing if `.foundry/` does not exist. Otherwise injects, in
this order: the memory index; the list of runbooks with their triggers and the instruction to
follow rather than improvise; the git branch, the number of uncommitted files and the last commit;
and a closing line telling the model to retrieve full facts through `memory_search` rather than
reading `.foundry/memory/facts/`.

If the assembled context exceeds `indexTokenBudget` — 4000 tokens by default — it is truncated to
`indexTokenBudget * 4` characters (16000 by default) with
`(truncated to protect the session token budget)` appended. The threshold follows the configured
budget rather than a fixed number, so raising `indexTokenBudget` raises it too.

### `UserPromptSubmit`

Skips prompts shorter than 12 characters. Runs a keyword search over facts (at most 5, minimum
score 3) and matches runbook triggers against the prompt text. Injects nothing when neither
matches.

```
## Relevant project memory
- **fact-0004** (decision, high): Persistence layer uses Flyway, not Liquibase
  Chosen for the plain-SQL migration format the team already reads.
These are recorded project facts. If the request contradicts one, say so before acting.

## Runbook applies
- `deploy-production` — Deploy to production. Follow it; do not improvise an alternative path.
```

This is keyword-based and offline by design, because the `UserPromptSubmit` timeout is 20 seconds
and every prompt pays it.

### `PreCompact`

Does not block; it instructs. Compaction summarises the transcript, and anything not written down
as a fact is effectively forgotten.

```
Foundry compaction instruction (auto trigger; project memory holds 16 facts).
Preserve verbatim in the summary, because they cannot be recovered from the code afterwards:
every decision taken in this session and the reasoning behind it; every constraint or convention
agreed; every risk identified; every approach that was tried and rejected, with why it failed.
[...]
```

The channel matters here. `PreCompact` is **not** a member of the `hookSpecificOutput` union, so a
hook that answers with that envelope fails the runtime's schema validation, is marked
`outcome: "error"` and delivers nothing at all — silently, since the JSON itself is well-formed.
The supported channel is plain stdout, which the runtime joins into the custom instructions handed
to the compaction summariser. So this hook writes prose, and it addresses the summariser rather
than the agent.

### `SessionEnd`

Appends one `session_end` metric line with the end reason and session id. `SessionEnd` hooks share
a 1.5-second budget across all plugins, so this does the minimum and never touches the network.
When a `tokenBudgets` entry is exceeded it also adds a `budgetWarnings` field to that line and prints one
line to stderr; it never blocks. See [Token accounting](/foundry/en/reference/token-accounting/).

### `PostModelSwitch`

Record-only. Writes one `model_switch` event (`session`, `from`, `to`, switch source) and prints
nothing. It makes no claim about the prompt cache.

## Environment hooks

Foundry registers none. The `WorktreeCreate` event exists and Foundry deliberately leaves it alone:
a hook there aborts worktree creation on any non-zero exit, which is a heavy failure mode for a
convenience. What that means in practice for worktrees is in
[Orchestration](/foundry/en/concepts/orchestration/).

---

## What each script reads and writes

Paths are relative to the project root. "Metric" means one line appended to `.foundry/metrics/events.jsonl`
(gitignored, rolled to `events.1.jsonl` at its size cap); a metric write never fails a hook.

| Script | Reads | Writes |
|---|---|---|
| `session-start.mjs` | `.foundry/memory/INDEX.md`, runbooks, the correction-candidate count, `profiles/scales.json` (for the model-override line), `git` branch, status and last commit | `INDEX.md` only when it is missing; context on stdout |
| `prompt-context.mjs` | the prompt (ignored under 12 characters), memory facts, runbook triggers | correction candidates to `.foundry/scratch/corrections/candidates.jsonl` (the matched sentence only); context on stdout |
| `guard-bash.mjs` | the command, `.foundry/config.json` and `overrides.json` of every governing `.foundry/` | metrics `gate_blocked`, `gate_override_used` |
| `guard-write.mjs` | the written text, the target path, `.foundry/config.json` and `overrides.json`, the session read ledger | metrics `gate_blocked`, `gate_escalated`, `gate_override_used` |
| `connector-gate.mjs` | the MCP tool name (never its input), `data/outward-tools.json`, `profiles/scales.json`, `.foundry/approvals.json` | metrics `gate_escalated`, `gate_blocked` |
| `validate-contract.mjs` | the written `.json` under `.foundry/blackboard/` | metrics `contract_valid`, `contract_violation` |
| `track-read.mjs` | the tool input path | `.foundry/scratch/<session>/read-ledger.txt`: a sha256 of the normalised path, no content, no path |
| `lateral-inject.mjs` | `data/lateral-pilot.json`, the protocol card | context on stdout; nothing unless `lateral.enabled` is `true` |
| `subagent-firewall.mjs` | the subagent's last message | metric `subagent_return` (agent, estimated tokens) |
| `strike-check.mjs` | the subagent's last message, `data/lateral-pilot.json` | metric `strike_trace` |
| `stop-verify.mjs` | the last 400 lines of the transcript | metric `gate_blocked` (`verify-before-claiming`) |
| `precompact-persist.mjs` | nothing | plain text on stdout, handed to the compaction summariser |
| `session-end.mjs` | `.foundry/metrics/` usage events, `tokenBudgets` | metric `session_end`, with `budgetWarnings` when a budget is exceeded; the same warning on stderr |
| `model-switch.mjs` | the `PostModelSwitch` payload | metric `model_switch` |

Under `enforcement: "off"`, or before `foundry init`, the blocking hooks return no opinion and write nothing, except for a write to a Foundry configuration file ([Gates](/foundry/en/concepts/gates/#configuration-layer-files-are-always-gated)).

## Overrides

Rule-based gates read `.foundry/overrides.json`, created by `foundry init`:

```json
{
  "_comment": "Each override must state why it exists and when it expires. Expired overrides stop applying.",
  "overrides": [
    { "gate": "git-push-force", "reason": "Rewriting a botched release tag on a private fork", "expires": "2026-09-15" }
  ]
}
```

- `gate` is the rule id from the tables above, or `protected-path`.
- An override with an `expires` date in the past stops applying. It does not need to be removed to
  become inert, but `foundry doctor` will flag it as clutter.
- Using an override records a `gate_override_used` metric with the reason, so the audit trail
  survives the session.
- When several `.foundry/` directories govern the working directory (a project inside an initialised
  repository), an override applies only when every one of them has it active.
- Writing `overrides.json` is always confirmed on Write and Edit, and denied from the shell by
  `foundry-config-write`.

Overridable gate ids: the nine Bash rules, `protected-path` and `read-before-write`.

Not overridable per rule: credential detection (fix the value instead), the context firewall
(raise `handoffSummaryTokenBudget`), and `verify-before-claiming` (set `verifyOnStop: false`).

## Turning gates off entirely

| Want | Change |
|---|---|
| Softer Bash gates — prompt instead of deny | `"enforcement": "warn"` |
| No guards at all | `"enforcement": "off"` |
| Keep gates, drop secret scanning | `"secretScan": false` |
| Keep gates, drop the completion check | `"verifyOnStop": false` |
| Different protected paths | replace `protectedPaths` |
| Larger subagent returns | raise `handoffSummaryTokenBudget` |

`enforcement: off` disables all four guards, except for writes to Foundry's own configuration
files, which stay asked (Write, Edit) and denied (shell). `warn` softens only the Bash rules, and only for
Bash tool calls — a skill-injected command cannot prompt, so it is still denied; it does not
switch off the completion check or the context firewall, because those have their own settings and
a level called "warn" should not silently disable a gate whose own flag says it is on. Context
injection, contract validation and metrics are unaffected by `enforcement` and always run.
