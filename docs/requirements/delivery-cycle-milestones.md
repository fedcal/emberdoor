# Milestone proposal: the end-to-end delivery cycle (2026-12-24)

A proposal in the format of [`ROADMAP.md`](../../ROADMAP.md). `DC-0` to `DC-11` are placeholders: the
roadmap's owner assigns milestone, decision and question numbers and the order against other work.
Requirements: [`delivery-cycle.md`](delivery-cycle.md). Architecture:
[ADR-0009](../adr/0009-record-and-check-delivery-on-the-users-platforms.md), **proposed**. Decision A10 holds
for every slice: Foundry provides the integration only, and the user pays for accounts, plans, CI and models.

## Overview

| Slice | What a user can see | Depends on | Accounts the maintainer must create | Spends money |
|---|---|---|---|---|
| **DC-0** | which steps are still done by hand when the platforms do all they can | — | Jira paid plan, GitHub, Slack | **yes**: a month of Jira, some API use |
| DC-1 | what is missing, what a plan does not enforce, what will cost | DC-0 passed | none new: a read-only GitHub token for one box | no |
| DC-2 | every task and release, and why a digest is where it is | DC-1, ADR-0009 accepted | no | no |
| DC-3 | why a build may or may not be promoted | DC-2, M94 merged | no | no |
| DC-4 | a pull request deployed to development and tested there | DC-3 | pilot repository and target | CI minutes if private |
| DC-5 | a release accepted, approved, live, and rolled back | DC-4 | the same | the same |
| DC-6 | tasks created from requirements in Jira, picked, reassigned | DC-2 | **Jira** site, read-only service account | no |
| DC-7 | notices in Slack and Teams, from the vendors' apps | DC-4 | **Slack** workspace; Teams | no |
| DC-8 | a repository set up from the file; throwaway data per task | DC-4 | pilot repository | **yes**, one full run |
| DC-9 | the same rules for .NET | DC-5 | no | CI minutes if private |
| DC-10 | the same rules on GitLab and Azure DevOps | DC-5, DC-6 | GitLab, Azure DevOps | their plans, if approvals are to be tested |
| DC-11 | the desktop view | DC-2 | no | no |

```mermaid
flowchart LR
  DC0 --> DC1 --> DC2 --> DC3 --> DC4 --> DC5
  M94 --> DC3
  DC2 --> DC6
  DC4 --> DC7
  DC4 --> DC8
  DC5 --> DC9
  DC5 --> DC10
  DC6 --> DC10
  DC2 --> DC11
```

DC-0 has no code. **DC-1 is the first slice with code, and it is useful alone.** DC-1 to DC-3 need no new account and no
paid run; one box of DC-1 reads an existing public repository. DC-6 can be written on recorded answers before the site exists, but it does not close until it has run against it.

**Fix first, on their own:** the seven defects in [`delivery-cycle.md`](delivery-cycle.md#defects-found-while-reading-not-fixed-here).
Two of them hurt users today: the Jira search endpoint that is being removed, and a waiting production
deployment that a newer one silently replaces.

Exit boxes cite a requirement as `-001` for `REQ-DELIV-001`. Every file named is **(new)** unless said otherwise.

---

#### DC-0 · One real ticket through the platforms alone · target: unassigned

**Outcome.** By DC-0, the maintainer knows what the user's own platforms leave undone, from one real ticket of a small
Spring Boot and Angular project. This is measured by steps from the ticket to production with a recorded answer to "who does
it, and what is left by hand", moving from **0** to **every step**.

**Scope.** The test of [`delivery-system.md`](../research/delivery-system.md) §9.1, about one day. Claude Agent for Jira, GitHub environments, Jira
automation, the GitHub apps for Jira and Slack. **No Foundry code.** One page of results.

**What the user configures:** everything, on the platforms; that is the point of the test.

**Exit criteria:**

- [ ] `docs/research/delivery-day-test.md` lists each step with: done by which platform, the setting used, the plan needed, the time, and what a person still did.
- [ ] It answers three questions. Does the digest in production equal the one tested, and who can show it? What happens to an approval on a private repository without Enterprise? Does a
      failed check with a clear title reach the Slack channel?
- [ ] It answers the four questions of the record (which ticket, which tests, who approved, what is running) and says in how many places one must look and how long it took.
- [ ] The money spent is written down, and a limit was set before the start.
- [ ] The rule fixed before the test is applied and signed by the maintainer: **if the steps left are two or fewer, or each is a setting of a platform, stop here**, and Foundry ships only the setup
      instructions (option D of ADR-0009).

**Owner.** The maintainer, who holds the accounts; an agent writes the page.
**If not met:** no connector is built.

**Agents:** `evidence-verifier` (the page), `tracker-operator`, `github-operator`, `slack-operator` (instructions).

**Depends on:** the maintainer's accounts and a spending limit (ADR-0009, question 1). The interviews prepared by M87 can run at the same time: the study asks for both before any connector.

**Carries:** no requirement.

---

#### DC-1 · Say what is missing, what is not enforced, and what will cost · target: unassigned

**Outcome.** By DC-1, a project lead writes one file, and one command says which parts of a delivery are ready, which the user's
plan does not enforce, and what will spend money. This is measured by capabilities of the cycle whose state a
command reports, moving from **0** (nothing reads `.foundry/tracker.json`, and no list of environments exists) to **every
capability in the list of `delivery-cycle.md`**.

**Scope.** `tenant.v1` and `environment.v1`; the plugin; `foundry delivery check`, offline, and `--online` for GitHub, reading only;
plan facts as data with source and date; the guard on the file; an example for Spring Boot, Angular and three environments; the page for users.

**What the user configures:** `.foundry/delivery.json`: tracker, chat, components, environments, approvers, spending limits. Names of credentials, never values.

**Exit criteria:**

- [ ] `node --test plugins/foundry-delivery/test/tenant.test.mjs` passes: a complete tenant exits 0; an unknown key, a secret in place of a name and two production
      environments each exit 1 (-001, -003, -005).
- [ ] `foundry delivery check` on the fixture with no acceptance environment exits 1, lists the missing keys, and still shows tracker and development as `configured` (-002).
- [ ] `test/plans.test.mjs`, on recorded answers: a private repository without reviewers gives `approval:production: manual`, the plan that offers it and what is not enforced; no answer gives `could-not-measure`, exit 2;
      every plan fact has a source and a date (-006).
- [ ] `check --online`, with the user's own read-only GitHub token, agrees with the settings page of one existing public repository.
- [ ] Each capability names who does it: a platform, Foundry, or nobody; and which account is missing (-065, -067).
- [ ] A paid command prints what it will use and stops with no limit in a headless run; the limit reaches Claude Code's command line in a test with a fake `claude` (-066).
- [ ] No address of Foundry is called, and no shared key is in the released files (-065).
- [ ] An agent's write to `.foundry/delivery.json`, by file tool and by shell, is asked: a case in the tests of `guard-write` and `guard-bash` (existing files) (-008, first criterion; the second closes in
      DC-4, the third when M95 is merged).
- [ ] A test finds only `node:` imports and Foundry's own (-059).
- [ ] The schemas are in `plugins/foundry-core/schemas/`, `contract_validate` accepts the example, and the page exists in both languages.

**Owner.** Agents build; the maintainer writes the pilot's file.
**If not met:** `.foundry/tracker.json` stays as it is, and nothing else starts.

**Agents:** `integration-architect` (contracts), `solution-architect` (review), `appsec-reviewer` (secrets, guard), `technical-writer`.

**Depends on:** DC-0 passed; where it lives (ADR-0009, question 6); the runbook `author-new-plugin` if it is a new plugin. Not on the rest of ADR-0009.

**Carries:** REQ-DELIV-001, -002, -003, -005, -006, -008, -059, -065, -066, -067.

**Why it is useful alone.** A team that wants nothing automated learns, before its first release, that its production approval is not enforced on its plan, or that a
waiting deployment can be dropped, and has its environments described in one checked file.

---

#### DC-2 · One record of every task and release · target: unassigned

**Outcome.** By DC-2, `foundry delivery status` shows each task and release with its state and who acts next, and `why <digest>` shows how a digest got where it is, from a
history that cannot be silently changed. This is measured by the event failures of `delivery-cycle.md` that a fixture run survives with no session open, moving
from **0** to **four** (duplicate, out of order, lost, killed run).

**Scope.** `delivery-step.v1`; the two sets of states, computed from facts; the record's branch with non-forced pushes; `reconcile`, `status`, `why`, `verify-ledger`;
the operation table with tiers; a fixture platform; the HTTP client with the retry policy; the architecture test, which is ADR-0009's fitness function.

**What the user configures:** nothing new.

**Exit criteria:**

- [ ] `node --test plugins/foundry-delivery/test/states.test.mjs` tries every pair of states of both tables and accepts only those listed (-016).
- [ ] `test/ledger.test.mjs`: two processes append to one task in a temporary repository at the same time; no step is lost or doubled. An edited entry makes `verify-ledger` exit 1 (-017).
- [ ] `test/events.test.mjs`: an event twice, two reversed, one removed, and a run killed at each write: the final record equals the plain run's (-018, -019, -020).
- [ ] The calls of a complete fixture cycle are listed: the only writes are the record and the check (-013).
- [ ] A question about another tenant's task exits 1 (-007). An unreadable answer exits 2 and records nothing (-012).
- [ ] 429 with `Retry-After` is obeyed, 422 is not retried, a dead platform gets at most 3 attempts a call (-057).
- [ ] The record of the fixture holds no address, name or text marker (-025).
- [ ] `status --json` gives the same data as the text; `why` prints `missing` for a fact that is not there (-054).
- [ ] `test/architecture.test.mjs` passes, and ADR-0009 moves to `accepted` (-010).

**Owner.** Agents build; the maintainer decides ADR-0009.
**If not met:** no adapter is written, because each would invent its own states.

**Agents:** `integration-architect`, `database-architect` (review of the record), `security-architect` (threat model).

**Depends on:** DC-1; ADR-0009 decided.

**Carries:** REQ-DELIV-007, -010, -012, -013, -016 to -020, -025, -054, -057.

---

#### DC-3 · Refuse to promote what was not tested · target: unassigned

**Outcome.** By DC-3, a command says whether a build may be promoted and gives every reason if not. This is measured by wrong promotions of the fixture set
that are refused, moving from **0** (nothing checks) to **all of them**: another tree, a receipt for another commit, a receipt with uncommitted files, a red run with a green
receipt, no tests, an absent environment, a forged entry, an artefact with an address inside.

**Scope.** `promotion.v1`; the candidate and the source-tree rule; `evidence` (the reduced receipt); reading JUnit XML into one form; `promote --check`; overlap of files between open tasks.

**What the user configures:** result files per component; whether end-to-end tests are skipped, with a reason; `tasks.overlap`.

**Exit criteria:**

- [ ] `test/promotion.test.mjs` has one case for each wrong promotion above: exit 1 with its reason (-004, -035, -039, -040).
- [ ] In a temporary repository, a branch merged by squash, by merge commit and by rebase keeps its candidate when it was up to date and loses it when it was not (-038; the comparison of two observed environments closes in DC-5).
- [ ] An update from main with no conflict carries the receipt over; one with a conflict does not (-036).
- [ ] JUnit files from Maven, Gradle and a frontend runner give the same shape; an empty one gives `could-not-measure` (-030).
- [ ] Two tasks with a file in common are shown with that file (-032; the refusal at `pick` closes in DC-6).
- [ ] The fixture project deployed by shell scripts passes with no change to the engine (-015).
- [ ] The published receipt holds no path, user name or argument (-035).

**Owner.** Agents build.
**If not met:** DC-4 may deploy to development, but nothing goes further.

**Agents:** `release-engineer`, `supply-chain-guardian`, `test-strategist`, `appsec-reviewer`.

**Depends on:** DC-2; **M94 merged** (`receipt.v1`, `lib/stacks.mjs`): its branch needs its own review first.

**Carries:** REQ-DELIV-004, -015, -030, -032, -035, -036, -038, -039, -040.

---

#### DC-4 · Deploy a pull request to development and test it there · target: unassigned

**Outcome.** By DC-4, a pull request of the pilot is built, tested end to end, deployed to development by the user's CI, tested there and marked ready to merge, with every session
closed. This is measured by pilot pull requests that reach `mergeable` with no person acting between the push and the merge, moving from **0** to **three in a row**.

**Scope.** The GitHub adapter; the generated pipeline for Spring Boot and Angular, with actions pinned by commit; end-to-end tests on a throwaway stack; deploy, observe, verify; functional tests; the check of the
forge's queue; the shell rule for outward commands; the classification of tools that can start a workflow.

**What the user configures:** the forge's environments and secrets, in the forge; the commands of each environment; a CI budget, on the platform.

**Exit criteria:**

- [ ] Three pilot pull requests in a row reach `mergeable`, and `verify-ledger` exits 0. The evidence is the three runs (-021, -034, -037).
- [ ] The end-to-end stack starts from digests and is gone after the run, also when the tests fail (-031).
- [ ] A workflow whose queue can drop a waiting run makes `check` exit 1; three candidates pushed together in the pilot are all tested, one at a time (-033).
- [ ] A deploy command that hangs in the fixture is stopped, the digest is observed, and no second deploy starts blind (-049).
- [ ] The generated pipeline calls no model and has no schedule: a test reads it (-021, -058).
- [ ] An outward command from a session is asked, and denied in a headless one (-014).
- [ ] A marker secret, a mention of everyone and markup come out of a title and a summary absent, silent and as plain text (-052).
- [ ] A change to the tenant file in a pull request does not affect that pull request's own run (-008).

**Owner.** Agents build; the maintainer creates the pilot repository, its target and its secrets.
**If not met:** the check of DC-3 stays usable by hand in any pipeline.

**Agents:** `pipeline-engineer`, `spring-engineer`, `angular-engineer`, `e2e-engineer`, `appsec-reviewer`.

**Depends on:** DC-3; the maintainer's answers 2 and 3 of ADR-0009; the fix of the queue defect.

**Carries:** REQ-DELIV-014, -021, -031, -033, -034, -037, -049, -052, -058.

---

#### DC-5 · Accept, approve, release, and come back · target: unassigned

**Outcome.** By DC-5, the pilot takes one release from the merge to production with a named person at acceptance and at production, and returns from a failed one. This is measured by the
release paths shown, moving from **0** to **six**: normal, rejected, rolled back, approval expired, hotfix, and manual production.

**Scope.** Acceptance and production on the platform's approvals; the pipeline without a production job when nothing enforces an approval; the rehearsal; rollback and halt; the hotfix.

**What the user configures:** the reviewers, on the platform; the maximum age of a rehearsal.

**Exit criteria:**

- [ ] The digests observed in the pilot's acceptance and production are equal for both components (-038), and the request showed present and new digests, tasks and the last rehearsal (-063).
- [ ] With the platform's approval in place, no production secret is reachable before it. With none, the generated pipeline has no production job; one that deploys by itself makes `check` exit 1; one a person starts by hand is reported as `manual`, exit 0 (-042).
- [ ] Every setting, file and command of Foundry is tried, and none approves or deploys to production (-042). An approval by the author is called so.
- [ ] Without a platform approval, acceptance is reported as `manual`; a move in the tracker by a named person is `stated` and opens nothing (-041). A rejected release cannot be promoted later (-041).
- [ ] An expired approval, from a recorded answer, gives `approval-expired`, and starting again repeats every check (-043).
- [ ] Without a recent rehearsal production is refused; the rehearsal job's time is recorded (-044).
- [ ] A forced failure in the pilot returns both components to their digests (-045). A forced failure of the rollback, in the fixture, halts the environment until `resume` (-046).
- [ ] A `forward-only` release without a repair path is refused (-047).
- [ ] A hotfix reaches the pilot's production from the running commit, and the next release is refused until the change is in main (-048).

**Owner.** Agents build; **the maintainer accepts, and approves each production deployment**.
**If not met:** production stays manual for everyone, and the limits page says so.

**Agents:** `release-engineer`, `sre-planner`, `runbook-author` (rollback of the pilot), `appsec-reviewer`.

**Depends on:** DC-4; the maintainer's answers 3 and 4. No plan needs to be bought: a public pilot shows the enforced path and a private fixture the manual one.

**Carries:** REQ-DELIV-041 to -048, -063.

---

#### DC-6 · From requirements to Jira, and to a developer's machine · target: unassigned

**Outcome.** By DC-6, requirements become Jira items after one confirmation, and a developer picks one with everything needed to start. This is measured by requirements of the pilot that can be
followed from the item to the production digest with one command, moving from **0** to **all of them**.

**Scope.** Creating items through Atlassian's official MCP server, under the M17 gate; the read-only Jira adapter; `pick`; reassignment; a guide and a check for the user's own Jira automation rules, which move the board.

**What the user configures:** project and state map; a read-only token's name; the automation rules, in Jira.

**Exit criteria:**

- [ ] `test/conformance.test.mjs` passes for the fixture, GitHub and Jira adapters on recorded answers (-011).
- [ ] **On the real site:** a plan of three requirements makes three assigned items; run again it makes none, after a title was edited (-026).
- [ ] **On the real site:** the board follows one pilot task by Jira's own rules, with no call from Foundry.
- [ ] `pick` creates the branch with the item's key, the worktree and the brief, and starts no model (-027). It refuses an overlap when the tenant says so (-032).
- [ ] After a reassignment the first person's worktree is refused and the second starts from the pushed commits (-028).
- [ ] With the tracker refusing every call, a release in the fixture completes and the record says what is missing (-023).
- [ ] The proposed assignee's reason is a rule or a choice, and no report groups by person (-062).
- [ ] `pick` refuses a shell that holds an environment's credential; a ticket with instructions in it changes nothing (-064).

**Owner.** Agents build; the maintainer creates the project and a read-only service account limited to it.
**If not met:** GitHub Issues is the pilot's tracker.

**Agents:** `integration-architect`, `tracker-operator`, `security-architect`.

**Depends on:** DC-2; **the Jira account**, which may be DC-0's; M63's answer on `tracker-item.v2`, or its side file; the fix of the removed search endpoint.

**Carries:** REQ-DELIV-011, -023, -026, -027, -028, -062, -064.

---

#### DC-7 · Notices in Slack and Teams, from the vendors' apps · target: unassigned

**Outcome.** By DC-7, the person who must act is told in the team's channel, with a link, by an app the vendor maintains. This is measured by the action points of a pilot release (approval waiting, run
failed, promotion refused) that appear in the channel, moving from **0** to **three of three**.

**Scope.** Two guides and a check; the wording of titles and summaries. No bot, no token and no message of Foundry's.

**What the user configures:** the vendor's app in the workspace, and the subscription the check prints.

**Exit criteria:**

- [ ] **In the real workspace:** the three action points of one pilot release appear in Slack, and the approval is given from there and read by Foundry as the platform's (-050).
- [ ] The same guide followed for Teams shows them there, or the limits page says which one does not (-053).
- [ ] A reaction or a reply changes nothing (-050). The calls of the fixture cycle hold no chat address (-051).

**Owner.** Agents write; the maintainer creates the workspace and installs the apps.
**If not met:** the forge's own e-mail and `status` tell people.

**Agents:** `slack-operator`, `ux-architect` (texts), `technical-writer`.

**Depends on:** DC-4 (DC-5 for the approval); **a Slack workspace and a Teams team**.

**Carries:** REQ-DELIV-050, -051, -053.

---

#### DC-8 · Start a project and give each task its own data · target: unassigned

**Outcome.** By DC-8, a new repository is made ready from the tenant file, and two tasks are developed at once on one machine without touching each other's data. This is measured by manual steps between
an empty repository and the first `mergeable` task, moving from **the number DC-0 found** to **a listed few, each with the reason it is a person's**.

**Scope.** `setup --plan` and `--apply` on the user's forge; branch, worktree, database and files for each task, and their removal; one complete run, with a real session, from requirement to production.

**What the user configures:** the address of a throwaway database server; the pattern of names; the spending limit.

**Exit criteria:**

- [ ] `setup --plan` writes nothing; `--apply` twice changes nothing the second time; a step that would widen a permission or need a higher plan is printed and not done (-009).
- [ ] Two tasks run their suites at the same time and neither sees the other's rows or files; `clean` removes both and keeps uncommitted work; an address not marked throwaway is refused (-029).
- [ ] **Paid, once, with a limit set before:** the full run ends in the pilot's production. Its cost is recorded with `foundry tokens`.

**Owner.** Agents build; the maintainer authorises the paid run and its limit.
**If not met:** the setup stays a set of instructions, and tasks run one at a time.

**Agents:** `github-operator`, `database-architect`, `ai-cost-controller`.

**Depends on:** DC-4 (DC-5 and DC-6 for the full run).

**Carries:** REQ-DELIV-009, -029.

---

#### DC-9 · The same rules for .NET · target: unassigned

**Outcome.** By DC-9, a .NET project uses the cycle with no change to its core. This is measured by files of the core changed for a second stack, with a target of **0**.

**Scope.** A .NET pipeline template and a reader for TRX results.

**What the user configures:** the component's stack.

**Exit criteria:**

- [ ] `git diff --stat` between the two releases shows no file of the core; the .NET fixture reaches `mergeable` (-060).

**Owner.** Agents build. **If not met:** the limits page names Java and Node only.

**Agents:** `pipeline-engineer`, `test-strategist`.

**Depends on:** DC-5; M48 for the agent that writes .NET code (the cycle itself does not need it).

**Carries:** REQ-DELIV-060.

---

#### DC-10 · The same rules on GitLab and Azure DevOps · target: unassigned

**Outcome.** By DC-10, a project on another forge gets the same refusals. This is measured by adapters that pass the conformance suite, moving from **GitHub and Jira** to those **plus GitLab and Azure DevOps**.

**Scope.** Two forge adapters, two trackers, two pipeline templates, and their plan facts.

**What the user configures:** the provider's name and its projects.

**Exit criteria:**

- [ ] The conformance suite passes for each, and what each cannot do on each plan is in its data and on the limits page (-061).
- [ ] On GitLab Free, production is reported as `manual` (-006).
- [ ] **On the real services:** one release for each reaches a production environment made for the test, enforced or manual as the plan allows.

**Owner.** Agents build; the maintainer creates the accounts.
**If not met:** the provider that fails is listed as not supported. The other can ship.

**Agents:** `pipeline-engineer`, `integration-architect`, `tracker-operator`.

**Depends on:** DC-5, DC-6; **the accounts**.

**Carries:** REQ-DELIV-061.

---

#### DC-11 · See the cycle in the desktop application · target: unassigned

**Outcome.** By DC-11, someone who does not use a terminal sees every task and release and prepares the tenant file. This is measured by the commands of the cycle whose result the application shows,
moving from **0** to **four**: `check`, `status`, `why` and `promote --check`.

**Scope.** Only the contract between the application and the cycle: the same files, the same `--json`. The application's own architecture, packaging and signing belong to its own milestone.

**What the user configures:** which local repositories to show.

**Exit criteria:**

- [ ] With the application closed, the fixture cycle completes (-055).
- [ ] The application's data for a fixture equals `foundry delivery status --json`, and no credential is in its storage (-055).
- [ ] Its approval button opens the platform's page and records nothing by itself (-042).

**Owner.** Agents build. **If not met:** the command line is the only view.

**Agents:** `ux-architect`, `accessibility-engineer`, `security-architect`.

**Depends on:** DC-2; the desktop application's own milestone.

**Carries:** REQ-DELIV-055.

**Boundary.** It is not the engine: a closed laptop must not stop a release.

---

## What waits, and for what

| Waiting for | Slices | Until then |
|---|---|---|
| The maintainer's accounts and a spending limit | DC-0, so all of them | the seven defects can be fixed |
| The result of DC-0, by the rule fixed before it | DC-1 onwards | — |
| ADR-0009 decided | DC-2 onwards | DC-1 |
| M94 reviewed and merged | DC-3 | DC-1, DC-2 |
| Pilot repository and target | DC-4, DC-5 | the fixture project with shell scripts |
| Jira site with a read-only account | DC-6 | recorded answers; GitHub Issues |
| Slack workspace, Teams team | DC-7 | the forge's e-mail, `status` |
| A limit for one paid run | DC-8, last box | the rest of DC-8 |
| GitLab and Azure DevOps accounts | DC-10 | recorded answers |
| A lawyer's answer on how long the record may keep account ids | use by a team other than the maintainer | the pilot, with the maintainer's own data |

No duration is given, except DC-0's day, which is the study's: no effort was estimated, and a date here would be invented.
