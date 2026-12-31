---
title: emberdoor-business
description: "Governance for a business run as an agent fleet: role design, a machine-written action ledger, decisions checked against measured outcomes, graded evidence."
sidebar:
  order: 10
last_reviewed: "2026-12-31"
---

`emberdoor-business` is the governance layer for a business run as an agent fleet. It ships
machinery, not roles. It does not give you a finance agent or a marketing team. It gives you the
checks that keep a fleet honest once one exists, because a fleet's rules decay unless something
runs them.

The decision rests on measurement. The plugin was built from a read-only audit of a real,
four-month-old fleet of 121 role files (30,716 lines), taken on 2026-10-29 from a private
repository that is not named here. The figures, each with its method, are in
`references/evidence.md` in the plugin:

- 47 of 121 roles were declared dormant. They held 37.4% of all role text (about 11,500 of 30,716
  lines).
- At least 25 of 121 roles left a trace in the message archive. That is a floor for that one
  trace, not a count of use, and not a ceiling: the traces fell silent between 2026-09-25 and
  2026-10-09, so how many roles were ever launched is unknown.
- The fleet's own validator found 621 violations the first time it ran. No process ever ran it
  again.
- 41 of 46 parked threads had no review date. Of the 5 that had one, 1 was ever closed.
- 17 of 272 decision records ever recorded the real outcome. Only 5 recorded a lesson.

The rules in that fleet were good. Compliance went to near zero within days, because nothing
checked them. Every part of this plugin answers that. A role exists only when it produces an
artifact. Dormancy is a claim that a command can falsify. The action trail is written by a hook,
not by the agent that was asked to remember. Every check has a third outcome, "could not
measure", which is never reported as a pass.

The public ecosystem was also surveyed in the same evidence file. Its figures are not quoted here,
because they were not independently verified.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-business@emberdoor
/plugin enable emberdoor-business@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- Agents push, publish, deploy or post on your behalf, and afterwards you cannot say which of
  those actions happened.
- The fleet has grown past what anyone launches, and nobody can say which role files are still
  true.
- Roles are marked dormant in prose, and nothing checks that the marker matches the roster or the
  file.
- Work is parked "until later" with no date, so it never comes back.
- Decisions carry an expected result but are never reviewed against it.
- A market figure, a demand statement or a competitor claim is about to decide something.
- Somebody has to choose a direction, and the options have never been written side by side.
- Recurring work stalls, and nobody can say at which step.

## When not to use it

- It is not a gate. Refusing a command is the `guard-bash` hook of `emberdoor-core`. The ledger only
  records afterwards.
- It does not decide whether an action was authorised. The row records a reference you name in
  configuration, or `null`.
- It does not write role files, decisions or the first version of an ADR. `emberdoor-dev:write-adr`
  writes ADRs.
- It does not give legal advice (`emberdoor-legal`), model money (`emberdoor-economics`) or
  substantiate outbound copy (`guard-claims.mjs` in `emberdoor-growth`).
- It does not hire people or staff a wave. `emberdoor-pmo` covers delivery roles, and
  `emberdoor-core:emberdoor-orchestrator` runs waves.
- It does not measure whether a role's output is good. No skill in this plugin does.

## Metrics

`compute-metrics` keeps one definition per metric in the `metric-registry` register and computes the
value from a CSV export of the project. One row is one use of a metric; `emberdoor register check
metric-registry` exits 1 when two uses disagree, or when a rate counts its numerator and denominator
over different records.

| Exit of `metric-compute.mjs` | Meaning |
|---|---|
| 0 | the value, with its window, row count, export and file hash |
| 1 | two definitions, or a rate over two sets |
| 2 | not measured: empty or non-numeric cell, missing column, partial export. Never 0 |

It does not filter the window, join exports or judge whether the export is complete. A partial export
is recognised only from a `rowLimit` you declare or a row with missing cells.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `decision-steward` | `opus` | `high` | 80 | all tools | memory: project |
| `evidence-grader` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `fleet-architect` | `opus` | `high` | 80 | all tools | memory: project |
| `integration-planner` | `sonnet` | `medium` | 40 | all tools |  |
| `process-analyst` | `sonnet` | `medium` | 40 | all tools |  |
| `programme-assurer` | `opus` | `xhigh` | 40 | all tools except `Write`, `Edit`, `NotebookEdit` |  |
| `strategy-analyst` | `opus` | `high` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `decision-steward` | Use to drive a business decision to its measured outcome — before it is taken, to make it reviewable (what must become true, the command or source that measures it, the review date or verifiable trigger); at the due date, to measure it, record the real outcome and a one-line lesson; and when the outcome contradicts the decision, to open a superseding decision instead of editing the old one. Also the reader of review-due.mjs output. Emits adr.v1. Do not use to write the ADR itself, to give legal advice, or to model money. | `adr.v1` → `.emberdoor/blackboard/<wave>/decision-steward.json` |
| `evidence-grader` | Use before a business claim is allowed to inform a decision — a market-size figure, a customer-demand statement, an interview quote, a competitor assertion, a survey result. Grades the evidence behind each claim A to E, marks model-generated or simulated input as synthetic (which can never carry a grade or enter an evidence list), and says "unknown" when nothing supports or refutes the claim. Emits finding.v1. Do not use to substantiate outbound marketing copy, to run statistics, or to conduct interviews. | `finding.v1` → `.emberdoor/blackboard/<wave>/evidence-grader.json` |
| `fleet-architect` | Use to design, shrink or repair the set of agent roles that runs a project's business functions — deriving each role from work that exists (an artifact, a recurring task, a named owner), giving it a write perimeter and an escalation target, and giving every dormant role a falsifiable wake-up trigger. Also use when a fleet has grown past what anyone launches, when a roster disagrees with the files on disk, or before adding a role. Emits plan.v1. Do not use to hire people, to orchestrate a wave, or to write the role files themselves. | `plan.v1` → `.emberdoor/blackboard/<wave>/fleet-architect.json` |
| `integration-planner` | Use when two projects or teams become one, a maintainer takes one over, a fork is absorbed or one splits: sequence what must be true before, on and after day one. Do not use for systems that exchange data (integration-architect), for a data room (transaction-coordinator) or to find a partner (collaborator-scout). | `plan.v1` → `.emberdoor/blackboard/<wave>/integration-planner.json` |
| `process-analyst` | Use when recurring work stalls or depends on one memory: map its steps, hand-offs and waits and name the waste. Do not use to measure a delivery board (flow-analyst), write the runbook (runbook-author) or design agent roles (fleet-architect). | `handoff.v2` → `.emberdoor/blackboard/<wave>/process-analyst.json` |
| `programme-assurer` | Use when a report says a programme is on track and a decision depends on it, or at a gate: run the commands that prove each milestone, then compare. Do not use to write the report (delivery-reporter), to check one claim (evidence-verifier) or to replan (roadmap-planner). | `review.v1` → `.emberdoor/blackboard/<wave>/programme-assurer.json` |
| `strategy-analyst` | Use when a strategic choice needs options a person can compare, including carrying on as today, with criteria fixed before scoring. Do not use after the choice (decision-steward), to write positioning (positioning-strategist) or for technology picks. | `handoff.v2` → `.emberdoor/blackboard/<wave>/strategy-analyst.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `audit-agent-fleet` | `/emberdoor-business:audit-agent-fleet [<agents-dir>...] [--roster <file>] [--root <project>] [--names <file>]` | `/emberdoor-business:audit-agent-fleet .claude/agents --roster fleet-roster.json --root .` |
| `check-change-message` | `/emberdoor-business:check-change-message <fact-sheet> [<variants glob>]` | `/emberdoor-business:check-change-message comms/facts.md "comms/audience-*.md"` |
| `compute-metrics` | `/emberdoor-business:compute-metrics [<metric name>] [--root <project>]` | `/emberdoor-business:compute-metrics trial-conversion --root .` |
| `deliberate-decision` | `/emberdoor-business:deliberate-decision "<question>" \| <record.json> --check` | `/emberdoor-business:deliberate-decision "Do we raise the price in spring?"` |
| `design-role-fleet` | `/emberdoor-business:design-role-fleet [--wave <id>] [--functions <file>]` | `/emberdoor-business:design-role-fleet --wave w1 --functions functions.json` |
| `frame-strategy` | `/emberdoor-business:frame-strategy "<question>" \| <case-id> [--check]` | `/emberdoor-business:frame-strategy "Which customers do we build the first paid version for?"` |
| `grade-evidence` | `/emberdoor-business:grade-evidence <claims.json>` | `/emberdoor-business:grade-evidence claims.json` |
| `map-process` | `/emberdoor-business:map-process "<process>" \| <process-id> [--check]` | `/emberdoor-business:map-process "Send the monthly invoices"` |
| `plan-combination` | `/emberdoor-business:plan-combination "<what becomes what>" [--check]` | `/emberdoor-business:plan-combination "tool-b into tool-a"` |
| `review-decisions` | `/emberdoor-business:review-decisions [--root <project>] [--on YYYY-MM-DD]` | `/emberdoor-business:review-decisions --root . --on 2026-12-08` |
| `review-portfolio` | `/emberdoor-business:review-portfolio [--ideas] [--check]` | `/emberdoor-business:review-portfolio --ideas` |
| `run-premortem` | `/emberdoor-business:run-premortem <plan or ADR> [--check]` | `/emberdoor-business:run-premortem docs/adr/0042-raise-the-price.md` |
| `set-decision-rights` | `/emberdoor-business:set-decision-rights [--check]` | `/emberdoor-business:set-decision-rights --check` |
| `set-objectives` | `/emberdoor-business:set-objectives [--period <name>] [--check]` | `/emberdoor-business:set-objectives --period 2027-Q1` |
| `track-benefits` | `/emberdoor-business:track-benefits [--health] [--check]` | `/emberdoor-business:track-benefits --health` |

| Skill | Use it when | Input → output |
|---|---|---|
| `audit-agent-fleet` | Use when you inherit or review a multi-agent setup, before adding roles, after a protocol change to check how many files still carry the old rule, or on a schedule. Not for permission rules, hooks or MCP configuration (use emberdoor-core audit-agent-surface), application code, or designing new roles (use design-role-fleet). | agent definitions + parked items -> measured drift report |
| `check-change-message` | Use before a reorganisation, a price change, a move, an incident note or a launch is announced to more than one audience. Sends nothing. Not for proving a marketing claim (emberdoor-growth check-claim-sources), or for finding which departments a change touches (emberdoor-core impact). | one fact sheet + texts for each audience -> figures and dates that do not agree |
| `compute-metrics` | Use when a report, review or key result names a number such as churn, conversion, revenue or activation, when two documents disagree on one, or when someone asks what a metric means here. Missing data is reported as not measured, never as zero. Not for statistics on a dataset (emberdoor-data) or for accounting figures that need a person's sign-off. | metric registry + CSV export -> value with window, row count and file hash |
| `deliberate-decision` | Use when a decision touches several departments, when every option hurts, or when one voice has been winning. Costs several agent runs. Never decides. Not for options with weighted scores (frame-strategy), for a technology choice (emberdoor-research evaluate-technology), or for a decision that is cheap to undo. | a question -> .emberdoor/deliberations/<name>.json, checked |
| `design-role-fleet` | Use before adding, splitting or merging roles in a multi-agent setup, when a business function has no owner, or when a proposed role cannot name the artifact it will produce this month. Not for writing role files, hiring people, orchestrating waves or auditing an existing fleet (use audit-agent-fleet). | work inventory -> plan.v1 (roles, perimeters, dormancy) |
| `frame-strategy` | Use when someone asks which market, customer, product or direction to pick, whether to stop something, or wants to see an earlier choice and its reason. Never chooses, and never signs for the person. Not for choosing a technology (emberdoor-research evaluate-technology), a full financial plan (emberdoor-economics business-plan), positioning text (emberdoor-growth), or reviewing decisions already past their date (review-decisions). | a question + the project's evidence -> strategy-cases, strategy-options and strategy-scores, checked |
| `grade-evidence` | Use before a claim about market size, demand, competitors or a pricing assumption is used to decide anything, when an evidence list is being assembled or reviewed, or when a claim's source is unclear. Not for substantiating outbound marketing copy (the emberdoor-growth guard-claims hook), statistical analysis (emberdoor-data) or running interviews. | claims.json -> grade table with UNKNOWN and exclusions |
| `map-process` | Use when a recurring task stalls, takes longer than anyone can explain, depends on one person's memory, or before automating it. Not for writing the runbook itself (emberdoor-core runbook), measuring a delivery board (emberdoor-pmo flow-analyst), or designing agent roles (design-role-fleet). | a recurring task as people describe it -> processes and process-steps, checked |
| `plan-combination` | Use before a merger of projects, a maintainer hand-over or a split. Never transfers a name, a repository or an access by itself, and never values the deal. Not for the records of a company transaction (emberdoor-deals), for extracting a service from code (emberdoor-dev decompose-service), or for finding the partner (emberdoor-growth find-collaborators). | a decision to combine or separate -> combination-items register and a plan in waves |
| `review-decisions` | Use on a weekly schedule, when review-due reports overdue items, or before a decision is cited as settled. Writes nothing without a measurement. Not for authoring architecture decisions (emberdoor-dev write-adr), legal conclusions (emberdoor-legal) or financial verification (emberdoor-economics). | docs/adr + parked items -> measured outcomes and dispositions |
| `review-portfolio` | Use when somebody has more projects than hours, when a project continues out of habit, or when an idea is being built and nobody tested it. Never decides, and never ranks people. Not for choosing between options of one question (frame-strategy), for a delivery backlog (emberdoor-pmo groom-backlog), or for the design of an experiment (emberdoor-data run-experiment). | projects + hours + ideas -> portfolio and idea-funnel registers, checked |
| `run-premortem` | Use before committing to a plan, a launch, a price or a budget, or when a plan rests on something nobody checked. Never says that a plan will work. Not for a security threat model (emberdoor-dev threat-model), for the regular review of known risks (emberdoor-pmo risk-review), or for an incident that happened (emberdoor-quality postmortem). | a plan -> assumptions register and risk.v1 files, checked |
| `set-decision-rights` | Use when two people think a decision is theirs, when nobody does, when everything waits for one person, or before agents get more freedom. Never gives a right to anybody by itself. Not for permissions in software (emberdoor-dev identity-engineer), for open source governance (emberdoor-oss governance-architect), or for designing agent roles (design-role-fleet). | types of decision -> decision-rights register, compared with docs/adr |
| `set-objectives` | Use when a team sets or reviews goals or OKRs, when a goal has no number, or when nobody can say which goal a piece of work serves. Never chooses a goal, and never types a grade. Not for choosing a direction (frame-strategy), for defining a metric (compute-metrics), for a delivery plan (emberdoor-pmo roadmap), or for rating people. | goals in words -> objectives and key-results registers, checked, with computed grades |
| `track-benefits` | Use when a programme is approved, when a milestone is called done, or when somebody asks whether a finished project was worth it. Keeps delivered and worked as two facts. Never reports a benefit nobody measured as met. Not for writing a status report (emberdoor-pmo status-report), for goals with no initiative (set-objectives), or for the money model (emberdoor-economics business-plan). | plan.v1 + key-results -> benefits and programme-checks registers, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `audit-agent-fleet` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`; Disallowed tools: `Write`, `Edit` |  | no |
| `check-change-message` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `compute-metrics` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(emberdoor.mjs register show *)`, `Bash(emberdoor.mjs register check *)`, `Bash(emberdoor.mjs register example *)` |  | no |
| `deliberate-decision` | `opus` | `high` | you or Claude | all tools |  | no |
| `design-role-fleet` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `mcp:blackboard_write`; Disallowed tools: `Write`, `Edit` |  | no |
| `frame-strategy` | `opus` | `high` | you or Claude | all tools |  | no |
| `grade-evidence` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`; Disallowed tools: `Write`, `Edit` |  | no |
| `map-process` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `plan-combination` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `review-decisions` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:memory_write` |  | no |
| `review-portfolio` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `run-premortem` | `opus` | `high` | you or Claude | all tools |  | no |
| `set-decision-rights` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `set-objectives` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `track-benefits` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
| Event | Matcher | Script | Timeout | On failure | What it does |
|---|---|---|---|---|---|
| `PostToolUse` | `Bash\|PowerShell\|Monitor\|Write\|Edit\|WebFetch` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
| `PostToolUse` | `mcp__.*` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
| `PostToolUseFailure` | `Bash\|PowerShell\|Monitor\|Write\|Edit\|WebFetch` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
| `PostToolUseFailure` | `mcp__.*` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
| `PreSkillShellCommand` | `Bash\|PowerShell` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
<!-- gen:hooks:end -->

## The action ledger

`hooks/action-ledger.mjs` runs after `Bash`, `Write`, `Edit` and `WebFetch` calls, and after their
failures. It appends one line to `.emberdoor/audit/actions.jsonl` for each outward or irreversible
call. Routine calls are not recorded, because a ledger that records everything is a log nobody
reads.

It also runs on `PreSkillShellCommand`, so an outward or irreversible command that a skill runs while
loading gets a row, with `source: "skill-injection"` and `outcome: "pending"`.

Since M17 it also runs after MCP connector calls (`mcp__.*`, its own matcher group). A connector
call is classified by its tool name alone, with a byte-identical copy of `emberdoor-core`'s
`data/outward-tools.json` and the project's `connectors.toolClasses`, exactly as the
`connector-gate.mjs` gate classifies it. Its row has `action` set to the tool name, `target` to the
server, then `source: "connector"` and `approvedBy` (the approver of an active
`.emberdoor/approvals.json` attestation, or `null`). Nothing from the call's input or output is
written. A call the gate denied, or the user declined, never runs and has no row.

The hook has no output channel. It writes nothing to stdout or stderr, exits 0 on every input,
and cannot block a call. On input it does not understand it writes nothing, because a hook that
crashes on a payload is worse than no hook.

### Classes

| Class | What it covers | Recorded |
|---|---|---|
| `routine` | reads, local writes inside the project, tests, builds | No |
| `outward` | anything a third party can observe: a `git push` that is not forced, `gh` mutations of issues, pull requests, releases and the API, a package publish, `docker push`, an HTTP request that is not a GET, a copy to a remote host or bucket | Yes |
| `irreversible` | history rewrites (`git rebase`, `git reset --hard`, `git commit --amend`, a forced push), deploy and infrastructure apply (`terraform apply`, `kubectl apply` and `delete`, every `ansible-playbook` run), destructive commands on a database or the filesystem, account and billing actions | Yes |

The built-in table is a floor, not a census. It is deliberately conservative, and it will miss a
tool it has never heard of. The project extends it in configuration.

### Configuration

The hook reads `.emberdoor/config.json`, the same file the kernel reads. It uses three keys:

- `business.actionLedger`: `false` switches the ledger off. Any other value leaves it on.
- `business.actionClasses`: a list of patterns for each class, `routine`, `outward` or
  `irreversible`. Each entry is a case-insensitive regular expression, or an object with `tool`
  and `pattern`. It is matched against one simple command (Bash), a file path (Write, Edit) or a
  URL (WebFetch). A configured entry is consulted before the built-in table, and for a matching
  Bash command its class replaces the built-in one, so a project can demote a default. If several
  classes match, the most severe wins. A pattern that does not compile is ignored, not fatal.
- `business.authorisation`: a reference, such as an ADR number, copied verbatim into
  `authorisedBy`. An object keyed by class gives each class its own reference. It is never
  inferred, and it is `null` when absent.

```json
{
  "business": {
    "actionLedger": true,
    "actionClasses": {
      "routine": ["^git push origin docs-preview$"],
      "outward": [{ "tool": "Bash", "pattern": "\\bmycli\\s+announce\\b" }],
      "irreversible": ["\\bmycli\\s+wipe\\b"]
    },
    "authorisation": "ADR-0012"
  }
}
```

**`emberdoor.mjs doctor` type-checks these keys.** The plugin declares them in `data/config-keys.json`, and
`emberdoor.mjs doctor` checks them with the kernel's own settings while `emberdoor-business` is enabled: a wrong
type prints `config.json: "business.actionLedger" must be true or false, got ... — declared by
emberdoor-business`, a misspelled key prints `unknown setting "business.<key>" — emberdoor-business declares no
such key`. With the plugin disabled nothing reads `business`, and doctor reports it as an unknown setting.

### When it is silent

The hook does nothing until the project opts in. It is silent, and creates nothing, in three
cases:

1. `.emberdoor/` does not exist, which means `emberdoor.mjs init` has not run.
2. `.emberdoor/config.json` sets `enforcement` to `"off"`.
3. `business.actionLedger` is `false`.

`enforcement: "warn"` does not switch it off on its own. Only `enforcement: "off"` or the ledger's
own flag does. There is no override arm, because an override is the escape hatch of a gate, and
this is not a gate.

### The notice of reserved acts, switched off

`hooks/notice-switch.mjs` runs when a session starts. If `boundaryNotice` in `.emberdoor/engagement-rules.json` is not what
the ledger last said, it adds a row with `class: "setting"` and `action: "boundaryNotice: off"` or `on`. In that row `ts` is
when the change was seen, and `agent` is `null`, because who edited the file is not known. A change undone before the next
session is not seen. The ledger is never cut or rotated. If the hook cannot search or write it (a link in its place, no
permission, or no such row in its last 64 MB), it tells you when the session starts.

### Row format

Each row has these keys, in this order: `ts`, `agent`, `agentId`, `sessionId`, `class`, `tool`,
`action`, `target`, `permissionMode`, `outcome`, `authorisedBy`. `action` and `target` are capped
at 300 characters. Credentials are masked, as [below](#credentials-in-the-ledger).

- `agent` and `agentId` are the payload's `agent_type` and `agent_id`, or `"main"` and `null`.
  They are never guessed from anything else.
- `outcome` is `ok` only on a `PostToolUse` event whose response is an object with no failure
  marker. It is `failed` when the failure event fired or the response carries a failure marker,
  and `pending` in every other case, including a missing response and a command that
  Claude Code moved to the background, which has not finished.
- The hook never writes `supersedes`. A correction is a new row, written by whoever makes it.

## Scripts and exit codes

Both scripts are Node programs (version 22 or later) that use only the standard library and
import nothing from another plugin. Each exits with one of three codes. The third is the reason
the scripts exist.

| Exit | `fleet-lint` | `review-due` |
|---|---|---|
| 0 | clean: everything named was measured and nothing was found | nothing is overdue |
| 1 | at least one violation | something is overdue, or, with `--fail-undated`, something is undated |
| 2 | could not measure: a directory is missing or unreadable, a file cannot be read, a directory holds no agents, the roster cannot be read, or the arguments are unusable | could not measure: `--root` is missing, none of the six locations exists, a file cannot be read, or the arguments are unusable |

Exit 2 answers one question: did the check measure anything? A check must never go green because
its input moved. A typo in a path, a renamed folder or an empty glob would otherwise look like a
clean run. When 1 and 2 both apply, the result is 2, and the findings are still printed. An
uncaught exception is also reported as 2.

### fleet-lint

Usage: `node scripts/fleet-lint.mjs [<dir>...] [--json] [--roster <file>] [--strict-descriptions]`. With no directory it
reads `.claude/agents`. It checks these classes, each named by its id in the output:

1. `name-frontmatter`: `name:` is missing, is not kebab-case, or differs from the filename.
2. `name-duplicate`: the same name is declared in two scanned files.
3. `description`: it is missing or shorter than 40 characters. A separate id, `description-when`,
   flags a description with no "when to use" clause; it is a warning unless you pass
   `--strict-descriptions`.
4. `dormancy-mismatch`: the body's `## Status: dormant` section and the description's
   `DORMANT until:` prefix must both be present or both absent.
5. `trigger-unverifiable`: a dormancy trigger must carry a `verify:` clause that names a command or
   a file.
6. `roster-drift`: with `--roster`, every roster entry must exist on disk and every agent must be
   listed.
7. `forbidden-key`: `permissionMode`, `mcpServers` or `hooks` in frontmatter, which the plugin
   loader discards.

A file with no frontmatter block, or with one that is never closed, is reported as `frontmatter`.
With `--json` the script prints one object, including the agents it found, which is the input a
roster generator should read.

### review-due

Usage: `node scripts/review-due.mjs [--root <dir>] [--on YYYY-MM-DD] [--json] [--fail-undated]
[--pending-days <n>] [--check-locks]`. It reads six places:

- `.emberdoor/blackboard`: artifacts whose top-level `status` is `blocked`, `partial`, `awaiting-reply`
  or `in-progress`, with a date in `reviewBy`, `reviewOn`, `review_on`, `reviewDate`, `dueOn`, `due` or
  `expires`, at the top level or in `meta`. Without a date the first three are listed as undated and
  `in-progress` is skipped.
- `docs/adr`: a `reviewOn:` or `expires:` line in the first 60 lines. ADRs whose status is
  `superseded`, `rejected`, `deprecated`, `closed` or `withdrawn` are skipped.
- `.emberdoor/memory/facts`: the same, skipping facts that another fact supersedes.
- `.emberdoor/audit/actions.jsonl`: rows whose `outcome` is `pending` and that no later row
  supersedes. A row carries no promise, so it is overdue once it is older than `--pending-days`,
  which is one day by default. That default is an assumption, not a measurement. A row's own
  `reviewOn` wins over it.

- `.emberdoor/registers`: rows of `objectives`, `assumptions`, `processes` and `strategy-cases` that still wait for their day.
- `.emberdoor/deliberations`: a decision with a day to look at the result and no outcome yet.

An item is overdue when its date is strictly before `--on`, so a review due today is not yet late.
Parked items with no usable date are listed as undated. They are not overdue, and they change the
exit code only with `--fail-undated`. Failing every project that has an old blocked artifact would
get the script switched off.

## Registers: a choice and a process

`frame-strategy` and `map-process` keep their work in registers, plain files under `.emberdoor/registers/` that a command checks.
You can also fill them by hand or from a spreadsheet: `emberdoor.mjs register example <id> --csv` prints the
header.

| Skill | Registers | It answers |
|---|---|---|
| `frame-strategy` | `strategy-cases`, `strategy-options`, `strategy-scores` | What could we do, what does each option make us give up, who decides, and when do we look at the result? |
| `map-process` | `processes`, `process-steps` | Who does what, what does each step leave behind, and where is time lost? |

```bash
emberdoor.mjs register check strategy-options
```

With two options and "carry on as today" on file, and four asked for, it prints this and exits `1`:

```text
.emberdoor/registers/strategy-options.json:4  first-market-same  case  too-few-options: case "first-market": 3 found, at least 4 expected. With fewer options than you asked for, this is a plan looking for a signature, not a choice.
```

Exit `0` means the rows keep every rule. Exit `2` means it could not measure, and it is not a pass. That
is also the answer while you have not chosen one of these two numbers in `.emberdoor/config.json`, because
neither has a default:

| Key | The question it answers |
|---|---|
| `business.strategyMinOptions` | How many options, counting "carry on as today", must a case have before you choose? |
| `business.processRunbookAbove` | Above how many times a month must a process have a runbook? |

What the checks hold you to:

- The person who decides is a person. An agent, a model or "the owner" is refused.
- "Carry on as today" is always one of the options, exactly once.
- Scores come after the criteria, the weights add up to 100, and each score points at something.
- A decided case has a reason, a result to expect and a day to look at it.
- A process that runs more often than your number has a runbook. A step where work waits says why, and a
  time called measured has a record.

What they do not see: a better option that nobody wrote down, two options that say the same thing in
other words, or whether an estimated time is right. `node scripts/process-lint.mjs` adds up the minutes
of each process, and keeps measured and estimated apart. Emberdoor lays out the choice. A person takes it, and
nothing here is investment, legal or tax advice.

## Engagements: from the request to the closing

Five skills and two agents drive the engagements of `emberdoor-core`
([what an engagement is](/en/plugins/core/#engagements)). The records, the rules and the refusals are in the core, and
work without this plugin.

| Step | Skill | Agent it sends out |
|---|---|---|
| Is it worth a record, and what is in it | `open-engagement` | `engagement-lead` proposes the scope |
| Who would work on it | `staff-engagement` | none |
| Are the reviews done | `review-engagement` | the reviewers of each department, then `engagement-quality-reviewer` for the whole work |
| What stands in the way of closing it | `close-engagement` | `memory-curator` and `runbook-author` |
| Where does everything stand | `engagement-status` | none |

Claude can start `open-engagement` by itself, because the skills of other departments offer it. The other four start only when
you type them, for example `/emberdoor-business:engagement-status`, so they cost no tokens in a session that does not use them.

None of them accepts, closes, declines or waives: the command refuses that in the shell of an agent. The two agents
have been checked as files, and have not been measured on real work.

The skills of accounting, tax, assurance, deals and risk, and the legal register of the entity, ask first whether an accepted
engagement names their department and says who asked, for which entity, where, for which period and who will read the work. If
not, they stop and list what is missing. One engagement can cover a year of the same work.

## Goals, hard decisions and announcements

| Skill | It answers | Its check |
|---|---|---|
| `set-objectives` | Which number says that a goal was reached, from where to where, by when, and who can measure it? | `okr-lint.mjs` |
| `deliberate-decision` | What does each department see, who disagrees and why, and what did the person choose? | `deliberation-lint.mjs` |
| `run-premortem` | What must be true for this plan to work, and what would show that it is not? | `assumption-lint.mjs` |
| `check-change-message` | Do staff, customers and partners hear the same figures and dates? | `comms-check.mjs` |

Each check exits `0` when it found nothing, `1` when it names something, `2` when it could not measure.

- A key result such as "Assess customer satisfaction" is an activity, also with "in Q1" or a year in it: `okr-lint.mjs` asks what will have changed. Grades are
  computed from the three numbers and never typed. How many goals you allow is `business.okrRange`, with no default.
- `deliberation-lint.mjs` compares the views. Ten words in a row that two of them share, and that are not in the brief or in the
  evidence, are shown to you. It also names a dissent that the synthesis lost, and a decision that no person took. Each view is
  one agent run, so a deliberation costs several.
- An open assumption that rests on evidence of grade D or E needs a `risk.v1` file.
- `comms-check.mjs` reads "1 March 2027", "1 marzo 2027" and "01/03/2027" as one day, and "12.000 €" and "EUR 12,000" as one
  amount. It does not see a figure written in words, and it sends nothing.

A decision can also stay closed for a while. Write `lockedUntil: 2027-03-01` in its record, and
`review-due.mjs --check-locks` exits `1` when another decision replaces it before that day with no `releaseReason:` and no
`triggerFired:`.

What these do not see: whether a goal is worth reaching, whether a view is any good, or an assumption that nobody wrote down.
They never score a person.

## Projects, benefits and who decides

| Skill | Registers | It answers |
|---|---|---|
| `frame-strategy` | `issue-tree`, `scenarios`, `market-entries` | Which smaller questions decide this one, what could change around us, and what do we know about a new market? |
| `review-portfolio` | `portfolio`, `idea-funnel` | Which projects take the hours, and what would stop each idea? |
| `track-benefits` | `benefits`, `programme-checks` | Did the finished work bring what it was paid for, and does the last report agree with the commands? |
| `set-decision-rights` | `decision-rights` | Who takes which decision, who steps in, and what may an agent decide alone? |
| `plan-combination` | `combination-items` | When two projects become one, or one becomes two, what must be true on the first day? |

```bash
node scripts/benefits-lint.mjs
node scripts/programme-health.mjs --plan plans/support.json
node scripts/decision-rights-lint.mjs
```

- A benefit points at a key result, so its numbers are written once. Its state is computed. A value measured before its day does not
  count, and a benefit nobody measured after its day exits `1`: it is not met.
- `programme-health.mjs` compares the `programme-checks` register with the gates of the `plan.v1`. A failed gate exits `1` whatever the
  report says, and so does a command nobody ran or a wave with no command. It runs nothing itself. It prints the
  verdict of the review: `block` when it found something, also when something else could not be measured. `programme-record.mjs` writes
  the rows, and accepts only a command of the plan.
- `decision-rights-lint.mjs` reads the decision records that carry `decisionType:`. It names an accepted one with no person behind it.
- A new market cannot be a `go` while the questions on local rules are open.

Three numbers are yours and have no default: `business.scenariosMax`, `business.portfolioHours` and
`business.healthMaxExportAgeDays`. Until you choose, the check that needs one answers `2`.

## What this department never does

It never chooses for the person who decides, never signs for them, never transfers a repository, a name or an access, and never gives investment, legal or tax advice. Every case and
every decision names a person, and the checks refuse the name of an agent there.

## The claims file

`/emberdoor-business:grade-evidence <claims.json>` reads a JSON object with a non-empty `claims` array. Each claim has
`id`, `claim` and an `evidence` array; each evidence item has `kind`, `ref`, `date` and `excerpt`.

```json
{
  "claims": [
    {
      "id": "C-01",
      "claim": "Median checkout abandonment is 38%",
      "evidence": [
        { "kind": "observed", "ref": "sqlite3 analytics.db \"select ...\"", "date": "2026-10-20", "excerpt": "0.38 (n=4310)" }
      ]
    }
  ]
}
```

`kind` is one of `observed`, `account`, `intent`, `opinion`, `supposition` or `synthetic`; any other value is
`unclassified` and an item without `date` is `undated`. Neither is graded. `synthetic` items are excluded.
The skill is read-only (`disallowed-tools: Write Edit`) and returns the grade table in the conversation.
Its input check exits `0` when every item is classified and dated, `1` when some are not, and `2` when the
file is unreadable or has no `claims`.

## Not a memory tier

`.emberdoor/audit/actions.jsonl` is an audit trail. It is not a fifth memory tier, and it does not
claim to be one. `AUTHORING.md` §3 names four tiers and says never to invent a fifth: T0 scratch,
T1 facts, T2 runbooks and T3 decisions. The ledger belongs to none of them, because nothing
retrieves it into context. No agent reads it back into its prompt, and no other file in this
repository refers to it. Its only reader is `review-due.mjs`, which treats pending rows as work to
chase. Read it as a record of what happened, and as input for a person or a sweep. Do not read it
as a memory an agent can rely on.

### Credentials in the ledger

The hook masks the value in the usual shapes: a variable or an option named like a credential
(`DB_PASSWORD=…`, `--token …`), `curl -u`, `mysql -p`, `gh secret set --body`, headers, cookies and web
addresses. When a command may hold a credential in a shape it cannot mask, such as a pipe into
`docker login`, the row keeps the names of the programs and says that the arguments were not recorded.

A value with nothing beside it that says what it is, such as `login <value>`, a variable with a neutral
name (`export A=<value>`) or a header with a name of your own, is still recorded.

**Rows written by versions before this one may hold a credential.** They are not rewritten. To check:

1. In your own terminal, not through Claude, because the output shows the values, run
   `grep -nEi '(token|secret|passw|api.?key|-u |-p|--body)' .emberdoor/audit/actions.jsonl`.
2. If a row holds a real credential, revoke it and create a new one. Do this first: removing the text
   does not make the old value safe.
3. `git log --oneline -- .emberdoor/audit/actions.jsonl` says whether the file was ever committed. If the
   commit left your computer, treat the value as public.
4. To stop committing the ledger, add `.emberdoor/audit/` to `.gitignore` and run
   `git rm --cached -r .emberdoor/audit`. Whether to edit the old rows is your decision: the ledger is a
   trail, so say what you removed and when.

## Limits

- The hook reads the command text, not its effect. `./deploy.sh` is routine until you add it to
  `business.actionClasses`. The absence of a row is not evidence that nothing outward happened.
- It sees calls made through `Bash`, `Write`, `Edit` and `WebFetch`, and MCP tools (`mcp__.*`), the last
  classified by tool name alone. A connector the classification table does not know is treated as outward; a
  `local` or `read` connector call is not recorded.
- `emberdoor.mjs init` adds `.emberdoor/scratch/`, `.emberdoor/metrics/` and `.emberdoor/blackboard/` to
  `.gitignore`, but not `.emberdoor/audit/`. The ledger is therefore committed unless you ignore
  it. Keep secrets off command lines, and decide about the ledger before the first outward action.
- The one-day pending default, the 90-day and 30-day decision horizons used by `decision-steward`,
  and the 15% dormant-text threshold used by `fleet-architect` are working defaults. The sources
  label them as assumptions or working thresholds, not as measurements.
- The evidence has a date. The audit could not see traces after about 2026-09-25, so "at least 25
  of 121" is a floor over the period it covers and says nothing about the period after it.
- `evidence-grader` grades the evidence, not the claim. An A means the observation can be repeated
  by someone else with the reference given. It does not mean the inference drawn from it is right.
