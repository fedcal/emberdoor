---
title: Changelog
description: Storico dei rilasci del marketplace Emberdoor e dei suoi plugin, generato da CHANGELOG.md a ogni build.
sidebar:
  order: 3
last_reviewed: "2027-01-02"
---

<!-- Generated from CHANGELOG.md by site/scripts/gen-changelog.mjs. Do not edit; edit CHANGELOG.md. -->

:::note[Questa pagina è in inglese]
Il changelog non viene tradotto: il testo qui sotto è la copia generata di
[`CHANGELOG.md`](https://github.com/fedcal/emberdoor/blob/main/CHANGELOG.md) e coincide con la
[pagina inglese](/en/project/changelog/). Tutti i plugin e il marketplace avanzano in
lockstep: un solo numero di rilascio, un solo tag `vX.Y.Z`.
:::

<div lang="en">

## [Unreleased]

### Added

- Three contracts for the tasks of the desktop app, incubating: `approval.v1`, a person's answer about one exact version of an analysis or
  a trial; `task-rules.v1`, the rules of a group in `.emberdoor/tasks.json`, where an empty or missing list of approvers means nobody and
  production cannot be made automatic; `handoff.v3`, which is `handoff.v2` with an optional `task`, `run` and `round`. The delivery engine
  and the skill `develop-task` read the first two; nothing released writes them yet. `handoff.v1` and `handoff.v2` are unchanged.
- In a run that the desktop app starts for a task, `blackboard_write` keeps each `handoff.v3` with its task, and the handoffs that are
  refused are on record there. The order comes in one variable, `EMBERDOOR_TASK_ORDER`, which only the
  app sets; without it nothing changes. `scripts/task-trace.mjs` of `emberdoor-core` reads what is kept of a task. Not tried yet: that Claude Code hands the
  variable on to the server of a plugin.
- The delivery engine knows the order with an analysis and a development branch (ADR-0013, proposed). In a project that has `.emberdoor/tasks.json` a task goes
  through `in_analysis` and `analysis_ready`, and starts only from an analysis that somebody on the list approved. `tenant.v2` can name the development branch and
  the branches a person may merge into, or say that there is one environment only. The answer of a trial given in the app is read from the record: it is always
  `stated` and never opens production. `.emberdoor/tracker.json` counts for the states of the tracker, and a different one in the delivery file is an error. A project
  with none of these keeps its order. No version reads these facts from a real platform yet.
- `emberdoor delivery reconcile`, `status`, `why` and `verify-ledger`: one record of tasks and releases on the branch
  `emberdoor/delivery` of the user's repository, computed from facts and never merged or forced. Every recorded step is
  compared with the facts again, with the delivery file it was written with, and one that differs stops the run. A
  rejection always counts, and `status` says whether a platform enforced a yes. Every test result is recorded once,
  whatever it says. A release does not become `live`, and a task not `mergeable`, while a recorded result is red (exit 1),
  proves nothing, or is no longer on the platform (exit 2), unless a later complete run made up for the first two. Exit 1
  then says that a test is red, not that the command failed. A task is not `delivered` while such a result stands against
  its release, unless a newer release is live with nothing against it and git proves that it holds every merged change.
  Where another task wrote on the same lines, `reconcile` names the file, the lines and the later commits, and an approver
  of production can say in the delivery file that the behaviour is still there or that the task was replaced; that
  answers for one release and is always shown with the account. It counts only while the platform is seen to ask such a person for a yes to every
  change of that file; otherwise the answer is "not measured", exit 2. The check on a commit is `success` only when
  that commit was tested, and `neutral`, never `success`, for a replaced task. For a fact that arrived late, a named person can ask to compute the state again; the old steps stay. No
  platform can be read into it yet, so `reconcile` answers unsupported, exit 2, on a real project.
- **Who may approve is read for each environment, and nobody means nobody.** When `approvers` of an environment is missing,
  empty or cannot be read, no approval counts there and nobody may confirm for production: `reconcile` exits 2 and says
  why, also for the task of a release that was deployed anyway. `emberdoor delivery check` says it too, as a note that changes no exit code.
- **The record is read only from the repository that the delivery file names,** over https or ssh, whatever `--remote` says.
  The address has to be a plain one: an encoded character in the user or the password, or an accent in the name, is refused.
  Git settings in the repository's own files pass only when they are in a short closed list; any other one is exit 2 with its
  name. A plain clone and `actions/checkout` with its default token work. A checkout with an SSH key, a partial clone, a
  sparse one and one made with `--recurse-submodules`, `--reference` or `--shared` end with exit 2.
- `emberdoor delivery read`: what GitHub shows now of items, changes, checks, releases and environments, through the user's
  own `gh` or token. It only reads. What GitHub does not show is "not known", never done.
- Two incubating contracts: `delivery-step.v1`, and `tenant.v2`, which is `tenant.v1` with the lists `reconciliations` and
  `confirmations` and with the order of the project, `branches` and `oneEnvironment`. A `tenant.v1` file stays valid.
- Two skills of `emberdoor-core` for one task, which only a person or the desktop app starts. `analyse-task` writes one document with twelve
  parts and at most five questions, and `develop-task` does one phase of the work from it. Its first step stops without a person's approval
  of these very bytes, and when code has no writer. A person can choose one, who is on record as not the specialist in `task-team.v1`, a new
  contract, incubating. No model has been measured on them; the check that will do it ships with `analyse-task`.
- `develop-task` leaves `docs/tasks/<key>/proofs.json` with the work: for each condition of the analysis its tests, what a person tries by hand,
  or why there is no proof. The contract is `task-proofs.v1`, incubating, and has no field for a result. `scripts/proofs.mjs` of the skill
  compares the file with the analysis and the files of a commit; it finds the name of a test and never runs it.
- There are now 36 contract schemas.

### Changed

- **`emberdoor doctor` tells a new project from a broken one.** In a project that was never set up it printed three
  failures and exited `1`. It now prints one line, `this project is not set up for Emberdoor yet`, as could-not-measure,
  and exits `2`. **A script that tests for exit `1` to find a project without Emberdoor has to test for `2`**; one that
  tests for "not `0`" needs no change. A project that was set up and lost its `config.json` still exits `1`.

### Fixed

- `emberdoor doctor` no longer tells people to run `emberdoor init`, a command that does not exist in a terminal. It gives
  `/emberdoor-core:emberdoor-init` for Claude Code, and the full `node … init` command for a terminal.
- A missing project folder is no longer reported as `FAIL project state directory exists`, and the passed `node` check
  no longer ends with how to recover from a failure.

## [0.4.2] — 2027-01-02

**0.4.2 closes security problems. We advise you to update.** In a project folder prepared by someone else, with its
`.git` folder, Emberdoor could start a program named by that folder's git settings (advisory GHSA-fgjf-2xqg-x6ff, high). The
rules on shell commands did not read some commands as the shell runs them (advisory GHSA-775c-v9cj-8g99, medium). This
release also adds a check, on by default, that refuses a command starting a known security testing program without a
permission you recorded.

### Security

- In a project folder prepared by someone else, with its `.git` folder, Emberdoor could start a program named by that
  folder's git settings. Hooks, `emberdoor doctor`, the review scripts and the check of the reuse note now start none in
  the cases we tested. Where an answer needs such a program, they name the setting and say what was not measured and how
  to go on (GHSA-fgjf-2xqg-x6ff, high, fixed in 0.4.2).
- The rules on shell commands read more of what a command runs: text handed to a shell, changes of folder, the home
  folder, and the command behind more of the programs that only start another one. Where bash and zsh differ, both
  folders count (GHSA-775c-v9cj-8g99, medium, fixed in 0.4.2).
- Some commands that ran before are now asked about or refused, among them a few that only print such words. The rules
  still do not read every way to write a command.
- Correction to 0.4.1: its entry said that the rules on shell commands read each word as the program receives it, also
  inside another command. That was too broad, although it added "in the forms we tested". In 0.4.1, some commands handed
  to a shell as text, some after a change of folder and some started by another program were not read as they run.
  0.4.2 reads more of them, not all.

### Added

- **Permission before an active security test (M34).** A command that starts a known security testing program is refused unless a planned test, covered by a written permission you recorded, is open now and names every target; each covered run is written down with the id of the permission. It is part of `emberdoor-core` and on by default; for an exercise lab, `testAuthorizationGate` in `.emberdoor/config.json` turns it off with a reason and a day.
- **A question before a change in production (M117).** List your own commands under `service.changeGate`: when one runs without an agreed change in the register `production-changes`, Claude Code asks you first, and where nobody can answer the command is refused. It is off until you switch it on.
- **Rules and report of a security test (M35, M36)** in `emberdoor-security`: `write-test-rules` drafts the document two sides sign and later the report, and `run-test-phase` guides one of five phases, only while a permission covers the test. Neither holds commands or attack material.
- **Work of a security department (M38, M116)** in `emberdoor-security`: `plan-security-programme` puts open risks and serious findings in one order, `check-cloud-and-cryptography` reads a saved plan or export and lists the algorithms your source names, `check-detection-rules` reads Sigma rules, and `rehearse-an-attack` keeps hunts, tabletop exercises and what detection saw. They read saved files and contact nothing.
- **Deadlines of DORA and of the Cyber Resilience Act (M39)** in the incident record of `emberdoor-security`, each with its article and the day it was read. Noon of the next working day, which some financial entities may use, is not computed.
- **First boot of a server (M42).** `prepare-first-boot` in `emberdoor-infra` starts from a cloud-init file for Ubuntu or Debian and checks the order of its steps. No server was started with it yet.
- **Windows policy (M41).** `audit-windows-policy` in `emberdoor-infra` compares four files saved on a Windows server with your own policy and finds the old LAPS. No real export was read yet.
- **Review of a running service (M117).** `review-service` in `emberdoor-service` reports incidents, times to answer and to restore from a saved tracker export, looks at your own pages after a change when you turned it on, and ties repeated incidents to one permanent fix.
- The contract `test-authorization.v1`, a written permission for an active security test. There are now 29 contract schemas.

### Changed

- Every session says which permission for active tests is open and until when, or that this gate is off, since when and why. With neither it says nothing.
- `emberdoor gates corpus` also measures how often the question before a change in production is asked for nothing, with an example list of commands.
- `emberdoor register check` answers 1 when it has findings, also when the names of some agents could not be read. It still names what it did not read.

### Fixed

- The facts added to a prompt take less room. The same facts are added as before; one whose match may well be chance is now given by its title alone, and an identifier found only in the text of a fact now counts. A prompt unrelated to any recorded fact added about 158 tokens in this repository on 2027-01-01 and now adds about 107: about 30 less from the shorter form, the rest from two facts given clearer titles.
- A check of a department plugin that was given a file it may not read ended with exit code 1, which means findings.
  It now answers 2 and names the file.
- With `CLAUDE_CONFIG_DIR` set, `doctor`, `profile`, the token report, the packs and the status line read your settings
  from the folder it names, not from `~/.claude`.
- `release-engineer` and `release-communicator` listed a skill that only a person can start and that Claude Code did
  not load for them. They now prepare the work and hand back the line to type.
- A usage log between 5,000,000 bytes and 5 MiB was still read as empty when a file was taken in a second time, and
  when the usage was rebuilt, which then moved the other events out of the log.
- When the description of a register could not be read, the accounting checks also said that the register's file had a
  wrong name. They now give only the real reason.
- The blur measurement of a page that never finishes loading now ends soon after its time limit.
- `inventory status` and `inventory build` took a git that failed or ran out of time, when asked for the last commit,
  for a repository with no commit, and `status` then named every committed file as changed. They now answer 2, could not
  measure.
- `check-reuse-note.mjs` compares the files itself. A changed file that Git LFS or git-crypt keeps in another form is
  named as not searched, and the other files are still checked.
- Some very long commands are checked faster.
- A browser that gives no answer in 30 seconds is now reported as that: the first start after switching the computer on
  can be slow, so run it again. The sandbox is named only when the browser's own output points to it. The result is
  still "could not measure" (exit 2), and the limit is the same.

## [0.4.1] — 2027-01-02

Version 0.4.0 was prepared and not published; what it held is part of this release.

### Added

- **Support checks (M27, M130).** `emberdoor-support` now checks policy references, SLA breaches in business hours,
  account health, queue staffing, journeys, service blueprints, interface states, the knowledge base, loyalty terms and
  what a customer-facing assistant declares. Nothing runs an assistant, so its handover to a person is only declared.
- **Sales checks (M24, M129).** `emberdoor-sales` now checks the pipeline, hands a won deal to an invoice intent,
  backtests the forecast, and checks discounts, proposal amounts, price versions, willingness to pay, questionnaire
  answers and monetisation options. The forecast needs
  `sales.forecast.backtestCategory`, and an amount that reads two ways needs `--decimal`.
- **Marketing checks (M25, M26, M128).** `emberdoor-marketing` now checks campaign links, segments and their consent
  basis, the calendar with the dated channel limits, asset use, the plan, the brand kit, the content inventory, public
  replies, listening counts, partners, conversions, the data map, lifecycle messages, contacts, paid search, the
  campaign report, the tracking plan and the built site.
- A research note on how the social platforms ask a paid partnership to be disclosed, and a constraint fact on the
  HubSpot connector (`fact-0240`).
- **Tax packs and invoice rules (M19 to M22).** `emberdoor-accounting` has `pack.v2` tax packs for the EU, Italy, the
  United Kingdom and the United States. `check-invoice-rules.mjs` compares planned invoices with Article 226 of the EU
  VAT Directive, and no rate ships: a row without one is not a pass. The new register `tax-rates` holds the rates you
  copied from the authority. The Italian pack names the FatturaPA version valid on each day, and
  `check-invoice-statuses.mjs` finds a program that counts an invoice as issued before the SdI receipt.
  `check-records-chain.mjs` finds typed or pasted steps before a UK VAT return. `check-nexus-facts.mjs` collects the
  facts about US sales tax by state; no state is covered. The maintainer reports that an Italian commercialista read the four lists on 31 December 2026; corrections made after that reading were not reread.
  A new page in both languages, "Prepare invoices and tax facts".
- **Books and grants (M23, M122).** `emberdoor-economics` compares a budget report with the ledger, finds invoices in
  the wrong month and missing accruals, lists late debts with the EU rule and no rate, has a cash-flow statement
  template, and checks the rules of a grant call, timesheets and claimed costs. `emberdoor-accounting` also checks the
  steps of a close, a draft of the statements against the trial balance, and that accounting choices point to a paragraph.
- **Cross-border facts (M123).** `emberdoor-tax` adds `crossborder-facts-check.mjs`, which lists the open questions about
  each other country.
- **Outcome eval.** `--execute` now needs `--max-usd-per-run` and `--max-usd-total`, every started session counts against
  the ceiling, and the harness gives its children an allowlisted environment. Every run record carries `armSpecHash` and
  `harnessHash`.
- **Posts and videos (M181, M183).** A video that a model made must say so in the first scene and in the description, in
  an English or Italian wording from a fixed list. A missing AI label is shown with a sentence quoted from the platform's
  page and the day it was read. LinkedIn picture limits are dated data.
- CI makes one real `ffmpeg` run and times the hooks that `bench hooks` measures on every leg; the release attaches the
  timings. Every built site page is checked for the line that says who created the project.
- **`emberdoor-mobile`, a new incubating plugin (M51 to M54).** Android, iOS, React Native, Flutter, store listing and
  release plan checks, with the agent `mobile-engineer` and pipeline templates for each. A store release plan's
  `rollback` field takes a closed list of values. The workflows have not run on GitHub.
- **Stack packs (M45, M47 to M50).** New packs `react-next`, `jvm`, `angular`, `go`, `dotnet` and `python` in
  `emberdoor-dev`, run by `emberdoor stacks check`, and the agent `react-next-engineer`. Each pack reads files and
  starts nothing; what cannot be told exits 2. Go reads the `toolchain` line and the report of `govulncheck` with the
  exit code of its run; Python the build table, the version cap, unpinned requirements, possible unsafe loads and how
  the package is published; .NET nullable, the NuGet audit settings and the last restore. React and Next.js reads
  secrets under `NEXT_PUBLIC_`, tracked `.env` files, where authorization is done, image and Server Action settings
  and a dated list of advisories; a check that reads code by its text is never a pass.
- **CI templates for Go, Python, .NET and React** in the `scaffold-pipeline` skill, with a PyPI Trusted Publishing
  workflow and Dockerfiles for Go and ASP.NET. They have not been run on GitHub, and no image was built from the
  Dockerfiles. They have no secret scan, no SBOM and no coverage threshold.
- **The agent office (M66).** `emberdoor-office` opens as a page on this computer, with gates, tokens, memory, replay and
  what is installed, and `/office-pane` draws the session beside the chat. It only reads, and proves nothing about the
  work. Mockups of a design record are shown side by side. `emberdoor notify` says when an agent asked you and went
  quiet, or a session ends over a token budget; `emberdoor statusline` prints one line for Claude Code, added by
  `emberdoor profile --statusline`. No real desktop notification was seen.
- **`emberdoor-procurement`, a new incubating plugin (M29, M121).** It keeps one list of suppliers with owner, data,
  agreement, renewal and notice, and compares offers by criteria and weights fixed before anybody reads them. It never
  chooses a supplier, orders, pays, signs or writes to one.
- **`emberdoor-sustainability`, a new incubating plugin (M121).** It computes an emissions inventory from your own
  activity data with factors you chose, names every row it could not compute, and keeps targets that start from a
  measured baseline. It never says that anything is sustainable or carbon neutral.
- **Strategy and organisation (M32, M33, M119).** `emberdoor-business` checks objectives, decision rights, assumptions,
  benefits, processes, the portfolio and a combination of two projects, and prepares a hard decision with separate views.
  It never chooses for the person who decides. `emberdoor-economics` reviews recurring costs.
- **People, contracts and research (M28, M30, M31, M120, M127).** Job ad pay checks, applicant ranking found and asked
  about, access reviews and learning plans in `emberdoor-people`; a contract register and a review against your own
  playbook in `emberdoor-legal`; experiment readouts, located insights, a policy brief check and an impact gate in
  `emberdoor-data`, `emberdoor-research` and `emberdoor-pmo`.
- **Role agents of the company departments (M119, M121):** `programme-assurer`, `integration-planner`,
  `sourcing-analyst` and `sustainability-analyst`.
- **A control for the FTC Health Breach Notification Rule (16 CFR Part 318)**, for personal health records outside HIPAA,
  wellness and fitness apps included, with its own fact `org.us-health-records-vendor`. The packs now have 157 controls.
- **`emberdoor-graph`, a new incubating plugin (M107).** It answers what depends on a file and what a change
  touches, with the line behind every edge, and gives no answer when the graph is stale. A link that is not certain
  is printed as possible. `python -m` in a shell script and an import through a link of another name are not
  followed. What the graph does to token use has not been measured.
- **Adopting a repository (M137 to M139).** `emberdoor inventory` reads documents, stack and history, a preview and
  an apply step convert documents without losing words or links, and `emberdoor platform` records what a new
  version of a platform changes for the project.
- **Design and craft checks (M146 to M151)** in `emberdoor-dev`: colours and logo variants, visual style recipes,
  small screens and targets, reuse of what exists, pattern choice and usability review. Listing the colours of a
  project exits 2 whenever a file that can draw was not read whole, so expect 2 on an application. Translation files
  whose values are colour words ("red", "orange", "gold") end with 2 as well: leave their folder out by naming it in
  `architecture.foldersWithoutInterface` (for example `locales`), or with `--exclude`; it is listed as left out.
- **Role agents of the customer departments (M128 to M130):** nine new agents in marketing, sales, support and
  growth.
- **`review-due.mjs --check-locks`** (`emberdoor-business`) reads `docs/adr` and lists a decision replaced before its
  `lockedUntil:` day with no `releaseReason:` and no `triggerFired:`. It exits 0 with none, 1 with one, and 2 when there
  is no decision to read.
- `emberdoor-business`: the skill `prepare-board-pack` and its check `board-pack-lint.mjs`. A board pack in six parts, in English or Italian: the check names each missing part, figure with no source or day, decision with one option and impossible day, with file and line. It exits 0 on a clean pack, 1 on a fault and 2 when there is no pack to read (M32).
- The `jvm` pack checks a few coding conventions of Kotlin, Quarkus, Micronaut and Jakarta EE, each for the versions its source was read for; a version that cannot be told is UNKNOWN. Micronaut support dates are still not covered: no dated policy page was found. `eol check` now says why Micronaut's support date is not judged.
- The paint budget of `emberdoor-dev` covers animation as well as blur: `measure-blur.mjs` judges a project's limits on animations that need layout or paint, how many run and over how much of the window, endless ones and movement left under reduced motion, and names what it could not read.

### Changed

- The README and the home page say which gates are on by default and refuse, that others only ask, and that how many
  violations they stop in a real session has not been measured; contract validation is no longer listed as a gate.
- **The `global-baseline` pack describes the controls of ISO/IEC 27001, ISO/IEC 27701 and SOC 2 in our own words.** Until now
  it repeated the titles of some Annex A controls, and its sentences were close to standards that are sold. The numbers and the
  control ids are the same, so the records you already have still match. Each of these 20 controls now says that the text was
  not read and that the check is ours. For the exact words, use your own copy.
- **Security is no longer offered as a reason to choose Emberdoor.** Its shell rules stopped 30 of 50 disguised
  destructive commands (60%), under the 70% fixed before the run (D169).
- For contributors: `release-tags --check` fails when a released section of this file differs from the one at its tag,
  and exits 2 when the tag cannot be read.
- **No file of Emberdoor links to the ISO site any more.** Editions and dates of ISO standards come from ISO Open Data.
- **A finding now gives exit code 1 in every check, also when something else could not be measured.** Before this release many
  checks answered 2 in that case, and some answered 1. Now 1 means "at least one finding", 2 means "nothing was found for
  sure, and something was not measured", and 0 means "everything was measured and nothing was found". What was not measured
  is still printed. A finding that only follows from a file nobody could read, such as a missing signature beside a
  damaged list of decisions, or an agent of a roster whose file could not be opened, still gives 2. **If your CI treats
  1 and 2 differently, read this list.** With a finding and something not measured, these go from 2 to 1:
  - the `emberdoor` commands `register check`, `notice check`, `decisions`, `signoff check`, `records check`,
    `records anchor`, `eol check` and `stacks check`;
  - accounting: `check-close`, `check-invoice-intents`, `check-journal`, `seal-journal`;
  - business: `fleet-lint`, `review-due`. Deals: `index-data-room`. Infra: `check-host`. People: `check-names`;
  - dev: `node-typescript/check.mjs`;
  - economics: `cash-forecast-check`;
  - research: `doc-consistency`, `report-survey`. Sales: `check-price-floor`. Standards:
    `find-old-editions`. Support: `experience-metrics`;
  - security: `check-incident`, `check-ir-runbook`, `check-test-authorisation`, `triage-vulnerabilities`.
- **A command called in the wrong way answers 2 in every check.** `emberdoor validate` without its arguments or with an
  unknown contract, `emberdoor models audit` with a wrong argument, `find-existing` with a request it cannot use and
  `perf-probe` with a result it cannot use answered 1. `aggregate-events` with wrong arguments answered 3.

### Fixed

- For contributors (#419): every test run of this repository has a time limit, the queue for heavy commands never
  swallows an input and says what a stop left running, and `scripts/stuck-commands.mjs` reports a command that only repeats.
- The checks of posts, images and videos in `emberdoor-marketing`, the checks of `emberdoor-games` and the document
  check exit 1, not 2, when a fault and something not measured come together.
- A line break or an escape code in the text a check reads can no longer make it print a line that looks like one of its
  own results. This was possible in `check-price-floor.mjs` and `check-catalogue.mjs` (sales), `check-post.mjs`,
  `check-image-set.mjs`, `check-video.mjs` and `check-subtitles.mjs` (marketing), `experience-metrics.mjs` (support) and
  `report-survey.mjs` (research). Such characters, and letters that show as an empty space, are now written out, as `\n`,
  `\u{1b}` or `\u{3164}`. What the checks found and their exit codes were right, so look only at the printed text.
- `check-subtitles.mjs` and `check-video.mjs` say how many words differ from the approved script, and list them all in
  several lines when they do not fit in one.
- For contributors: `scripts/sync-shared.mjs --check` finds every file that several plugins carry as a copy and names the
  one that differs. `AUTHORING.md` 1.9 says how a check prints text that is not its own, and when it exits 1 or 2.
- **`emberdoor notice check` finds more ways to state a tax amount or a deduction** (#442). "You owe 1200 EUR of VAT",
  "Tax due: 1200 EUR" and "You can deduct the car" ended with 0 findings. It now finds these wordings and common variants,
  in English only. It does not see a table cell, other wordings, or whom a quotation belongs to. A document that passed
  may now end with 1.
- **The website carries the licence notices of the code it sends to the browser** (#441), on a page linked at the foot
  of each page. Every build checks that each package it knows of has its notice. The list of what is inside the search
  was made by hand and may miss something.
- **The cash forecast looks for the currency of a bank export** (#440). It took a balance in another currency for one of the
  plan. A mark of another currency outside the descriptions now gives exit 2, and the message says what to do: a setting
  that settles it (`bank.currencyColumn`, `bank.ignoreColumns` or `bank.ignoreOutsideTable`) or the export of an account
  in the currency of the plan. With no mark every run says which currency it assumed until `bank.currency` is written. It does not see every case: a dollar account that shows only
  `Valuta originale: EUR` still gets no note.
- **`emberdoor inventory status` ends with 1 when it found a change, also when something else could not be read** (#439).
  It ended with 2, as if nothing were known. Exit 2 now means that no change was found and something was not read. A script
  that reads the code may need a change.
- **`emberdoor usage ingest` counts each reply of a transcript once** (#423). A file ingested again after it grew, or
  was rewritten or compacted, added its earlier replies a second time. **Token totals recorded before this release may
  be too high.** To count again from the start, run `emberdoor usage ingest --rebuild <file>...` with every
  transcript or export of the sessions recorded. It moves the earlier records into a dated folder, deletes nothing,
  and refuses when a recorded session or subagent file is not among them; `--accept-loss` goes on past a reading
  that no file holds. A refusal exits 2 and touches nothing. After a run that was cut short, the next one must still
  account for everything that run had moved, and the totals stay marked incomplete until it does.
  Wave and workflow names are not carried over: they stay in that folder.
- **The three HIPAA controls of the `north-america` pack no longer apply to every project with health data (#421).** HIPAA
  binds covered entities and their business associates, so the profile has a new fact, `org.us-hipaa-regulated`. A profile
  that has health data or the health sector, and not this fact, gets `undetermined` and the question to ask: answer it once
  and the controls apply again, or do not. A supplier that only stores the data counts too. In the
  controls that name the fact, and only there, a yes wins over other facts that say the opposite, and
  `applicability.implied` shows it.
- **The HIPAA control on breaches names the 60 calendar days a business associate has to tell the covered entity,** and the
  delay that a law enforcement official may ask for.
- **The time to answer a request for access under HIPAA has both periods:** 30 days until 18 July 2027, 15 calendar days from
  19 July 2027.
- **`emberdoor packs show --profile` reads the documented profile file (#422).** It ignored the facts written under `facts`, so
  every control came back `undetermined` with no reason. Both shapes work now. A profile in which no fact is known is
  reported, in the output too (`profileNote`), and the command exits 2 instead of 0.
- **Text from a file can no longer print a line that looks like the answer of a check.** A name, a title or a message
  with a line break, a terminal code or an invisible letter is now printed on one line, with the character written out or
  replaced by a space, and in `--json` as an escape. This concerns the `emberdoor` commands and `flake-report`, `perf-gate`,
  `slo-calc`, `aggregate-events`, `cash-forecast`, `cash-forecast-check`, `review-due`, `fleet-lint`, `metric-compute`, the
  JSON of the stack checks, `record-check`, `review-status`, `review-package`, `doc-consistency`, `index-data-room`,
  `jira-read`, the four security checks named above and the design,
  page and reuse checks of `emberdoor-dev`. A test runs the reporting scripts on such a text and lists those it cannot reach.
- **A day that does not exist, such as 30 February, is refused wherever a date is read** (#431). It was taken for a day
  of the next month in artifacts checked against a contract (`date` and `date-time`), in the decisions of
  `emberdoor scan`, in the approvals of connector tools, in the data files and records of the checks and in most
  `--on`, `--today`, `--since` and `--until` options. The message names the field or the option and the value. **An
  approval, a suppression or an artifact with such a day stops being valid**: write the day you meant. **One
  suppression, lowered rule or disabled rule with such a day stops the whole `emberdoor scan` with exit 2**, and the
  message names the file and the value. This is about days written YYYY-MM-DD: a `date-time` in another form that was
  accepted, such as `2 Mar 2027 10:00`, still is, and there a day that does not exist is not noticed. A scan
  baseline whose `created` is not written YYYY-MM-DD now says that its age is not known.
  Thanks to [@Yheo-Nr1](https://github.com/Yheo-Nr1), who proposed a fix for it (#438).
- A register check no longer answers 'could not measure' for a good value because the machine was busy.
- `comms-check.mjs` read "December 35%" and "March 12,000" as a day, so it did not compare those figures with the fact sheet. They are now read as figures.
- The project graph no longer compares a very long Java name with every file of that name once for each of its parts.

### Security

- The rules on shell commands read each word as the program receives it, also inside another command and after a long
  message: writing a word in another way did not change the answer in the forms we tested. Ordinary commands keep theirs.
- Claude now asks in more cases before a plugin of Emberdoor is switched off or removed, in the settings of Claude Code or
  with `claude plugin`. We recommend that you update. If you want it off, answer yes: the question has no override.
  Under `claude -p` there is nobody to answer, so the question is a refusal.

## [0.3.10] — 2026-12-31

### Added

- **Claude asks before it commits on the default branch (#270).** The question names the branch and says how to make a
  work branch. The project chooses with `defaultBranchCommit`: `"ask"` (the default), `"deny"` or `"off"`. The
  repository says which branch is the default, not the name alone; when it does not, the commit passes and Emberdoor
  says so once in the session. The first commit of a repository is not asked about. **In a session that nobody watches
  (`claude -p`) the question is a refusal:** a job that commits on that branch needs a work branch, or `"off"`.
- **Two more questions of the shell gate (#270, #183).** `git-discard-work`: a forced `git worktree remove`,
  `git branch -D`, `git checkout -- .` or `git restore .`, and `git stash -u`. `project-folder-removal`: `rm -r` or `mv`
  of the folder that holds the project, with no override. Each message names the careful form.
- **Claude asks before it switches the gates off in the settings of Claude Code (#269).** `hooks-off`: a Write, an Edit or
  a shell command that sets `disableAllHooks`, or a plugin of Emberdoor to `false`, in a settings file that holds in the
  session. A shell command that does not say what such a file will hold is asked about too. No override.

### Security

- **We recommend that Windows users update.** On Windows the checks on protected files now recognise a folder in more of
  the ways its path can be written, in Bash, PowerShell, Write and Edit. When a write uses a name that Windows can read as
  another file, Claude asks first and says how to write the path. There is no override, and `claude -p` refuses it.
- The shell check on Emberdoor's own settings is stricter, so a harmless call can be refused more often. The refusal says
  how to go on with a copy such as `config.json.bak`. It is still a guard, not a wall
  ([limits](https://emberdoor.federicocalo.dev/en/start/limits/)).
- The shell rules also read the commands that inline code of `python3`, `node`, `ruby`, `perl` or `php` starts, with
  their words in one text or in a list, on the command line or in a heredoc the program reads (#181).
- `emberdoor/corrections.key`, which the learning from corrections keeps in your Claude Code settings folder, now has a
  `.gitignore` beside it, so a settings folder kept in git does not take it. A key that is already there gets one at the
  next correction. If git already tracks yours, `emberdoor doctor` now says so: run `git rm --cached` on it, commit, then
  delete it. Only the count of sessions starts again.
- With a relative `CLAUDE_CONFIG_DIR`, a deny or ask rule written under a former name of Emberdoor now holds from every
  folder of the project. `emberdoor migrate --apply` no longer writes in the folder that path names, and the key above is
  kept in `~/.claude`, where its count starts again. `emberdoor doctor` asks for a full path.

### Changed

- The key is made only by a correction, and only while `learning.correctionSessions` is on. Before, reading the list of
  candidates made it too, also with the learning off. A key you already have keeps working, with what it counted
  ([memory](https://emberdoor.federicocalo.dev/en/concepts/memory/#a-correction-you-repeat)).
- The refusal of `emberdoor-config-write` now also says how to read a file in another program's folder whose name only
  ends in `.emberdoor`, such as `com.example.emberdoor`: with the Read tool or a plain `cat` (#408). A `python3 -c` or
  `node -e` that names a settings file there is still refused, also when it only reads.

### Fixed

- The connector gate classes by what they do some tools it had wrong (#303). GitHub's `actions_run_trigger` and Atlassian's
  `executeDestructive` are now `irreversible`. Readings are no longer asked about: `issue_read`, `pull_request_read`,
  `actions_get` and `actions_list` on a server named for GitHub, `discover` and `executeRead` on one named for Atlassian,
  and names that begin with the server's own, such as `slack_read_channel`.
- A database address with a placeholder as its whole password is no longer refused as a secret: `REDACTED`,
  `<your-password>`, `${DB_PASSWORD}`, `$DB_PASSWORD`. The refusal of a real one now shows an example that passes (#314).
- Fewer honest commands are refused because they name Emberdoor's settings beside other work: a target with a variable in
  it passes when every value that the command gives the variable leads to another file (#294), and so does a read inside
  a double-quoted `$(…)` when the whole command only reads (#230). What cannot be proved stays refused; the
  [gates page](https://emberdoor.federicocalo.dev/en/reference/gates/) says what to write instead.
- One session can no longer count more than once for a repeated correction, whatever its id looks like in the stored list.
- A `corrections.key` that cannot be read or made is no longer silent: Emberdoor says so when you give a preference that
  would have counted, and `emberdoor doctor` and `emberdoor memory candidates` give the reason. The sessions already
  stored are kept, where the next correction used to empty them. A key cut short is replaced; before, it switched the
  learning off for good.
- **Lines of body text on the documentation site stay within 80 characters** (#313), in lists, asides, tabs and the
  footer too; tables and code keep their width. Thanks to
  [@riteshyadav33302111-cell](https://github.com/riteshyadav33302111-cell), who measured the problem in English and
  Italian and proposed the fix (#319).
- **The home page no longer scrolls sideways in a window 320 px wide.**
- **`emberdoor doctor` and `emberdoor profile` name a plugin that the settings enable and this computer has not
  installed** (#292), with the command that installs it. Claude Code does not load such a plugin, and says nothing.
- **`emberdoor tokens` no longer counts as zero an enabled plugin it did not find** (#356): the line says which plugin it
  could not measure. `emberdoor models audit` in an installed plugin still finds no agent files and says so.
- **On Windows, `scripts/install.mjs` and `emberdoor profile` could refuse a project as being your home directory.**
  The two folders were compared by file number as ordinary numbers, which round NTFS file numbers: two different
  folders could read as one. The numbers are now compared in full.

## [0.3.9] — 2026-12-31

### Added

- **A preference you repeat can become a rule by itself (M102), and this is off until you turn it on.** Set
  `{ "learning": { "correctionSessions": 3 } }` in the configuration of the project. The same harmless preference
  (language, format, naming, tool), given in that many sessions on your computer, is then written to project memory, which
  is committed, with nobody asked; Emberdoor says so in that session. It is off by default for that reason
  ([memory](https://emberdoor.federicocalo.dev/en/concepts/memory/#a-correction-you-repeat)).
- **`memory_write` refuses** a fact that seems to hold a secret, while `secretScan` is on, and one that tells later
  sessions to weaken a protection. It knows common forms, not every form.
- **Two skills in `emberdoor-dev`:** `choose-pattern`, which starts from the problem and a number before naming a pattern,
  and `find-existing-code`, which looks for code that already does the job before it is written again.
- **22 role agents** (M118, M120, M124) in the departments that had none or few. Each department page says what it never
  does; these are instructions to the agents, not a gate.
- **`emberdoor doctor` names two assets that answer to one name** (`name-collision`, M103).
- **`typescript-engineer`** in `emberdoor-dev` (M194): an agent for TypeScript in services, libraries, command-line
  tools and web interfaces without Angular. A package that depends on `@angular/core` stays with `angular-engineer`. It
  takes its commands from `scripts/node-typescript/commands.mjs`, which reads the package manager, the scripts, the
  test runner and how to run one test file from the project, starts nothing, and exits 2 when something cannot be
  told. A set of 29 requests to measure which agent a request reaches is in `evals/routing/`; it has not been run.
- **`design-controls` (`emberdoor-dev`): the details of dropdowns, buttons, labels and messages.** Numbered rules
  with their sources, a reference in plain HTML, CSS and JavaScript with every state in light and dark, and
  `check-controls.mjs`, which finds on a built page fields without a visible label, vague buttons, rival main
  actions, missing states and small targets, and says what it did not check. The agents and skills that write
  or review interfaces point to it.
- **`check-ir-runbook.mjs`** in `emberdoor-security` (M39): reads the steps of an incident runbook in their order. It
  exits 1 naming each step that erases memory before a step saves it, 2 when it recognises no step, when one step says
  both or when a file cannot be read. It knows English words and does not know which machine a step is about.
- **Connector catalogue** (M70): `data/connectors.json` records eleven platform connectors with sources and
  dates, checked by `scripts/check-connectors.mjs`. `emberdoor doctor` says which have an MCP server
  configured, from names alone, with the new key `connectors.map`. `emberdoor connectors credentials` fails on
  `.p8` files and JSON `private_key` fields. The connector gate now asks for `fetch_data_source`, and for
  `fetch_url` on a server named for Bing.
- **`emberdoor-office`** (M66, first part), incubating and off by default: which agents are working, on which tool,
  for how long, and which one waits for a permission. Its hooks record names, times and results for every session
  on the computer, never a text or a path, in the plugin's own data folder. The skill `office` shows the record as text, checks that it holds
  nothing else (exit 0 clean, 1 a line that must not be there, 2 nothing to read) and exports one session. It
  has no control over an agent, and the build refuses a hook of this plugin that could have one. An agent with no news for a
  minute is shown as unknown. Not in this part: the browser page, the pane beside the chat, the panels, and any measure on Windows
  or Linux. Not yet watched in a live session.
- A dated table of the projects that already draw an office of agents, with the condition under which ours stops
  (`docs/research/agent-office-prior-art.md`).
- **`emberdoor tokens --budget`: what Emberdoor itself adds to a session, against a ceiling** (M88). Exit 0 within, 1 over,
  2 when a figure could not be measured; `--enabled` counts only your enabled plugins; the ceilings are `overheadBudget`
  in `config.json` (5,000 tokens per session, 150 per irrelevant prompt). A CI job runs it. With all 31 plugins the
  per-session figure is about 30,600 tokens (2026-12-25), **over** the ceiling, so in CI being over is a warning for now.
- **"Your first gate" on the quickstart page** (M85): three commands and one prompt that make the completion gate refuse a
  claim, with its real message. `scripts/quickstart-timing.mjs` times that path too, and with `--marketplace` the two install
  commands: 7.6 to 8.2 s of commands on macOS, three runs, 2026-12-24. Windows, Linux and a person's own time: not measured.
- **The Limits page opens with 24 numbered limits, each linked to a test, a file or an issue** (M89), and with the 12
  requests declined for now. It says that what a repository commits under `.emberdoor/` applies on first open, and that its
  memory index reaches the model unfiltered. A test counts the limits and their links in both languages.
- **`evals/rule-enforcement/`** (M83): 32 rules as people write them in `CLAUDE.md`, labelled and frozen, and a runner that counts
  how many completion claims the gate refuses. No session has been run, so there is no enforcement rate yet.
- **One change, followed through the departments** (M15): `emberdoor impact check` reads a `change-impact.v1` manifest
  and says whether every file it lists changed on this branch or carries a waiver with an owner and a last day. When a
  policy changed, it also asks for each file that cites it as `policy: <file>@<version>`. Exit 0 yes, 1 one did not, 2 could
  not be measured. It compares commits and does not judge the text. `emberdoor impact links` shows which departments a change
  touches ([how-to](https://emberdoor.federicocalo.dev/en/how-to/trace-a-change/)).
- **Signals between domains** (M15): an agent that notices a consequence for another domain asks its owner, with at most
  3 `signal.v1` in one wave; a fourth is refused. The orchestrator and both playbooks now answer each one before the next wave,
  and `emberdoor doctor` names those still pending. Tested on invented waves, not in a run with a model.

### Changed

- **The prohibited AI practices are all listed.** The control `eu-aiact-prohibited` of `eu.json` names each of the ten
  points of Article 5(1) of the AI Act with the day it applies from. Assessing the risk of a crime from profiling,
  inferring emotions at work or in education, and real-time biometric identification were not named before.
- **Channel limits need a published page.** A row of `emberdoor-marketing/data/channels.json` with no `https`
  address of the page that states the limit is not used: the check answers "not measured" (exit 2).

- **Recall on every prompt adds less that is irrelevant.** The `UserPromptSubmit` hook ignores function words (English and
  Italian), matches a word only from its beginning, and, as a memory grows from 10 facts to 40, gives less weight to a word
  found in more than five of them. On this repository (44 facts, 2026-12-25) a prompt no fact answers adds 127 tokens on average
  instead of 534. Of the questions a fact does answer, 18 of 20 on a held-out set find it (16 before), and 20 of 20 on the set the
  scoring was adjusted to (20 before). If you raised `promptMinScore`, fewer facts may pass it than before. Known limit: from 25 facts on, a question whose only
  telling word is in more than five facts can find nothing. `memory_search` is unchanged.

### Fixed

- **`emberdoor tokens` counted no plugin in a marketplace install.** It printed `~0 tokens` for the plugin surface, because it
  looked for the sister plugins inside the version directory. It now also counts names and `when_to_use`, and descriptions
  written over several lines.
- `emberdoor doctor` and `emberdoor validate` accept an artifact that is a list, as `blackboard_write` writes it. Before, a valid list was reported as an error.

## [0.3.8] — 2026-12-25

### Security

- The checks for credentials recognise more written forms and more field names. They are stricter, so a write can be
  refused more often.

### Fixed

- **Desktop application:** the Plugins page no longer ends a Claude Code command that is slow to answer. It stops
  waiting, and says to quit the application and open it again.

## [0.3.7] — 2026-12-25

### Added

- **`emberdoor inventory`** (M137, first slice): `build` records one entry for every file git knows and every
  ignored environment file, with modules, entry points, and the names of environment variables, where they
  are declared and where they are read. It makes no hash of a file. A committed file that nobody changed
  and that can be on the reading list has the id git gave it. Any other file has no id, and one that cannot be on the list
  has no size and no token estimate either. A name is kept only from a line the reader understands. `build` exits 2, and the
  inventory says "not complete", when a file or folder could not be opened, was too large, had an unusable name or
  was cut by a limit. Pictures, sound, video, fonts and archives are named and out of scope. The limit for one file is
  4,000,000 bytes. `--budget` makes a reading list of the files git tracks, without
  environment files, files whose name is on a fixed list of credential files and files in which the secret scanner finds
  something, and names what it leaves out. Any other name is not recognised. A password in a form the scanner does not know is not recognised. `status` exits 0 when no
  file git can compare changed, naming the first 20 of the others, or all with `--all`, 1 naming what changed, 2 with no git, or no usable or complete
  inventory. `show` prints it, and `emberdoor doctor` has one line about it. Two settings: `inventory.readingBudget` (no
  default) and `inventory.maxFileBytes`. Existing documents are listed and not converted. Not done in this
  slice: public interfaces, commands outside `package.json`, a reading pass that can be continued, and the
  `context-broker` and `emberdoor-init` changes; nothing has run on Windows. A how-to page in both languages.
- **Stack packs, and the first one: Node.js and TypeScript.** `emberdoor init` names the stacks a repository uses,
  the files that show it and the pack for each, and switches nothing on. `emberdoor stacks check node-typescript` checks
  the Node.js version, the lockfile, `npm install` in CI, provenance, `strict` and the module format, and turns the
  errors of the project's own TypeScript compiler and ESLint into `finding.v1` records. Nothing is downloaded and
  nothing is written into the project. Exit 0 nothing found, 1 a finding, 2 could not be measured. Six items no
  tool reports are listed for a reader and never counted. The pack is in `emberdoor-dev`, the engine in `emberdoor-core`;
  the Limits page lists the known stacks that have no pack
  ([how-to](https://emberdoor.federicocalo.dev/en/how-to/check-a-stack/)).
- `pack.v3`, the contract for packs with no legal text, and the setting `stacks.packs`. `pack.v2` is unchanged.
- `emberdoor-standards`: finds files that cite a withdrawn edition of a standard, with a dated list of
  standards and EU acts.
- **Metric registry** in `emberdoor-business` (first slice of M106): one definition per metric, checked
  as a register, and a value computed from a CSV export or reported as not measured, never 0.
- **Registers with a check** (`emberdoor register`). A plugin describes a list as data in
  `registers/<id>.json`: fields, allowed values, required evidence, review dates and rules between rows.
  One engine checks the rows a project keeps, in JSON or in a spreadsheet, and answers 0 clean, 1 findings
  with file, line and row, or 2 could not measure. An empty register is 2 unless someone writes why it is
  empty, and so is anything it did not read: a file with a strange name, a glob that matches nothing, an
  empty register another one must cover, one id described by two plugins. The first two registers are the
  obligations calendar and `sign-offs`, both in `emberdoor-core`.
- **Fourteen incubating departments**, each a plugin that is off until you enable it and is not part of the
  `full` profile. They have skills and, where the work is a list or a check, registers and scripts; they have
  no role agents yet. Their skills approve only reading and the register commands in advance: a script, a write
  or a web page is asked for.
  - `emberdoor-risk`: enterprise risks, obligations and their controls, business continuity.
  - `emberdoor-assurance`: audit plan, control tests, the file for an examination.
  - `emberdoor-security`: the alert queue and its escalations; the written permission for an active security test,
    compared by code with each planned test (window, hours, activity, targets, fingerprint of the signed document);
    reported vulnerabilities of hosts, system packages and edge devices split into reachable, not determined and
    not reachable with evidence, against saved copies of the KEV and EPSS lists; the record of an incident, checked
    for gaps in the timeline, evidence without a fingerprint, broken chains of hands and notification periods
    (GDPR, NIS2, SEC Form 8-K) missed or judged by nobody.
  - `emberdoor-infra`: a backup register in which only a restore somebody tried counts, and a check that says what
    is missing on an Ubuntu or Debian host from output a person saved. A container port meant to be public is
    accepted only by a row with a person, a reason and an end date that has not passed. It connects to no host,
    and was tried on invented output only.
  - `emberdoor-service`: service definitions and the readiness review.
  - `emberdoor-platforms`: vendor platform profile and customisation register.
  - `emberdoor-people`: what a plan needs, who can show it, what is missing. It never rates a person.
  - `emberdoor-accounting`: a double-entry journal checked to the last cent, final entries and closed periods in
    which a later change is found while the last seal is kept somewhere else, a trial balance and reconciliations that
    tie out. No country's rules ship yet.
  - `emberdoor-tax`: facts, dated texts, dates and questions for the adviser. It gives no tax advice.
  - `emberdoor-deals`: the data room for a sale, a purchase or a funding round.
  - `emberdoor-sales`: prices and offers checked against the floor you set. It sets no price.
  - `emberdoor-support`: satisfaction figures from raw answers, with their base.
  - `emberdoor-marketing`: checks for posts, images and videos before a person publishes them.
  - `emberdoor-games`: checks for a Godot game. Its trial workflow with the engine runs only by hand and is off.
- **A limit that is a business decision has no default.** A price floor, the number of answers, weekly hours,
  audit thresholds and the alert queue limits (`security.alertQueue.escalationMaxHours`,
  `security.alertQueue.maxFalsePositives`) answer 2, could not measure, until you set them. When a run has
  both findings and something it could not measure, these checks exit 2; the page of the check or of the registers says so.
- **Registers that name people** are listed in the reference, with the `.gitignore` lines that keep them out
  of git. Emberdoor does not edit your ignore file.
- **What waits for you** (`emberdoor decisions`, `emberdoor decide`). Questions addressed to the user and
  proposed decisions are read from the blackboard. An answer is recorded only from a terminal, where its
  id is typed back. When an agent runs the command, the new gate `person-decision` asks you and shows the
  question and the chosen answer; a shell opened by Claude Code is refused, and so is the name of an installed
  agent. The answer is shown only when the one call is written out in full; otherwise the gate says it is not
  shown, and asks. The command refuses an option written twice and a second id. A mention of the
  command raises no question only as the quoted message of a `git commit`, alone or followed by `&& git push`
  with at most a remote and a branch. Every other mention is asked, a search for the words
  too. An answer holds for the question and for every file the hand-over lists, by its SHA-256.
  An edit of `.emberdoor/decisions.jsonl` is asked, and a shell command that writes it is denied. This is a
  guard, not a lock: a program under your account can pass it, and the record does not show it afterwards.
- **Signatures bound to the document** (`emberdoor signoff check`, skill `request-sign-off`). A signature
  holds for the full SHA-256 of the file, the question, its author and the reader it was meant for: when one
  of them changes, the document waits again.
- **Notices for reserved professional acts** (`emberdoor notice`). A register of 19 acts with the notice each
  one carries and the phrases that would claim it. Finding no phrase does not make a text safe to rely on.
- **The department directory** (`emberdoor departments`): which departments exist or are planned, who each one
  is for, and which are on in this project.
- **`emberdoor records seal | check | anchor`** (M99, first part): a hash chain over the action ledger, the decisions and the approvals
  that git tracks, and any file named with `--include` (a completion receipt, for one), in `.emberdoor/audit/chain.jsonl`. `check` answers 0, 1 with the first place where the chain breaks, or 2
  when it cannot measure. Records with no link stay valid and are listed as not covered. An anchor kept outside, a commit or a printed
  line, is compared only when given, and says nothing about links after the one it names. The verifying half of an Ed25519 signature over the chain is included; Emberdoor does not sign,
  creates no key, and no release is signed or attested by this.

### Changed

- `emberdoor scan` also stops after 10,000 folders, as it does after 5,000 files, and says so in the report.

### Fixed

- **Legal packs: 79 of 147 controls reworded** after software read official texts on 24 December 2026: who is
  bound, from which day, with which exceptions, in which article. EU 19, Italy 13, global standards 12, United
  States and Canada 14, United Kingdom, Brazil, India, Japan, Australia and China 21. For 58 controls the mark
  `unverifiedCitation` is gone; 19 keep it, because at least one text was not opened. No qualified person has
  confirmed the packs: `lastReviewed` stays `null`. This is not legal advice.
- **Five of those controls are shown to different projects.** The one on the AgID accessibility guidelines is
  also shown for web and mobile products on the Italian market, and the one on digital preservation for every
  project on that market. The two OWASP ASVS controls on input checks and on secrets are shown for web, API and
  mobile products only, no longer for example for a project that is just a command line tool. The one on Section
  508, which binds US federal agencies, is shown to public bodies and to suppliers of those agencies on the US
  market, no longer to every product with public sector users.
- **A duty that starts later is no longer a gap.** The compliance scan reports it as "applies from" its day, in
  a section of its own.
- Skills and plugin pages called the command line as `emberdoor`, which is not on `PATH`; they now call
  `emberdoor.mjs`.
- The shell gate's time limit now covers its questions to the disk.
- What Emberdoor reads through git, such as the diff of a review package, is read as it was recorded. The replacements
  (`git replace`) and grafts that a clone holds are not used.

## [0.3.6] — 2026-12-25

### Added

- The source of the desktop application is now in `desktop/`. It has its own version, and no version of it is released.
- **`emberdoor scan`** (M96, first slice): an offline, read-only scanner that reports what a coding-agent
  configuration lets code do: permission rules and mode, hook and helper commands with the scripts they
  run and who can write them, MCP servers, plugins and marketplaces, and instruction files with hidden
  or instruction-shaped content. `--path <dir>` reads a repository or plugin before it is installed.
  Exit 0 says no known pattern was found, 1 is a finding at or above `--fail-on`, 2 could not measure. Rules are data
  (`--list-rules`), accepted findings are owned, reasoned and expiring, and output comes as text, JSON
  or SARIF 2.1.0. It runs nothing it reads and prints no credential or environment value.
  Exit 0 says that no known pattern was found and nothing met was left unread, not that the tree is
  safe. Every file and reference ends judged, not judged or not read, and the report counts them; what
  was not read is named and exits 2, as does a target with no agent configuration. An acceptance is bound
  to the content accepted; a credential only to one value in a test or example folder, for at most 90
  days. The scanned project's decision files apply only when named.
  On Windows mode bits do not say who may write or run a file: the report says once that file
  permissions were not checked, and exits 2.
  A project set up before the change of name is scanned the same way: its state folder is read under either
  name, both when both exist, and each finding names its folder.
  A plugin enabled under its earlier name is read where it is installed under the present one.
  Limits: see the how-to and the Limits page. Not done in this slice (M96): the exit-code box awaits an
  independent review, SARIF is not validated against a committed schema, the self-scan in CI is
  non-blocking, nothing has run on Windows, and there is no `emberdoor doctor --security`.
- The `audit-agent-surface` skill now runs the scanner and interprets its report.
- A how-to page, "Scan your agent configuration", in English and Italian.
- `emberdoor-dev`: the `check-rendered-page` skill. A built file or a URL is opened at phone, tablet and
  desktop widths in a Chromium-family browser already on the machine, and hidden, covered or cut text,
  broken images, script errors, failed requests and sideways scroll are named with their element. One
  picture per width is saved and the skill writes what it sees apart from what was measured. Exit 0 clean,
  1 findings, 2 not measured: also when the page was still loading or sent the browser to another address. Nothing is installed and no debugging port is opened. See the
  [how-to](https://emberdoor.federicocalo.dev/en/how-to/check-a-page/).
- `emberdoor-growth`: the `check-claim-sources` skill. A number offered as proof, a customer quotation, a
  customer logo or a rating that `claims.json` does not cover is a finding with its place, in English and
  Italian; each review needs a source of its own, and marked empty slots are listed for the owner. It does not verify that a claim is true.
- **`/emberdoor-dev:design-direction`** settles what a site or page is for before any code: who it serves, the
  one action, what only this business can say, what it must not look like, one memorable element. It asks only
  for what the person has not said, in one message, and offers two concrete directions.
  `check-direction.mjs` finds an empty answer, an answer made only of generic words (English and Italian; a
  project can add a language), more than one action, and a record that no person approved. On an existing page
  the skill first says how much must change, and `compare-words.mjs` shows that a refinement kept the words.
- **`check-look.mjs`** lists four signs of a default generated look as advice. The rules are data with a reason,
  sources, a date and an expiry. An expired rule is reported and not applied, a rule with no source or no
  expiry fails the build, a project switches one off with a reason, and no sign changes the exit code.
- **`/emberdoor-dev:design-typography`** and **`check-type.mjs`** set and measure type on any stack: at most two
  families, visible steps between sizes, line length in characters, headings close to their own text, and
  a licence row for each font sent to visitors. System fonts are a complete choice. The limits are house rules
  that a project can change, and each run says what stays a matter of taste.
- A how-to page, "Give a site a direction before the code", in English and Italian.
- A tutorial for people who are not designers, "From 'I want a site' to a checked page", in English and
  Italian. A test runs its example files and compares each output it prints.
- **`emberdoor-delivery`**, an incubating plugin, off by default. `emberdoor delivery check` reads
  `.emberdoor/delivery.json` and says which parts of the way to production are configured, what is missing, what the
  user's platform does not enforce and what costs money. `--online` asks GitHub, with the user's own read-only token,
  whether an environment has a rule that holds a job until a person approves. It exits 0 when the file is complete,
  1 when there is something to fix and 2 when something could not be measured; 2 is never a pass. It tries nothing and
  writes nothing. Every sentence of `--json` has a code, so that a program can show it in another language. The delivery
  cycle itself is not available.
- Two contracts, `tenant.v1` and `environment.v1`: the delivery file of a project and its environments.
- A write to `.emberdoor/delivery.json`, by a file tool or by a shell command that names it, is always asked. A project's
  own `protectedPaths` cannot leave it out, and an override for `protected-path` does not cover it.
- `scripts/run-box-tests.mjs` runs the tests that prove an exit box of the roadmap. It says that the box
  holds only when the runner's own summary shows that every named file ran to its end and passed. It exits 2 when
  no test ran, one was skipped or expected to fail, a suite failed, or a file stopped early, where Node's own runner
  can report success. After 15 minutes, or `--limit <seconds>`, it ends the tests with what they started, and exits 2.

### Changed

- `apply-visual-style` answers a named effect only. "Something modern" now starts with `design-direction`.
  `design-tokens`, `ux-review` and `ux-architect` name the new owners.
- `design-direction`, `design-palette`, `design-typography`, `check-rendered-page` and `check-claim-sources` name
  the step that comes next. The line length limit is written in `design-typography` only; `ux-review` gave
  another figure.
- `npm run refresh:tests` prints the name, the place and the error of each test that failed.
- **The completion gate also writes a verification receipt** (M94). `stop-verify` rebuilds a `receipt.v1` from the
  transcript and git on `Stop` and `SubagentStop`, for every stop it does not refuse. `verified` means only that a
  command that checks the claimed kind ran and passed after the last edit it saw, edits made through the shell or an
  MCP tool included; where it may have been a part of the checks, or ran fewer tests than a count it reads in the
  message, the word is `partly`. A turn that edits code claims completion whatever its wording. `verify.gate: "phrase"` writes no receipt.
- **Only positive evidence counts.** The command must be one the gate reads in full (one simple command, or a
  list whose exit status is the check's), run in the project, finished, with no option that skips tests,
  filters them to nothing or ignores failures. Output that contradicts a pass (a failed count above 0, no test
  run, every test skipped, nothing from a runner that always prints) is not a pass. The receipt says why.
- **What a verification command is no longer depends on a list of known stacks.** Declared `verify.profiles`
  come first, then a recognised stack, then the steps the project's CI runs. A CI step that is not a check
  (`terraform init`, `./configure`) never backs a claim. `emberdoor doctor` reports an undetected profile as a
  note saying what the gate will do and what it accepts.
- **The receipt follows what ran, not how the message is worded** (M94). The receipt says
  `not-verified` when nothing backs a claim: no command of the claimed kind started after the last edit, one
  failed, or its result cannot be read. It names the run.
- **As shipped the gate refuses exactly what 0.3.5 refused** (M94): one of a short list of English phrases, such as
  "all tests pass", when no test, build or lint command it knows ended without an error in the turn. The same code
  decides, before anything else, and nothing the new reading finds cancels it. So a real pass of a tool 0.3.5 did not
  know, such as `tox`, is still refused once beside such a phrase. The gate refuses the same in a nested repository
  without settings of its own, inside a project that has Emberdoor, where 0.3.5 said nothing. `verify.refuse: "claims"` also refuses a message
  that says in other words, or in a subagent's reply, that tests, a build or checks passed when the record
  contradicts it or holds nothing. On 628 recorded stops that rule made 6 refusals, of which 1 was right, so it
  is not the default.
- **The new reading shows nothing as shipped** (M94). `verify.warnings: true` shows what the receipt says, to you and to
  the agent that started a subagent. It is experimental: of 30 sampled warnings 8 were right.
- **A receipt says `verified` only when a check that ran backs the claim, and in doubt it says `not-verified`** (M94).
  An edit, a run and the commit belong to one checkout, so tests run in another worktree back nothing. A pass
  clears a failure of the same tool in the same directory only. A runner's summary counts only when no other
  command of the line may have printed it and no unknown text follows it. An exit code the line prints outranks
  the summary. Naming `main` or the CI no longer waives a claim. A script such as `npm test` that exits 0 must show a test that ran. A pass speaks for the
  languages of its stack: the receipt names the edited files that no test which ran covers, and a command declared
  in `verify.profiles` may cover them all. Whatever may change the files after a pass, such as a removed directory,
  an install, a script or a subagent, puts that pass in doubt; `git branch -f` does not.

### Fixed

- **An installed plugin now holds everything its files point to.** Claude Code installs only the folder of
  a plugin, so each one now contains the licence text, and the links in its README and to `AUTHORING.md`
  are full addresses (#386). Commands in agents and skills that worked only inside this repository now
  start the script that ships with the plugin (#383).
- `validate-assets` fails when a plugin lacks the licence or has another text than the root file, or when a
  shipped file points to something an installed plugin does not have. Each message says what to write instead.
- **`github-setup` and `github-operator` no longer start every ruleset in `evaluate` mode**, which GitHub
  offers only with GitHub Enterprise. Elsewhere a new ruleset starts `disabled`, the open pull requests
  it would stop are listed, then it is set `active`; an existing ruleset keeps its enforcement (#387).
- `emberdoor profile` and `scripts/install.mjs` wrote plugin ids ending in `@emberdoor` also on a computer
  where the marketplace is still registered under the former marketplace name, where Claude Code does not find
  them. There they now write each id under both names, so a shared project works on updated and on new
  computers, and say so. The price: Claude Code registers the second marketplace on the updated computer
  too, and a computer without the former name logs a failed install of it at every session. If another
  marketplace has the name `emberdoor` there, they write the former name only. On all other computers they
  write `emberdoor` only. When the name cannot be established they write nothing and exit 2 (#379).

  **What to run on such a computer:** `emberdoor profile <id>` again, which adds the ids that work and keeps
  the ones that are there. Then, for each plugin of the profile that is not installed yet:

  ```bash
  claude plugin install <name>@foundry --scope project
  ```

- A plugin that a project switched off, under either name, is no longer turned on by `emberdoor profile` or
  the installer. The output names it. What one person switched off in `.claude/settings.local.json` changes
  nothing for the others: the output says what stays off for that person only, and which line keeps it off
  under both names (#388).
- `emberdoor profile` and the installer name each plugin that a person has off in their user settings and that
  the project turns on for them, and give the lines that keep it off there, for their own
  `.claude/settings.local.json`. They write neither file. User settings that cannot be read are named (#389).
- The installer brings ids of a former plugin name up to date and leaves the marketplace after the `@` as it
  is. An entry of the project for our marketplace is no longer overwritten, and only its address and `ref`
  are copied from Claude Code's registry. `emberdoor uninstall` removes only the marketplace names the
  installer added, and finds an id that Claude Code renamed after the install.
- **The installer no longer replaces a file it cannot read.** With a JSON mistake in `.claude/settings.json`,
  `.mcp.json` or the project's `config.json` it stops before the first write, names the file and exits 2; in
  marketplace mode also for `.claude/settings.local.json`. `emberdoor profile` stops for `config.json` and
  `settings.local.json` too, with exit 1 (#381).
- `emberdoor profile` and the `scale` setting work from a marketplace installation. The profiles and
  `scales.json` are in `plugins/emberdoor-core/profiles/`, the only place Emberdoor ships them from (#382).
- The hook integrity check of `emberdoor doctor` also covers `profiles/scales.json` and
  `data/outward-tools.json`, the two data files the connector gate reads.
- The `emberdoor-init` skill no longer writes plugin ids by hand: they come from `emberdoor profile`.
- `emberdoor repair` and `emberdoor uninstall` work on a project set up in local mode also when they run from
  a plugin installed from the marketplace; they refused every recorded file. They use only the plugins of
  the same marketplace and version, and say so when one is not installed (#384).
- `emberdoor packs list` says why there is no pack, and which plugin to enable or install. It printed
  nothing (#385).
- The install record lists a server of ours under the name it has in `.mcp.json`, and `emberdoor uninstall`
  removes that one only. `emberdoor migrate` keeps the record in the same way.
- In local mode the installer names each settings file that limits one of our skills under its former name,
  and the entry to add under the present one. It does not change that file for you.
- `fanout --dry-run` prints each command quoted for sh, bash and zsh, so that a pasted line gives `claude`
  the same arguments as a real run, and says that the quoting is not for PowerShell or cmd.exe.
- On Windows the search for a program knows a project by its state folder under either name.
- Hooks now end in one common way, after their whole answer is written.
- The shell gate judges more writes and deletions, and asks where it cannot tell which file is meant.
- For the tenant file `delivery.json` the shell gate asks, also where the command works on many files.
- The shell gate has one budget for each command, the same on every machine, and says how to split a command that
  is too large to judge.
- gdUnit4 exits 0 when it finds no tests; its words for that are now read as no test run.
- `.tsv`, `.jsonl`, `.ndjson`, `.parquet`, `.bak`, `.orig` files and issue templates were taken for code.
- **A test run moved to the background passed for a finished one** (W-91). A result with `backgroundTaskId`, a
  background notice in any wording, an interrupted, timed-out or empty result is no evidence. Once the run
  has ended, the exit code in the runtime's own notice counts.
- Runs the gate credited without reading them: lists under `set -e`, escaped quotes, `bash -n`, `cd ~/other`,
  here-documents fed to a shell, nested substitutions, `make -i`, `-Dmaven.test.failure.ignore`,
  `go test -run=^$`, `pytest --collectonly`, a line ending in a backslash or a bare redirection.
- Writes the gate did not see: `git restore <file>`, `npm run format`, `npm pkg set`, MCP tools that write a
  path, PowerShell `[IO.File]::Write…`, a long interpreter script, and the writes of an interrupted call.
- Honest work refused: a documentation edit after a passing run, a refusal bound that failed for some agent
  ids, a sibling worktree or a planted `.git` taken for the project, paths compared without case or drive
  letter.
- A secret in a command or a "not verified" statement was stored in the receipt; values are now masked.
- A failing run after a passing one was still called verified. The latest conclusive run decides, and a narrower
  pass never clears a wider failure.
- `npm test 2>&1 | tail -20` was refused although it showed the runner's passing summary. A complete summary
  of a known runner now counts, and the receipt says `provedBy: output` with no exit code.
- "The handler did not run on retry" no longer waives a claim: the statement must be about the checks.
- `sed -i '' … README.md` and a one-liner that only prints were taken for edits of code.
- A claim and a long message no longer take quadratic time; every claim match in the message is read.

## [0.3.5] — 2026-12-24

### Changed

- **Emberdoor is the new name of Foundry: plugins, marketplace, command, MCP server, site and texts.** If you already use it, run `claude plugin marketplace update foundry` once and restart Claude Code; the page "If you used the earlier name" of the documentation says what keeps working.
- **`emberdoor doctor` and `emberdoor memory prune` only read.** They no longer create folders or rebuild the
  memory index; doctor prints a note when the index is old, and `emberdoor memory index` rebuilds it.
- **A project keeps the state folder it has**; a new one gets a folder with the present name. When both
  exist, both are read, the strictest value of each setting applies, and an override or an approval
  counts only when both have it. Both folders are protected, and a write that would create the second
  one is refused with the name of the right one (gate `second-state-folder`).
- **`deny` and `ask` rules on the earlier tool names still apply** to the plugins' own tools. The new
  command `migrate` previews what a project keeps under the earlier name; with `--apply` it
  adds one equal rule per `deny` and `ask`, in the same file. `allow` rules are only printed, ready to
  paste: nothing is allowed until a person adds it. Rules it cannot translate, rules in folders inside
  the project, and hooks and agents that name an earlier tool are listed first, with file and line. The
  memory folders of our agents are listed with both names and never copied.
- The earlier command and variables work until 0.5.0.
- **Documentation brought in step with the code**: the site in English and Italian, the READMEs, the root
  files and the runbooks. The counts gate of `validate-assets` now also checks the table rows of each
  plugin and the number of commands.
- **Contributing and releasing under the new GitHub protections**: `CONTRIBUTING.md`, the release runbook
  and the site say that `main` takes pull requests, that release tags cannot be moved or deleted and that
  workflows from outside contributors wait for approval.
- `stack-versions.json` is now `resolverVersion` 2: it says how to find the version of 17 more products,
  points at the support table, and has `verifiedBy`, the CI run behind `verifiedOn`. Every earlier key is
  kept. Both fields are `null` until the first CI run is merged.
- ROADMAP: M100's box "each blocking gate has a benign corpus" is unticked. The corpus covers the
  guard-bash rules only, and `emberdoor gates corpus` now says so.
- **The model registry resolves `opus` and `best` to Claude Opus 5.6 and `sonnet` to Claude Sonnet 5.6**
  (Claude Code 2.1.354 and later), with the providers and plans that still get an older model. Opus 5.5
  and Sonnet 5.5 are now `legacy`. Mythos 5 and 5.1 are listed, and the replacements for Opus 4.5 and
  Sonnet 4.5 are the 5.6 models. The pricing template has entries for both new models, at zero. No
  agent's `model:` or `effort:` changed, and none was re-measured on 5.6.
- **Checked against Claude Code 2.1.358**: manifest validation passes on every plugin and on the
  marketplace. `AUTHORING.md` §1.5 records what changed for hooks after 2.1.352; the
  subagent size gate was observed to read reports sent through `SubagentHandback`, the other hooks were
  not tried on the new version.
- **`emberdoor-ai` prompt and agent guidance follows the Claude 5.6 API.** `prompt-engineer`,
  `agent-architect` and `harden-prompt` no longer suggest forced tool calls, a reasoning field in the
  response or a fixed `temperature`, and say when earlier turns must not be rewritten. Shipped without
  an eval comparison: the repository has no eval for these texts.

### Added

- A **Contributors** page in English and Italian, generated from `scripts/data/contributors.json`, the
  one list meant for both the site and the desktop app. `scripts/contributors.mjs` proposes additions from
  GitHub's public data, writes only with `--apply` and leaves out whoever asked. The site footer and the
  README files credit [federicocalo.dev](https://federicocalo.dev) as the creator.
- **Integration guides for GitHub, Jira Cloud, Slack, GitLab and Linear**, in English and Italian, from
  one data file, `plugins/emberdoor-core/data/integrations.json`, which the documentation site and the
  desktop app can both read. Each says what Emberdoor can and cannot do, permissions, steps, a check, how
  to revoke, paid features, sources with the date read and what was not verified. A new page covers
  adding Emberdoor to an existing project. No step was run against a real account. Teams, Azure DevOps and
  the automatic delivery cycle are listed as not available.
- **Roadmap revision 2o** (2026-12-24): milestones M152 to M174 for a delivery cycle run on the user's own
  platforms, guides to connect them, a desktop application and a direction for type and look (§5.21 to
  §5.23 of `ROADMAP.md`). Its inputs are ADR-0009, still `proposed`, the research in
  `docs/research/delivery-system.md` and the requirements in `docs/requirements/delivery-cycle*.md`. No
  plugin behaviour changes with it.
- `emberdoor-workflow`, a new plugin (`incubating`, off by default): seven skills for shaping, planning,
  test-first work, debugging, review and finishing a branch, and the `code-reviewer` agent. They are
  advice: the plugin registers no hook (M93, first slice).
- Contracts `design.v1`, `plan.v2`, `debug.v1` and `review.v2`. `plan.v1` and `review.v1` are unchanged.
- **`emberdoor eol check|query|list`: is a version still supported, and until when?** It reads the versions a
  project declares and compares them with a table of 23 products, each with the vendor's own page, the day it
  was read and an expiry of 90 days. A range is judged by its lowest version; a Dart or Flutter constraint only
  when everything it admits has ended. Exit 0 supported, 1 out of support, 2 could not be measured. What the
  check sees and does not judge is listed. The table and the command are in `emberdoor-core`, about 112 KB, so every plugin
  asks the same one ([how-to](https://emberdoor.federicocalo.dev/en/how-to/check-runtime-support/)).
- A monthly workflow reads the vendors' pages again and proposes the new table on a branch, with an issue.
  It never writes to `main`, stops when a page no longer says what it said, and opens an issue when it fails. It
  has not run on GitHub yet.
- **M100, gate telemetry and runtime cost.** Every `gate_*` event carries `session`, `agentType`,
  `toolUseId`, `rulesetVersion` and `enforcement`. A new `PermissionDenied` hook records
  `gate_decision denied` when the auto-mode classifier denies a call; the payload fixture is the
  documentation example, not a live capture. Every hook times itself (`hook_timing`, on by default,
  `hookTiming: false` switches it off).
- **`emberdoor transcript stats | slice | diagnose`** and the `/emberdoor-core:diagnose-session` skill:
  a cited diagnosis of one session, without its text (first failing call, last success, gate decisions, measured cost,
  repeated calls, unverified claims), with the dimensions it could not measure listed apart.
  `--out` writes a file only when `diagnose.export` is true.
- **`emberdoor bench hooks | compare | noise`**: hook latency measured and published; there is no
  latency budget and no CI gate on it.
- **`emberdoor gates corpus`** and **`emberdoor gates report --labels`**: false-block rate of a benign
  corpus with its Wilson interval, and gate precision from human labels.
- `read-before-write` credits a file read in a sibling worktree, and an unread exact-span Edit is a
  warning (`gate_warned`), not a question. An Edit with `replace_all`, or with an empty `old_string`, is
  still a question.

### Security

- Security corrections: details in the advisory published after the release.

Fixes from the independent review of M100, before release:

- **Transcript commands printed credentials** (F1 and N1, critical). Redaction alone does not solve this:
  two rounds of fixes still let through shapes nobody had listed. So the default changed.
  `emberdoor transcript stats` and `diagnose` now print no text of the transcript: only `file:line`, names
  from closed lists, error classes, exit codes, counts, times and token figures.
- **Text prints only on request**, from `transcript slice` and the new `transcript diagnose --excerpts`,
  under a warning (a field in `--json`). There the redactor takes the whole value after a credential
  name. **It is not a guarantee**: of made-up credentials it had never been tested on, 7 of 52 still printed
  when its author chose them and 10 of 24 when an independent reviewer did.
- A second check withholds one excerpt, not the whole report (N4), and shares no code with the redactor.
- **Redaction could hang** (F2, high): three patterns were cubic or quadratic on hostile text; a
  32 KB transcript did not finish in 60 s. 64 KiB of adversarial input
  now redacts and audits in under 500 ms. A pattern added later for command wrappers was exponential: a
  command of 281 bytes hung `diagnose` (third review B1). Commands are now split into words, and a test
  runs every pattern of `diagnose-facts.mjs` on hostile 64 KiB text with a time budget. The write gate's JWT check was quadratic too, 27 s on a 683 KiB
  write (N3); it now reads the text once, with the same verdicts.
- **`emberdoor-config-write` let through commands 0.3.4 blocks** (F3 and N2, high). An exemption for
  inline code that only prints the configuration path was added in M100, narrowed once, and still let
  through code that writes the file. It is removed: verdicts for inline code are those of 0.3.4, so
  `python3 -c 'print(…)'` naming that path is blocked again. `emberdoor gates corpus` counts it as one
  false block in 40 and exits 1.
- Gate, session and timing events in the metrics log hold ids only (F4; a `memory_search` event still
  stores its query): paths become a hash, an override reason its length and hash,
  and a name (tool, agent, skill, session, wave, model) is stored whole or as `other`, never with
  characters removed (B3), in emberdoor-core and in emberdoor-growth's `guard-claims`. An e-mail address, a
  path or an encoded project folder in a name field becomes `other` (B4). A name holds up to 128 letters,
  digits, `.`, `_`, `:` and `-`, with `/` and `@` only as `@scope/name`, so `team/reviewer` becomes `other`
  too. A model may also be `anthropic/claude-…`, `claude-…@<date>` and end in `[1m]`; `vendor/model`
  becomes `other`. A pattern cannot see an address or a folder already rewritten with those characters
  (`anna.rossi`, `mcp__gmail_anna_example_com__send`): it is stored. A `session_end` reason outside the
  documented list becomes `other` (N5). A FIFO or link in place of `events.jsonl`, or a link in place of the metrics directory (N6), is
  skipped, never followed and never waited on (F7). Hook timings have their own file, `timings.jsonl` (F15).
- `diagnose` reports compactions, API errors and the largest prompt, and lists the context window as not
  measured (F4 of the third review). With `--json --excerpts` the warning comes before any text (F5), and
  `--out` creates a file only its owner can read (F6).
- `bench compare` and `bench noise` exit 2 instead of reporting "no regression" or `NaN` when nothing
  is comparable (F5); `bench hooks` and `gates corpus` exit 2 when a hook cannot load, and the corpus
  runs a must-block control first (F6); `bench hooks --out` refuses an existing file unless `--force` is given, and always refuses a link (F12).
- `gates report` and `diagnose` count `gate_warned` and `gate_decision` (`gates report --json` gains the
  keys `warned` and `classifierDecisions`; its `version` stays 1), and `diagnose` says when it
  shows part of a list (F8). `permission-denied` stores a fixed reason class and nothing for an
  unreadable payload (F9). The recovery advice never says to
  repeat a call that reads as refused or interrupted, or whose failure matches no known class (F10, N7,
  B2). The refusal wordings were not checked against captured sessions; the skill says where each is from. `slice`
  quotes its excerpts, removes bidi and zero-width characters, and no cut splits `[REDACTED]` (F11).
  The label report rejects duplicate ids and prints no kappa from fewer than 10 pairs (F13).
  Verification means a test, build, lint or check runner, not a command containing "test" (F14); a runner
  behind `uv run`, `bundle exec`, `timeout` or a workspace flag counts, `--help` does not (N8).

### Fixed

- Documentation site: the header no longer cuts the title and the links at tablet width. Below 80rem the
  links have a row of their own, and the home page menu closes when focus leaves it. The footer no
  longer joins words and links. `site/scripts/check-header.mjs` pins the rules in the build (#308).
- No instruction puts a credential on a command line: the Jira, Slack, Linear and session-cookie
  `curl` calls read it on standard input, escaped, and stop before `curl` if the variable is missing
  or the escaping fails; `psql` and `pg_dump` connect by service name; GitLab calls go through `glab`.
  A test knows the forms an asset could use to pass one. `jira-setup` states the scopes of its write
  calls and what about them is not verified (#305). Known limits: a value containing a line break is
  sent wrong; the test has no case for a literal password inside a database address.
- A Jira search that returns nothing is no longer read as an empty board: a wrong token can get `200`
  and no issues. `sync-tracker` reads through a new script that first proves the token and the project,
  and reports "could not read" otherwise.
- The Jira instructions use `/rest/api/3/search/jql` with explicit fields and `nextPageToken`, never
  report a truncated read as complete, and no longer say API tokens cannot be scoped (#301).
- **`emberdoor-ops` deployment templates no longer drop a waiting deployment or need a paid plan
  silently** (#302). Deploy and publish groups set `queue: max`; `ATTESTATIONS` says what a
  private repository can attest, and without it provenance is reported as NOT PROVEN; where no
  required reviewer is enforced, production needs a manual start of `deploy` with the digest typed
  in `confirm-digest`, and a call from another workflow is refused; `deploy-staging` now grants the
  permissions the called workflow asks for, and `sbom` and `scan` the ones GitHub documents.
  Verification requires `release.yml` as the signer. Checked by tests on the templates and their
  scripts; never run on GitHub.
- **The Node and Angular pipeline says how one build serves every environment** (#316): the build
  is packed into one file with a digest, and `runtime-settings.md` shows settings read at start,
  what a browser must never get, and a step that refuses in production a build acceptance is not
  running. That step is shown, not run by any template, so #316 stays open. Never run on GitHub.
- **The refusal of `emberdoor-config-write` says what to do instead** (#272). It also stops harmless commands whose
  text only names Emberdoor's configuration. The message now sends you to the Write or Edit tool for an ordinary
  file, and to `--body-file` or `git commit -F` for an issue, a pull request or a commit. Fewer such commands are
  stopped: other work goes on beside a plain read, and beside a saved text that names the files. 99 of them are
  now tests: 12 go on and 87 are still refused.
- The script that puts roadmap issues on the Projects board is now `scripts/project-fill.mjs`, tracked
  and tested instead of living in ignored scratch. It is a dry run unless `--apply` is given, keeps the
  values already on the board and names the labels that have no Phase option (#226).
- The rule table of the Limits page, which called itself generated, is now generated by
  `site/scripts/gen-gates.mjs`, so `npm run gen:check` fails when it drifts. The Italian table no longer
  holds English words (#167).
- The roadmap sync matches only its own issues, those with the `roadmap` label or its body marker. A bug
  titled with a roadmap id, such as `M94: …`, is no longer reported as a duplicate or an orphan, and no
  longer adopted or rewritten; it is listed as ignored (#254).
- `emberdoor-pmo` (`flow-analyst`, `forecast-delivery`) reports the five software delivery metrics DORA
  publishes, grouped into throughput and instability, instead of the earlier four keys, and cites the
  [guide](https://dora.dev/guides/dora-metrics/) (dated 2026-01-05) with its access date (#291).
- `validate-assets` now parses every workflow as the Workflow tool runs it, as the body of an async
  function, so a workflow with a syntax error fails the check. The `Illegal return statement` that
  `node --check` reports on a shipped workflow is not a defect: a top-level `return` is legal there (#225).

## [0.3.4] — 2026-12-18

### Added

- **`/foundry-dev:design-palette`** turns one brand or logo colour into a measured palette: scales,
  surfaces, text, borders, control states and five message states, for light, dark and two high-contrast
  themes. It shows up to three options with their numbers and writes CSS, design-token JSON and a manifest
  only after a choice. The brand colour is kept as it is, and each role it cannot fill is reported.
- **`check-palette.mjs`** checks any palette, with or without CSS: contrast by role, the distance between
  alert colours as seen with simulated colour-vision deficiencies, and states that only colour tells
  apart. It exits 0 when clean, 1 on a finding and 2 when it could not measure.
- **`/foundry-dev:apply-visual-style`**, with a glassmorphism recipe in plain CSS and `check-glass.mjs`, which
  measures text over the darkest and the lightest background a translucent surface can meet.
- **Requirements and milestones for visual design and engineering craft**: M145 to M151 in `ROADMAP.md`, and
  81 requirements in `docs/requirements/design-and-craft.md`.
- A how-to page, "Choose and check a palette", in English and Italian.

### Changed

- **`check-token-contrast.mjs` exits 2 when it could not measure**: no pairs, an unknown theme, an undefined
  token, a missing file or a colour it cannot read. Some of these exited 0 before, others 1. A build that
  passed because nothing was measured now fails.
- `check-token-contrast.mjs` reads `oklch()`, `oklab()`, named colours, `.dark` and other theme selectors, and
  has `--complete`, which names the colour tokens a theme does not set.
- `design-tokens`, `ux-review` and `audit-accessibility` run the palette checker; `ux-architect` says who owns
  colour and style.

### Fixed

- **The contrast checker passed pairs it should have failed.** It rounded the ratio before comparing, ignored
  transparency, let a dark block in a media query replace the light theme, read commented SCSS lines, and did
  nothing when run from a path with a space or through a symbolic link.
- The theme completeness command in `design-tokens` never reported a missing token.
- **A component scope could put white text on white and the contrast check passed.** A scope that is not a
  theme (`.card { --fg: #fff }`) and sets a token of a pair is now measured as `scope .card`.
- **A leftover `min` in a manifest turned the contrast gate off.** A limit below the WCAG one is now used only
  with `loweredBy` (person, date, reason), and every run prints it; without it the run exits 2. The same rule
  holds for the separation limit of `check-palette.mjs` and for `check-glass.mjs --min`.
- `accessibility-engineer` would write EN 301 549 clause numbers that do not exist: V3.2.1 has no clause for
  the criteria new in WCAG 2.2 (2.4.11 to 2.4.13, 2.5.7, 2.5.8, 3.2.6, 3.3.7 to 3.3.9).
- The static scan also reads double-click, mouse, pointer and touch handlers, a bound literal `tabindex`, a key
  handler that does nothing, and hex colours with zero alpha in focus styles; a `loweredBy` record needs a name, a
  real past date and a reason in words.
- The old `(click)` search exempted every tag starting with `<a`, `<button` or `<input`, so a link with no
  `href` and a host such as `<app-card>` were never listed.
- The static scan of `audit-accessibility` read Angular templates only and passed on every other project. It is now
  `static-scan.mjs`, which reads HTML, JSX, TSX, Vue, Svelte, Astro and Angular, and exits 2 with nothing to read.
- `angular-component` always counted 0 components with signal inputs, so a project that uses them got
  decorators.
- The bundle size gate in `frontend-performance-engineer` passed on an empty folder and skipped subfolders, and
  its Lighthouse sample named an audit that version 13 removed.
- `angular-engineer` assumed Karma; it now reads the project's test runner.
- `accessibility-engineer` described clause 9.2 of EN 301 549 wrongly, and two pages of `design-tokens` gave
  wrong advice on forced colours and on the focus criterion.
## [0.3.3] — 2026-12-17

### Added

- **Every agent can research the web and cite what it finds.** Eleven agents had an explicit `tools:`
  list without `WebSearch`, two of them also without `WebFetch`; all now have both. The validator
  fails an agent that lacks either, and `AUTHORING.md` §1.3 states how a web source is cited and what
  must never appear in a query.
- **The validator checks skills for argument placeholders.** Claude Code replaces `$N` in a skill body with
  an argument, code blocks included, so `awk '{print $1}'` broke when the skill was started with arguments.
  `validate-assets` now fails on an unescaped `$` with one digit.
- **The validator accepts `Interrupt`,** the 35th hook event (Claude Code 2.1.335 or later). The list of
  events moves to `scripts/lib/hook-events.mjs`, and a test compares it with `AUTHORING.md`.
- **Roadmap revision 2k adds M139,** adapting a project to a new version of a platform it depends on, with
  four scoped proposals and five open questions. No plugin behaviour changes with it.
- **Roadmap revision 2j: adopting an existing repository.** Milestones M137 and M138 are added for a
  maintainer requirement of 2026-12-17 (D100 to D102): read the whole context of a repository that
  already exists, code, environment variable names and git history included, and bring its existing
  documentation into one format. The 25 requirements are in
  `docs/requirements/repository-adoption.md`. Nothing of it is built yet.

- **Second comparison with other projects** (roadmap revision 2l, `docs/research/parity/2026-12-17-refresh.md`):
  14 requirements added, 4 of them in the new milestone M140. Nothing of it is built yet.
- **Where agents can look things up.** `docs/research/context-sources.md` lists 82 sources, says what each
  licence allows, and has a 28-term English and Italian pilot glossary. Its 14 requirements are in
  `docs/requirements/context-and-sources.md`. Nothing of it is built yet.

### Changed

- **Checked on Claude Code 2.1.352** (2026-12-17). CI validates manifests with it. `AUTHORING.md` and the
  compatibility page say what was run on that version, what was only read in the documentation or the
  changelog, and what was last traced in the 2.1.332 binary. No version floor changed.
- **The model registry was read again.** Sonnet 4.5 is `retired`: Anthropic's own platforms stopped serving
  it on 2026-11-30, while Amazon Bedrock (`bedrock-runtime`) still serves it and still resolves `sonnet` to it.
  `haiku` is Haiku 4.5 on every provider but the Anthropic API.

### Fixed

- **Five skills no longer lose an `awk` field to an argument:** `perf-budget`, `build-rag-pipeline`,
  `api-reference`, `design-tokens` and `groom-backlog`.
- **The action ledger no longer calls an unfinished command done.** An outward command that Claude Code
  moved to the background is recorded as `pending`, not `ok`.
- **The EU pack names two AI Act prohibitions that already apply.** `eu-aiact-prohibited` now covers
  Art. 5(1)(ba) and (bb), which Regulation (EU) 2026/1744 added and which apply from 2 December 2026:
  non-consensual intimate material of an identifiable person and child sexual abuse material.
- **The release runbook fetches the per-plugin tags before updating a local install.** Without them the
  kernel stayed one version behind the other plugins (#255).
- **The roadmap sync runbook** says to retitle, not close, a real issue whose title starts with a roadmap id.

### Known issues

- **A command in the background can pass for a finished one.** The completion-claim gate accepts a test
  run that reached its timeout. It is on the limits page and in the roadmap (W-91).
- **A project's `enabledPlugins` may not load a plugin that is not installed** (Claude Code 2.1.349,
  changelog). The installation page says what to do.

## [0.3.2] — 2026-12-17

### Added

- **`/foundry-research:docs-site` ships a document consistency check.**
  `scripts/doc-consistency.mjs` reads a tree of Markdown sources and reports broken relative links
  and anchors, files no index reaches, ids defined twice in a family, id ranges an index no longer
  covers and terms a decision retired. The last three are configured in
  `.foundry/doc-consistency.json`. It exits 0 when clean, 1 on an error and 2 when it could not
  measure, has `--json`, and has no dependencies.

### Changed

- **Site dependencies:** Astro 7.5.1 and Starlight 0.43.3. Starlight no longer accepts the `tagline`
  key, so it is removed from `site/astro.config.mjs`; the home page keeps its own tagline.
- **CI:** `actions/setup-node` is pinned to v7.2.0.

## [0.3.1] — 2026-12-08

### Changed

- **The `Roadmap sync` workflow's write ceiling is 300, up from 60** (maintainer decision, 2026-12-08), so
  a roadmap revision that rewrites every issue body fits in one run. The `max_writes` input of a manual run
  defaults to 300 and the workflow now rejects a value above 300 or a non-number before the script runs.
  The run still refuses a larger plan with exit 2 and writes nothing, apply is still limited to
  `refs/heads/main`, and the local `--max-writes` default stays 25.
- **Foundry no longer names or depends on the superpowers plugin (M92, decision D28).** A new gate in
  `node scripts/validate-assets.mjs` fails on any asset that names the superpowers plugin or cites a
  `foundry-<plugin>:<id>` that does not resolve to an existing agent or skill; a test with fixtures
  covers both failures. 148 files under `plugins/` were reworded to remove the plugin-name references,
  and `AUTHORING.md`, `NOTICE`, `CONTRIBUTING.md`, both READMEs and the site now state that Foundry is
  self-contained. `fact-0004` (the old "depend on superpowers" decision) was deleted, as the one named
  exception D62 allows, and `memory search superpowers` returns the independence decision first. One
  broken agent reference was fixed: `observability-engineer` is cited as `foundry-quality:`, not
  `foundry-ops:`. Six of the seven M92 exit boxes are met; the seventh waits for M93.
- **Roadmap revision 2i records the maintainer's answers of 2026-12-08.** 53 decisions (D47 to D99) are
  added, 83 open questions are closed in full and 2 in part, and milestones M135 and M136 are added
  (both `target: unassigned`, ten boxes between them). `ROADMAP.md` and the generated roadmap and
  decisions pages on the site follow. No plugin behaviour changes.
- **The `publish-release` runbook is restructured around the routine release, and the one-off first
  publication moves to a new `first-publication` runbook.** Steps that were not exercised on 0.3.0 are
  marked as such.

## [0.3.0] — 2026-12-08

### Added

- **The documentation site now tells the project.** A top navigation bar (Docs, Reference, Plugins,
  Roadmap, Project, and the version), a home page that opens with the mission and shows every
  department, and a Project section: About, Mission and vision, Project history, Principles,
  Governance, Community and support. `GOVERNANCE.md` states who decides and how a decision is
  recorded.
- **A roadmap page and a decision log generated from `ROADMAP.md`** (`site/scripts/gen-roadmap.mjs`,
  `gen-decisions.mjs`): every milestone with its status from its own exit criteria, progress per
  phase, what is being worked on now, and every recorded decision with what it supersedes.
  `npm run gen:check` fails when the progress table in `ROADMAP.md` disagrees with the recount.
- **Foundry and superpowers**, a comparison page: Foundry takes each functional requirement of
  superpowers as its own, and the page states for each one whether it is in Foundry today or
  planned, with the milestone. Most are planned (M92, M93); the code still hands those disciplines
  to an external plugin when one is installed.
- **Roadmap revisions 2f and 2g.** Decisions D30 to D45; milestones M109 to M134. 2g adds the
  departments of a consulting firm as Foundry's own requirements: a firm layer (mandate, department
  directory, cross-department protocol, professional boundary, evidence-bound work, obligations
  calendar) and one milestone per department, with industries as packs. Built from six analyses
  under `docs/research/consulting/` and `docs/requirements/consulting-register.md` (276
  requirements). None of these milestones is implemented by this release.
- **ADR-0005 (security levels as category decisions) and ADR-0006 (configuration layers: global,
  team and local), both accepted.** Neither is implemented by this release.
- **Two security reviews** under `docs/reviews/`: the 0.2.10 release automation and the M82 shell
  gates.
- **Compatibility preflight: no protection is silently inactive on an older Claude Code**
  (ROADMAP M95, REQ-ECCX-032, REQ-EXT-006). Nothing used to check the Claude Code version, so
  below 2.1.332 the checks on commands that skills inject while loading did not run and nothing
  said so. Now:
  - `foundry doctor` prints the Claude Code version it read and one line per protection:
    `protection active`, `protection INACTIVE on Claude Code <version>` (exit 1) or
    `protection could-not-measure` (exit 2). **`foundry doctor` now exits 2 when it cannot read
    the Claude Code version**: run it inside Claude Code or with `claude` on PATH. It also exits 2
    on 2.1.332 to 2.1.336, where the headless behaviour of `ask` was never measured.
  - The `session-start` hook tells you once per session which enabled protections are not active
    or not measured on your version and what to do (upgrade), and gives Claude the same text on
    every start. It never blocks, and when the version cannot be read it says that instead of
    implying the protections are active.
  - New setting `runtime.unsupported`: `"warn"` (default) only tells; `"block"` also denies every
    Bash, PowerShell, file-write and MCP call while an enabled protection is inactive or the
    version is unreadable. `enforcement: "warn"` does not soften it; one `block` among governing
    `.foundry/` directories wins; a dated override for `runtime-unsupported` lifts it.
  - The floors live in one data file, `plugins/foundry-core/data/runtime-support.json`: 2.1.295
    (`onFailure: "block"`, documented), 2.1.332 (`PreSkillShellCommand`, traced) and 2.1.337
    (headless `ask`, one measurement). The compatibility page's floors table is generated from it.
  - The version is read from the `AI_AGENT` variable Claude Code sets for hooks and tools
    (measured on 2.1.339; not documented), else from `claude --version` with a 3-second budget.

### Changed

- **Numbering rule: the minor rolls over after patch 10, and a version no longer marks a phase.**
  The sequence is `0.2.9`, `0.2.10`, `0.3.0`, `0.3.1` … `0.3.10`, `0.4.0` …, so a minor holds at
  most eleven releases (`.0` to `.10`). This release was merged as `0.2.11` and never tagged; the
  maintainer renumbered it to `0.3.0` on 2026-12-08, and there will be no `0.2.11`. Phases are named
  ("Phase 1 · Foundation", "the Phase 1 gate") and no longer correspond to a minor. It supersedes
  the 2026-11-29 rule ("patch per milestone, minor when a phase is complete"); ADR-0007 records the
  decision and ADR-0001 is marked partly superseded. Migration: nothing to do for a user, except
  the dependency range below.
- **Dependency ranges move with the minor: every vertical now declares `foundry-core` `^0.3.0`.**
  A caret on `0.x` pins the minor, so a vertical pinned `^0.2.0` does not accept kernel `0.3.0`.
  Migration: update `foundry-core` and every vertical you have installed together
  (`claude plugin marketplace update foundry`, then `claude plugin update` for each); updating only
  the kernel leaves the verticals disabled with `Requires "foundry-core@foundry"`. The ranges are
  rewritten in the same commit as every minor bump (`^0.4.0` at the next minor).
- **Support policy stated.** `SECURITY.md` and `SUPPORT.md` no longer carry proposal blocks: security
  fixes land in the latest released version only, and a security report gets a first response
  within 7 days. No time is promised for assessment or for a fix, and everything else is best effort.

- **The prompt-context hook's threshold is configurable: `memoryRetrieval.promptMinScore` (#163).**
  `hooks/prompt-context.mjs` passed a fixed `minScore: 3` and ignored `memoryRetrieval.minScore`.
  Decision: the hook gets its own key, `promptMinScore`, default `3`, and still does not read
  `minScore` (default `1`), which stays the threshold of the `memory_search` tool. Sharing one key
  was rejected because `foundry profile` writes the effective configuration to `config.json`, so
  most projects already carry `"minScore": 1` that nobody chose, and their hook would have dropped
  from 3 to 1. Every existing project, configured or not, behaves exactly as before; set
  `promptMinScore` to change what the hook injects.

### Fixed

- **`memory_write` no longer hands out a fact id another checkout already holds, and says where it
  wrote (#160).** The MCP server governs the checkout a session was opened in, and a tool call does
  not carry the caller's working directory, so a session working in a git worktree wrote facts into
  the main checkout, numbered from its highest id, and collided with facts the worktree's branch
  held. Now every reply names the absolute file written and the governed root with its branch. The
  server lists the other checkouts of the repository (`git worktree list`), allocates the new id
  above the highest fact id found in any of them, and names them in the reply together with what it
  cannot know: which checkout the caller works in, and what a branch checked out nowhere contains.
  A new optional `cwd` argument lets the caller say where it works; the write is refused, and
  nothing is written, when that is another checkout. Git is asked with a 3 s limit and never
  blocks a write. Ids stay `fact-NNNN` (fact.v1 is unchanged), so two branches never checked out
  side by side can still both hold the same id.
- **`FOUNDRY_PROJECT_DIR` names the same directory for the CLI and the MCP server (#159).** The CLI
  used the value as the root; the MCP server walked up from it to the nearest `.foundry/` or
  `.git/`, so one value could name two directories. Both now call `resolveProjectRoot()` in
  `lib/foundry.mjs`: `FOUNDRY_PROJECT_DIR` pins the root, `CLAUDE_PROJECT_DIR` and the working
  directory are walked up from. The plugin's `.mcp.json` now passes `CLAUDE_PROJECT_DIR` to the
  server instead of copying it into `FOUNDRY_PROJECT_DIR`, so a session opened in a subdirectory
  finds the governing `.foundry/` exactly as before. Changed behaviour: a `FOUNDRY_PROJECT_DIR`
  exported in the shell that starts Claude Code now reaches the MCP server and pins its root, as it
  always did for the CLI. A project `.mcp.json` written by `scripts/install.mjs` from an earlier
  release still maps `FOUNDRY_PROJECT_DIR`; run the installer again to replace the entry.
- **`product.desktop-app` is a fact of the pack vocabulary (#162).** The EU control
  `eu-en301549-conformance` applies to web, mobile and desktop software and named
  `product.desktop-app`, which `skills/compliance-scan/references/profile-derivation.md` derives
  (Electron, Tauri, a native desktop build target) but `PACK-FORMAT.md` §4 did not list, so
  `validate-assets` and `foundry packs list` warned on every run and the control could only ever
  evaluate as unknown for a desktop product. The fact is added to §4 and to the loader vocabulary,
  following the rule §4 itself gives for adding one; the pack is unchanged. `deployment.desktop-app`
  stays in the vocabulary: no shipped control uses it and the profile derivation has no signal for it.
  `validate-assets` prints no warning.
- **`foundry doctor` no longer calls plugin-owned settings unknown (#164).** `business.*` and
  `growth.*` in `.foundry/config.json` failed the check `every setting in config.json has the right
  type` although the `foundry-business` and `foundry-growth` hooks read them. A plugin now declares
  the keys it reads in `data/config-keys.json` (one namespace; each key typed `boolean`, `string`,
  `number`, `object` or `array`), and the kernel loads the declarations of the enabled plugins
  (`lib/plugin-config.mjs`) and type-checks those keys in doctor. The kernel names no vertical
  plugin, a declaration cannot claim a kernel key or another plugin's namespace, a key no enabled
  plugin declares is still an unknown setting, and so is a declared key whose plugin is disabled.
  `validate-assets` rejects a malformed declaration. Reference: `reference/configuration`,
  "Plugin-owned keys".
- **`foundry usage ingest` and `foundry validate` on an input they cannot read (#157).** `usage ingest
  <missing file>` printed a raw Node stack trace and exited 1. It now prints one `could-not-measure:`
  line naming the file and exits 2, and creates nothing under `.foundry/` first. `foundry validate
  <id> <file>` exited 1 both for an artifact that violates its contract and for a file it could not
  read; a missing or unreadable file (or a directory) now exits 2, and a file that was read and is
  not JSON stays a violation (exit 1, `INVALID against <id>: <file> is not valid JSON`). Every other
  command that takes a path was probed with a missing path and a directory and already answered with
  exit 2; a last-resort handler now turns any file-system error a command did not handle into the
  same one-line exit 2 instead of a stack trace.
- **`foundry usage ingest` no longer reports success for a file that measured nothing
  (REQ-BENCH-E-006).** The format was chosen with `text.includes('resourceMetrics')`, so the
  transcript of any session that had read `lib/usage.mjs` was parsed as OpenTelemetry metrics and
  answered `Recorded 0 usage event(s)`, exit 0 (2 of 193 real transcripts in the 2026-12-08
  benchmark). Detection is now structural (a top-level `resourceMetrics` key, or a transcript line
  with a string `type`). OTLP metrics without a `claude_code.token.usage` data point, and a file
  that is neither shape, exit 2 naming the file. A transcript with no usage records (a session
  stub) still exits 0 but says `nothing was measured, nothing written` instead of `Recorded 0`.

- **Documented, with tests: where an unreadable hook payload is denied.** Inside an initialised
  project, or with `CLAUDE_PROJECT_DIR` naming one, it is denied; with no initialised project at
  either place the gate stays silent, as every gate does before `foundry init`. The
  `unreadable-input` page says so.
- **The Bash rules no longer read a heredoc body as commands when the body is only written to a
  file** (#166). `cat > notes.md <<'EOF'` with a line that says `rm -rf build`, `chmod 777` or
  `DROP TABLE` writes that line; it runs nothing, and it was denied. The body is now left out of
  what the nine rules read when the heredoc is attached to `cat`, `tee` or a bare redirection and
  the whole call either only writes files, with commands that cannot run text or a file and no
  `$( … )`, or only builds a message for `git commit -m "$(cat <<'EOF' … )"` or
  `gh pr create --body` (both lists are on each rule's page). Everything else is judged in full, as before: a heredoc fed to `bash`,
  `sh`, `ssh`, `python`, `node`, `psql` or any other program, piped onward, inside
  `bash -c "$( … )"` or `eval`, or written to a script the same call runs; and any call the gate
  cannot classify (a comment, a backtick, an assignment, a function, an expansion other than
  `$NAME` or `${NAME}`, a delimiter that is not one plain word, an unquoted delimiter whose body
  holds a `$`, a backtick or a backslash). Where a
  data heredoc writes is still judged: the protected-path rule, `foundry-config-write` and the
  secret scan read the full command. A property named `foundry` in `node -e` or `python3 -c` code
  (`(cfg || {}).foundry`) is no longer read as Foundry's directory; code that names the
  configuration in a string is still denied, even when it only reads it. The no-decision corpus
  went from 60 of 68 to 68 of 68.
- **The secret gate message used the wrong article**: "what looks like a AWS access key id". It now
  reads "an AWS access key id", and "an" before the Anthropic and OpenAI labels (#156).
- **`command-too-long` is stated as a gate without an override** (#158). The code never consulted
  `overrides.json` for it, which is right: an override would let through a command no rule has
  read. The deny message now says so, a test proves an override entry naming it changes nothing,
  and its gate page says it in the same words as `secrets` and `verify-before-claiming`.
- **Gate reference pages: a matcher such as `Write|Edit|NotebookEdit` broke the "Registered on"
  table row**, because the `|` was not escaped. Pages of a gate that more than one hook applies
  (`secrets`, `protected-path`, `unreadable-input`) now list every script and registration.

### Security

- **The roadmap sync trusts only issues created by the repository owner, `github-actions` or an
  explicit `--trusted-author`.** It used to match, rewrite and count issues by the id at the start of
  the title alone, so any GitHub account could make it adopt an issue it had opened, skip a roadmap id
  by opening a duplicate, or fail every run with one issue titled with an unknown id. Issues by anyone
  else that use a roadmap id are now listed under "FOREIGN ISSUES USING A ROADMAP ID (ignored)", which
  never fails the run; the marker comment and the labels are not treated as proof.
- **The sync has a write ceiling.** `--apply` refuses a plan of more than `--max-writes` writes (default
  25) with exit 2 before any call, `--allow-bulk` lifts it for a deliberate bulk run, and it stops after
  three consecutive failed writes. The `Roadmap sync` workflow passes a ceiling of 60 (the `max_writes`
  input of a manual run overrides it) and both jobs time out after 15 minutes.
- **The `Roadmap sync` apply job runs only on `refs/heads/main`.** A manual run on another branch no
  longer applies that branch's roadmap and script with write access.
- **The pull-request plan is fenced with more backticks than any run inside it**, so an issue title
  cannot close the fence in the job summary, and a label named in `ROADMAP.md` that does not match
  `^[A-Za-z0-9][A-Za-z0-9:._-]*$` stops the sync with exit 2 and the roadmap line.

- **The hooks no longer take the scale matrix from `FOUNDRY_PROFILES_DIR` (#161).** `foundry profile`
  ignored the variable in an initialised project, because there no caller chooses what a profile or
  a scale is, while `hooks/connector-gate.mjs` and the `SessionStart` hook read it unconditionally.
  An environment variable is a caller's choice that every hook of the session inherits, so a
  `scales.json` named through it could drop the distinct-approver rule the connector gate
  enforces under `scale: enterprise`. There is now one rule in `lib/profiles-dir.mjs`, used by the
  CLI and both hooks: in an initialised project only the profiles shipped with the installation
  are read; `FOUNDRY_PROFILES_DIR` and the project's own `./profiles/` apply only where no
  `.foundry/` governs. `foundry doctor` and `foundry models audit` follow it too, so doctor
  describes the matrix the gate uses; `models audit --scales <file>` still names a file explicitly.
  The `SessionStart` hook also stops reading `./profiles/scales.json` of the project.

- **The secret scan skips no directory** (#180). It skipped `plugins/foundry-core/hooks/` by the
  path relative to the project, in every project, so a credential written under a directory of
  that name was never looked at, through Write or through the shell. The exemption is removed;
  files ending `.example`, `.sample` or `.template` and the three AWS documentation values are
  exempt as before. Foundry's own kernel and tests assemble credential-shaped test values at run
  time, and a test fails if a literal one comes back.
- **`foundry-config-write` has no override any more** (#169). The Bash gate consulted
  `overrides.json` for the rule that guards `overrides.json`, `config.json` and `approvals.json`,
  and its deny message printed the entry to add. With that entry in place every shell write to
  the three files got no decision, so one approved exception let a shell command add overrides
  for the other rules or set `enforcement` to `off`. The write gate never had an override for
  these files. The Bash gate now has none either: an entry naming `foundry-config-write` has no
  effect, the message says so and says to change the file yourself, in an editor or in a
  reviewed commit, and `git clean` of a path under `.foundry/` is read as the delete it is.
  **If your `overrides.json` holds an entry for `foundry-config-write`, it stopped applying.**
  Still not seen, with or without an override: a command that deletes or rewrites a directory
  containing `.foundry` without naming it (`rm -r` of the project root, `git clean -fdx`,
  `git checkout -- .`); the rule's page lists them.
- **Four ways to hide a command behind a quote are closed.** Each got no decision, on 0.2.10 and
  earlier as well as on the M82 branch, and each is now judged; found by reading
  `lib/switchboard-write.mjs` and the mention-only exemption of `guard-bash.mjs`.
  `echo "\"" > .foundry/config.json`: a `\"` inside double quotes was read as the end of the
  string, so the next real quote opened a new one and every redirection after it was taken for
  text. This passed `foundry-config-write`, the protected-path rule and the secret scan of a shell
  write. `echo '\' ; rm -rf build #'`: a backslash was read as an escape inside single quotes,
  where bash has none. `echo \' && rm -rf build && echo \'`: an escaped quote outside quotes was
  read as opening a string. `echo "it's $(rm -rf build) it's"`: two apostrophes inside double
  quotes were read as a single-quoted string that hid the substitution between them. The last
  three made the mention-only exemption skip all nine Bash rules. A command with a backslash
  escape inside double quotes is now read both ways (bash and PowerShell disagree on it) and a
  write found by either reading is judged.
- **Shell writes are judged by the rules a Write or Edit meets (M82).** Claude Code's auto and
  bypassPermissions modes route many edits through Bash
  ([anthropics/claude-code#89251](https://github.com/anthropics/claude-code/issues/89251), open),
  where `guard-write` never fires. `guard-bash` now finds the files a command writes and applies
  the same rule list (`lib/write-rules.mjs`, shared by both gates): inline content (`echo`,
  `printf`, a heredoc, a here-string, a `sed -i` script) that trips a secret detector is denied
  with no override, and a target matching `protectedPaths` escalates under `protected-path` with
  the same override. The PowerShell write cmdlets get the same rules. Measured on a corpus of 126
  forms labelled before any run, on one macOS machine: judgeable protected-path forms that escalate
  went from 0 of 55 to 55 of 55, judgeable secret forms denied from 0 of 22 to 22 of 22, and 60
  of the 68 commands of the no-decision corpus get no decision. Not judged, and listed form by form in `gates.md`: 36
  residual forms, among them a target or content held in a variable, another program's inline code,
  and any write by a child process (`npm install`, a script, `make`). The gate now also asks about
  `rm`, `touch`, `git checkout --` and `git restore` of a protected file. Read-before-write is not
  applied to shell writes. The other 8 of those 68 were
  false positives of older rules, which read never-executed text as a command; they are fixed in
  this release (#166, under Fixed), and all 68 now get no decision. 11 of the 68 come from the
  2026-12-08 measurement: 6 reproduced a block, 2 are controls, and 3 are reconstructions of two
  recorded blocks (a look-alike `.foundry-src` path, a string in a test-corpus entry) that do not
  reproduce them, on any version.


## [0.2.10] — 2026-12-08

### Added

- **The documentation is rewritten to state exact facts, and most reference is generated from the
  code.** The site grows from 42 to 74 pages per language. New: one page per gate under
  `reference/gates/` (when it fires, what it blocks, how to configure or override it, what it does
  not catch, a captured example); `reference/configuration` (every key with type, default and the
  exact `foundry doctor` message); `reference/environment`; `reference/agents`, `reference/skills`
  and `reference/packs`; `how-to/troubleshooting` indexed by error message; `how-to/override-a-gate`;
  `how-to/run-headless-fanout`; and the tutorial `tutorials/first-gated-change`. Twenty-one
  `site/scripts/gen-*.mjs` generators write these pages; `npm run gen:check` fails when a page no
  longer matches the code and `npm run check:links` fails on a broken internal link, both in the
  `Documentation` workflow. Commands are shown in the form that runs (there is no bare `foundry`
  on `PATH`).
- **A README in every plugin directory**, generated by `scripts/gen-plugin-readmes.mjs` (`--check`
  exits 1 when one is stale, 2 when it cannot generate) from the agents' and skills' frontmatter.
- **`scripts/github-roadmap-sync.mjs`** creates and updates one GitHub issue per roadmap milestone,
  Track E item and Track V test, and the GitHub milestones of ROADMAP section 5.12. Dry run by
  default, `--apply` writes, exit 0/1/2; it exits 1 on drift it will not overwrite and never
  reopens an issue. The `Roadmap sync` workflow applies it on a push to `main` that touches
  `ROADMAP.md` and dry-runs it on pull requests. New runbook `sync-roadmap-to-github`.
- **Roadmap revision 2e.** Milestones M92 to M108, decisions D26 to D29 and a weakness register,
  built from requirement analyses of superpowers, ECC, alirezarezvani/claude-skills, graphify and
  comparable projects (`docs/research/parity/`). `docs/requirements/parity-register.md` gives every
  one of the 295 requirements a home or a stated reason for declining it. Nothing in these
  milestones is implemented by this release.
- **Benchmarks of Foundry on itself** (`docs/research/benchmarks/`, scripts and results under
  `evals/perf/`): hook latency per event, CLI and MCP timings, scaling of memory with the number of
  facts, measured token usage from local transcripts and the precision of the gates on this
  repository's own events. Measured on one macOS machine only.
- **`SUPPORT.md`**, two documentation issue templates, a Discussions link in the issue chooser and
  a `foundry doctor` field in the bug template.
- **Publishing to Foundry's own marketplace is now a checked part of every release.**
  `scripts/release-tags.mjs --check` fails, naming the file, when a `plugin.json`, the marketplace
  `metadata.version`, an entry name or the `CHANGELOG.md` heading disagree, and runs in `Validate`.
  The new `Release` workflow, started by a `vX.Y.Z` tag, verifies the tag is annotated, on `main` and
  green, creates the thirteen `<plugin>--vX.Y.Z` tags that dependency ranges resolve against (never
  moving one), creates the GitHub release from that version's changelog section only, and smoke-installs
  the tag with a pinned Claude Code in an empty configuration directory. New guides: Update Foundry
  (users) and Release process (maintainers), which also states that Foundry is not in Anthropic's
  directory and why (`bin/` in `foundry-core` fails strict validation for claude.ai).
- **Interview kit and tester kit (milestone M87, documents only).** `docs/validation/interview-kit.md`
  holds the screener, consent text, 30-minute script and coding sheet for the V1 and V2 interviews.
  `docs/validation/results.md` is the anonymised-counts format. `docs/validation/tester-kit.md` and the
  `tester-feedback` issue form carry the day-0 and day-14 check-ins for V3 and V4. No interview has
  been run; every result is "not run". The `foundry gates report` command that V4 needs is a separate change.
- **`foundry gates report`** (M87). Counts, per built-in gate id, how many times a gate blocked a
  call, escalated it, or was passed under an override, from the local metrics log. It prints counts
  and rule ids only, so a tester can paste it into an issue: the command reads two fields of each
  event (`kind`, `gate`) and nothing else, a gate id that is not one Foundry ships is counted under
  `other` and never printed, a malformed line is counted and never printed, and no date, path,
  project, host or user name appears in any output. A missing or unreadable log is
  could-not-measure (exit `2`), never "no gate fired"; an empty log is a real zero. `--json` is
  held to the same allow-list. Nothing is transmitted.

### Changed

- **Outcome eval: arm B1 is Foundry alone.** `evals/outcome` no longer installs `superpowers` in
  B1; it is an optional comparison arm (`--arms B0,B1,B2 --superpowers-dir <dir>`). The default plan
  is 9 items, 2 arms, k=3 (54 runs). `--probe` proves isolation with one run per arm, every run
  file records a hash of the harness and of each arm's setup, `--resume` refuses a mismatch, and
  `--execute` refuses to start without a credential in the isolated configuration directory. No
  arm has been executed.
- **README, CONTRIBUTING, SECURITY and AUTHORING corrected against the code**: fifteen contract
  schemas, the profile command that works from a clone, profiles only tighten settings, lockstep
  versioning, the list of hook scripts and which gates have no override, and the agent and skill
  names that exist.
- **Published site**: "Last updated" now shows each page's own commit date, slash commands are
  labelled as Claude Code prompts instead of terminal commands, the 404 page is bilingual, page
  titles are distinct, and `robots.txt` and a social image exist.
- **Agent turn limits doubled, with a floor of 60.** Every agent's `maxTurns` is now twice its
  previous value and never below 60 (40 becomes 80, 60 becomes 120, 12–30 become 60). Specialists
  dispatched for catalogue-scale analysis were stopping at 30–40 turns before writing their
  deliverable.

- **Front-door documentation repositioned: "Rules applied, not suggested."** The README and home
  page now lead with the fixed set of gates Foundry enforces and state where each stops. A new
  Limits page says the secret and protected-path gates cover Write and Edit only until milestone M82
  ships, and that hooks are a seatbelt, not a sandbox. Showcase: `foundry-core`, `foundry-dev` and
  `foundry-quality`; the other plugins moved behind an Extensions page, none removed. Facts fixed:
  CI runs on three operating systems, the `PreToolUse` gates fail closed (security page), and the
  Italian home page no longer says every gate has an override. "Senior" is gone from the marketplace
  descriptions. Competitor figures were cut from Why Foundry. No outcome claim is made: the outcome
  evaluation has not run.

### Fixed

- **The Italian quickstart demonstrated the secret gate with an allowlisted AWS example key**, so
  the block it showed could never happen. It now uses the same database URL example as the English
  page.

## [0.2.9] — 2026-12-05

### Security

- **Seventh gate review.** A profile or the installer no longer writes settings through a symbolic
  link: a `.claude` directory or `.claude/settings.json` that is a link, including a dangling link to
  user settings that do not exist yet, is refused before anything is written.
- **Sixth gate review.** A re-review of the fifth round found that outside any project the CLI
  fell back to the working directory and treated it as fresh, so `cd ~ && foundry profile
  startup-mvp`, `FOUNDRY_PROJECT_DIR=$HOME foundry profile startup-mvp` and
  `scripts/install.mjs --profile startup-mvp --target ~` wrote `allow` rules and
  `defaultMode: acceptEdits` into the user's own `~/.claude/settings.json`, and
  `enforcement: warn` into `~/.foundry/config.json`. Each now has a regression test that runs
  with a temporary home directory (`plugins/foundry-core/test/gate-review-6.test.mjs`).
  - A profile only tightens, in every project. Neither the CLI nor the installer adds `allow`
    rules, sets a looser `defaultMode` or lowers `enforcement`, even in a fresh project, which
    therefore starts at `gate`. The rest is printed as JSON for you to apply yourself.
  - Both refuse, before writing anything, a root that is the home directory (compared as real
    paths), a root whose `.claude/settings.json` resolves to the user settings file, and a root
    with neither `.git` nor `.foundry/`.
  - The installer now counts a project as initialised when any `.foundry/` governs it, as the CLI
    does.
  - A forged `.foundry/install-state.json` could make `foundry repair --apply` create Foundry
    files under names the installer never uses, make `foundry uninstall --apply` delete a
    person's own agent or skill, and make it strip another plugin, a person's own hook or another
    MCP server from the settings. Every record entry is now checked against what the installer
    writes (`.claude/<rel>` for a file shipped at `plugins/foundry-*/<rel>`), and only Foundry
    plugins, hooks and MCP servers are removed.
  - The home check compares device and inode against both `$HOME` and the account home from the
    user database, so a changed `HOME`, a hard link, a symlink or another letter case does not
    hide it. Printed lists are the union with what the project has, so pasting them never drops
    a default protected path.
- **Fifth gate review.** A re-review of the fourth round showed that a terminal proves nothing:
  `script -q /dev/null node p.mjs profile startup-mvp --force`, with the CLI reached through a
  symlink, a variable, a glob or an escape so that `guard-bash` never saw `foundry profile`, gave
  the CLI a pseudo-terminal, lowered `enforcement` to `warn` and wrote `allow` rules and
  `defaultMode` into `settings.json`. The CLI now has no trust path at all, with regression tests
  that run it under a real pseudo-terminal and with `isTTY` forced
  (`plugins/foundry-core/test/gate-review-5.test.mjs`).
  - A profile applied after init only tightens. In a project with a `.foundry/`,
    `foundry profile` applies the tightening and neutral part and prints the rest as the exact
    JSON to set in `.foundry/config.json` and `.claude/settings.json`, for you to make in your
    editor. `--force` is gone; no flag, terminal or environment variable changes this.
  - `foundry uninstall --apply` refuses while any governing `.foundry/config.json` has an
    `enforcement` other than `"off"` or an armed `lateralStrike`, and names each one. Setting
    them off is an edit Claude Code always asks about, so the person has said yes before the
    gates go.
  - The `guard-bash` denials next to the CLI stay, as defence in depth only.
- **Fourth gate review.** A re-review of the third round found three more gaps in what the CLI
  and the switchboard rule trust, each with a regression test
  (`plugins/foundry-core/test/gate-review-4.test.mjs`).
  - `export -n CLAUDECODE` or `typeset +x CLAUDECODE` before `foundry profile` made the CLI
    believe it ran outside Claude Code and apply the whole profile. No environment variable
    counts any more: in a project with a `.foundry/`, anything that loosens it needs `--force`
    from an interactive terminal, and so does `foundry uninstall --apply`. `guard-bash` also
    denies, next to the CLI, unexporting `CLAUDECODE`, `FOUNDRY_PROFILES_DIR`, `--force` and
    pseudo-terminal wrappers.
  - The profile merge let a nested switch be turned off (`growth.claimGuard: false`) and a
    `scale` be lowered from `enterprise` to `solo`, which drops the two-person rule, and the
    caller could pick the profile with `FOUNDRY_PROFILES_DIR` or `./profiles/`. The merge is now
    an allow-list that applies only what it can rank, compares nested settings key by key, and
    ranks `scale` with the shipped scales matrix; in an initialised project only shipped
    profiles are read.
  - `cp -r evil/.foundry .`, `cp -R evil/.foundry ./`, `rsync -a evil/.foundry ./` and
    `cd evil && cp -r .foundry ..` replaced `config.json` and `overrides.json` unseen. A copy or
    move into a directory is now judged at `destination/name-of-source`.
- **Third gate review.** A re-review of the second round found these, each with a regression test
  (`plugins/foundry-core/test/gate-review-3.test.mjs`).
  - The switchboard rule denied Foundry's own shipped commands (`node -e` reading
    `.foundry/blackboard/`, `mkdir -p .foundry/scratch/…`, `mkdir -p .foundry/runbooks`, `node -v`
    inside `.foundry/`). Only `.foundry/` itself and its `config.json`, `overrides.json` and
    `approvals.json` are protected now; a test runs every shell block in the shipped agents,
    skills and commands that touches `.foundry/` through the gate.
  - `foundry profile startup-mvp`, run from the Bash tool, lowered `enforcement` from gate to warn
    and added allow rules and `defaultMode: acceptEdits`. Inside Claude Code, in a project that
    already has a `config.json`, a profile now applies only what tightens and prints the command
    for the rest; `--force` works only from an interactive terminal. A lower `--scale` is withheld
    too, `foundry uninstall --apply` refuses inside Claude Code, and a Bash command that clears
    `CLAUDECODE` to run either is denied.
  - A symlink to `.foundry/` (`ln -s .foundry f`, then `f/overrides.json`) reached the
    switchboard. Targets are now resolved through symlinks on disk, dangling ones included (past 64 lookups a
    target counts as protected), and
    `ln` whose source is the switchboard is denied.
  - `>|` was read as a pipe, `$'\x2efoundry'` and `.fou$''ndry` were not decoded, and `sort -o`,
    `ditto`, `git mv`, `ed`, `ex`, `uniq`, `split`, `cpio -p`, `base64 -o`, `openssl -out`,
    `wget -O`, `curl -o`, `tar`, `unzip`, `patch` and `git checkout`/`restore`/`apply` were not
    treated as writers. They are now.
  - Brace expansion was exponential, and an unclosed `{a,a,…` quadratic: more than 8 groups or 256
    alternatives now counts as a match, and brace, glob and `${` handling all run in linear time.
  - `guard-write` resolved a relative `file_path` against each governing project instead of the
    session's working directory.
- **Documentation site dependencies (Dependabot).** `site/package-lock.json` refreshed within semver ranges and `astro` bumped 7.2.10 to 7.4.14 (same major, exact pin kept): undici 8.14.1, devalue 6.0.4, vite 8.4.1, zod 4.6.7, source-map-js 1.3.0, sharp 0.35.6, smol-toml 1.9.1, postcss-selector-parser 7.2.1. `npm audit` reports 0 vulnerabilities and the build still emits 77 pages. The plugins have no runtime dependencies and were unaffected.

- **Second gate review.** A re-review of the gate fixes found four more gaps, each now closed with
  a regression test (`plugins/foundry-core/test/gate-review-2.test.mjs`).
  - A `.foundry/config.json` planted in a subdirectory became the policy root, so its own
    overrides applied and its `connectors.toolClasses` could reclassify a Slack send as `read`.
    Combining several `.foundry/` directories now never weakens a gate: the strictest
    `enforcement` and `scale`; `protectedPaths` combined and matched against every governing
    project; `outward` and `irreversible` tool classes from any level, `read` and `local` ones
    only when every level lists them; an override or an `approvals.json` attestation only when
    every level has it. `guard-claims` follows the same rules.
  - `.foundry/overrides.json` and `.foundry/approvals.json` were writable, so a planted entry
    switched `rm-recursive-force` off. They are now protected like `config.json`: always asked on
    Write and Edit, denied from the shell.
  - `foundry-config-write` missed `cd .foundry && echo … > config.json`, `cp x .foundry/` and a
    `conf*.json` glob, and denied reads such as `jq . .foundry/config.json`. It now resolves each
    command's write targets in one linear pass, starting from the session's working directory and
    following `cd` in any position, quotes, variables, globs, brace expansion and shell escapes;
    interpreters fed a script on stdin or a heredoc, `find -exec`/`-delete` and `xargs` running a
    writer are judged by whether the command names `.foundry`.
  - **Availability trade-off, documented.** With `onFailure: "block"`, if `node` cannot start,
    every Bash, Write, Edit and MCP call is blocked on the whole machine, even in projects that
    never ran `foundry init`. This is kept on purpose. The recovery is to disable the plugin with
    `/plugin` (slash commands are not blocked), fix `node`, and enable it again. The hooks
    reference says so, and `foundry doctor` now starts the `node` on PATH, the one the hooks run,
    and reports its path and version first.
- **Gate review fixes.** An independent review of the fail-closed change found four gaps, each now
  closed with a regression test (`plugins/foundry-core/test/gate-review.test.mjs`).
  - `guard-write` scanned only the first text field present, so a secret under `text`, or in an
    `Edit`'s `new_string` beside a stray `content`, was written unscanned. It now scans every text
    field except the path and `old_string`, and denies a write by an unknown tool that carries a
    path but no text. `guard-claims` denies a payload whose `hook_event_name` is not `PreToolUse`.
  - The unreadable-input reason told the model how to switch the gates off. It now points the
    person to the hooks documentation. `.foundry/config.json` is a default protected path, always
    asked on Write and Edit, and the new `guard-bash` rule `foundry-config-write` denies shell writes
    to it.
  - Some `guard-bash` rules took time quadratic in the command's length: `curl-pipe-shell`, the
    `rm` flag scan, and the PowerShell `Remove-Item`, `cmd /c` and `.NET` delete scans. A long
    enough command outlasted the 15 s timeout, which lets the call through. They are now linear.
    Commands over 100,000 characters are denied unread. Every gate entry in `hooks.json` sets
    `onFailure: "block"` (Claude Code 2.1.295 or later), and a gate that crashes denies, unless the
    project is uninitialised or `enforcement` is `off`.
  - Gates stopped at the first `.git`, so a nested clone, a submodule or `mkdir x/.git` switched
    them all off. Every `.foundry/` up to the outermost repository now governs a gate: the strictest
    `enforcement` applies, `protectedPaths` are combined, and a gate's own switch is off only when
    all of them turn it off. As a result, a project that never ran `foundry init` inside a
    repository that did is now gated.
- **Gates fail closed on unreadable hook input.** `guard-bash`, `guard-write`, `connector-gate`
  and `foundry-growth`'s `guard-claims` read an empty, unparseable or non-object payload, or one
  without the field the gate needs (for example a `Bash` call with no string
  `tool_input.command`), as "nothing to block" and allowed the call. That included the payload of
  any other tool that imports `.claude/` hooks in its own shape. They now deny it, with a reason
  saying the hook input was unreadable, once `foundry init` has run and the gate is on.
  `enforcement: "warn"` does not soften this deny. Non-gate hooks (context injection, ledgers,
  telemetry, `Stop` and `SubagentStop`) stay fail-safe, and no longer crash on JSON `null`, an
  array or a scalar.
- **Deny channel.** A `PreToolUse` or `PreSkillShellCommand` deny is now exit code 2 with the
  reason on stderr and nothing on stdout. Claude Code's hooks reference ("Exit code 2", "PreToolUse
  decision control") documents that this blocks the call, with stderr as the reason Claude reads.
  It is also the deny channel that Codex, Gemini CLI, Qwen Code, Copilot and Devin document. `ask`
  is unchanged: exit 0 with `hookSpecificOutput`. `guard-write` now also scans the new strings of
  an `Edit` `edits` batch.


## [0.2.8] — 2026-12-05

### Added

- **Connector tiers (M17).** `plugins/foundry-core/data/outward-tools.json` classifies MCP tool
  names as `local`, `read`, `outward` or `irreversible`; a name the table does not know is
  `outward`, and Foundry's own server is `local`. A new `PreToolUse` hook on `mcp__.*`
  (`connector-gate.mjs`) answers `ask` for every outward or irreversible call, also under
  `enforcement: "warn"` (fact-0009); only `enforcement: "off"` or the new `connectors.gate: false`
  switch it off, and `connectors.toolClasses` reclassifies a tool. Under `scale: enterprise` it
  denies the call unless `.foundry/approvals.json` holds an unexpired attestation naming an approver
  other than the preparer, which makes `evaluateTier2Action()` enforced at last. The attestation is
  a record, not authentication. `foundry-business`'s action ledger gained a `mcp__.*` matcher group
  and writes one row per outward connector call that runs, with the tool name, server, class,
  outcome, `source: "connector"` and `approvedBy`, never the call's input or output; it classifies
  through a byte-identical copy of the table and matcher, kept equal by a test. `foundry doctor`
  prints a connector-tier line. Spike (Claude Code 2.1.337, 2026-12-05): a regex `PreToolUse`
  matcher fires, and in `claude -p` both the `default` and `dontAsk` modes turn the hook's `ask`
  into a denial reported under `permission_denials`; `bypassPermissions` was not measured.


## [0.2.7] — 2026-12-05

### Added

- **Lateral protocol rollout, opt-in and off (M14, partial).** "Scan wide, strike narrow" is now
  injected by the new `SubagentStart` hook `lateral-inject.mjs` only when `.foundry/config.json`
  sets `lateral.enabled: true`; the six pilot agents no longer carry a static block, so a project
  that has not opted in sends agents no protocol text (and no longer pays the ~190-token card).
  Adds `AUTHORING.md` §9, a `lateral protocol` gate in `validate-assets`, `sync-lateral-card.mjs
  --check` in `validate.yml` and `--rollback`, an empty exempt list that binds only with
  `enforceAllAgents: true`, and the `change-lateral-protocol` runbook. Not yet: widening to all 81
  agents, `lateralStrike: warn`, and any eval result; nothing has measured that the protocol helps.

### Fixed

- **CI coverage flake on macOS.** The coverage floor is now measured on the three Linux legs; macOS
  and Windows run every test without coverage, because Node intermittently wrote an empty V8
  coverage file on macOS runners and failed legs where every test passed.


## [0.2.6] — 2026-12-05

### Added

- **Model routing policy (M68, part 2).** `foundry models audit --json` now emits a `check-result.v1`
  (pass, fail or could-not-measure with reason `exit-2`; never `review`); the earlier ad-hoc JSON
  shape is gone. `foundry models audit --diff <base> [--evals <file>]` lists every `model:` or
  `effort:` change since `<base>` on an agent in a gated class and exits 1 when none has a recorded
  run in the new data file `model-change-evals.json` (no eval is run by Foundry; none is recorded
  yet). The session-start context gains one line when a model override is in effect (a scale
  profile's declarative override, or `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`). `agent-classes.json`
  carries a blind `independentClass` per agent, never seeded from the declarations; the audit reports
  how many differ and does not gate on it. A planning-row proposal sits in
  `docs/proposals/m68-planning-row.md`, pending maintainer decision. No agent's model changed.


## [0.2.5] — 2026-12-05

### Added

- **Measured token accounting and budgets (M69, partial).** `foundry usage ingest` records counts-only
  `usage` events from OTLP/JSON metrics files (`claude_code.token.usage`) or, as an undocumented
  fallback observed on one machine on 2026-11-30, from session transcripts. `foundry tokens` and
  `token_report` label every figure `estimated` or `measured` and print the cache-read ratio
  (`could-not-measure` without cache counts). A record-only `PostModelSwitch` hook writes
  `model_switch`. `tokenBudgets` warns through a field on `session_end`; `stop` is rejected by
  configuration validation because no hook is verified to stop a wave. `ai-spend-report` prices
  usage from `pricing.json` (`<<UNPRICED>>` when absent, stale prices flagged). No new contract
  (`usage.v1`) was needed: events stay inside `events.jsonl` and no usage record crosses an agent
  boundary. Not yet: the spike facts through `memory_write`, the cache-invalidation question, a run
  against a live collector.
- **Scale profiles (M16).** `foundry profile <ctx> --scale solo|sme|enterprise` writes the new
  `config.json` `scale` key and nothing else: it never changes `enforcement` or another gate's own
  flag (fact-0009). The §4.9 matrix is data in `profiles/scales.json` (8 dimensions x 3 scales, each
  naming its consumer); `lib/scales.mjs` resolves it. An unset scale is `solo` and reported; an
  unknown one fails closed to `enterprise`. `sme` and `enterprise` enable `foundry-business` for the
  mandatory ledger row, and `doctor` fails if the ledger is off. The two-person rule is resolved and
  tested on a Tier 2 fixture but enforced by no hook until M17. `doctor` shows the scale, the
  adversarial class and every `scales.json` model override; `models audit` exits 1 on an override
  that touches the adversarial class. No override ships. Not yet: the session-start override line.
- **`pack.v2` and the kernel pack loader (M12).** `pack.v2.schema.json` is the fifteenth schema:
  `kind` (`jurisdiction`, `tax`, `standard`), `parent` chain resolved within a kind, `subdivisions`,
  editions and `watch`, `normative` (`guidance` never yields `non-compliant`: `boundStatus` clamps it
  to `partial`), `owner`, `mapsTo` (without `source` and `sourceDate` it is `[UNVERIFIED]` and fails
  `validate-assets`), runnable `checks[]`, `repoObservable`, validator `data`, dated `changes` and a
  `rateTableSource` pointer; no rate value is ever shipped. `lib/packs.mjs` discovers `packs/` in every
  enabled plugin and loads `pack.v1` unchanged (global-baseline 40, eu 39, it 16, north-america 26,
  uk-apac-latam 26 controls). The check runner now executes `glob`, `regex` and `json-path` in process;
  expecting absence and finding nothing is `review`. `foundry packs list|show|check` is how
  `compliance-engine` reads packs. `validate-assets` now checks the `pack.v1` theme enum and unknown
  keys, and warns that `eu-en301549-conformance` names `product.desktop-app`, a fact outside the §4
  vocabulary (it evaluates as unknown). Fixture packs of each kind are fictitious; no real tax or
  standards content ships.
- **Model registry and audit (M68, partial).** `plugins/foundry-core/data/models.json` records each
  Claude Code alias, model id, status and retirement date, effort support, tokenizer note and
  provider caveat, each with `source`, `checkedOn` and `expires`, and no price. `agent-classes.json`
  maps each agent to a row of `AUTHORING.md` §2. `foundry models audit` reports declared model and
  effort against the class, pinned ids that are deprecated or retired, efforts a model does not
  accept and an `effortLevel` of `max` (exit 0, 1 or 2). `validate-assets.mjs` derives its accepted
  aliases from the registry and warns on deprecated, retired or unregistered pinned ids.
  `AUTHORING.md` §2 gains rules for `fable` (assigned to no agent by default), `inherit`, pinned ids,
  effort per model and `CLAUDE_CODE_SUBAGENT_MODEL(_FORCE)` precedence. Not yet: the spike facts,
  `--diff`. No agent's model or effort was changed.
- **Pricing template and caching notes.** `pricing.template.json` names the four current model ids
  (prices remain zero placeholders); `ai-cost-controller` and `token-budget` cite minimum cacheable
  lengths, per-model cache-read multipliers and the tokenizer difference, read 2026-11-30.
- **CI matrix: 3 operating systems x 3 Node lines (M04).** `validate.yml` runs the unit tests on
  Linux, macOS and Windows against the supported Node LTS lines read from `scripts/data/node-lts.json`;
  the documented Node floor is checked against that file by the validator, and Windows portability
  fixes (spawn, paths, macro expansion in `install.mjs`) are in. Verified here: the floor check and
  the local suite on macOS. Not verified: Windows and the other Node lines. CI on draft PR #18 ran the
  matrix before the Windows fixes: Linux 3/3 and macOS green, Windows 0/3 with 15 failures, now fixed
  but not re-run. Coverage thresholds per leg and the `gh run list` criterion are unverified.
- **PowerShell gate (M05).** `guard-bash` and the business action ledger also fire for the
  `PowerShell` tool, with twin rules for recursive forced delete and download-to-expression, and for
  skill-injected shell commands. Verified: fixture tests for every Bash gate's twin. Not verified: the
  hook payload shape was read from the 2.1.332 binary; no real PowerShell session was run.
- **`foundry uninstall` and `foundry repair` (M06).** `install.mjs` records what it wrote;
  `uninstall --apply` removes only recorded files and keeps unrelated ones; `repair` restores a
  deleted recorded file and reports a modified one as `drift` without overwriting it. Verified by
  tests, with `install.mjs` coverage 99.5% lines and 78.7% branches. Not verified on Windows.
- **Hook integrity and doctor coexistence (M07).** Each plugin with hooks ships
  `hooks/integrity.json` (SHA-256 of scripts, entries and imported libraries);
  `node scripts/hook-integrity.mjs --write` regenerates it and `validate-assets` fails on drift,
  naming the file. `foundry doctor` gains four lines: hook integrity, MCP server health, hook
  coexistence and rule files, and exits `2` when something could not be measured. Verified by tests
  and a one-byte edit. The manifest detects change, not malice: whoever can edit a hook can rewrite its manifest.
- **Read-before-write gate (M08).** A first `Write` or `Edit` to an existing file the session has not
  read escalates; new files are never gated. The default `protectedPaths` now also cover lint,
  formatter and coverage-threshold configs, and `**/` globs match at the root (they did not before).
  Verified by tests. Not verified: behaviour across Claude Code versions other than 2.1.332.
- **Correction candidates (M09).** Prompts that correct the agent are stored as candidate sentences
  under `.foundry/scratch/corrections/` and `session-start` reports `N candidates pending`; only the
  `memory-curator` turns a candidate into a fact. Verified by tests. Detection is pattern-based: it
  misses corrections phrased differently and has no measured precision.
- **Parsers (M10).** `lib/parse/` reads CSV, INI, properties, YAML subset, XML, plist, pbxproj, sshd
  config (first value wins, with `Include` drop-ins), CIDR and calendar data, returning
  `could-not-measure` rather than throwing. Verified: CRLF, BOM, empty and malformed fixtures; every
  parser at or above 98.5% lines and 93.9% branches. Not verified: the full matrix, nor real-world
  corpora beyond the fixtures. The YAML reader is a subset, not YAML 1.2.
- **Check runner, `check-result.v1` and task coverage (M11).** `lib/checks.mjs` runs a
  `scripts/*.mjs` check with `execFile` and no shell, maps exit 0/1/2 to `pass`/`fail`/
  `could-not-measure`, and maps every other ending (another code, a crash, a timeout, a signal, an
  output overflow, a spawn error, a missing script) to `could-not-measure` with a reason, never
  `pass`. A preload turns an uncaught error into a `crash` instead of the exit 1 that reads as
  "violations found". A heuristic check (`heuristic: true` in its entry, or declared in its JSON
  stdout) that exits 0 is `review`, never `pass` (ROADMAP §2.3). The new contract `check-result.v1`
  is the thirteenth schema, with four statuses. `scripts/task-coverage.mjs` prints covered/total per
  plugin from `references/tasks.json` and runs in CI. Only a check or a skill covers a task (strict
  §2.2), so `foundry-business`, the reference catalogue, is at 2/7: its action-ledger hook does not
  count. Every plugin now declares
  `metadata.foundry.status`; all thirteen are `stable` (ROADMAP §2.5), and `validate-assets` fails a
  missing marker or an incubating plugin without the `[incubating]` prefix. Verified by tests on
  macOS with Node 26.13.1, including the crash preload. Not verified: the preload and the signal and
  timeout paths on Windows and on Node 22 and 24. `claude plugin validate --strict` (Claude Code
  2.1.332) accepts the nested `metadata.foundry` object on `foundry-core` and `foundry-business`.

### Changed

- **`AUTHORING.md` re-verified against Claude Code 2.1.332.** Header, hook events (all 34 listed),
  `PostToolUse` blocking (`decision: "block"` and `updatedToolOutput`: the tool has already run),
  the `SessionEnd` budget (binary and docs disagree; the binary rule is kept), the subagent
  withheld-tools list (`TaskOutput` removed; `propose_skills`, `WaitForMcpServers` added), new agent,
  skill, manifest and hook fields with whether Foundry uses them, and fast mode. Verified: binary
  schemas and `claude plugin validate --strict` on every plugin. Not verified: which events a skill
  `hooks` block accepts.

### Fixed

- **`foundry init` wrote four protected paths (M08).** It now writes the library defaults, so a new
  project is protected the same way as one that has no `config.json`.

### Security

- **Path handling.** The install record is now written only inside its own directory. The write
  guard resolves symbolic links and compares paths case-insensitively where the filesystem does,
  so a protected path cannot be reached through an alias.
- **Credential redaction.** Credentials embedded in URLs are redacted from recorded corrections
  and from other persisted text, through a shared `lib/secrets.mjs`.
- **PowerShell command scanning.** The Bash guard now splits PowerShell input into statements
  and inspects encoded commands before applying its gates; an encoded command that cannot be
  decoded is blocked under `curl-pipe-shell`, whose message is reworded accordingly.
- **Integrity manifests.** The hook-integrity check compares each manifest with the one committed
  at `HEAD`, and the checker's own files are pinned, so a manifest cannot be rewritten to bless
  its own change. Windows process spawning is hardened in the same pass.
- **Not verified.** The PowerShell syntax handling has not been run against a real `pwsh`, and
  Windows behaviour is unverified until CI runs the matrix.


## [0.2.4] — 2026-12-05

### Added

- **"Why Foundry" page (M03).** `start/why-foundry` in English and Italian, linked from both home
  pages. Every figure carries its date and a link to its source; the page states Foundry's
  weaknesses and non-goals next to the comparison with `superpowers` and ECC.
- **Quickstart timings (M03).** The quickstart's "ten minutes" is replaced by measured step
  timings: macOS, 2026-11-30, Claude Code 2.1.332. The interactive `/plugin` steps were not timed.
  Windows and Linux runs are pending M04.

### Changed

- **README claims a mechanism, not a cure (M03).** "Foundry fixes it" becomes a claim about
  mechanism, linked to the hook tests that show the `guard-bash`, `guard-write`,
  `subagent-firewall` and `stop-verify` gates fire. README now links the quickstart.

### Fixed

- **`foundry doctor` check count.** The Italian quickstart, installation and CLI reference pages
  said ten checks; the command runs eleven (ten when `config.json` is missing or unparseable, because
  the type check is then skipped). The Italian CLI reference now lists the missing `config.json`
  type check. The English pages were already correct.

### Known gaps

- `foundry-growth`'s `guard-claims` hook skips `site/` paths, so site pages are not checked
  automatically. The M03 pages were checked by running the hook on copies placed under `growth/`.


## [0.2.3] — 2026-11-30

### Added

- **Counts gate (M02).** `scripts/validate-assets.mjs` now compares every plugin, agent, skill,
  hook, schema and version figure stated in `README*.md`, the documentation site and
  `.claude-plugin/marketplace.json` with its own tally, and fails on any mismatch with the file and
  line. Only present-tense `<number> <noun>` claims count; `CHANGELOG.md`, `ROADMAP.md` and the
  changelog pages are not scanned, and a `count-exempt` comment marks a legitimate subset figure.
  It reports clean, drift or unmeasured. 25 fixture tests, including "twelve plugins" against 13.
- **Page review dates (M02).** Every site page carries `last_reviewed` (the date of its last
  commit, not an invented review), the content schema requires it, and the validator fails when a
  page lacks it.
- **Architecture decision records (M02).** `docs/adr/` exists, as README's tier T3 promised:
  `0001` lockstep versioning, `0002` the plugin map and coherence rule, `0003` `pack.v2`, `0004` the
  engagement gate. Each maps to `adr.v1` and states a fitness command; none of those commands is in
  CI yet.
- **CODEOWNERS (M02).** Path entries for `plugins/*/hooks/`, `plugins/foundry-core/schemas/` and
  `plugins/*/packs/`. With one maintainer they all name the same account: this records intent and
  does not reduce the bus factor.

### Security

- **The committed `.claude/settings.json` no longer sets `"defaultMode": "bypassPermissions"`.**
  Anyone who cloned the repository and trusted the project ran Claude Code with no permission
  prompt, which Foundry's own `audit-agent-surface` skill rates its highest-consequence finding.
  A maintainer who wants that mode can set it in the gitignored `.claude/settings.local.json`.

### Fixed

- The security pages said "Foundry is at 0.1.0"; they now name the current release. The counts
  gate found it.

## [0.2.2] — 2026-11-30

### Fixed

Nine dated statements in the tree were false or unsupported; each now matches what was read or run.

- **Node floor.** README, `AUTHORING.md`, the site, `CONTRIBUTING.md` and every script header said
  Node 20. CI tests Node 22 only (`.github/workflows/validate.yml`, `docs.yml`), so the floor is now
  22. Node 20 and 18 were never tested. The claim that Node 18 "fails to parse" the kernel was
  removed: it was not verified.
- **`supply-chain-guardian`: "KEV overrides everything".** Replaced with the four BOD 26-04 factors
  (exposure, KEV, automatable, technical impact). The text now says the directive binds US federal
  civilian agencies only. Its deadline table is published as an image and was not read, so no
  deadline is stated and the table stays `[UNVERIFIED]`.
- **SLSA target.** The agent targeted SLSA v1.0 Build L2. `evidence-verifier` refuted that:
  slsa.dev marks v1.0 and v1.1 "Retired" and v1.2 "Approved" and current, with Build L0 to L3
  unchanged (accessed 2026-11-29). The agent and the threat-model reference now say v1.2.
- **EU AI Act controls.** All nine `eu-aiact-*` controls cite Regulation (EU) 2024/1689 as amended
  by Regulation (EU) 2026/1744. `eu-aiact-literacy` now follows the amended Art. 4: measures to
  support AI literacy, no guaranteed level. The amending text was read by a research sweep on
  2026-11-29, not by this change, so the new source entry carries no `checkedOn` and the pack's
  `lastReviewed` stays `null`.
- **WCAG and ASVS identities.** The WCAG 2.2 controls state that ISO/IEC 40500:2025 is W3C WCAG 2.2
  (ISO/IEC 40500:2012, WCAG 2.0, is withdrawn). The ASVS controls pin 5.0.0, released 2025-05-30.
  Both sources are noted without `checkedOn`, for the same reason, and the four WCAG controls set
  `unverifiedCitation` because the ISO identity was not read at its source.
- **`spring-engineer`: `-Djdk.tracePinnedThreads=full`.** The advice predated JEP 491 (JDK 24).
  `evidence-verifier` refuted it: JEP 491 removes the property and says that setting it "will have
  no effect"; a Temurin 25.0.5.1 run with the flag printed nothing while JFR recorded
  `jdk.VirtualThreadPinned`, and the flag worked on JDK 21.0.13 (accessed 2026-11-29). The agent now
  gives per-version guidance: the flag on JDK 21 to 23, JFR `jdk.VirtualThreadPinned` on 21 and later,
  and "`synchronized` pins" marked as JDK 21 to 23 only.
- **`sre-planner`: "Mitigate before diagnosing".** Now scoped to availability incidents with no
  suspected compromise. When compromise is suspected, the agent collects volatile evidence first
  (RFC 3227 order of volatility) before any reboot, reimage or wipe. Network isolation and
  credential revocation may still come first.
- **Compatibility pages.** The pages and `AUTHORING.md` disagreed on provenance (2026-08-27 against
  the documentation, versus 2026-08-28 against the binary). They now list the four versions ever
  checked, 2.1.247, 2.1.250, 2.1.330 and 2.1.332, with what was checked on each, and claim no
  minimum. The README, installation and authoring pages say the same. The Italian compatibility
  page had a spliced duplicate block and stale text (a `foundry` command on PATH, `end_reason`,
  independent plugin versions); it was rebuilt from the English page. The Italian installation page
  named a `WorktreeCreate` event that Foundry does not register.

## [0.2.1] — 2026-11-29

### Versioning

From this release every plugin manifest and the marketplace entry carry the same version, and one
tag `vX.Y.Z` covers the whole repository. Every milestone is a patch release (0.2.1, 0.2.2, ...
0.2.10, ...); a minor release happens only when a `ROADMAP.md` phase is complete. The verticals
therefore move from `0.1.1` to `0.2.1`. Their `foundry-core` dependency stays `^0.2.0`, which
every `0.2.x` satisfies.

### Security

- **`guard-bash` now gates commands that skills inject while they load.** `PreToolUse` never
  fires for an injected command (`` !`cmd` `` or a ```` ```! ```` block in a `SKILL.md`); Claude
  Code 2.1.332 added `PreSkillShellCommand` for them, and the docs say to register an existing
  `PreToolUse` script on it too. Until now `guard-bash` was registered on `PreToolUse` alone, so
  `rm -rf`, `git push --force` or `curl … | sh` inside any installed third-party skill ran with no
  Foundry gate. No installed skill used injection when this was found, so the gap was latent, not
  exercised. `guard-bash` is now registered on `PreSkillShellCommand` with matcher `Bash`, and its
  reason names the skill (sanitised to `[\w:.-]`, at most 80 characters). Under
  `enforcement: "warn"` it emits an explicit `deny` on this event, saying why: the docs state that
  `ask`, `defer` and `updatedInput` are treated as deny there, so an `ask` would have been a deny
  that claimed to be a prompt. Overrides behave as on `PreToolUse`. Before 2.1.332 the event does
  not exist and injected commands stay ungated. The 2.1.330 binary's plugin loader drops the unknown
  key with a warning and loads the other events. Versions before 2.1.330 were not traced. Injected commands
  that run through `PowerShell` on Windows are still not gated, on either event. New test:
  `plugins/foundry-core/test/skill-shell-command.test.mjs`, which also fails if any `PreToolUse`/`Bash`
  gate is missing from `PreSkillShellCommand`/`Bash`.
- `scripts/validate-assets.mjs` accepted 31 hook events and rejected `PreSkillShellCommand`,
  `PreModelSwitch` and `PostModelSwitch`. It now accepts all 34 events of 2.1.332, checked against
  the binary enum and the official hooks reference on 2026-11-29. AUTHORING.md §1.5 says the same,
  and its header now separates what was re-verified from what was not.

### Added

- **`foundry-business`**, a thirteenth plugin: governance for a business run as an agent fleet.
  It ships **machinery, not roles** — three agents, four skills, one hook and two scripts — and
  that is the whole design decision. It comes out of a read-only audit of a real 121-role fleet
  (30,716 lines, 47 roles dormant, at least 25 leaving any trace in its message archive and the
  true number launched unknowable because its traces went silent) whose rules were sound and whose
  enforcement was absent: its own handoff validator found 621 violations the first time anyone ran
  it and nothing ever ran it again; 41 of 46 parked threads carried no review date; 17 of 272
  decisions ever recorded their real outcome. The transferable part was never the role files.
  Every figure, with the command that produced it, is in
  `plugins/foundry-business/references/evidence.md`.
  - `fleet-architect`, `decision-steward`, `evidence-grader`.
  - `audit-agent-fleet`, `design-role-fleet`, `review-decisions`, `grade-evidence`.
  - `hooks/action-ledger.mjs` — a `PostToolUse`/`PostToolUseFailure` hook that appends one row per
    **outward** or **irreversible** action to `.foundry/audit/actions.jsonl`, taking the actor from
    the hook input's `agent_type`/`agent_id` rather than asking the agent to report itself. Routine
    actions are not recorded. It records and never gates: `foundry-core:guard-bash` already gates
    commands. `.foundry/audit/` is an audit trail and **not** a fifth memory tier — nothing
    retrieves it into context.
  - `scripts/fleet-lint.mjs` and `scripts/review-due.mjs`, both with **three** exit codes: 0 clean,
    1 violations, 2 could not measure. The third exists because the audited fleet's own validator
    had it and wrote down why: a check must not go green because its input moved.
- **`handoff.v2`** (`foundry-core`), a new contract beside `handoff.v1`. It is built from a
  measurement of 128 real inter-agent handoffs, and every field it adds carries its count in the
  schema's own `description`:
  - `to` (required, at least one) and `cc`: the recipient was populated in 128 of 128 messages and
    a cc list in 47. `handoff.v1` had no addressee at all.
  - `status` gains `awaiting-reply` (74 of 128) and `in-progress` (3 of 128) beside `complete`,
    `partial` and `blocked`.
  - `artifacts[].schema` is no longer required: none of 118 real artifact references named a
    contract, and 80 of them were plain file paths.
  - Optional: `inReplyTo` (11 of 128), `reviewBy` (7 of 128), `requestedAction` (115),
    `expectedOutput` (117), `assumptions` (76 with content) and `unit` (127).
  - `reviewBy` is optional deliberately. The real project made it mandatory and got it in 7 of
    128 messages; 94.3 % of its in-scope messages failed its own checker. Expiry belongs in a
    sweep, not in the schema.
- **`plugins/foundry-core/test/contracts.test.mjs`**: a conforming instance, several
  non-conforming ones and the validator's keyword audit for each of the twelve contracts,
  including `review.v1` embedding 200 `finding.v1` documents. Five contracts had no instance in
  any test before.

### Changed

- The `audit` and `feature-delivery` playbooks, `foundry-orchestrator`, `context-broker`, the
  `handoff` and `contracts` skills and `AUTHORING.md` §4 now name `handoff.v2`.
- `tracker-item.v1` is now listed in `AUTHORING.md` §4, the `contracts` skill and the
  `contract_validate` description. It shipped but was missing from all three.
- The CI platform validator pin moved from Claude Code 2.1.259 to **2.1.332**, the runtime Foundry
  is verified against. Under 2.1.259, `claude plugin validate --strict` rejected the
  `PreSkillShellCommand` registration as an unknown hook event.
- **Compatibility:** the `PreSkillShellCommand` gate needs Claude Code 2.1.332 or later. On older
  runtimes the entry is ignored with a warning and the other hooks still load (traced on 2.1.330;
  earlier versions were not traced).

### Fixed

- **`foundry` now canonicalises the project root it prints.** `Project root:` echoed `FOUNDRY_PROJECT_DIR` verbatim, so on macOS a temp directory read `/var/folders/...` instead of its real `/private/var/folders/...`; the root now goes through `realpathSync`, and a path that does not exist yet is kept as given.

- **`foundry doctor` no longer reports success for an empty measurement.** `invalidArtifacts()`
  skipped every blackboard entry that was not a directory, and inside a wave directory every file
  that was not `.json` — then printed `ok every blackboard artifact validates against its
  contract` whether it had validated ten artifacts or none. It now states the count it checked
  (`(N checked)`), says `no blackboard artifacts to validate (0 checked — nothing was measured)`
  when there were none, and lists the files it did not check with the reason for each. The first
  run after the change caught a real non-conforming artifact that the old code had waved through.
  A check that cannot tell *clean* from *could not measure* reports absence of input as success.
- **Every vertical plugin declared a `foundry-core` range that the shipped kernel no longer
  satisfies.** All eleven pinned `^0.1.0` while `foundry-core` is `0.2.0`, and under SemVer the
  caret on a `0.x` version pins the minor, so `^0.1.0` means `>=0.1.0 <0.2.0`. The 0.2.0 release
  bumped the kernel's minor and left the dependents' ranges behind. All twelve now declare
  `^0.2.0`. `claude plugin validate` does not catch this — it checks manifest shape, not
  dependency resolution — so what the runtime does with an out-of-range relative-path dependency
  remains unverified here; the defect fixed is the declaration.

### Migration

`handoff.v1` is unchanged and remains valid; nothing has to move. The other plugins still emit it
and keep working. To move an emitter to v2, set `schema` to `handoff.v2`, add `to`, and map the
state: a handoff whose sender finished its part and is waiting on the addressee is
`awaiting-reply`; one still being worked is `in-progress`; `blocked` keeps meaning that the sender
cannot proceed.

Why `awaiting-reply` could not be added to v1: `status` is a required, closed enum, and a
consumer written against three values takes its default branch on a fourth without failing.
Reusing `blocked` was no option either: 74 of 128 real handoffs were waiting on a reply and 1
was blocked, so the blocked count would have been 75 times too high. Reusing `partial` would have
merged those 74 with the 11 that are genuinely complete for part of their scope. Widening the enum
in place and dropping the requirement on `artifacts[].schema` are both breaking, hence a new id.

## [0.2.0] — 2026-09-03

Earning confidence in the code. Every exit criterion in `ROADMAP.md` for this phase is met and
each is stated with the figure that met it, not with a claim.

Plugin versions move independently, as this file has said since 0.1.0: `foundry-core` takes the
minor bump because it gained a documented environment variable; the other eleven take a patch
because their manifests changed and nothing else did.

### Added

- **Coverage is now enforced in CI.** The test job runs with `--test-coverage-lines=96
  --test-coverage-branches=82 --test-coverage-functions=94`, which fail the run rather than warn.
  Without this the other criteria decay back to where they started and nobody notices.
- **`FOUNDRY_PROFILES_DIR`** (`foundry-core`) pins the directory `foundry profile` reads,
  mirroring the existing `FOUNDRY_PROJECT_DIR`. It exists because four error paths — including
  the three written for a user hand-writing a profile, which the CLI itself invites — could not
  be reached by any test: the directory search always resolved to the executing clone's own
  `profiles/`, so it could never be absent and every file it could name was already valid.
- **`AUTHORING.md` §1.7**, which requires a test for every shipped hook, fixes the single command
  that runs them, and states what a hook test must cover: the wire JSON from a real subprocess,
  an empty stderr, the opt-in arms where a gate silently dies, and one test per numbered item of
  any behaviour contract the hook declares. The document previously said nothing about tests.
- **The first tests for `guard-claims`** (`foundry-growth`), 163 of them. The hook is 470 lines,
  runs on every Write and Edit in an opted-in project, and shipped in 0.1.0 with no test —
  because the test command named one plugin and the hook lives in another. All nine items of its
  behaviour contract are true of the code and each is now pinned. Mutation tested: 19 of 20
  mutants killed.

### Changed

- **The test command is `node --test 'plugins/*/test/*.test.mjs'`** everywhere it appears. It
  named `foundry-core` alone, in eleven places, so a whole plugin's code was invisible to every
  local check, to CI and to the release runbook.
- **`foundry profile <unknown>` now lists the profiles that exist**, and a missing profiles
  directory is reported as such by both spellings of the command. It was the only error path in
  the CLI that named no way to recover.
- Plugin manifests point at `claude-code-plugin-manifest.json`. Eleven of twelve used a URL that
  301s to a 404, so schema validation in editors was silently doing nothing.
- `astro` 7.2.10, `@astrojs/starlight` 0.41.10, and `sharp` raised past GHSA-f88m-g3jw-g9cj
  (high). The five pinned GitHub Actions were bumped with every SHA re-resolved through the tags
  API first — a pin is only worth the verification behind it.

### Fixed

- **A coverage figure was being read off the author's machine.** The `foundry tokens` tests
  inherited `process.env`, so the subprocess read the real `~/.claude/settings.json` and one arm
  counted as covered because that laptop had plugins enabled. It now runs under an isolated
  `HOME`. A number that changes with whose machine produced it is not a measurement.
- Two guards that could not fire were removed — one in `subagent-firewall`, one in the CLI's
  plugin-surface accounting. Dead code in the shape of a live check reads as a handled case and
  is not one.
- `scripts/validate-assets.mjs` rejects a raw NUL byte in an asset source. One reached the tree
  as a fixture and made GNU `grep` skip the file in silence; a few kilobytes earlier and `git
  grep -nIE` would have skipped it too, which is the whole of the credential scan in CI.

### Coverage

| | 0.1.0 | 0.2.0 |
|---|---|---|
| tests | 200 | 494 |
| lines | 87.67% | 96.75% |
| branches | 70.19% | 83.04% |
| functions | 80.00% | 95.10% |

`scripts/install.mjs`, the first code a new user runs, went from 60.92% / 51.02% to
100.00% / 75.34%. No hook sits below 50% branch coverage; four are at 100%.

## [0.1.0] — 2026-09-03

First public release.

### Added

- **`foundry-core`** — the kernel:
  - four-tier memory (scratch, facts, runbooks, decisions) with a token-capped generated index;
  - eleven versioned I/O contracts as JSON Schema 2020-12, validated by a zero-dependency
    validator;
  - the `foundry` MCP server exposing `memory_search`, `memory_write`, `memory_index`,
    `runbook_list`, `runbook_get`, `contract_validate`, `blackboard_write`, `blackboard_read`,
    `token_report`;
  - nine hook entries across eight events — `SessionStart`, `UserPromptSubmit`, `PreToolUse`
    (Bash and Write/Edit/NotebookEdit), `PostToolUse`, `SubagentStop`, `Stop`, `PreCompact` and
    `SessionEnd` — each with a named rule and an expiring override path;
  - three dynamic workflows (audit sweep with adversarial verification, feature delivery,
    compliance sweep) and two orchestration playbooks;
  - three output styles and the `foundry` CLI (`init`, `doctor`, `memory`, `tokens`, `runbooks`,
    `validate`, `profile`).
- **Eleven vertical plugins** — research, development, quality, AI engineering, data science,
  operations, PMO, economics, legal, growth and OSS governance — each depending on the kernel and
  installable on its own.
  `foundry-growth` covers what surrounds a project rather than what is inside it — positioning,
  launch, audience, fundraising narrative, personal reputation and finding collaborators — and is
  the only vertical that ships a hook of its own: an advisory `PreToolUse` gate that asks before
  outbound copy states a claim with no evidence beside it.
  `foundry-dev` covers Angular, Spring Boot, Python and FastAPI; `foundry-ai` covers retrieval,
  evaluation, agent architecture and prompt engineering, and hands AI compliance to `foundry-legal`.
- **Five profiles** — `angular-spring-enterprise`, `oss-library`, `pa-italia`, `startup-mvp`, `full`.
- **`AUTHORING.md`**, the normative authoring contract, enforced in CI by
  `scripts/validate-assets.mjs`.
- **Bilingual documentation site** (English and Italian) built with Astro Starlight and published
  to GitHub Pages.

### Notes

- Verified against Claude Code 2.1.250 as of 2026-08-28, checking the hook contract against the
  shipped binary rather than against bundled documentation. Three consequences are baked into this
  release: `PreToolUse` accepts only `allow|deny|ask|defer` (`escalate` is rejected and fails
  open, so the protected-path gate asks); `Stop` and `SubagentStop` block with a top-level
  `{"decision":"block","reason":…}` rather than with `permissionDecision`; and marketplace
  `source` paths resolve against the marketplace root, so each entry carries its full path and
  `metadata.pluginRoot` is not used.
- The blocking gates stay silent until a project runs `foundry init`, so installing the kernel
  does not arm them on every project on the machine.
- Foundry declares an optional dependency on `superpowers` and delegates test-driven development,
  systematic debugging and completion verification to it rather than reimplementing them.

</div>
