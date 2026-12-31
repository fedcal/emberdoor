---
name: design-role-fleet
description: Turns business functions into the smallest set of agent roles with limits and an owner. Use before adding, splitting or merging roles. Not to audit existing ones (audit-agent-fleet).
allowed-tools: Read Grep Glob Bash mcp__plugin_emberdoor-core_emberdoor__blackboard_write
disallowed-tools: Write Edit
argument-hint: "[--wave <id>] [--functions <file>]"
user-invocable: true
model: opus
effort: high
metadata:
  emberdoor.vertical: business
  emberdoor.io: "work inventory -> plan.v1 (roles, perimeters, dormancy)"
license: Apache-2.0
---

# Design a role fleet from the work that exists

A role is cheap to write and expensive to keep. In the audited fleet, 121 role files totalled
30,716 lines. Of those, 47 roles were dormant and held 37.4% of the lines (11,500 of 30,716), and
only 25 roles appeared as message senders at all, a floor on the number that worked. The cost was maintenance: a protocol change needed 121 edits
and was applied to none. This skill's default answer is fewer roles. A role must earn its place by
producing an artifact.

**Design only.** `disallowed-tools` denies `Write` and `Edit`, so this skill never writes a role file.
The plan is written through the `emberdoor` tool `blackboard_write`, which validates it before writing.

## What it covers and when to use it

Turn a project's real business functions into the smallest set of agent roles, each with a declared write perimeter, a named escalation target and, when dormant, a falsifiable trigger built from a verify clause. Use before adding, splitting or merging roles in a multi-agent setup, when a business function has no owner, or when a proposed role cannot name the artifact it will produce this month. Not for writing role files, hiring people, orchestrating waves or auditing an existing fleet (use audit-agent-fleet).

## Rules that decide the design

1. **Derive roles from work that exists.** The inputs are artifacts, recurring tasks and named owners.
   No org chart is an input.
2. **The anti-inflation test.** A role exists only if you can name the artifact it will produce this
   month and the command that shows it was produced. Otherwise the role does not exist yet, dormant
   or active. See `references/anti-inflation-test.md`.
3. **One write perimeter and one escalation target per role.** Two roles never write the same path.
4. **Dormancy is a contract, not a status.** It has three parts and a checkable trigger. See
   `references/dormancy-contract.md`.
5. **No manager layer by default.** A manager is added only when `references/levels-and-mediation.md`
   criteria hold.
6. **The roster is generated, never typed.** `fleet-lint --json` is the input a generator reads.

## Preconditions

- An inventory of business functions. Each function needs at least one artifact path or recurring
  task, and a named owner: a person, or a role that already exists. A function with no evidence is
  recorded as `owner: UNKNOWN` and gets no role.
- The inventory is measured, not remembered. Count the artifacts that exist, and label any figure
  you did not count as an ASSUMPTION:

```bash
find .emberdoor/blackboard -name '*.json' 2>/dev/null | wc -l
ls docs/adr 2>/dev/null | wc -l
ls .emberdoor/runbooks 2>/dev/null | wc -l
```

A zero from a directory that should exist is `UNKNOWN`, not "no work of that kind".

## Step 1 — Settle intent

Apply Emberdoor's design discipline ([AUTHORING.md](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md) section 7) to settle the functions
and their boundaries before any role shape is drawn. `references/settle-intent.md` has the four
steps: the intent in three sentences, the non-goals, at most five questions that would change the
roster, and the assumptions left open. Without the third sentence (the outcome a person would miss
if the fleet stopped) do not go on to Step 2.

## Step 2 — Inventory the work

Write one row per function:

| Function | Artifact produced (path or type) | Measured frequency | Owner | Evidence |
|---|---|---|---|---|

The frequency must come from a count: files in a directory over a dated window, or ledger rows. A
guessed frequency is an ASSUMPTION, labelled as one. The window is a fixed interval, for example
one calendar month:

```bash
find .emberdoor/blackboard -name '*.json' -newermt '2026-10-01' ! -newermt '2026-11-01' | wc -l
```

## Step 3 — Apply the anti-inflation test

For every function, state the artifact a role would produce this month, and the command that proves
it was produced. A function that fails the test gets no role. It is assigned to an existing role,
or recorded as `unowned`. Report the result as a proportion: "k of N proposed roles pass (n=N)".

## Step 4 — Draw the perimeters

Each role declares:

- `writes:` — the paths or globs it may create or change.
- `mustNotTouch:` — the paths that belong to other roles.
- `escalatesTo:` — one existing role, or a named human. A role never escalates to itself.

Overlap check. Identical globs are caught by a command. Overlapping prefixes are caught only by
reading the lists, and the reading is an OBSERVATION:

```bash
cat <writes-lists.txt> | sort | uniq -d | wc -l
```

Expected `0`. A non-zero count names roles that claim the same glob. Merge them, or name one
arbiter in `escalatesTo:`. `references/write-perimeter-example.md` shows a worked case.

## Step 5 — Set escalation

An escalation target is a role that exists or a human decider. Escalation chains longer than two hops
are refused. The source audit could not observe hop depth in its traffic, so the two-hop limit is an
ASSUMPTION, and the skill cannot verify a longer chain.

## Step 6 — Declare dormancy

For every proposed role not needed now, the dormancy contract in `references/dormancy-contract.md`
applies in full. A trigger is refused if it names a phase, a release or a feeling ("after the next
phase", "when the market is ready"). A trigger is accepted only if it carries a `verify:` clause
that is a command or a file test with an expected result.

## Step 7 — Return the design, and persist the implementation plan

`plan.v1` is a wave-and-task execution plan (`waves[].tasks[]` with `agent` and a `gate`), and it
forbids extra properties. Perimeters, escalation targets and dormancy have no field in it. So the
design is returned in the conversation as a roster table: role, `writes:`, `mustNotTouch:`,
`escalatesTo:`, dormant or active, and for dormant roles the trigger. That table is pasted into each
role file by whoever writes it.

The implementation plan is what `plan.v1` can carry. Write it through the `emberdoor` tool
`mcp__plugin_emberdoor-core_emberdoor__blackboard_write` to `.emberdoor/blackboard/<wave>/design-role-fleet.json`,
with `<wave>` from `--wave` (default `w1`). One wave per batch of role files. One task per role file,
with `agent` naming the owner, and a `gate` object that holds the check:

```json
{
  "gate": { "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/fleet-lint.mjs\" \".claude/agents\" --json", "expectExit": 0 }
}
```

A task that writes into the same agents directory as another task in the same wave sets
`isolation: "worktree"`, so parallel writes do not collide. The tool validates the artifact before
writing. A refusal is reported as it is. Do not retry with a weaker schema, and do not write the file
by hand.

If the `emberdoor` tool is absent, print the roster table and the implementation plan in the
conversation, and say neither was persisted.

## Step 8 — Check what can be checked now

The only machine check on the design is the validation performed by `blackboard_write`. The role files
the plan implies do not exist yet. Once a person or another tool has written them, check them:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fleet-lint.mjs" "<agents-dir>" --json >/dev/null; echo "exit=$?"
```

Expected `0` before the design is handed over as complete. Exit `2` means nothing was measured, and
the design is not verified.

## Definition of done

1. `node "${CLAUDE_PLUGIN_ROOT}/scripts/fleet-lint.mjs" "<agents-dir>" --json >/dev/null; echo $?` —
   expected `0`, once the role files exist. Exit `2` means the design is unverified.
2. Dormant roles in the plan equal dormant roles on disk:
   `grep -rlF '## Status: dormant' "<agents-dir>" | wc -l` — expected to equal the dormant count in
   `plan.v1`. Any difference is a finding.
3. `cat <writes-lists.txt> | sort | uniq -d | wc -l` — expected `0`.
4. The `blackboard_write` call for `plan.v1` returns success. A refusal means the plan is not done.

## Degradation

- No `emberdoor` tool: print the plan, state that it is not persisted.
- No inventory: refuse to design. Ask for the inventory.
- No `fleet-lint` script: check 1 above is `UNKNOWN`, and the design is not verified. If
  `${CLAUDE_PLUGIN_ROOT}` is not expanded in the shell, locate the script as `audit-agent-fleet`
  Step 1 describes, and treat "not found" as absent.

## What this skill does not cover

- **Writing role files.** No skill in this repository writes role files today. A role file is written by
  hand from the plan, then checked with `fleet-lint`. Creating a role-scaffolding skill is a separate
  decision for the maintainer.
- **Hiring people, and delivery roles.** `emberdoor-pmo` owns delivery, roadmaps and the tracker.
- **Wave orchestration and the dispatch of work.** `emberdoor-core` owns orchestration.
- **Cost of the fleet.** `emberdoor-economics` owns money.
- **Legal duties of an agent.** `emberdoor-legal` owns GDPR, contracts and the AI Act.
- **Auditing an existing fleet.** `audit-agent-fleet`.

## Progressive disclosure

- `references/levels-and-mediation.md` — when a manager layer pays, and when it does not.
- `references/dormancy-contract.md` — the three parts of a dormant role and the trigger rules.
- `references/write-perimeter-example.md` — a worked plan with perimeters and the overlap check.
- `references/anti-inflation-test.md` — the artifact-and-command test, with a pass and a fail.
- `references/settle-intent.md` — how to settle what the fleet is for, before any role is drawn.
