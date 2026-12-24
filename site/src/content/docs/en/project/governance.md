---
title: Governance
description: Who decides in Foundry, how a decision is recorded and reopened, how to propose a change, and what is not defined yet, including succession.
sidebar:
  order: 5
last_reviewed: "2026-12-24"
---

This page describes the situation as it is on 2026-12-24. The repository's root file [`GOVERNANCE.md`](https://github.com/fedcal/foundry/blob/main/GOVERNANCE.md) states the same in brief.

## Who decides

One maintainer decides: Federico Calò, GitHub account `fedcal`. The `CODEOWNERS` file names that account as owner of every path, and its own comment says the path entries record intent and route review but do not reduce the number of people who can review.

Changes reach `main` through a pull request with green checks. No second person has to approve one, and the maintainer can merge before the checks end.

The roadmap treats this as a risk, not a feature. Risk R1, rated "existential", reads: if the maintainer becomes unavailable, every milestone stops and nobody can review a gate.

## What is not defined

- **Succession.** There is no succession plan. No second person has commit rights, and no process names who takes over.
- **A human-in-the-loop decision plan.** The maintainer will define one later. It does not exist yet, and no date is promised.

## How a decision is recorded

Three records exist, each for a different kind of decision.

| Record | What it holds | Rule |
|---|---|---|
| D-numbers | A maintainer decision on a question, in `ROADMAP.md` section 7.2: what was asked, what was decided, where it applies. | A decision that is overridden stays in the table, marked superseded. |
| ADRs | An architecture decision, one file each in [`docs/adr/`](https://github.com/fedcal/foundry/tree/main/docs/adr). Eight exist: seven accepted (four on 2026-11-29 and three on 2026-12-08) and ADR-0009, proposed on 2026-12-24. | After acceptance a record is never edited except for its status line. A change is a new record that supersedes the old one. |
| Roadmap revisions | A change to the plan, in section 11 of [`ROADMAP.md`](https://github.com/fedcal/foundry/blob/main/ROADMAP.md). | Nothing is deleted or renumbered, and each revision states what it overrides. |

## How a decision is reopened

Section 8 of the roadmap lists re-planning triggers, numbered `T1` onwards, each with a measurable threshold, a way to detect it and a response. A trigger that fires is recorded as a decision fact in project memory, the roadmap gets a dated revision, and the maintainer decides. Nothing else reopens a decision, and an ADR is never reopened by editing it.

## How to propose a change

1. Ask or float the idea in [GitHub Discussions](https://github.com/fedcal/foundry/discussions) if it is not yet a defect or a concrete request.
2. Open an [issue](https://github.com/fedcal/foundry/issues/new/choose) with the template that fits when it is a bug, a wrong or missing page, or a new asset.
3. The maintainer records an accepted change as a D-number row, an ADR or a roadmap revision. A pull request that changes a contract, a gate or the authoring rules is reviewed against [`AUTHORING.md`](https://github.com/fedcal/foundry/blob/main/AUTHORING.md).

[Community and support](/foundry/en/project/community/) says what to include and what will not be merged. [Contributing](/foundry/en/project/contributing/) covers the checks a pull request must pass.
