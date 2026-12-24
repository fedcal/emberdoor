---
title: foundry-business
description: "Governance for a business run as an agent fleet: role design, a machine-written action ledger, decisions checked against measured outcomes, graded evidence."
sidebar:
  order: 10
last_reviewed: "2026-12-24"
---

`foundry-business` is the governance layer for a business run as an agent fleet. It ships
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
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `foundry-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/foundry
/plugin install foundry-business@foundry
/plugin enable foundry-business@foundry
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

- It is not a gate. Refusing a command is the `guard-bash` hook of `foundry-core`. The ledger only
  records afterwards.
- It does not decide whether an action was authorised. The row records a reference you name in
  configuration, or `null`.
- It does not write role files, decisions or the first version of an ADR. `foundry-dev:write-adr`
  writes ADRs.
- It does not give legal advice (`foundry-legal`), model money (`foundry-economics`) or
  substantiate outbound copy (`guard-claims.mjs` in `foundry-growth`).
- It does not hire people or staff a wave. `foundry-pmo` covers delivery roles, and
  `foundry-core:foundry-orchestrator` runs waves.
- It does not measure whether a role's output is good. No skill in this plugin does.

## Metrics

`compute-metrics` keeps one definition per metric in the `metric-registry` register and computes the
value from a CSV export of the project. One row is one use of a metric; `foundry register check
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

| Agent | Use it when | Writes |
|---|---|---|
| `decision-steward` | Use to drive a business decision to its measured outcome — before it is taken, to make it reviewable (what must become true, the command or source that measures it, the review date or verifiable trigger); at the due date, to measure it, record the real outcome and a one-line lesson; and when the outcome contradicts the decision, to open a superseding decision instead of editing the old one. Also the reader of review-due.mjs output. Emits adr.v1. Do not use to write the ADR itself, to give legal advice, or to model money. | `adr.v1` → `.foundry/blackboard/<wave>/decision-steward.json` |
| `evidence-grader` | Use before a business claim is allowed to inform a decision — a market-size figure, a customer-demand statement, an interview quote, a competitor assertion, a survey result. Grades the evidence behind each claim A to E, marks model-generated or simulated input as synthetic (which can never carry a grade or enter an evidence list), and says "unknown" when nothing supports or refutes the claim. Emits finding.v1. Do not use to substantiate outbound marketing copy, to run statistics, or to conduct interviews. | `finding.v1` → `.foundry/blackboard/<wave>/evidence-grader.json` |
| `fleet-architect` | Use to design, shrink or repair the set of agent roles that runs a project's business functions — deriving each role from work that exists (an artifact, a recurring task, a named owner), giving it a write perimeter and an escalation target, and giving every dormant role a falsifiable wake-up trigger. Also use when a fleet has grown past what anyone launches, when a roster disagrees with the files on disk, or before adding a role. Emits plan.v1. Do not use to hire people, to orchestrate a wave, or to write the role files themselves. | `plan.v1` → `.foundry/blackboard/<wave>/fleet-architect.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `audit-agent-fleet` | `/foundry-business:audit-agent-fleet [<agents-dir>...] [--roster <file>] [--root <project>] [--names <file>]` | `/foundry-business:audit-agent-fleet .claude/agents --roster fleet-roster.json --root .` |
| `compute-metrics` | `/foundry-business:compute-metrics [<metric name>] [--root <project>]` | `/foundry-business:compute-metrics trial-conversion --root .` |
| `design-role-fleet` | `/foundry-business:design-role-fleet [--wave <id>] [--functions <file>]` | `/foundry-business:design-role-fleet --wave w1 --functions functions.json` |
| `frame-strategy` | `/foundry-business:frame-strategy "<question>" \| <case-id> [--check]` | `/foundry-business:frame-strategy "Which customers do we build the first paid version for?"` |
| `grade-evidence` | `/foundry-business:grade-evidence <claims.json>` | `/foundry-business:grade-evidence claims.json` |
| `map-process` | `/foundry-business:map-process "<process>" \| <process-id> [--check]` | `/foundry-business:map-process "Send the monthly invoices"` |
| `review-decisions` | `/foundry-business:review-decisions [--root <project>] [--on YYYY-MM-DD]` | `/foundry-business:review-decisions --root . --on 2026-12-08` |

| Skill | Use it when | Input → output |
|---|---|---|
| `audit-agent-fleet` | Use when you inherit or review a multi-agent setup, before adding roles, after a protocol change to check how many files still carry the old rule, or on a schedule. Not for permission rules, hooks or MCP configuration (use foundry-core audit-agent-surface), application code, or designing new roles (use design-role-fleet). | agent definitions + parked items -> measured drift report |
| `compute-metrics` | Use when a report, review or key result names a number such as churn, conversion, revenue or activation, when two documents disagree on one, or when someone asks what a metric means here. Missing data is reported as not measured, never as zero. Not for statistics on a dataset (foundry-data) or for accounting figures that need a person's sign-off. | metric registry + CSV export -> value with window, row count and file hash |
| `design-role-fleet` | Use before adding, splitting or merging roles in a multi-agent setup, when a business function has no owner, or when a proposed role cannot name the artifact it will produce this month. Not for writing role files, hiring people, orchestrating waves or auditing an existing fleet (use audit-agent-fleet). | work inventory -> plan.v1 (roles, perimeters, dormancy) |
| `frame-strategy` | Use when someone asks which market, customer, product or direction to pick, whether to stop something, or wants to see an earlier choice and its reason. Never chooses, and never signs for the person. Not for choosing a technology (foundry-research evaluate-technology), a full financial plan (foundry-economics business-plan), positioning text (foundry-growth), or reviewing decisions already past their date (review-decisions). | a question + the project's evidence -> strategy-cases, strategy-options and strategy-scores, checked |
| `grade-evidence` | Use before a claim about market size, demand, competitors or a pricing assumption is used to decide anything, when an evidence list is being assembled or reviewed, or when a claim's source is unclear. Not for substantiating outbound marketing copy (the foundry-growth guard-claims hook), statistical analysis (foundry-data) or running interviews. | claims.json -> grade table with UNKNOWN and exclusions |
| `map-process` | Use when a recurring task stalls, takes longer than anyone can explain, depends on one person's memory, or before automating it. Not for writing the runbook itself (foundry-core runbook), measuring a delivery board (foundry-pmo flow-analyst), or designing agent roles (design-role-fleet). | a recurring task as people describe it -> processes and process-steps, checked |
| `review-decisions` | Use on a weekly schedule, when review-due reports overdue items, or before a decision is cited as settled. Writes nothing without a measurement. Not for authoring architecture decisions (foundry-dev write-adr), legal conclusions (foundry-legal) or financial verification (foundry-economics). | docs/adr + parked items -> measured outcomes and dispositions |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `audit-agent-fleet` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`; Disallowed tools: `Write`, `Edit` |  | no |
| `compute-metrics` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash(foundry.mjs register show *)`, `Bash(foundry.mjs register check *)`, `Bash(foundry.mjs register example *)` |  | no |
| `design-role-fleet` | `opus` | `high` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `mcp:blackboard_write`; Disallowed tools: `Write`, `Edit` |  | no |
| `frame-strategy` | `opus` | `high` | you or Claude | all tools |  | no |
| `grade-evidence` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`; Disallowed tools: `Write`, `Edit` |  | no |
| `map-process` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `review-decisions` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit`, `mcp:memory_write` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
| Event | Matcher | Script | Timeout | On failure | What it does |
|---|---|---|---|---|---|
| `PostToolUse` | `Bash\|Write\|Edit\|WebFetch` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
| `PostToolUse` | `mcp__.*` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
| `PostToolUseFailure` | `Bash\|Write\|Edit\|WebFetch` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
| `PostToolUseFailure` | `mcp__.*` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
| `PreSkillShellCommand` | `Bash\|PowerShell` | `action-ledger.mjs` | 10 s |  | Appends one ledger row for each outward or irreversible action; records only, never gates, never prints. |
<!-- gen:hooks:end -->

## The action ledger

`hooks/action-ledger.mjs` runs after `Bash`, `Write`, `Edit` and `WebFetch` calls, and after their
failures. It appends one line to `.foundry/audit/actions.jsonl` for each outward or irreversible
call. Routine calls are not recorded, because a ledger that records everything is a log nobody
reads.

It also runs on `PreSkillShellCommand`, so an outward or irreversible command that a skill runs while
loading gets a row, with `source: "skill-injection"` and `outcome: "pending"`.

Since M17 it also runs after MCP connector calls (`mcp__.*`, its own matcher group). A connector
call is classified by its tool name alone, with a byte-identical copy of `foundry-core`'s
`data/outward-tools.json` and the project's `connectors.toolClasses`, exactly as the
`connector-gate.mjs` gate classifies it. Its row has `action` set to the tool name, `target` to the
server, then `source: "connector"` and `approvedBy` (the approver of an active
`.foundry/approvals.json` attestation, or `null`). Nothing from the call's input or output is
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

The hook reads `.foundry/config.json`, the same file the kernel reads. It uses three keys:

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

**`foundry.mjs doctor` type-checks these keys.** The plugin declares them in `data/config-keys.json`, and
`foundry.mjs doctor` checks them with the kernel's own settings while `foundry-business` is enabled: a wrong
type prints `config.json: "business.actionLedger" must be true or false, got ... — declared by
foundry-business`, a misspelled key prints `unknown setting "business.<key>" — foundry-business declares no
such key`. With the plugin disabled nothing reads `business`, and doctor reports it as an unknown setting.

### When it is silent

The hook does nothing until the project opts in. It is silent, and creates nothing, in three
cases:

1. `.foundry/` does not exist, which means `foundry.mjs init` has not run.
2. `.foundry/config.json` sets `enforcement` to `"off"`.
3. `business.actionLedger` is `false`.

`enforcement: "warn"` does not switch it off on its own. Only `enforcement: "off"` or the ledger's
own flag does. There is no override arm, because an override is the escape hatch of a gate, and
this is not a gate.

### Row format

Each row has these keys, in this order: `ts`, `agent`, `agentId`, `sessionId`, `class`, `tool`,
`action`, `target`, `permissionMode`, `outcome`, `authorisedBy`. `action` and `target` are capped
at 300 characters, and credentials are removed on a best-effort basis.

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
| 2 | could not measure: a directory is missing or unreadable, a file cannot be read, a directory holds no agents, the roster cannot be read, or the arguments are unusable | could not measure: `--root` is missing, none of the four locations exists, a file cannot be read, or the arguments are unusable |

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
[--pending-days <n>]`. It reads four places:

- `.foundry/blackboard`: artifacts whose top-level `status` is `blocked`, `partial`, `awaiting-reply`
  or `in-progress`, with a date in `reviewBy`, `reviewOn`, `review_on`, `reviewDate`, `dueOn`, `due` or
  `expires`, at the top level or in `meta`. Without a date the first three are listed as undated and
  `in-progress` is skipped.
- `docs/adr`: a `reviewOn:` or `expires:` line in the first 60 lines. ADRs whose status is
  `superseded`, `rejected`, `deprecated`, `closed` or `withdrawn` are skipped.
- `.foundry/memory/facts`: the same, skipping facts that another fact supersedes.
- `.foundry/audit/actions.jsonl`: rows whose `outcome` is `pending` and that no later row
  supersedes. A row carries no promise, so it is overdue once it is older than `--pending-days`,
  which is one day by default. That default is an assumption, not a measurement. A row's own
  `reviewOn` wins over it.

An item is overdue when its date is strictly before `--on`, so a review due today is not yet late.
Parked items with no usable date are listed as undated. They are not overdue, and they change the
exit code only with `--fail-undated`. Failing every project that has an old blocked artifact would
get the script switched off.

## Registers: a choice and a process

`frame-strategy` and `map-process` keep their work in registers, plain files under `.foundry/registers/` that a command checks.
You can also fill them by hand or from a spreadsheet: `foundry.mjs register example <id> --csv` prints the
header.

| Skill | Registers | It answers |
|---|---|---|
| `frame-strategy` | `strategy-cases`, `strategy-options`, `strategy-scores` | What could we do, what does each option make us give up, who decides, and when do we look at the result? |
| `map-process` | `processes`, `process-steps` | Who does what, what does each step leave behind, and where is time lost? |

```bash
foundry.mjs register check strategy-options
```

With two options and "carry on as today" on file, and four asked for, it prints this and exits `1`:

```text
.foundry/registers/strategy-options.json:4  first-market-same  case  too-few-options: case "first-market": 3 found, at least 4 expected. With fewer options than you asked for, this is a plan looking for a signature, not a choice.
```

Exit `0` means the rows keep every rule. Exit `2` means it could not measure, and it is not a pass. That
is also the answer while you have not chosen one of these two numbers in `.foundry/config.json`, because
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
other words, or whether an estimated time is right. The checks do not add up the minutes of a process
either. The skill does it with the figures in view. Foundry lays out the choice. A person takes it, and
nothing here is investment, legal or tax advice.

## The claims file

`/foundry-business:grade-evidence <claims.json>` reads a JSON object with a non-empty `claims` array. Each claim has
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

`.foundry/audit/actions.jsonl` is an audit trail. It is not a fifth memory tier, and it does not
claim to be one. `AUTHORING.md` §3 names four tiers and says never to invent a fifth: T0 scratch,
T1 facts, T2 runbooks and T3 decisions. The ledger belongs to none of them, because nothing
retrieves it into context. No agent reads it back into its prompt, and no other file in this
repository refers to it. Its only reader is `review-due.mjs`, which treats pending rows as work to
chase. Read it as a record of what happened, and as input for a person or a sweep. Do not read it
as a memory an agent can rely on.

## Limits

- The hook reads the command text, not its effect. `./deploy.sh` is routine until you add it to
  `business.actionClasses`. The absence of a row is not evidence that nothing outward happened.
- It sees calls made through `Bash`, `Write`, `Edit` and `WebFetch`, and MCP tools (`mcp__.*`), the last
  classified by tool name alone. A connector the classification table does not know is treated as outward; a
  `local` or `read` connector call is not recorded.
- `foundry.mjs init` adds `.foundry/scratch/`, `.foundry/metrics/` and `.foundry/blackboard/` to
  `.gitignore`, but not `.foundry/audit/`. The ledger is therefore committed unless you ignore
  it. Redaction is best-effort. Keep secrets off command lines, and decide about the ledger before
  the first outward action.
- The one-day pending default, the 90-day and 30-day decision horizons used by `decision-steward`,
  and the 15% dormant-text threshold used by `fleet-architect` are working defaults. The sources
  label them as assumptions or working thresholds, not as measurements.
- The evidence has a date. The audit could not see traces after about 2026-09-25, so "at least 25
  of 121" is a floor over the period it covers and says nothing about the period after it.
- `evidence-grader` grades the evidence, not the claim. An A means the observation can be repeated
  by someone else with the reference given. It does not mean the inference drawn from it is right.
