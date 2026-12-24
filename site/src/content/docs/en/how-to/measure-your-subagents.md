---
title: See how your subagents ended
description: Find out how many subagents left their work on disk, how many were cut off, and how much interrupted work was taken up again.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Use this page when a wave of subagents came back thin and you want to know why: finished early, cut
off, or stopped by an error.

Run `foundry orchestration report` after the wave. The numbers below are an example.

```text
wave w1: 5 subagent(s)
  durable output  3 of 5 (60%)
  cut off         1 of 5 (20%)
  salvage         1 of 2 (50%)
  ended           completed 2, cut-off 1, error 1, unknown 0
  no return       1: still running, or ended without telling anyone
```

## Read the report

- **durable output**: subagents that left a commit or an accepted blackboard artifact.
- **cut off**: subagents that stopped in the middle of their work, for example at their turn limit or because
  someone stopped them. The report cannot tell which.
- **salvage**: of the interrupted ones, how many left a `partial` handoff that the same agent then completed
  in fewer replies.
- **unknown**: its transcript could not be read. It is never counted as completed.

The last section shows how many replies each agent needed. An agent that is often cut off after many
replies needs a smaller task.

`--wave <name>` limits the report to one wave, `--json` prints the same numbers for a program. A subagent
that wrote nothing to the blackboard names no wave: it is counted in the wave of its session, or under the
session when that session worked on several.

## Where the numbers come from

When a subagent starts and when it stops, Foundry writes one line in `.foundry/metrics/events.jsonl`.
The reason is read from the subagent's own transcript on your machine. Only counts, ids and fixed words are
kept, never its text, and nothing is sent anywhere.

The number of subagents that reached their turn limit is not measured. Claude Code does not mark it, and the
replies counted here are not what `maxTurns` counts: subagents were seen to give more replies than their
limit and finish normally. Claude Code also does not document whether it calls the hook at the limit. If it
does not, that subagent appears under `no return`. The report cannot stop or warn a subagent: it only
counts.

## Verify

The command exits `0` when it measured something, `2` when the log is missing or holds no recorded reason.
Subagents that ran before this version are counted as `not recorded`.
