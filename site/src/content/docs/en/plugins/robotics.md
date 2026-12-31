---
title: emberdoor-robotics
description: "For robot software and firmware: package checks, a simulation gate and a use case followed through four steps. It has no command to move a machine."
sidebar:
  order: 33
last_reviewed: "2026-12-31"
---

`emberdoor-robotics` is **incubating** and off by default. Use it when you write ROS nodes or firmware, or when you
want to know whether a robot use case is ready for its next step.

:::caution[It certifies nothing]
It never certifies that a machine is safe, and never states a performance level or a conformity. A person is asked
before the [listed programs](/en/reference/gates/physical-actuation/) that can reach a machine; a program that is not on
the list, or one that a script starts, passes unasked. A passing simulation says nothing about the hardware.
:::

Every command ends the same way: **0** nothing to settle, **1** something to look at, **2** could not be measured.

## Look at a workspace

```bash
emberdoor.mjs robotics workspace
emberdoor.mjs robotics review src/drv
```

```text
src/drv/node.py:4  publishes to the command topic "/robot/cmd_vel", and this file declares no parameter that limits its rate or its size
src/drv/node.py:5  listens to the command topic "joint_commands", and nothing in this file stops when the commands stop coming
```

The first command lists each package with the quality level its maintainer declares, and the ROS 2 distribution your files name.
The end-of-life dates come from a dated list with its source. A distribution that is not in the list is undetermined.

## Simulate before the hardware

Say how you simulate, in `.emberdoor/config.json`:

```json
{ "robotics": {
  "hardwarePaths": ["src/control"],
  "simulation": { "command": "./run-sim.sh", "scenarios": "sim/scenarios", "resultGlob": "sim/results/*.xml" }
} }
```

`emberdoor.mjs robotics simulate` runs it and records what passed. It starts your command, so what that command does is
yours to know: it refuses the listed programs that write to a board, a bus or a port, asks a person first when the
command launches a robot graph, and cannot see into a script such as `./run-sim.sh`.

After that, when a listed command is [asked](/en/reference/gates/physical-actuation/), the question says whether the result still covers your control code, and
names the files that changed.

## Firmware

`emberdoor.mjs robotics firmware` finds interrupt handlers that wait, shared variables that are not volatile and toolchains with no
version, then runs your own analysis tool and counts what it found. `emberdoor.mjs robotics build` records a build; the same commit
built into a different file is reported as "build not reproducible".

## A use case in four steps

```bash
emberdoor.mjs robotics assess docs/use-case.md
```

Assessment, simulation, test on the hardware, rollout. Each step needs its records and a "yes" that a person recorded. A
later step is never ready while an earlier one is open. This command needs the robotics pack of
[emberdoor-industry](/en/plugins/industry/).

## What it does not do

It ships no simulator and no analysis tool. It has no command of its own that starts a node or flashes a board, and it
proposes no speed, force or stop time. The commands you configure for simulation and analysis are yours. Its source
checks are places to look at: a limit can sit in another file.
