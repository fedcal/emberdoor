---
title: emberdoor-core
description: The kernel — governed memory, I/O contracts, guard hooks, the Emberdoor MCP server and the emberdoor CLI.
sidebar:
  order: 1
last_reviewed: "2026-12-08"
---

`emberdoor-core` is the only mandatory plugin. Every other Emberdoor plugin declares
`dependencies: [emberdoor-core]`, so installing any vertical pulls the kernel with it.

It ships no domain expertise. What it ships is the machinery the verticals rely on: the memory
tiers, the JSON Schemas agents hand each other, the hooks that refuse "all tests pass" with no check behind it and
block oversized subagent returns, the MCP server that makes memory retrieval cheap, and the `emberdoor`
command line.

## Enable it

<!-- gen:enable:start -->
Install it with the two lines below. `emberdoor-core` ships `defaultEnabled: true`, so no `/plugin enable` is needed; restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
```
<!-- gen:enable:end -->

## When to install it

Always — it is required. The real question is what to install *alongside* it. If you want nothing
but memory, contracts and gates, install `emberdoor-core` on its own; it is useful with zero
verticals. Every vertical you add costs discovery tokens at session start, so add them
deliberately rather than installing `full`.

## When not to use it

- If you do not want any hook to ever block a tool call, do not install it. The gates are the
  point; disabling all of them leaves little behind. See
  [Hooks](/en/reference/hooks/) for the per-gate override path and the `enforcement: off`
  setting.
- It does not manage your dependencies, run your tests or deploy anything. It records, validates
  and gates.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `context-broker` | `haiku` | `low` | 60 | all tools |  |
| `emberdoor-orchestrator` | `opus` | `high` | 120 | all tools | memory: project |
| `memory-curator` | `haiku` | `low` | 60 | all tools | memory: project |
| `runbook-author` | `sonnet` | `medium` | 60 | all tools | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `context-broker` | Use before planning or implementing when you would otherwise read many files to orient yourself. | `handoff.v2` → `.emberdoor/blackboard/context/context-broker.json` |
| `emberdoor-orchestrator` | Use when a task needs more than one specialist, when work can be parallelised across independent areas, or when the user asks for a full delivery, audit or research cycle. Coordinates specialists, enforces contracts between waves and keeps the parent context small. | `handoff.v2` → `.emberdoor/blackboard/<wave>/orchestrator.json` |
| `memory-curator` | Use at the end of a working session, before compaction, or when the memory index has grown past its budget. The caller must extract the candidates first; this agent cannot see the session. | `fact.v1` through `memory_write` |
| `runbook-author` | Use immediately after finishing a task that was error-prone or that someone will have to repeat, and whenever an existing runbook proved wrong or incomplete. Put the commands actually run, their output and the failed attempts into the dispatch prompt; this agent cannot see the session. | `.emberdoor/runbooks/<slug>.md` |
<!-- gen:agents:end -->

All four can search and fetch the web (`WebSearch`, `WebFetch`) and cite what they use, as every Emberdoor agent can; the validator fails an agent that lacks either tool.

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `audit-agent-surface` | `/emberdoor-core:audit-agent-surface [--scope user\|project\|all] [--path <dir>] [--fix] [--json]` | `/emberdoor-core:audit-agent-surface --scope project --json` |
| `contracts` | `/emberdoor-core:contracts list \| validate <schema> <path> \| new <name>` | `/emberdoor-core:contracts validate adr.v1 .emberdoor/blackboard/w1/solution-architect.json` |
| `diagnose-session` | `/emberdoor-core:diagnose-session <transcript.jsonl> [--excerpts] [--json] [--out <file>]` | `/emberdoor-core:diagnose-session ~/.claude/projects/my-project/session.jsonl --json` |
| `emberdoor-init` | `/emberdoor-core:emberdoor-init [profile]` | `/emberdoor-core:emberdoor-init angular-spring-enterprise` |
| `handoff` | `/emberdoor-core:handoff` (no arguments) | `/emberdoor-core:handoff` |
| `memory` | `/emberdoor-core:memory capture \| recall <query> \| prune \| index` | `/emberdoor-core:memory recall retry policy` |
| `orchestrate` | `/emberdoor-core:orchestrate [playbook] [goal]` | `/emberdoor-core:orchestrate feature-delivery "add CSV export to the orders page"` |
| `request-sign-off` | `/emberdoor-core:request-sign-off <file>` | `/emberdoor-core:request-sign-off docs/terms.md` |
| `runbook` | `/emberdoor-core:runbook list \| get <slug> \| write <slug>` | `/emberdoor-core:runbook get publish-release` |
| `token-budget` | `/emberdoor-core:token-budget [report \| plan \| audit]` | `/emberdoor-core:token-budget report` |

| Skill | Use it when | Input → output |
|---|---|---|
| `audit-agent-surface` | Use before trusting a machine with autonomous work, before or after installing a plugin or MCP server from anywhere, when permission mode has been loosened, or as a periodic check. Not for auditing application code, dependencies or infrastructure. | agent configuration -> finding.v1[] + review.v1 |
| `contracts` | Use when writing to the blackboard, when a contract validation error appears, or when designing a new agent's output. | artifact -> validation result |
| `diagnose-session` | Use when a session was slow, expensive, stuck or ignored its plan. Not for debugging code or billing; nothing leaves the machine. | transcript.jsonl + metrics log -> review.v1 with file:line evidence |
| `emberdoor-init` | Use when a project has no .emberdoor directory yet, when `emberdoor.mjs doctor` reports missing state, or when the user asks to set up Emberdoor here. | project -> .emberdoor state |
| `handoff` | Use when finishing a delegated task, ending a wave, or pausing work that someone else will resume. | work -> handoff.v2 |
| `memory` | Use when a decision or constraint has just been established, when you need to know what was decided before, or when the memory index exceeds its token budget. | session -> fact.v1 |
| `orchestrate` | Use when a task needs several specialists working in parallel with gates between stages, or when the user asks to orchestrate, fan out, or run a full cycle. | goal -> plan.v1 -> handoff.v2 per wave |
| `request-sign-off` | Use when terms, a tax or legal draft or any outward text is ready, or when someone asks who approved a document. Not for code review. | document -> .emberdoor/registers/sign-offs.json row |
| `runbook` | Use BEFORE starting any recurring or error-prone task (deploy, release, migration, incident, audit), and immediately AFTER finishing one that someone will repeat. | procedure -> .emberdoor/runbooks/<slug>.md |
| `token-budget` | Use when a session feels expensive, before starting long work, or when the user asks about cost, token usage or context pressure. | project -> token report |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `audit-agent-surface` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `contracts` | `haiku` | `low` | you or Claude | all tools |  | no |
| `diagnose-session` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `emberdoor-init` | inherited | inherited | you only | all tools |  | no |
| `handoff` | `haiku` | `low` | you or Claude | all tools |  | no |
| `memory` | inherited | inherited | you or Claude | all tools |  | no |
| `orchestrate` | inherited | inherited | you or Claude | all tools |  | no |
| `request-sign-off` | inherited | inherited | you or Claude | Allowed tools: `Read`, `Bash(emberdoor.mjs notice list)`, `Bash(emberdoor.mjs notice check *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)`, `Bash(emberdoor.mjs signoff check *)`, `Bash(emberdoor.mjs decisions)`; Disallowed tools: `Bash(emberdoor decide *)`, `Bash(emberdoor.mjs decide *)` |  | no |
| `runbook` | inherited | inherited | you or Claude | all tools |  | no |
| `token-budget` | `haiku` | `low` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

`audit-agent-surface` is read-only by default: `--fix` prints the exact edits it proposes and applies none without your approval. `emberdoor-init` is user-invocable only.

## Hooks

<!-- gen:hooks:start -->
| Event | Matcher | Script | Timeout | On failure | What it does |
|---|---|---|---|---|---|
| `SessionStart` | `startup\|resume\|clear\|compact\|fork` | `session-start.mjs` | 15 s |  | Injects the memory index, the runbook list, the count of pending correction candidates, the active model overrides and the branch, dirty-file count and last commit. Runs the compatibility preflight first: when a protection that is on is not active or not measured on the running Claude Code version, or the version cannot be read, it says so to the user once per session and to Claude on every start; it never blocks. |
| `UserPromptSubmit` | (every occurrence) | `prompt-context.mjs` | 20 s |  | Retrieves only the facts that match the prompt and flags a runbook whose trigger matches; keyword-based and offline. |
| `PreToolUse` | `Bash\|Monitor` | `guard-bash.mjs` | 15 s | `block` | Blocks the commands that destroy work or history; every block names its rule and the documented way out. |
| `PreToolUse` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` | Blocks the commands that destroy work or history; every block names its rule and the documented way out. |
| `PreToolUse` | `Write\|Edit\|NotebookEdit` | `guard-write.mjs` | 15 s | `block` | Three gates on writes: denies credentials written into tracked files, asks before protected paths, asks on the first write to an existing file this session never read. |
| `PreToolUse` | `mcp__.*` | `connector-gate.mjs` | 15 s | `block` | Asks before an MCP tool that `data/outward-tools.json` classifies as `outward` or `irreversible`; a tool name the table does not know counts as outward. |
| `PreSkillShellCommand` | `Bash` | `guard-bash.mjs` | 15 s | `block` | Blocks the commands that destroy work or history; every block names its rule and the documented way out. |
| `PreSkillShellCommand` | `PowerShell` | `guard-bash.mjs` | 15 s | `block` | Blocks the commands that destroy work or history; every block names its rule and the documented way out. |
| `PostToolUse` | `Write\|Edit` | `validate-contract.mjs` | 20 s |  | Validates a file written under `.emberdoor/blackboard/` against its contract and reports the errors back to the agent. |
| `PostToolUse` | `Read\|Grep\|Write\|Edit\|NotebookEdit` | `track-read.mjs` | 10 s |  | Records which files this session has read or written, for the read-before-write gate. Never prints and never blocks. |
| `PostToolUse` | `Agent\|Task` | `receipt-relay.mjs` | 10 s |  | With `verify.warnings` or `verify.refuse: "claims"`, tells the parent, once, when a subagent returned without a `verified` receipt, and why; silent as shipped, and never blocks. |
| `SubagentStart` | (every occurrence) | `lateral-inject.mjs` | 10 s |  | Injects the "Scan wide, strike narrow" card into pilot subagents when `lateral.enabled` is `true`; silent otherwise. |
| `SubagentStop` | (every occurrence) | `subagent-firewall.mjs` | 15 s |  | Measures a subagent's returned summary and sends the agent back to write an artifact when it is too long. |
| `SubagentStop` | (every occurrence) | `strike-check.mjs` | 10 s |  | Checks that a pilot agent ends its reply with a `STRIKE:` line; does nothing at `lateralStrike: "off"`. |
| `SubagentStop` | (every occurrence) | `stop-verify.mjs` | 25 s |  | Refuses a turn that says one of a short list of English phrases, such as "all tests pass", when no check it knows ended without an error in it, as the gate of 0.3.5 did. For every other claim it rebuilds a receipt from the transcript and git: `verified` when a command of the claimed kind passed after the last edit, `partly` or `not-verified` otherwise. The receipt is shown only with `verify.warnings`; `verify.refuse` refuses more. Runs on `Stop` and `SubagentStop`. |
| `Stop` | (every occurrence) | `stop-verify.mjs` | 25 s |  | Refuses a turn that says one of a short list of English phrases, such as "all tests pass", when no check it knows ended without an error in it, as the gate of 0.3.5 did. For every other claim it rebuilds a receipt from the transcript and git: `verified` when a command of the claimed kind passed after the last edit, `partly` or `not-verified` otherwise. The receipt is shown only with `verify.warnings`; `verify.refuse` refuses more. Runs on `Stop` and `SubagentStop`. |
| `PreCompact` | (every occurrence) | `precompact-persist.mjs` | 20 s |  | Steers the compaction summariser to keep what the session learned; does not block. |
| `SessionEnd` | (every occurrence) | `session-end.mjs` | 5 s |  | Records one telemetry line locally; no network. |
| `PostModelSwitch` | (every occurrence) | `model-switch.mjs` | 5 s |  | Records one `model_switch` metric; never blocks and never prints. |
| `PermissionDenied` | (every occurrence) | `permission-denied.mjs` | 10 s |  | Records that the auto-mode classifier denied a tool call as a `gate_decision` event (category only, never the command). Never prints and never blocks. |
<!-- gen:hooks:end -->

## What else it ships

### Contracts

Twenty-five JSON Schema 2020-12 files in `plugins/emberdoor-core/schemas/`: `adr.v1`, `check-result.v1`,
`compliance-check.v1`, `estimate.v1`, `fact.v1`, `finding.v1`, `handoff.v1`, `handoff.v2`, `pack.v2`, `pack.v3`,
`plan.v1`, `requirement.v1`, `review.v1`, `risk.v1`, `strike.v1`, `tracker-item.v1`, `design.v1`, `plan.v2`, `debug.v1`, `review.v2`, `tenant.v1`, `environment.v1`, `signal.v1`, `change-impact.v1` and `receipt.v1`. The
`context-broker` and `emberdoor-orchestrator` agents return `handoff.v2`; the other core agents
write `fact.v1` entries or a runbook file. Field lists are in [Contracts](/en/reference/contracts/).

### MCP server

`mcp/server.mjs`, registered as the `emberdoor` server through `.mcp.json`. Stdio, JSON-RPC 2.0,
protocol `2025-06-18`, zero dependencies. Nine tools and a resource list. See
[MCP tools](/en/reference/mcp/).

### CLI

`bin/emberdoor.mjs`. Claude Code puts the plugin's `bin/` directory on PATH but creates no shim, so
the command is `emberdoor.mjs`, not `emberdoor` — call it as
`node "${CLAUDE_PLUGIN_ROOT}/bin/emberdoor.mjs"`. See [CLI](/en/reference/cli/).

### Engagements

An engagement is the record of a piece of work somebody asked for: the request, the person who decides, the
departments on it and its state. It is one file in `.emberdoor/engagements/`, kept by git, and it is never a
contract with legal effect.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed plan.json   # is this request worth one?
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" open request.json  # title, request, departments
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" check eng-0001     # before: can it be done here? after: is it reviewed?
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" staff eng-0001     # who would work on it, and who reviews it
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" ready tax          # may this department start?
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" status eng-0001    # waves, open hand-overs, spending
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" cost eng-0001      # tokens and money by department, agent and model
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" use eng-0001       # the one at work in this folder
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" stamp eng-0001     # notices on regulated deliverables
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" sweep              # unanswered hand-overs and signals, reviews due
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" needed             # what waits for a person
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" causes             # what went wrong in several closed ones
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" learn eng-0001     # what could be kept from it, and what was
node "${CLAUDE_PLUGIN_ROOT}/scripts/engagement.mjs" audit              # how far work follows these rules, in eight measures
```

`accept`, `close` and `decline` belong to the person named in the request. The command refuses them in a shell
that an agent opened, and in a terminal it asks that person to type the id back. A program that runs with your own
account can still imitate you: no local file can prevent that.

An engagement closes when each deliverable is there with the notices of the reserved acts it comes near, and no
hand-over or question is still open. Closing keeps a snapshot, `eng-0001.closure.json`, with what was learned.
Its waves are named `eng-0001.<stage>`: that is how its work is found. Spending is the sum of the usage records
that name it; with none it reads "unknown". `close eng-0001 --check` says what stands in the way and
writes nothing; `status eng-0001 --indicators` prints seven figures, each with its two numbers, none about a person.

**What it cost.** `cost` counts the usage records that name the engagement, by the label of their wave
(`usage ingest <file> --wave eng-0001.build`) or by its id. A record that names none is not counted, and nothing is guessed
from the time. **This version does not write the id by itself yet**, so today only labelled records count. Money comes from
your `pricing.json`; a price that is not there gives `<<UNPRICED>>`, never 0, and so does every sum that needs it. When the
records begin after the acceptance, it says `partial` and by how many minutes. With no record it ends with 2. A folder has
one engagement at work: the last one accepted, resumed or chosen with `use`.

`causes` also counts the gates that failed in the waves of an engagement, even if they passed later, and says in how many
closed engagements a gate was looked at. `sweep --on 2027-02-01` answers for another day.

`learn` lists what could be kept, each from a record: accepted decisions, corrections, an action done twice with no
runbook, a kind of finding in several waves. What was kept is read from git: the facts and runbooks changed since the
acceptance. Closing with none asks for a reason. `"copyArtifacts": "on"` in the rules below, the value at `enterprise`,
also copies the artifacts beside the record; they may hold private text, so look before you commit them.

**Who reviews what.** Once the work is accepted, `check` prints ten lines from `data/review-matrix.json`: security
files, dependencies, personal data, prices, public claims and so on. Each says whether that review is required, and
its state. A reviewer that took part in the work does not count, and neither does a review older than the last
committed change. Whether a missing review stops the closing or is only said follows the scale: at `solo` it is said.
A name in a file proves nothing, so a review counts only when a hook saw that agent write it. **This version does not have
that hook yet:** a review that was done reads `unverified producer`, and no required review can read `satisfied`. At `solo`,
the default, this is only said. At the other scales it stops the closing, and the person who decides can waive the line, with
a reason and a last day, through `emberdoor decide`. A line is a review by a named agent, never an assurance opinion.

**What waits for a person** is in one queue, with the other decisions: a proposal to accept, a review to waive (with
a reason and a last day), a budget that was passed. `emberdoor decide` answers it. A waiver holds for the state that
the person saw: a review that was missing and is now blocked is asked again.

`ready` is the first question of a department's skill. With no accepted engagement for the department it ends with 2
and lists what one must say: who asks, for what, for which company, countries, period and readers, and which
reserved acts are near. `audit` gives each measure as two numbers with the percentage beside them.

A project can add reserved acts of its own in `.emberdoor/boundaries.json`: `{ "acts": [...] }`, each with `id`,
`act`, `profession`, `mayPrepare`, `mustNeverClaim` and `notice`. It cannot change or empty one of ours. Work on
which a regulated department is listed closes only when it declares a reserved act. `{ "boundaryNotice": "off" }`
in the rules below switches the notices off, and every closing then says so. The next engagement
command that writes adds a row to `.emberdoor/engagements/switches.jsonl`: when the change was seen, not who made it.

Each evidence index carries one fixed statement of its limits.
`node "${CLAUDE_PLUGIN_ROOT}/scripts/industry-claims.mjs" <file>` tells whether it is there, letter for letter.

How strict this is follows the scale of the project (`engagement.mjs rules`). To change a value, write it in
`.emberdoor/engagement-rules.json`, for example `{ "intake": "require" }`. A key that nothing reads is an error.
List the files where security matters and those of your interface in `securityPaths` and `interfacePaths`: with none,
those two reviews read `could-not-measure`. An unanswered hand-over is overdue after 7 days. That number
is Emberdoor's own default: no requirement sets one, and it is not a measure. To change it, write
`{ "overdueDays": 14 }` in that file. In how many closed engagements a cause must appear before it is listed
(`recurrence`) has no default: until you set it, `causes` ends with 2 and says so. `reviews.add` and `reviews.remove` change the ten lines, and `rules` prints what was removed.
The sweep recognises a reply by who wrote after the question, from the time of the files, so a fresh clone can mislead it.

### Support dates

`emberdoor eol check|query|list` says whether a version is still supported, and until when. Its table,
`data/stack-lifecycle.json`, has 23 entries: runtimes, frameworks, build tools and store minimums. Every entry
names the vendor's own page and the day it was read, and expires after 90 days. It lives in the kernel so that
every plugin asks the same table. It adds about 112 KB to the plugin, 45 KB of it the table, and nothing to a
session's context: no hook or skill loads it. See
[how to check a project](/en/how-to/check-runtime-support/).

### Workflows

Dynamic workflows in `workflows/`, for work where the item list is only known at runtime.

| Workflow | `meta.name` | Phases | When to use |
|---|---|---|---|
| `feature-delivery.js` | `emberdoor-feature-delivery` | Analysis, Implementation, Convergence | A feature spanning architecture, frontend, backend and data, where parts can be built in parallel once contracts are agreed. |
| `audit-sweep.js` | `emberdoor-audit-sweep` | Scope, Audit, Verify, Synthesise | Codebase audits where the item list is discovered at runtime and every finding must survive an attempt to refute it. |
| `compliance-sweep.js` | `emberdoor-compliance-sweep` | Profile, Assess, Report | Compliance gap analysis where each control is assessed against real evidence rather than assumed. |

Workflow files run under the Claude Code workflow runtime: `Date.now()`, `new Date()` and
`Math.random()` throw, so timestamps must be passed through `args`.

### Playbooks

Declarative YAML wave definitions in `playbooks/`, consumed by the `orchestrate` skill and the
`emberdoor-orchestrator` agent.

| Playbook | Waves | Gates it enforces |
|---|---|---|
| `feature-delivery.yaml` | `analysis`, `implementation`, `convergence` | all artifacts valid; requirements have acceptance criteria; every threat has a mitigation and a test; tests written before implementation; the project test command passes; no stubbed acceptance criteria |
| `audit.yaml` | `scope`, `audit`, `verify`, … | scope is bounded; every finding has a failure scenario; only unrefuted findings advance |
| `cash-forecast.yaml` | `forecast` | all artifacts valid; the forecast adds up, and a week below zero was told to those who must act on it. A script of `emberdoor-economics` answers this one |
| `cross-border-facts.yaml` | `facts` | all artifacts valid; each fact about another country has its document, and the legal side was told of each new country; a person said that a professional will read each paper, where a country has no tax pack. Two scripts of `emberdoor-tax` answer these, also for the waves of other plans once the project keeps their registers |

The audit playbook runs `evidence-verifier` per finding at `opus`/`xhigh` with two lenses
(refutation, reachability), and defaults to *refuted* when the evidence is ambiguous.

### Output styles

Claude Code namespaces a plugin's output styles by plugin name, so the identifier is
`<plugin>:<name>`. The `emberdoor-core:` prefix is part of the name: the style picker shows it, and
`"outputStyle"` in `settings.json` is matched against the prefixed string. Setting
`"outputStyle": "Emberdoor Analyst"` matches nothing and silently falls back to the default style.

| Identifier | Voice |
|---|---|
| `emberdoor-core:Emberdoor Senior Engineer` | Direct, evidence-first, explicit about uncertainty and trade-offs. |
| `emberdoor-core:Emberdoor Analyst` | Shows the model, separates fact from assumption, states what would change the conclusion. |
| `emberdoor-core:Emberdoor PMO` | Status against plan, risks with owners, forecasts as ranges, bad news early. |

All three set `keep-coding-instructions: true`, so they overlay a voice on the built-in coding
instructions rather than replacing them.

## Configuration

`emberdoor init` writes `.emberdoor/config.json`. The kernel reads the keys below; a key of the wrong
type is ignored with the built-in default and reported by `emberdoor doctor`, and an unknown key is
kept but reported as `unknown setting`. The table is generated from `readConfig()` in
`plugins/emberdoor-core/lib/emberdoor.mjs`. Messages and overrides are in the
[configuration reference](/en/reference/configuration/).

<!-- gen:config:start -->
| Key | Type | Default | Effect |
|---|---|---|---|
| `indexTokenBudget` | positive number | `4000` | Cap on `.emberdoor/memory/INDEX.md`. Facts over the budget are left out of the index, not deleted. |
| `handoffSummaryTokenBudget` | positive number | `300` | Target size of a subagent's returned summary, read by the context firewall. |
| `enforcement` | "gate" \| "warn" \| "off" | `"gate"` | `gate` blocks; `warn` downgrades denials to a user prompt; `off` disables every guard hook, the subagent firewall and the connector gate. |
| `protectedPaths` | array of glob strings | 41 globs | Writes to a matching path escalate to the user. The default list holds CI workflows, lockfiles, applied migrations, Emberdoor's own config files and the lint, formatter and coverage-threshold configs. |
| `readBeforeWrite` | boolean | `true` | Ask on the first write to an existing file the session never read. |
| `secretScan` | boolean | `true` | Deny writes that put a credential pattern into a tracked file. |
| `verifyOnStop` | boolean | `true` | Enables the `verify-before-claiming` gate on `Stop` and `SubagentStop`. |
| `defaultBranchCommit` | "off" \| "ask" \| "deny" | `"ask"` | What the shell gate does when Claude commits on the default branch: ask you, refuse, or say nothing. |
| `memoryRetrieval` | object { maxFacts, minScore, promptMinScore } | `{"maxFacts":8,"minScore":1,"promptMinScore":3}` | `maxFacts` (positive number) caps `memory_search` hits and, as `min(5, maxFacts)`, the facts the `UserPromptSubmit` hook injects. `minScore` (number >= 0, default `1`) filters `memory_search` hits. `promptMinScore` (number >= 0, default `3`) is the score a fact needs before the hook injects it. |
| `tokenBudgets` | object | `{}` | Per-workflow token budgets. An entry with `mode: "stop"` is rejected with a message. |
| `learning` | object { correctionSessions } | `{"correctionSessions":0}` | In how many different sessions the same harmless preference (language, format, naming, tool) must be stated before it is written to memory without a review. `0` = never, the default: a person turns it on. |
| `overheadBudget` | object { eagerTokens, recallTokens } | `{"eagerTokens":5000,"recallTokens":150}` | Ceilings of `emberdoor tokens --budget`: `eagerTokens` (default `5000`) for what Emberdoor adds once per session, `recallTokens` (default `150`) for what it adds to a prompt no recorded fact answers. No hook reads it: it changes the exit code of that command and nothing else. |
| `lateral` | { "enabled": boolean } | `{"enabled":false}` | Opt in to the "Scan wide, strike narrow" card injected into pilot subagents. |
| `lateralStrike` | "off" \| "warn" \| "block" | `"off"` | What `strike-check` does when a pilot agent's reply lacks the `STRIKE:` line. |
| `runtime` | object { unsupported: "warn" \| "block" } | `{"unsupported":"warn"}` | What happens when the running Claude Code version does not run a protection this project has switched on (the [compatibility preflight](/en/reference/compatibility/#the-preflight)). `warn`, the default, tells you once per session and in `emberdoor doctor`. `block` also denies every Bash, PowerShell, file-write and MCP call until Claude Code is upgraded or a person records a dated override for `runtime-unsupported`; it also denies when the version cannot be read. `enforcement: "warn"` does not soften it; `enforcement: "off"` switches it off with every other gate. Across governing `.emberdoor/` directories one `block` wins. |
| `verify` | object { gate, profiles, stacks, claims, unrecognised, refuse, warnings, subagents } | `{"gate":"receipt","profiles":{},"stacks":[],"claims":{},"unrecognised":"claim","refuse":"phrases","warnings":false,"subagents":true}` | The completion gate. `gate`: `receipt` (default) asks for a verification receipt rebuilt by the hook; `phrase` leaves only the refusal of 0.3.5, with no receipt, so both can be measured. What counts as a verification command is decided in this order: `profiles`, the commands the project declares (`test`, `build`, `lint`, `typecheck`, each a list) — for any stack, and a kind named here replaces anything detected; then a recognised stack, one of `stacks` first and one of the shipped list after; then, with neither, the commands the project's CI workflows run; with none of the three the receipt says so (`emberdoor doctor` prints the state as `verify profile`). `stacks`: stacks the project adds without touching a plugin file, each `{ "id", "markers": [files], "profile": { kind: command }, "recognise": { kind: [commands] } }`; one with the id of a shipped stack replaces it. `claims`: which command kinds back which claim kind (`test`, `build`, `lint`, `typecheck`, `done`); by default each claim needs its own kind and `done` needs `test`. `unrecognised`: `claim` (default) treats a turn that edited a file other than documentation as a completion claim whatever its wording; `silent` checks only wording the gate recognises. `refuse`: which claims are refused; what the gate reads of every other one goes into the receipt. `phrases` (default): the stops the gate of 0.3.5 refused, decided by its own code. `claims`: also a message that says tests, a build or checks passed when the record contradicts it or holds nothing. `warnings`: `false` (default) shows nothing of the receipt; `true` shows it to the user and to the agent that started a subagent. Experimental: 8 of 30 sampled warnings were right. [Limits](/en/start/limits/#what-the-completion-gate-refuses) gives the measurements behind both defaults. `subagents`: `false` leaves `SubagentStop` uncovered. |
| `tdd` | object { level, failFirst } | `{"level":"warn","failFirst":true}` | Test-order evidence read from the transcript. `level`: `warn` (default) records in the receipt and as a `tdd_order_warning` metric when source was written before any failing test run; `off` records the verdict only. It never blocks: `gate` is refused. `failFirst`: `true` (default) looks, on a bug fix, for a test that failed before the fix and a run that passed after it, and records `no fail-first proof` when there is none. |
| `hookTiming` | boolean | `true` | Write one hook_timing event per hook run (hook name, tool name, exit code and duration only; no command, no path). On by default after emberdoor init. |
| `scale` | scale id | — | The scale axis (`solo`, `sme`, `enterprise`; see `profiles/scales.json`). No default: an unset scale is reported by `emberdoor doctor`, never invented. |
| `connectors` | { gate, toolClasses, map } | `{}` | `gate: false` switches the connector gate off; `toolClasses` maps `local`, `read`, `outward` and `irreversible` to regular expressions over full `mcp__` tool names; `map` gives, per id of the [connector catalogue](/en/reference/connectors/), the name or names of your MCP server, for `emberdoor doctor`. |
<!-- gen:config:end -->

## Limits

- Token counts are estimates at roughly four characters per token, not tokenizer output. They are
  accurate enough to enforce budgets; for billed usage use `/cost` and `/usage`.
- `memory_search` is keyword scoring, not semantic search. A fact whose title uses different words
  from your query may not surface.
- The `Stop` gate reads the whole transcript when the last message holds one of its phrases. For the
  receipt it reads the last 64 KiB, and up to 4 MiB where those do not settle it: a claim whose verification command ran further back is recorded as could-not-measure, not blocked.
