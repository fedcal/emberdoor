---
title: emberdoor-oss
description: Open source governance — decision rights, the RFC process, issue triage, semantic versioning, release communication and coordinated disclosure.
sidebar:
  order: 9
last_reviewed: "2026-12-08"
---

`emberdoor-oss` is for maintainers of an open source project who need the non-code half to be decided and recorded: who decides, how a proposal becomes a decision, how an issue inbox becomes an action list, how a version number follows the real diff, and how a private security report is handled. It ships 4 agents and 5 skills.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-oss@emberdoor
/plugin enable emberdoor-oss@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- A project is going public and has no CONTRIBUTING, CODE_OF_CONDUCT, SECURITY or GOVERNANCE file.
- Nobody can say who decides or when a change needs an RFC.
- Issues arrive faster than they are triaged.
- Versions are chosen by intent instead of by what changed.
- A security report arrives privately and no disclosure process exists.

## Choose the agent

| If the question is… | Use | Not |
|---|---|---|
| who decides, how maintainers join and leave, CLA vs DCO, bus factor | `governance-architect` (`adr.v1`, `risk.v1`) | `community-manager` |
| the contributor funnel: good-first-issues, response times, Code of Conduct procedure | `community-manager` | `governance-architect` (decision rights) |
| which open issues and pull requests to act on, and how | `issue-triager` (`finding.v1` per item, `review.v1` roll-up, exact `gh` commands) | `community-manager` |
| the version number, changelog, migration guide, deprecation, advisory text | `release-communicator` | `issue-triager`; it does not run the private phase of a disclosure |

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `community-manager` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `governance-architect` | `opus` | `high` | 80 | all tools | memory: project |
| `issue-triager` | `sonnet` | `medium` | 60 | all tools | memory: project |
| `release-communicator` | `sonnet` | `medium` | 60 | all tools | memory: project |

| Agent | Use it when | Writes |
|---|---|---|
| `community-manager` | Use to design and repair the contributor funnel — good-first-issue curation that is genuinely completable, publicly stated response-time expectations, review etiquette, recognition, Code of Conduct enforcement as a written procedure with named handlers, and maintainer burnout controls. Measures the funnel with CHAOSS metrics computed from real repository data. Do not use for deciding governance rights, triaging a specific issue's technical validity, or writing release notes. | `plan.v1` → `.emberdoor/blackboard/<wave>/community-manager.json` |
| `governance-architect` | Use when an open source project must decide who decides — BDFL vs maintainer council vs consensus, when a change requires an RFC, how maintainers are onboarded and removed, how conflicts are resolved, CLA vs DCO, and who takes over when the lead disappears. Sizes governance to measured project scale (contributor count, bus factor, dependent count) instead of copying a foundation charter. Emits adr.v1 plus a bus-factor risk.v1. Do not use for triaging issues, writing release notes, or drafting the day-to-day CONTRIBUTING guide. | `adr.v1` → `.emberdoor/blackboard/<wave>/governance-architect.json` |
| `issue-triager` | Use to triage open issues and pull requests as a repeatable protocol — reproducibility check, label taxonomy, severity separated from priority, duplicate detection, converting a vague report into an actionable one, closing politely with a stated reason, and a stale policy with humane windows. Emits one finding.v1 per item plus a review.v1 roll-up and exact gh commands to apply. Do not use to design governance, curate the contributor funnel, or write release notes. | `review.v1` → `.emberdoor/blackboard/<wave>/issue-triager.json` |
| `release-communicator` | Use to decide and communicate a release — SemVer 2.0.0 applied to the real diff including behavioural and performance regressions, a changelog written for humans from Conventional Commits, upgrade and migration guides, deprecation notices with dated timelines, and security advisories published as GHSA. Reads the actual diff and tags, never the author's stated intent. Do not use to triage issues, design governance, or run the private phase of a vulnerability disclosure. | `handoff.v1` → `.emberdoor/blackboard/<wave>/release-communicator.json` |
<!-- gen:agents:end -->

## Skills and subcommands

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `bootstrap-oss` | `/emberdoor-oss:bootstrap-oss [repo-path] [--band B0\|B1\|B2\|B3] [--dry-run]` | `/emberdoor-oss:bootstrap-oss . --band B1 --dry-run` |
| `rfc` | `/emberdoor-oss:rfc <new\|discuss\|decide\|record> [rfc-number-or-slug]` | `/emberdoor-oss:rfc new retry-budget` |
| `security-advisory` | `/emberdoor-oss:security-advisory <intake\|score\|plan\|publish> [report-id]` | `/emberdoor-oss:security-advisory intake report-2026-014` |
| `triage-inbox` | `/emberdoor-oss:triage-inbox [--limit 100] [--since 30d] [--apply\|--dry-run] [--only issues\|prs]` | `/emberdoor-oss:triage-inbox --limit 50 --since 30d --dry-run --only issues` |
| `version-bump` | `/emberdoor-oss:version-bump [--from <tag>] [--to HEAD] [--write-changelog]` | `/emberdoor-oss:version-bump --from v0.2.8 --to HEAD --write-changelog` |

| Skill | Use it when | Input → output |
|---|---|---|
| `bootstrap-oss` | Use when a repository is going public, when its community files are missing or stale, or when an audit reports a governance gap. Not for triaging issues or cutting a release. | repository state -> tailored community health files |
| `rfc` | Use when a change needs a major release, adds a dependency, changes a format or a default, or is too large to review as a pull request. Not for bug fixes, docs or refactors with no observable change. | proposal -> accepted/rejected RFC + adr.v1 + fact.v1 |
| `security-advisory` | Use when a vulnerability is reported privately, when one is found internally, or when a public issue turns out to contain an undisclosed flaw. Not for routine bug triage or for publishing a normal release. | private vulnerability report -> fix, GHSA advisory, credited disclosure |
| `triage-inbox` | Use for a backlog sweep, a triage rota shift, or before a release when the inbox must be cleared. Not for fixing the bugs, reviewing code, or changing policy. | open issues + PRs -> review.v1 + prioritised action script |
| `version-bump` | Use before tagging a release, when reviewing whether a change is breaking, or when a release-please style bot proposes a version you do not trust. Not for publishing, tagging or signing artifacts. | git diff -> version decision (review.v1) + CHANGELOG + migration guide |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `bootstrap-oss` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob`, `Bash`, `Write`, `Edit` |  | no |
| `rfc` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `security-advisory` | `sonnet` | `medium` | you only | all tools |  | no |
| `triage-inbox` | `sonnet` | `medium` | you or Claude | Disallowed tools: `Edit` |  | no |
| `version-bump` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

Two skills take a subcommand as the first argument: <!-- count-exempt -->

| Skill | Subcommands | Source |
|---|---|---|
| `rfc` | `new`, `discuss`, `decide`, `record` | `/emberdoor-oss:rfc <new\|discuss\|decide\|record> [rfc-number-or-slug]` |
| `security-advisory` | `intake`, `score`, `plan`, `publish` | `/emberdoor-oss:security-advisory <intake\|score\|plan\|publish> [report-id]` |

`security-advisory` declares `disable-model-invocation: true`: a person types it, and the model never starts a disclosure on its own judgement.

## Worked example 1: derive the next version from the diff

```text title="Claude Code prompt"
/emberdoor-oss:version-bump --from v1.4.0 --to HEAD --write-changelog
```

The skill runs on model `sonnet`. Steps:

1. Establish the baseline tag.
2. Diff the public surface, not the commit messages.
3. Classify every change: behavioural drift (validation, defaults, ordering, error types) is read from the diff, not assumed.
4. Decide the version: a breaking change gives MAJOR (MINOR while `0.y.z`), else a feature gives MINOR, else a fix gives PATCH, else no release. It reports both the version implied by Conventional Commits and the version implied by the diff; when they differ the diff wins and the mislabelled commits are named.
5. Write the changelog (`--write-changelog`).
6. For a major, write migration notes.
7. Emit the contract.

Output: a `review.v1` with `dimension: "semver"` and `target: "v1.4.0..HEAD"` at `.emberdoor/blackboard/<wave>/version-bump.json`, one `finding.v1` per classified change (`critical` for a silent break, `high` for a loud break, `medium` for behavioural drift) and `metrics` `{ previous, proposedFromDiff, proposedFromCommits, breaking, features, fixes, mislabelledCommits }`. `verdict` is `block` when a breaking change has no migration section. The skill then hands off to `release-communicator`.

## Worked example 2: score a private vulnerability report

```text title="Claude Code prompt"
/emberdoor-oss:security-advisory score SA-2026-001
```

The skill runs on model `sonnet`. Four rules never bend: nothing security-relevant enters a public channel before publication (no issue, PR title, commit message, test name or branch name); the reporter is a collaborator; an advisory is never published before the fixed release is downloadable; repository state is never invented. The phases are intake, reproduce and determine impact, CVSS scoring, fix and backport plan, embargo, publish, credit and close. Scoring produces a vector and a rationale you review before publication. Private tracking notes go to `.emberdoor/scratch/<session>/advisory-<id>.md`.

Publication is never done by the model: the skill writes the commands, including the `gh` calls that complete the GHSA and request a CVE, to `.emberdoor/blackboard/release/publish.sh` for a human to run, and tells you to verify the band GitHub derived instead of assuming it.

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## Hooks and gates that touch this plugin's work

This plugin registers no hooks. `emberdoor-core` acts on it ([hook reference](/en/reference/hooks/)): `guard-bash` evaluates every `gh` command, so a force push or history rewrite in a release step is denied; `guard-write` asks before a write to a `protectedPaths` match; `validate-contract` checks the `review.v1` and `adr.v1` artifacts.

## Configuration

No key is specific to this plugin. It follows `enforcement`, `protectedPaths`, `secretScan` and `handoffSummaryTokenBudget` ([configuration reference](/en/reference/configuration/)). The `oss-library` profile enables it.

## What it ships

Thirteen governance templates in `templates/` (counted from the directory: ten top-level files and three under `ISSUE_TEMPLATE/`, plus `labels.json`), used by `bootstrap-oss`:

| File | Purpose |
|---|---|
| `README.md` | project README skeleton |
| `CONTRIBUTING.md` | contribution workflow |
| `CODE_OF_CONDUCT.md` | conduct policy |
| `SECURITY.md` | reporting path and supported versions |
| `GOVERNANCE.md` | decision rights and maintainer lifecycle |
| `SUPPORT.md` | where to ask what |
| `MAINTAINERS.md` | who is responsible for what |
| `CODEOWNERS` | review routing |
| `FUNDING.yml` | funding metadata |
| `PULL_REQUEST_TEMPLATE.md` | PR checklist |
| `ISSUE_TEMPLATE/bug_report.yml` | structured bug intake |
| `ISSUE_TEMPLATE/feature_request.yml` | structured proposal intake |
| `ISSUE_TEMPLATE/config.yml` | issue chooser configuration |

`templates/labels.json` is the label taxonomy that `triage-inbox` starts from. The `emberdoor-pmo:github-setup` skill ships its own, different `labels.json` (for example `type:feat` where this one has `type:feature`). Pick one before you use both on the same repository.

## Limits

- GitHub only. Issue templates, GHSA advisories, Projects v2 and rulesets have no GitLab or Codeberg equivalent here. Without an authenticated `gh`, `triage-inbox`, `version-bump` and `security-advisory` describe the actions instead of applying them.
- CVSS scoring is a structured judgement, not a lookup. `security-advisory score` produces a vector and a rationale you review.
- It does not run releases in CI: `release-engineer` in `emberdoor-ops` ships the version this plugin decides and communicates.
- It does not run the private phase of a vulnerability disclosure beyond the skill's phases and never publishes.
- Templates are starting points, not compliance artefacts. A project with regulatory obligations also runs `emberdoor-legal`.
- On a closed-source internal project most of it does not apply.
