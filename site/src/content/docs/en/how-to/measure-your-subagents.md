---
title: See how your subagents ended
description: Find out how many subagents left their work on disk, how many ran out of turns, and how much interrupted work was taken up again.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Use this page when a wave of subagents came back thin and you want to know why: finished early, out of
turns, or stopped by an error.

Run `foundry orchestration report` after the wave. The numbers below are an example.

```text
wave w1: 5 subagent(s)
  durable output  3 of 5 (60%)
  turn limit      1 of 5 (20%)
  salvage         1 of 2 (50%)
  ended           completed 2, turn-limit 1, error 1, unknown 0
  no return       1: still running, or ended without telling anyone
```

## Read the report

- **durable output**: subagents that left a commit or an accepted blackboard artifact.
- **turn limit**: subagents that stopped in the middle of their work with all their turns used.
- **salvage**: of the interrupted ones, how many left a `partial` handoff that the same agent then completed
  in fewer turns.
- **unknown**: stopped in the middle of its work, with turns left or with no declared limit. It is never
  counted as completed.

The last section compares the turns each agent used with its own `maxTurns`. An agent that often stops at
its limit needs a smaller task or a higher limit.

`--wave <name>` limits the report to one wave, `--json` prints the same numbers for a program. A subagent
that wrote nothing to the blackboard names no wave: it is counted in the wave of its session, or under the
session when that session worked on several.

## Where the numbers come from

When a subagent starts and when it stops, Foundry writes one line in `.foundry/metrics/events.jsonl`.
The reason is read from the subagent's own transcript on your machine. Only counts, ids and fixed words are
kept, never its text, and nothing is sent anywhere.

Claude Code does not document whether it calls the hook when a subagent reaches its turn limit. If it
does not, that subagent appears under `no return`. The report cannot stop or warn a subagent: it only
counts.

## Verify

The command exits `0` when it measured something, `2` when the log is missing or holds no recorded reason.
Subagents that ran before this version are counted as `not recorded`.
