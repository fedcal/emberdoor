---
name: review-robot-package
description: Review the packages of a ROS 1 or ROS 2 workspace: command topics with no limit, commands that never time out, sleeping nodes, missing licences, a distribution past its end of life. Use before a merge that touches a robot, or when you take over a workspace. Not for firmware (review-firmware).
allowed-tools: Read Grep Glob Bash(emberdoor.mjs robotics workspace *) Bash(emberdoor.mjs robotics workspace) Bash(emberdoor.mjs robotics review *) Bash(emberdoor.mjs robotics review)
argument-hint: "[path]"
user-invocable: true
model: sonnet
effort: medium
metadata:
  emberdoor.vertical: robotics
  emberdoor.io: "robot workspace -> review.v1"
license: Apache-2.0
---

# Review a robot package

1. Run `emberdoor.mjs robotics workspace [path]` and `emberdoor.mjs robotics review [path]`.
2. Open each place that was named. A limit or a timeout can sit in another node or in the controller: when you find
   it, say where, and drop the finding. When you do not, keep it with its file, line and topic.
3. Then read the launch files and the node graph: who publishes each command, how many do, and what happens when one of
   them stops.
4. Write `review.v1` with one `finding.v1` for each problem that is left.

| Result | Do this |
|---|---|
| A distribution "undetermined" | Say so with the source that was searched. Do not call it supported or ended from memory. |
| A package "undeclared" | List it. It is a problem only if the project requires a quality level. |
| Exit code 2 | Name what could not be read. The review is not complete. |

## What this does not do

It reads source files and starts no node. It sees source files, not how the robot behaves, and it does not say that a
package is safe.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `robotics`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
