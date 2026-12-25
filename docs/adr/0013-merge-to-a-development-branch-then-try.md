# 0013. Merge to a development branch, then try, then release; approvals are given in the app

<!-- adr.v1: number + title -->

- **Status:** proposed. The directions under "Constraints" are decided; the storage, the formats and the weights are proposed here
- **Date:** 2026-12-25
- **Deciders:** maintainer
- **Decision class:** one-way door (branches, files and records in users' repositories follow it)
- **Supersedes:** — (ADR-0009, in part: the sentences listed in section 2, and no others)
- **Superseded by:** —
- **Review by:** the first trial of the whole cycle with real accounts, before the first release that has it

## Context

<!-- adr.v1: context -->

The desktop app is to lead a task from the tracker to production: import or create it, analyse it, approve the
analysis, develop, merge, publish, try, release. Its screens were approved on 2026-12-25 and building starts now.
ADR-0009 (proposed) describes the delivery without such an app. It has one long-lived branch, so work is on the main
branch before anybody has tried it; it leaves every write on the tracker and every approval to the platforms; and
nothing in it records that a person approved an analysis.

Several people can now write code for this at the same time, so three things have to be fixed first: the order of the steps, where each
fact is kept, and what the app may write with a person's account.

Constraints treated as fixed (not decided here):

- The order is: merge into a development branch, publish for trial, try, production. The main branch stays apart, and the
  app brings the development work to it when production is approved.
- Nobody approves their own work when the group has two people or more. Who works alone may, and it stays written.
- The person approves inside the app, with their own account. A platform's page is opened only when the platform asks for one more step.
- The Jira key stays on the person's computer, and the app knows only its name.
- The app creates no state or column on a tracker. A task may also exist on one computer only.
- An automatic step asks the first time, tells the person each time after, and does nothing while the app is closed.
- From ADR-0009, unchanged: the artefact that was tried is the one that is released; the user's platforms build and
  deploy; an approval that nothing enforces is never shown as enforced; no runtime dependency.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A person refuses a version in the trial → commits of refused work on the main branch = 0 | Reliability | 20 |
| D2 | An agent, a script or the page asks for an approval → approvals recorded by the app without a person's answer in a system dialog = 0, approvals called enforced that no platform enforced = 0 | Security | 25 |
| D3 | The app reads or writes Jira → places in the app's processes, files, logs and arguments that hold the key = 0 | Security | 15 |
| D4 | A platform gives no answer, or an unclear one → second writes sent without a person = 0, "done" said before reading back = 0 | Reliability | 15 |
| D5 | A colleague opens the task from a fresh clone → approved analyses, approvals and trial answers missing = 0 | Functional suitability | 10 |
| D6 | A person merges, tries and approves → other windows opened = 0, or 1 when the platform asks for one more step | Interaction capability | 10 |
| D7 | Another tracker or forge is added → files changed outside adapters and data = 0 | Flexibility | 5 |
| | | **Total** | **100** |

Performance efficiency, Compatibility, Maintainability and Safety were considered and have weight 0: no driver of this decision separates the options on them.
The weights are the architect's assumption.

## Considered options

<!-- adr.v1: options[] -->

No person-days were estimated for any option.

### Option A — Keep ADR-0009 as it is

One long-lived branch, development deployed before the merge, acceptance after it. The platforms hold the approvals and move the board. The app reads.

- **Pros:** the app writes nothing, so it can break nothing / the platform's account checks are the only ones
- **Cons:** refused work is already on the main branch / the person leaves the app at every step that matters / no place for the yes to an analysis
- **Cost:** build: none · run: the user's platforms · reverse: nothing to undo

### Option B — The app acts as the person, with the person's own programs, and the facts stay in the repository

A development branch beside the main one. The app writes through the person's `gh`, `git` and a small program for Jira, each write shown
before and read back after. Approvals and trial answers are small files in the project's repository.

- **Pros:** the whole task in one window / the facts follow the repository, on every forge / no account, token or service of ours
- **Cons:** the app gains the power to do damage, with the person's rights / a file in a repository can be written by anybody who may push
- **Cost:** build: largest after D · run: nothing beyond the user's platforms · reverse: remove the parts; the files stay readable, and option C is what is left

### Option C — Two branches, and every yes on the platform's own pages

The analysis is a pull request and its approval a review; the trial is an approval on an environment. The app shows the state and opens the pages.

- **Pros:** each yes is tied to an account that the platform checked / the app needs no right to write
- **Cons:** depends on the plan: a private repository without required reviewers has nothing to approve on / three pages of another site for one task / an answer for each point of a trial has no place
- **Cost:** build: small · run: the user's plans · reverse: nothing of ours in the repository

### Option D — An integration of our own, with its own tokens and a store of approvals

The app signs in to GitHub and Jira as an application, keeps the tokens and a database of decisions, on the computer or on a server.

- **Pros:** one mechanism for every platform / finer rights than those of the person
- **Cons:** the app holds credentials, which a constraint forbids / a store outside the repository is lost with the computer, or has to be hosted
- **Cost:** build: largest · run: a server, or no sharing · reverse: move everybody's approvals out

## Scoring

| Driver | Weight | A | B | C | D |
|---|---|---|---|---|---|
| D1 refused work off the main branch | 20 | 1 | 4 | 4 | 4 |
| D2 only a person approves | 25 | 4 | 3 | 4 | 2 |
| D3 the key stays outside | 15 | 4 | 3 | 4 | 1 |
| D4 unclear answers | 15 | 5 | 3 | 4 | 3 |
| D5 facts on a fresh clone | 10 | 3 | 4 | 3 | 3 |
| D6 one window | 10 | 0 | 4 | 1 | 4 |
| D7 other platforms | 5 | 3 | 3 | 1 | 2 |
| **Weighted total** | **100** | **300** | **340** | **345** | **270** |

Evidence for each 4 and 5: D1/B, C, D: a reference is updated only as a fast-forward unless forced (S3) · D2/A, C: reviewers of an environment (S2) ·
D3/A, C: the app starts no Jira program · D4/A: no write exists; D4/C: the platform's page shows its own result · D5/B: the facts are files of the clone ·
D6/B, D: merge, dispatch and approval are documented calls (S1, S4, S5).

**B and C are level (340 and 345), and the numbers do not choose between them.** What chooses is D6: one window for the whole task. That is
a choice of values and not a technical one, and it was made by the decider. With D6 at 0, C is the better option.

**Sensitivity.** With the weights of D1 and D2 exchanged, B and C are equal (345). Taking one point from every score without evidence leaves A 285, B 280, C 335: **the lead of
B rests on three things not yet proven**, that no approval passes without the dialog, that the key never enters the app, and that an unclear answer is never repeated. They are the first tests of the slices
that build them ([plan](../requirements/app-tasks-plan.md)), and this record stays `proposed` until they pass.

## Decision outcome

<!-- adr.v1: decision -->

We will merge approved work into a development branch, try the version built from it, and move the main branch to exactly the commit that was tried when a person approves production, with
every write made by the app in the person's name through the person's own programs, because this keeps refused work off the main branch and the whole task in one window.

Option C remains the way out: every step keeps a button that opens the platform's page, and removing the writing parts of the app leaves exactly that.

### 1. The order

```mermaid
flowchart LR
  a[Analysis approved] --> b[Work on its own branch]
  b -->|checks passed, a person merges| c[Development branch]
  c -->|built once| d[Trial environment]
  d -->|no| b
  d -->|yes| e[Approval of production]
  e -->|main moves to the commit that was tried| f[Main branch]
  e -->|the same artefact| g[Production]
```

- **The version is built once,** from a commit of the development branch, and its digests go to the trial and then to production. The rule of ADR-0009 on the source tree stays.
- **The main branch moves by fast-forward only,** to the commit of the version that was accepted, and never to the tip of the development branch, which may hold newer work. Without a merge there is no
  new commit, no new tree and no second build. This answers the objection of ADR-0009, section 7, to branches for environments.
- **The app checks that the move is possible before it sends the approval.** When the main branch has a commit that the development branch lacks, such as a hotfix, approval is refused with that reason: the hotfix
  is brought into the development branch, and the new version is tried.
- **When a protection refuses the direct move,** the app opens a pull request from a reference on that commit. After its merge the tree must equal the one that was tried, or the app says that it does not.
- **If the move fails after the approval was read back,** the release goes on, the page says that the main branch is behind, and offers only that move. The next approval waits for it.
- The main branch therefore says what was last *approved*. What *runs* is in the delivery record, as before.
- **A no** closes that version for ever. Its work stays on the development branch and is corrected there, or taken out by another change. Other tasks in the same version stop with it, and the page names them before the person confirms.
- **With one environment** publishing is production: it needs the approval of production, the trial follows, and a yes ends the task.
- A project that names no development branch keeps the order of ADR-0009. The branch is a value in the project's delivery file, not a switch of the app.

### 2. What this changes in ADR-0009

| Section of ADR-0009 | It says | Now |
|---|---|---|
| 1, "Review, merge" | the forge and a person | the same person, also from the app, which sends the merge in their name |
| 1, "Item, priority, assignee, board column" | Emberdoor reads | the *pipeline* still only reads. The app writes, from a person's button or from a rule that the group switched on |
| 1, "Approval" | Emberdoor reads it | the app may send it to the forge as the person. What counts is still what the forge answers |
| 3, "Acceptance" | the merge, on the main branch | the merge, on the development branch |
| 4, before `mergeable` | deployed and tested in development first | needed only where the project has an environment that is filled before the merge. Otherwise the checks of the pull request are enough |
| 4, "Analysis is the work between `planned` and `assigned`" | no state | the same place, now with two states, `in_analysis` and `analysis_ready`. In a project that has `.emberdoor/tasks.json`, `assigned` needs an approved analysis as well as an assignee. Taking a task before that sets the person on the tracker and does not start development |
| 4, "branch with the key exists" | starts development | the branch of an analysis carries the key too, and must not count |
| 5, acceptance | on the platform, or manual | also by an answer given in the app, which is a fact the engine reads. It is `stated` |
| 7, "one long-lived code branch" | the main one | two, where the project says so |

**What stays:** a state is computed from facts and never set by a request; the pipeline holds no token of tracker or chat; the
record is append-only and written without force; an acceptance that is only stated never opens production; without an approval on the platform, production is manual.

### 3. Where each fact is kept

| Fact | Where | Written by | Seen by |
|---|---|---|---|
| A task | its platform. The app keeps a reading copy in its own data folder, outside git | the platform | who may see it there |
| A task on this computer only | the app's data folder, marked, with a key that begins with `LOCAL-`. Its analysis is in the repository on this computer and is not pushed | the app | this person, until it is sent to the platform. Another person can approve it only after that |
| The analysis | `docs/tasks/<key>/`, one file, `analisi.md` or `analysis.md` by the project's language; its versions are its commits, on a branch of its own until development starts from it | the app or an agent | the group |
| The approval of an analysis | `docs/tasks/<key>/approvals/<n>.json`, one file for each answer, on the same branch | the app | the group |
| Answers of a trial, and the yes or no | `decisions/<release>/<id>.json` on the branch of the delivery record. Never beside the code: a commit there would change the version just tried | the app | the group |
| Notes and pictures of a trial | the app's data folder. Sent only as ticked in the confirmation; deleted 30 days after the end of the task | the app | this person, until sent |
| The approval of production | the forge. A copy of what it answered goes into the record | the forge | the group |
| Rules, limits, who approves analyses | `.emberdoor/tasks.json`, read from the main branch | a person, after seeing the difference | the group |
| How the steps match the tracker's states | `.emberdoor/tracker.json`, and nowhere else | a person, after seeing the difference | the group |
| Who did what, for each write | the history of the task, in the app's data folder | the app | this person |

`delivery-step.v1` names only the engine as its actor and has no place for a person's word. Adding a person there would make a state something that is *set*. So a person's answer is a file of its own, `approval.v1`, that the
engine reads as it reads a test result, and the step stays as it is.

**What an approval names.** The version, the SHA-256 of the analysis as git stores it (not as the disk holds it, where line endings can differ), and that of the task's text when it was read. When either differs from the present one the approval
has lapsed, and the page says what changed. Nothing deletes an approval: a withdrawal is one more file, with its reason.

### 4. Who may approve

- **Who is on the list,** and nobody else: `approvers.analysis` in `.emberdoor/tasks.json`; for the trial and for production the approvers of the environment in the delivery file. A list that is missing or empty means nobody, never anybody.
- **Lists are read from the main branch,** so a change of a list counts only after it went through an approval itself. The first ones are put there when the project is set up.
- **Own work** is an analysis that the person asked for or edited by hand, or a version with a commit of theirs.
- **The group** is every account in those lists and in `members`, plus every account that worked on this task. Two or more: own work cannot be approved. Exactly one: it can, and the file, the history and the page say "approved by its author".
  Counting who really worked means that a list with one name does not make a group of one.
- **For the trial** the author's yes is marked as theirs and not refused: the rule above is about analyses and production.

| Yes to | Who holds it | Said on the page |
|---|---|---|
| An analysis | the app and the start of development refuse without it. Who can push can write the file | "Not enforced: written in the repository" |
| A trial | the same | "Not enforced", unless the trial environment has reviewers on the forge |
| Production, where the forge has required reviewers | **the forge**, against the account; it can also forbid that who started the deployment approves it (S2) | "Approved on GitHub", after reading it back |
| Production elsewhere | nobody | "Only written": a person publishes with their own means |

**How a yes is given.** The page asks; the main process reads the facts again, opens a dialog of the operating system whose default is Cancel, compares the facts once more after the answer, writes, and reads back.
The function that decides is given to that one service and to no command. No agent, no rule and no command line can give one of the three answers.

**What this cannot stop.** A program that runs as the same person, an agent with a shell included, can use that person's `gh` or push a file. For production the forge's rule against self-approval and a second person are
the protection, and the page recommends both. Emberdoor's own gate must refuse those calls in its sessions; text matching is not a security boundary, and the threat model says so.

### 5. What the app may write

| On | The app may | Never |
|---|---|---|
| Jira | move an item through a transition that Jira offers; set the assignee; create an item; add a comment that was shown | create or rename states, change workflows, edit or delete somebody's text, delete an item |
| GitHub issues and Projects | create an issue, add it to a Project, set its Status, set the assignee, comment, close | create a Status value, change a Project's fields, delete |
| GitHub, the code | push a new branch or a commit on the task's own branches; open a pull request; ask for a review; merge *that* commit (S1); fast-forward the main branch (S3); delete the task's branch when chosen; start the project's own deployment workflow (S5); answer a waiting approval (S4) | force a push, bypass a protection, change protections, people or secrets |

Every write follows one path, and there is no other in the app: *what is there now → what will be there → the yes → one call → reading back → history*. It names the account. "Done" is said only when the value read back is the one that was sent.
Without a clear answer the page says "not known", the only button is "read again", and nothing is sent twice. A change made of several calls says which ones succeeded and repeats only the missing one.

**Automatic steps.** Moving a state may be switched on for the group in `.emberdoor/tasks.json`; a person may be stricter for themselves and never looser. The first time in a project is asked all the same. An error or an unclear answer sets that step back
to "ask me" for that task. Approving an analysis, accepting a trial, approving production, and publishing where there is one environment, have no such setting.

### 6. The Jira key

| Way | The app's main process holds the value | Verdict |
|---|---|---|
| The app reads the key and gives it to the program in its environment | yes, for a moment | refused by D3 |
| The app stores the key encrypted | yes | refused by D3 |
| **A separate program is given only the key's name, and finds the value itself** | no | **chosen** |
| Atlassian's own command line, which keeps its own sign-in (S7) | no | possible later as another adapter; it asks the person to install one more program |

The program belongs to the PMO plugin, runs with the person's Node.js, and is started by its full path like the other programs of the plugins. The name is one of two kinds: `store:<name>`, read from the system's own store of
credentials with the system's own tool, or `env:<NAME>`, which the program asks of the person's login shell itself. The value is never an argument, never printed, never in an error, and goes only to the site named in the project's file, over https, without following redirects.
The person puts it in the store from their own terminal, where the system's tool asks for it unseen; the app shows that command and nothing else. On macOS `security add-generic-password` with `-w` at the end asks for it (S8). **For Windows no way is chosen yet.**

What stays possible: a program that runs as the same person can read the same store.

## Consequences

<!-- adr.v1: consequences -->

**Positive**

- Refused work never reaches the main branch, and what is released is the commit that was tried (D1).
- A colleague with a clone sees the analysis, who approved which version, and how the trial went, on any forge (D5).
- Merging, trying and approving happen in one window (D6), with the platform's own rule still deciding production where it has one.

**Negative**

- We accept Security at "a dialog and a file" for the yes to an analysis and to a trial, in exchange for Interaction capability at one window for the whole task. Option C would tie each yes to an account checked by the platform.
- One refused task holds back every other task in the same version until it is corrected or taken out.
- Two long-lived branches need care: a hotfix has to come back to the development branch before the next release.
- A change of the approvers reaches the main branch only with an approved release or a pull request of its own.
- The app now has to be trusted with a person's rights on their platforms. It had none until today.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| A program of the same person approves | an approval on the forge with no entry in the app's history | a second person, the forge's rule against self-approval, Emberdoor's gate in its sessions | maintainer |
| The main branch is moved to a commit nobody tried | tree of main ≠ tree of the accepted version, checked after each move | the app names the commit; fast-forward only | delivery slices |
| Personal data in a trial note reaches a tracker | the confirmation lists each text and picture; pictures start unticked | the record has no field for free text of a trial | trial slice |
| The delivery contracts change while they are corrected on a branch | the contract test of the app fails | the slices that need them wait for that branch | plan |

## Fitness function

```bash
npm --prefix desktop test
```

It must fail when a second place writes on a platform or reads the function that decides, when a write has no reading back, when a key of a stand-in Jira is found in an argument, message, file or log of the app, when an own-work
approval passes in a group of two, or when the main branch would move to another commit than the accepted one. Today it checks the first of these only for the example cycle (`wiring.test.mjs`); each other check arrives with its slice, before the code it guards.

## Validation

- **We were right if:** in the trial with real accounts no person needs a platform's page for a merge, a trial or an approval, and the tree on the main branch equals the accepted one after every release.
- **We were wrong if:** people approve on the platform's pages anyway in more than half of the releases, or a refused task blocks a version for longer than the work it stopped.
- **Exit path if we are wrong:** switch the writing parts off, which leaves option C; the files in the repository remain readable without the app.

## Sources

Read on 2026-12-25.

| Id | What it supports | Where |
|---|---|---|
| S1 | a merge can name the commit that the pull request's head must match | <https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request> |
| S2 | required reviewers of an environment, and preventing self-review | <https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments> |
| S3 | a reference is updated as a fast-forward unless `force` is set | <https://docs.github.com/en/rest/git/refs#update-a-reference> |
| S4 | a required reviewer approves or rejects a waiting deployment through the interface for programs | <https://docs.github.com/en/rest/actions/workflow-runs#review-pending-deployments-for-a-workflow-run> |
| S5 | starting a workflow by hand through the same interface | <https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event> |
| S6 | reading and updating the items of a Project; the update of a *user's* Project does not work with fine-grained tokens | <https://docs.github.com/en/rest/projects/items> |
| S7 | Atlassian's command line | <https://developer.atlassian.com/cloud/acli/guides/introduction/> |
| S8 | `-w` at the end asks for the password | the manual page `security(1)` of macOS |

**Not proven:** that `current_user_can_approve` and the answer to a waiting deployment behave as documented for a person signed in to `gh`; no run was waiting when this was written. Which transitions Jira offers to a given account.
