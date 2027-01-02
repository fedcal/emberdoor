---
title: Principles
description: The principles Emberdoor holds itself to, each with the check, gate or CI job that enforces it today, or a plain statement that no mechanism enforces it.
sidebar:
  order: 4
last_reviewed: "2026-12-08"
---

Emberdoor applies its own rule to itself: a principle counts as held only when something other than the maintainer's memory enforces it. This page lists each principle with that something, named. Where nothing enforces it, the table says so.

The principles come from sections 1 and 2 of [`ROADMAP.md`](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md) and from section 0 of [`AUTHORING.md`](https://github.com/fedcal/emberdoor/blob/main/AUTHORING.md), the normative authoring contract. Every pull request must pass `node scripts/validate-assets.mjs`, the unit tests and the site build. The `Validate` and `Documentation` workflows run them.

## The pillars

| Principle | Mechanism that enforces it today |
|---|---|
| **Evidence over claims.** No "done" without a passing run; no figure without a command. | For users, the `verify-before-claiming` gate denies a short list of English phrases when no check it knows passed in the turn, and records every other claim in a receipt. For this repository, the counts gate in `scripts/validate-assets.mjs` compares every plugin, agent, skill and schema figure and every release version in prose with the tree, and fails on drift. Prices, legal citations and action SHAs are not enforced by a mechanism; a reviewer checks them. |
| **Mechanisms over prompts.** A rule is a hook or a schema, not a sentence in a prompt. | The twenty-eight gates listed under [Gates](/en/reference/gates/). Each has a page that states what it does not catch. |
| **Versioned contracts.** Agents hand each other artifacts that validate against a versioned schema, and a published schema is never edited; `vN+1` is added. | `blackboard_write` validates against the schema before writing ([Contracts](/en/concepts/contracts/)). The rule never to edit a published schema is not enforced by a mechanism; `CODEOWNERS` routes schema changes to review, and with one maintainer that routing does not add a second reviewer. |
| **Zero runtime dependencies in the kernel.** Node standard library only. | No plugin has a `package.json`, and the unit-test job runs without an install step for the plugins, so a third-party import fails the run. No check lists imports. |
| **Own the engineering disciplines, and enforce them with mechanisms** (decision D28). | Partly. `validate-assets.mjs` fails on an asset that names the plugin Emberdoor used to delegate to, or that cites an `emberdoor-<plugin>:<id>` that does not exist (M92, shipped in 0.3.1). The discipline pipeline itself (M93) is not built. |

## How work is ordered

| Principle | Mechanism that enforces it today |
|---|---|
| **Check first, then contract or gate, then agent.** A new domain enters as a deterministic check. The reason is the [agent-fleet audit](/en/project/story/). | Not enforced by a mechanism. A reviewer refuses an agent added without a check that keeps it true. |
| **Progress is real-task coverage, not asset count.** | `scripts/task-coverage.mjs` runs in CI and exits 1 when a task catalogue entry points at an asset or test that no longer exists, and 2 when nothing could be measured. |
| **"Could not measure" is never success.** Check scripts exit 0 clean, 1 on violations, 2 when they cannot measure. | The scripts named above follow it, and `validate-assets.mjs` fails an `unmeasured` result. That every new script follows it is not enforced by a mechanism. |
| **Validate before adding breadth** (D24, kept by D26). | Not enforced by a mechanism. Re-planning trigger T13 in `ROADMAP.md` names what reopens the decision. |
| **Incubating and stable.** A plugin declares which, and an incubating one is off by default. | The status-marker check in `validate-assets.mjs` compares each manifest with the marketplace entry. |

## How the repository is kept honest

| Principle | Mechanism that enforces it today |
|---|---|
| **Assets are English; only documentation is bilingual.** | `validate-assets.mjs` scans assets for Italian markers and prints a warning. A warning does not fail the run. |
| **Hooks work on Linux, macOS and Windows.** | `validate-assets.mjs` rejects a command hook that is not in exec form, and the unit tests run on all three systems in the `Validate` workflow. |
| **Hooks are not changed silently.** | The hook-integrity check (M07) in `validate-assets.mjs` compares each hook against a committed manifest. |
| **Reference is generated, never hand-edited.** | `npm run gen:check` in the `Documentation` workflow fails when a generated page differs from its generator's output. |
| **Every link resolves.** | `npm run check:links` fails on a broken internal link or fragment. |
| **Every page has a review date.** | The review-date check in `validate-assets.mjs`. |
| **Actions are pinned by commit SHA.** | Not enforced by a mechanism. The workflows follow it and a reviewer checks. |
| **Both languages change in the same pull request.** | Not enforced by a mechanism. |
| **The roadmap never deletes or renumbers.** Milestone ids are never reused. | Not enforced by a mechanism. `scripts/github-roadmap-sync.mjs` exits 1 on drift it will not overwrite, which covers the GitHub side only. |

## What this table cannot tell you

A mechanism that exists shows the rule is checked, not that the rule is right. The outcome evaluation (M84) has not run, so no principle here has been shown to make projects stronger.
