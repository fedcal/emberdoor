---
title: emberdoor-people
description: "Skill gaps and learning plans, pay information in job ads, tools that rank applicants, and access reviews. It never rates a person or advises on who to hire."
sidebar:
  order: 10.1
last_reviewed: "2026-12-31"
---

`emberdoor-people` compares a plan with what the project can do. It names each skill nobody holds, each one
that a single person or agent carries, and each period that asks for more hours than there are. It also checks
job ads, the tools used in hiring, and who can still get in.

It is **incubating**: new, small and off by default.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-people@emberdoor
/plugin enable emberdoor-people@emberdoor
```
<!-- gen:enable:end -->

## When to install it

- A milestone is about to be promised, and nobody has asked who can do each part of it.
- One person, or one agent, holds something the whole plan leans on.
- The plan is full and nobody has added up the hours.

## When not to use it

- **To judge people.** It never rates, ranks or compares anyone, and it never says who to hire, pay,
  promote, keep or let go. The registers have no field for it, and the check refuses a column added by hand.
- To find the person who closes a gap: that is `find-collaborators` in `emberdoor-growth`.
- For payroll, contracts or staff files.

## Agents

<!-- gen:agents:start -->
| Agent | Model | Effort | Max turns | Tools | Notes |
|---|---|---|---|---|---|
| `capability-planner` | `sonnet` | `medium` | 40 | all tools |  |

| Agent | Use it when | Writes |
|---|---|---|
| `capability-planner` | Use to compare the skills and hours a plan asks for with what its holders can show, naming gaps and single holders. Do not use to rate or compare people, to choose who to hire or keep, to find a collaborator (collaborator-scout), or to forecast a date (flow-analyst). | `handoff.v2` → `.emberdoor/blackboard/<wave>/capability-planner.json` |
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `check-hiring` | `/emberdoor-people:check-hiring [ad.md ...] [--screening <folder>]` | `/emberdoor-people:check-hiring jobs/backend-engineer.md --screening prompts` |
| `plan-capacity` | `/emberdoor-people:plan-capacity [--plan <path>] [--check]` | `/emberdoor-people:plan-capacity --plan ROADMAP.md` |
| `plan-learning` | `/emberdoor-people:plan-learning <id of the need>` | `/emberdoor-people:plan-learning postgres-m3` |
| `review-access` | `/emberdoor-people:review-access [--campaign <name>] [--check]` | `/emberdoor-people:review-access --campaign 2027-Q1` |

| Skill | Use it when | Input → output |
|---|---|---|
| `check-hiring` | Use before publishing a job ad, before using a tool or a prompt in hiring, and when pay bands change. It never reads, ranks or compares applicants, and never says who to hire. Not for an opinion on employment law, or for assessing the whole project against a law (emberdoor-legal compliance-scan). Not legal advice. | job ads, pay-bands register, hiring scripts -> findings and signal.v1 |
| `plan-capacity` | Use before committing to a milestone, when a plan leans on one person, or when someone asks what is missing to deliver it. Never rates, ranks or compares people, and never says who to hire, keep or let go. Not for finding a collaborator (emberdoor-growth find-collaborators), forecasting a date (emberdoor-pmo forecast-delivery), or designing agent roles (emberdoor-business design-role-fleet). | a plan + what holders can show -> skill-needs, skill-holders and skills-held, checked |
| `plan-learning` | Use when plan-capacity named a skill nobody holds and somebody has chosen to learn it. Stops when the skill has no recorded gap. It rates nobody and recommends no course as a requirement. Not for finding the gaps (plan-capacity) or a person who already has the skill (emberdoor-growth find-collaborators). | one gap of skills-held -> plan.v1 with exercises and checks |
| `review-access` | Use when somebody joins or leaves, before an audit, or when a review period you set has passed. It opens no system and revokes nothing. Not for file permissions of a server (emberdoor-infra), for access control in code (emberdoor-dev appsec-reviewer), or for rating people. | account exports + decisions -> joiners-leavers, access-campaigns and access-decisions, checked |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `check-hiring` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `plan-capacity` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `plan-learning` | `sonnet` | `medium` | you or Claude | all tools |  | no |
| `review-access` | `sonnet` | `medium` | you or Claude | all tools |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

## The three registers of skills

They are plain files under `.emberdoor/registers/`. You can fill them by hand or from a spreadsheet:
`emberdoor.mjs register example <id> --csv` prints the header.

| Register | One row is | The check reports |
|---|---|---|
| `skill-needs` | one thing the plan needs somebody to be able to do, in one period, with its hours | a period with more hours than you have |
| `skill-holders` | one person or one agent the plan counts on | a person who was not told, or more people than you allowed |
| `skills-held` | one need that one holder says they can meet | a need nobody holds, or a statement with nothing to show |

The competence record of [`emberdoor-standards`](/en/plugins/standards/) points at rows of `skills-held` and does not copy them.

```bash
emberdoor.mjs register check skills-held
```

Exit `0` means the rows keep every rule, `1` that there is something to look at, and `2` that it could not
measure, which is not a pass. It answers `2` until you choose these two numbers in `.emberdoor/config.json`.
Neither has a default:

| Key | The question it answers |
|---|---|
| `people.hoursPerWeek` | How many hours a week can the whole project count on? |
| `people.maxPeople` | How many people may the files name before somebody must review them for privacy and employment law? |

## Close one gap

`/emberdoor-people:plan-learning <id>` writes a short plan for one skill that nobody holds. Each step is an exercise in your
own repository, with a command that shows it done. If the skill has no gap, it stops and writes nothing.

## Before you hire

`/emberdoor-people:check-hiring` runs two checks:

| Check | It reports |
|---|---|
| `job-ad-check.mjs <ad.md>` | an ad with no pay when the business operates in the EU, a question about past pay, a range outside the `pay-bands` register |
| `screening-check.mjs <folder>` | a script or a prompt that ranks, scores or filters applicants |

Directive (EU) 2023/970, Art. 5 gives applicants the pay or its range before the interview, for example in the ad. The
national law decides what binds you, and Emberdoor has read no national law on it, so a finding is a question.

A tool that ranks applicants becomes a signal to `emberdoor-legal`: what was seen, and a question. It is never a ruling. A
tool you buy from others is not seen, so ask the same question about it.

## Who can still get in

`/emberdoor-people:review-access` keeps three registers and runs two checks:

- `emberdoor.mjs register check joiners-leavers`: access that stayed open after somebody's last day.
- `access-review.mjs --campaign <name>`: in the export of a system, each account with no decision, with no person who
  answers for it, or unused for longer than you allow.

You choose two periods in `.emberdoor/config.json`. Without them the review answers `2`:

| Key | The question it answers |
|---|---|
| `people.accessInactiveDays` | After how many days without use must somebody write why an account stays? |
| `people.accessReviewDays` | How many days may pass between two reviews of one system? |

## What it writes about people

As little as the job allows. One file lists people, initials are enough, and each person has a date on
which they saw what is written about them. A statement about a skill is the holder's own. Emberdoor does not
write one from somebody's commits or messages.

The files stay in your project. If more than one person is in them, do not put them in a public
repository. Above the number you choose, the check asks you to stop until a person who knows privacy and
employment law has read them.

`node plugins/emberdoor-people/scripts/check-names.mjs` refuses these files while git does not ignore them (exit 1;
2 when git cannot say). It also names the reader these files need before anybody outside sees them: `emberdoor-legal:privacy-engineer`. It does not read ids or notes, so a full name or a judgement written there is not seen.

## Limits

- It does not compare the level a need asks for with the work shown. A person judges that.
- A skill with one holder only is counted by `plan-capacity` when you run it. The check does not report it.
- The checks on job ads and on applicant ranking look for words and figures in English and Italian.
- The access review reads an export you saved. An account missing from the export is not seen.
