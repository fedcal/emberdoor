---
title: Choose a software pattern, or none
description: Start from the problem and a number, compare each pattern with a plain function, and record the choice in a form that a check can refuse.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

Use this page when code inside one program is hard to change and someone proposes a pattern, an interface
or a new layer.

Prerequisites: the `emberdoor-dev` plugin, and Node.js 22 or later.

## Describe the problem, not the pattern

```text title="Claude Code prompt"
/emberdoor-dev:choose-pattern every new carrier means editing one 300-line function
```

The skill asks for what is missing: what changes and how often, who is hurt by it, and one to three goals
with a number, such as "a new carrier in one day". Without them it proposes no pattern.

## Read the price first

Each entry of the catalogue starts with the simpler thing to try:

```text
Strategy (object; easy to undo)
  Try first:   A function passed as an argument, or a map from a name to a function.
  Resolves:    The same step has to be done in several ways, and which way is known only at run time.
  Costs:       One more name to follow between the call and the code that runs; callers must know how the ways differ.
  Not when:    There are two ways that rarely change, or only one exists.
  Wrong if:    Classes with one method and no state; a second way that never came.
```

It also gives the usual form in Python, Go and TypeScript, and the page the entry rests on, with the day it
was read. The families are object, functional, concurrency, architectural, distributed, data, front-end
state and AI agents. Outbox, saga, retry and circuit breaker belong to `integration-architect`, and the
entry sends you there.

## Let the choice be refused

The skill writes the choice in a small file and checks it. The check refuses it when:

- there is no force, or a goal has no number;
- "no pattern" was not compared, or no number rules it out;
- a strategy, an observer, ports and adapters or a repository has one implementation and nobody named a second.

A choice that is easy to undo gets one line in the change. One that is hard to undo gets a decision record
and a command that fails when the code stops following it.

## What it does not do

- The check sees whether the reasoning is complete. It cannot see whether it is true.
- It does not recognise the patterns your code already uses. The skill reads the code for that.
- It covers design inside one program. For systems that exchange data, ask `integration-architect`.
