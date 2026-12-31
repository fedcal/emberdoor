---
name: audit-agent-fleet
description: Measures drift in a set of agent role files, such as roster against disk and stale rules. Use when you inherit agents or before adding one. Not for permissions or hooks (audit-agent-surface).
allowed-tools: Read Grep Glob Bash
disallowed-tools: Write Edit
argument-hint: "[<agents-dir>...] [--roster <file>] [--root <project>] [--names <file>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: business
  emberdoor.io: "agent definitions + parked items -> measured drift report"
license: Apache-2.0
---

# Audit an agent fleet

A fleet of role files drifts the way code does, and it drifts silently: a roster typed by hand, a
dormancy marker copied into three places, a rule that exists only in prose and runs nowhere. This
skill runs the checks, measures the drift and says plainly what it could not measure. It does not
give an opinion about how good the fleet is.

**Read-only by intent.** `disallowed-tools` denies `Write` and `Edit`. It does not deny `Bash`,
which can still redirect output into a file, so this skill writes nothing on its own initiative.
The report is returned in the conversation.

## What it covers and when to use it

Audit an existing fleet of agent role definitions (a project's .claude/agents tree or any agents directory) and return measured drift instead of impressions - roster against disk, dormancy consistency, falsifiable triggers, discarded frontmatter keys, template completeness, rules with no runner, uniform tool grants and the share of role text that will rot, each with its sample size. Use when you inherit or review a multi-agent setup, before adding roles, after a protocol change to check how many files still carry the old rule, or on a schedule. Not for permission rules, hooks or MCP configuration (use emberdoor-core audit-agent-surface), application code, or designing new roles (use design-role-fleet).

## Honesty rules

These rules are what made the source audit usable. Apply them to every line of the report.

1. **Label every statement.** `FACT (<command>)` means measured, and the command is printed next to
   it. `OBSERVATION` means read directly and not counted. `ASSUMPTION` means a value chosen or
   taken without measurement. `HYPOTHESIS` means a cause or prediction the evidence does not
   establish. An unlabelled statement does not belong in the report. A number without a source is an
   ASSUMPTION, however precise it looks.
2. **Absence of evidence is never evidence of compliance.** A check that found nothing reports
   "nothing found in N measured items", never "compliant". When a trace went silent, every question
   about the silent period is `UNKNOWN`. "No launch recorded" describes the trace, not the fleet.
3. **`UNKNOWN` is a verdict with its own name.** It means the check could not measure: the script
   exited 2, the directory was empty, an input file was missing. `UNKNOWN` is never shown as PASS,
   as zero, or as "none found".
4. **Every proportion carries its denominator.** Write `37.4% (11,500 of 30,716 lines; 47 of 121
   files)`. A percentage without its `n` is an assumption and must be labelled as one.
5. **A pattern count is a floor, not a total.** Text-rot counts only see the patterns they search
   for. Say "at least" and name what the pattern cannot see.

## Preconditions

- At least one agents directory that exists. With no argument, use `.claude/agents` under the
  project root. If the user names a plugin, use its `agents/` directory.
- Node.js 22 or later, for the two scripts.
- The scripts exist. Step 1 checks this. Without them, the lint and parked-work checks are
  `UNKNOWN`, and the grep recipes in `references/measurement-recipes.md` still run.

## Step 1 — Check that the scripts are present

```bash
test -f "${CLAUDE_PLUGIN_ROOT}/scripts/fleet-lint.mjs" && echo present || echo absent
test -f "${CLAUDE_PLUGIN_ROOT}/scripts/review-due.mjs" && echo present || echo absent
```

If `${CLAUDE_PLUGIN_ROOT}` is not expanded in the shell, the test reports `absent` even though the
plugin is installed. Search the plugin cache before concluding: `find ~/.claude/plugins -path
'*emberdoor-business/scripts/fleet-lint.mjs' 2>/dev/null | head -1`. If nothing is found, record
`absent` and treat the dependent checks as `UNKNOWN`.

## Step 2 — Run the lint and read all three exit codes

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fleet-lint.mjs" "<agents-dir>" --json
echo "exit=$?"
```

Add `--roster <file>` when the project keeps a roster. Then read the exit code:

| Exit | Meaning | What the audit does |
|---|---|---|
| 0 | clean: measured, no violation | report `0 violations` with the command and the file count |
| 1 | at least one violation | list each violation with its file and line |
| 2 | could not measure | report the reason from stderr, mark every lint-derived figure `UNKNOWN`, infer nothing |

Exit 2 can come with findings. When a run cannot measure everything, the script still prints what it
did measure, and it exits 2 rather than 1, so an incomplete verdict is never read as complete. Report
those findings as partial, and label the verdict incomplete.

Traps:

- **Node exits 1 on an uncaught exception too.** A 1 whose output does not parse as the lint
  report is not a violation count. Treat it as 2 and quote stderr.
- **A 0 is only as good as its scope.** The `--json` output documents these top-level keys:
  `dirs`, `agents`, `violations`, `unmeasured`, `counts`, `exit`. `agents` lists every role the
  script read. Compare `agents` length with the Step 3 count. A mismatch is a finding about the
  lint's input, and the difference is `UNKNOWN`.
- **`unmeasured` is not `violations`.** Each entry in `unmeasured` is a check the script could not
  run on some input. Report those as `UNKNOWN`, and never subtract them from the violation count.

The key names above are the ones `fleet-lint.mjs` documents in its header at the time of writing. If
the output shows different keys, report the mismatch and stop trusting the lint's counts until it is
explained.

## Step 3 — Population: the denominator for everything else

```bash
find "<agents-dir>" -type f -name '*.md' | wc -l
```

Zero means the audit cannot measure: stop and report every role-level metric as `UNKNOWN`.

## Step 4 — Dormancy and falsifiable triggers

The lint checks dormancy consistency (check 4) and trigger falsifiability (check 5). Cross-check
with two independent greps (recipes M4 to M6). If the lint and the greps disagree, report the
disagreement itself. Do not pick the answer you prefer.

## Step 5 — Template completeness, on a sample

When the population is above 30 files, sample rather than read everything. Take every k-th file in
sorted order, with k = ceiling(n / 30), and state the sample size. Each sampled file needs:

- frontmatter `name`, `description` with a when-to-use clause, `model:` and `effort:`;
- `## Input contract` and `## Output contract` headings;
- a section stating when not to use the role, or what it does not cover;
- a `## Definition of Done` section whose items are commands with exit codes;
- no frontmatter key the loader discards (`permissionMode`, `mcpServers`, `hooks`).

Recipes M7 and M8 measure these over the whole population. Read at least three sampled files in full
and record an OBSERVATION on prose quality. A heading that is present but empty is invisible to grep.

## Step 6 — Rot, unrun rules and tool grants

- **Text rot (M12).** Count lines carrying an ISO date, a path or a product name. Report it as a floor
  with its denominator (total lines, M2). Decision codes are counted only when the operator names the
  pattern. A product-name count is `NOT MEASURED` unless the operator supplies `--names <file>`
  with no blank lines.
- **Rules with no runner (M14).** Search the CI configuration, the settings file and the hooks for a
  reference to the lint or the due-date scan. Zero references is a FACT about those paths only. Say
  which paths were searched.
- **Tool grants (M9).** Count the distinct `tools:` lines. An identical grant across every role is an
  OBSERVATION, and the count of roles that share it is the proportion.

## Step 7 — Parked work and trace age

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/review-due.mjs" --root "<project>"
echo "exit=$?"
```

Read the exit code as in Step 2. The output has three categories, and each is reported separately:

- **overdue**: a date passed. Counts toward the exit code.
- **UNDATED**: a parked blackboard artifact with no usable date. Not overdue, because no date can be
  missed, and it does not change the exit code. Report the count with its denominator.
- **pending ledger rows**: rows in the action ledger with `outcome: pending`. These are not decisions
  and not parked promises. Report them as they are.

Then measure the age of the newest trace row (M15). A trace older than 14 days is reported as "trace
silent for N days" (FACT for the age, ASSUMPTION for the 14-day threshold). Every launch or activity
question about the silent period is `UNKNOWN`.

## Step 8 — Report

Use this order, and keep each figure next to its label and denominator:

1. Scope, population n, sample n, and the three script exit codes.
2. Lint violations, grouped by check number.
3. Drift by class, from `references/drift-taxonomy.md`. Each class shows its detector, its figure
   and its denominator, or `UNKNOWN` with the reason.
4. The `UNKNOWN` list, each with its cause.
5. One summary line: "N drift classes measured present, M measured absent, K UNKNOWN."

Do not add a recommendation unless a measured class supports it. Name the class that supports it.

## Refusals

- Never report exit 2 as clean, and never report a silent trace as an empty one.
- Never state a count without its denominator.
- Never infer that a role did or did not run from the absence of a message or log row.
- Never print a value that looks like a credential. Report the file, the line and the fact of
  exposure.
- Never repair the fleet. This skill measures. Changes belong to a person, or to `design-role-fleet`.

## Definition of done

Run each command. The expected exit is stated for each.

1. `find "<agents-dir>" -type f -name '*.md' | wc -l` — prints a number of 1 or more. Zero means the
   audit is `UNKNOWN` and is reported as such.
2. `node "${CLAUDE_PLUGIN_ROOT}/scripts/fleet-lint.mjs" "<agents-dir>" --json >/dev/null; echo $?` —
   expected `0` or `1`. An expected `2` means the lint part of the audit is `UNKNOWN`.
3. `node "${CLAUDE_PLUGIN_ROOT}/scripts/review-due.mjs" --root "<project>" >/dev/null; echo $?` —
   expected `0` or `1`. An expected `2` means the parked-work part is `UNKNOWN`.
4. Report self-check, on the report saved by the user: `grep -E '[0-9]%' <report-file> | grep -vE 'n=|of [0-9]'; echo $?`
   — expected `1`, meaning no percentage lacks its denominator. Exit `0` names the lines that fail.

## Degradation

- No `--roster`: roster drift is `UNKNOWN`, and the report says a roster was not supplied.
- Scripts absent: lint and parked-work checks are `UNKNOWN`. Grep recipes still run.
- Windows without a POSIX shell: the recipes need `find`, `grep`, `awk` and `comm`. Run them under Git
  Bash or WSL, or report the lint results only and mark the rest `UNKNOWN`.
- No trace file: trace age is `UNKNOWN`. Do not report it as zero days.

## What this skill does not cover

- Permission rules, hooks and MCP servers: `emberdoor-core` `audit-agent-surface`.
- Designing, merging or splitting roles: `design-role-fleet`.
- Whether a decision met its expected result: `review-decisions`.
- Whether a business claim is well evidenced: `grade-evidence`.
- The quality of what a role produces. No skill in `emberdoor-business` measures output quality.
- Application code, dependencies and infrastructure.

## Progressive disclosure

- `references/measurement-recipes.md` — one command per metric (M1 to M15), each with its
  denominator and its exit handling.
- `references/drift-taxonomy.md` — the drift classes, the detector for each, and the measured
  evidence from the audited 121-role fleet, with sample sizes.
