---
title: Project history
description: How Emberdoor started from an audit of an agent fleet, then a dated timeline of every release from 0.1.0 to 0.4.0 and the two turning points of December 2026.
sidebar:
  order: 3
last_reviewed: "2026-12-08"
---

## Where it started

The only documented origin is an audit of an agent fleet, recorded on 2026-10-29 in project memory (`fact-0011`) and cited in section 1 of `ROADMAP.md`. The fleet had run for four months. The audit found:

| Finding | Figure |
|---|---|
| Role files | 121, in 30,716 lines |
| Roles never used | 47 dormant, 37.4% of the role text |
| Roles ever launched | at most 25 |
| A protocol change that needed edits to every role | 121 edits needed, 0 made |
| The fleet's validator | 621 violations on its only run |

The lesson, in the roadmap's words: the rules that held were the ones a file format or a check enforced. A rule nobody can check converges to zero use within days. That became the order of work: a new capability enters Emberdoor as a deterministic check first, then as a contract or a gate if it needs one, and only last as an agent.

Retrieve the fact with `node plugins/emberdoor-core/bin/emberdoor.mjs memory search fleet`.

## Timeline

Until release 0.3.5 the product was called Foundry and its plugin and command names began with
`foundry`; the rows use today's names.

Dates are the git tag dates (`git tag --sort=creatordate`). Each row gives the one change a user would notice, taken from `CHANGELOG.md`. The repository has no commit between 2026-09-03 and 2026-11-29.

| Date | Release | What it changed for a user |
|---|---|---|
| 2026-09-03 | 0.1.0 | First commit and first release: the `emberdoor-core` kernel, eleven vertical plugins, five profiles, `AUTHORING.md` and the bilingual documentation site. Roadmap revision 1, "Roadmap to 1.0.0", is written the same day. <!-- count-exempt --> |
| 2026-11-29 | 0.2.0 | CI enforces test coverage. Released on 2026-09-03 in `CHANGELOG.md` and tagged retroactively on 2026-11-29. |
| 2026-11-29 | 0.2.1 | `emberdoor-business` becomes the thirteenth plugin, `handoff.v2` joins the contracts, and `guard-bash` gates commands that skills inject while they load. All plugins version in lockstep (ADR-0001). Roadmap revision 2 and ADRs 0001 to 0004 land the same day. |
| 2026-11-30 | 0.2.2 | Published claims are corrected after verification: the Node floor, a SLSA target and nine EU AI Act controls. |
| 2026-11-30 | 0.2.3 | `scripts/validate-assets.mjs` compares every figure and version in prose with the tree, every page carries a review date, and `CODEOWNERS` routes hook and schema changes to review. |
| 2026-12-05 | 0.2.4 | A "Why Emberdoor" page, measured quickstart timings, and a README that claims a mechanism instead of a cure. |
| 2026-12-05 | 0.2.5 | Measured token accounting and budgets, scale profiles, the `pack.v2` format and a model registry. |
| 2026-12-05 | 0.2.6 | `emberdoor models audit --json` checks model routing. |
| 2026-12-05 | 0.2.7 | The lateral-thinking protocol ships opt-in and off by default. |
| 2026-12-05 | 0.2.8 | Connector tiers classify which MCP tools act outward. |
| 2026-12-05 | 0.2.9 | Seven security reviews of the gates in one day. Profiles and the installer no longer write settings through symbolic links, and the CLI has no trust path that loosens a gate from inside Claude Code. |
| 2026-12-08 | 0.2.10 | Most reference pages are generated from code and checked in CI, every plugin has a generated README, and `SUPPORT.md` and documentation issue forms exist. |
| 2026-12-08 | 0.3.0 | The site gains a top navigation bar, a roadmap page and a decision log. A compatibility preflight says which protections an older Claude Code does not run. Every plugin now requires `emberdoor-core` `^0.3.0`. |
| 2026-12-08 | 0.3.1 | Emberdoor no longer names or depends on the superpowers plugin. |
| 2026-12-17 | 0.3.2 | `/emberdoor-research:docs-site` ships a document consistency check. |
| 2026-12-18 | 0.3.3 | Every agent can search the web and cite what it finds. Checked on Claude Code 2.1.352. |
| 2026-12-18 | 0.3.4 | `/emberdoor-dev:design-palette` and `/emberdoor-dev:apply-visual-style`, with checkers for contrast, colour-vision distance and translucent surfaces. |
| 2026-12-24 | 0.3.5 | The project takes the name Emberdoor; gates read shell commands and files more strictly; `migrate` carries permissions over |
| 2026-12-25 | 0.3.6 | `emberdoor scan` reads what a configuration lets code do; the completion gate writes a verification receipt; new skills for the look and the typography of a page. |
| 2026-12-25 | 0.3.7 | `emberdoor inventory` and the first stack pack; registers with a check; fourteen incubating departments; a person is asked before their decision is recorded. |
| 2026-12-25 | 0.3.8 | The checks for credentials recognise more written forms and more field names. |
| 2026-12-31 | 0.3.9 | A preference you repeat can become a rule, off until you turn it on; `memory_write` refuses what seems to hold a secret; new role agents, `typescript-engineer` among them, and two new skills. |
| 2026-12-31 | 0.3.10 | Claude asks before a commit on the default branch and before the gates are switched off; the check on Emberdoor's own settings is corrected; `doctor` names a plugin that is enabled and not installed. |
| 2026-12-31 | 0.4.0 | Checks for support, sales and marketing, tax packs and invoice rules, books and grants, stack packs and the mobile plugin; Claude asks in more cases before a plugin is switched off, and text that a check reads cannot forge a line of its report. |

Per-plugin tags (`foundry-core--v0.2.9` and the twelve like it) were created on 2026-12-07 and again for 0.2.10 on 2026-12-08, so that dependency ranges resolve against them.

## Turning points

### 2026-12-05: validate before adding breadth

On this day the project released 0.2.4 to 0.2.9 and ran the seven gate security reviews. Each review re-examined the fixes of the one before and found further gaps, each closed with a regression test.

The same day, a positioning study found no observed users: 0 stars, 0 forks, 6 page views from 5 visitors in 14 days, and every issue filed by the maintainer. The maintainer decided to validate before adding breadth. Roadmap revision 2d recorded decisions D22 to D25: the headline "rules applied, not suggested", a three-plugin showcase, Track V (market validation) ahead of Phases 2 to 5, and the maintainer as the person who runs the validation.

### 2026-12-08: own the disciplines, and restate the mission

Release 0.2.10 shipped on this day. Roadmap revision 2e recorded four more decisions:

- D26: the work that makes Emberdoor independent starts now, beside Track V, while catalogue breadth still waits.
- D27: a paid outcome-evaluation pilot is approved.
- D28: the dependency on another plugin is removed and its capabilities become Emberdoor's own. See [Emberdoor and superpowers](/en/project/emberdoor-and-superpowers/).
- D29: team configuration in three layers, with locks the team layer sets.

Also on 2026-12-08 the maintainer restated the mission and put it first in the project's presentation: the departments, communicating, as the lead, with "rules applied, not suggested" as the proof of how their work is guaranteed.

## Where the facts are

- Releases: [Changelog](/en/project/changelog/) and `git tag --sort=creatordate`.
- Roadmap revisions: section 11 of [`ROADMAP.md`](https://github.com/fedcal/emberdoor/blob/main/ROADMAP.md).
- Decisions: the [decision log](/en/project/decisions/) and the [ADR index](https://github.com/fedcal/emberdoor/blob/main/docs/adr/README.md).
- Plans and progress: the [roadmap](/en/project/roadmap/).
