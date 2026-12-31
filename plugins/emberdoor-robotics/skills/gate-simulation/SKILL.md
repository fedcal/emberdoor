---
name: gate-simulation
description: Run your own simulation scenarios and record how many passed on the control code as it is now, so that a hardware command can say whether a current result exists. Use after a change to code that decides how a machine moves, and before anything runs on the hardware. Not a load test (performance-engineer).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs robotics simulate *) Bash(emberdoor.mjs robotics simulate)
disallowed-tools: mcp__*
argument-hint: "[--scenarios <dir>]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: robotics
  emberdoor.io: "scenarios -> check-result.v1"
license: Apache-2.0
---

# Run the simulation gate

1. The project says how, in `.emberdoor/config.json`. A person changes that file.

```json
{ "robotics": { "hardwarePaths": ["src/control"], "simulation": { "command": "./run-sim.sh", "scenarios": "sim/scenarios", "resultGlob": "sim/results/*.xml" } } }
```

2. Run `emberdoor.mjs robotics simulate`. It starts your command with the folder in `EMBERDOOR_SCENARIOS`, and reads the
   results written during the run: JUnit XML, or a JSON list with `name` and `passed`.
3. Repeat its line as it is: "scenarios passed: N of N at <commit>".

| Exit code | Meaning |
|---|---|
| 0 | Every scenario passed. Nothing is known about the hardware. |
| 1 | One failed or was skipped, some did not run, or there were 0 scenarios. |
| 2 | Not measured: a setting is missing (it is named), the command did not run, or it wrote no result. |

It writes `check-result.v1` and a `handoff.v2` for `emberdoor-industry`. Later, when a listed command that can reach a machine is
asked, the question says whether this result is still current and names the files that changed.

## What this does not do

It writes no scenario and judges none. It refuses a simulation command that holds a listed program that writes to a board,
a bus or a port, and the gate asks for the listed programs that launch a robot graph. A program that is not on the list,
or one inside a script, passes: read the command before you run it. A result says what a
simulator printed, never how the machine behaves.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `robotics`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
