# 0009. Let the user's platforms run the delivery; Emberdoor keeps one record and refuses untested promotions

<!-- adr.v1: number + title -->

- **Status:** proposed
- **Date:** 2026-12-24
- **Deciders:** maintainer (not yet decided; the constraints below were accepted on 2026-12-24, the architecture was not)
- **Decision class:** one-way door (the tenant file, the layout of the record and the state names become things users' repositories contain)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the end of the closing trial (M163 by script, M164 with real accounts), before the first release of the cycle that is not experimental
- **Reviewed:** on 2026-12-31 an agent in the role `solution-architect`, which wrote neither, judged two designs of this record as they were in commit `34c306f3e`: how the pipeline fetches Emberdoor (section 2), and `resume` (section 11).
  Both stand, with ten changes, R1 to R10, which are marked where they are made. The same reviewer read R1 to R9 again on the same day, in the text and in the code of commit `4d0978ee6`, and found R10, which completes R6
- **Contracts of an experimental release:** decided by the maintainer on 2026-12-31 (relayed by the coordinator), as the reviewer recommended. `tenant.v2` is frozen. `delivery-step.v1` and `promotion.v1` are marked `[experimental]` and may change until M163 and M164 are done and the cycle has had a first real use, whichever comes later; whoever tries it may have to start a record again. The exception to the rule on published contracts is in `AUTHORING.md` section 4, and `scripts/validate-assets.mjs` accepts a change only in a schema with the mark
- **Building before the decision:** on 2026-12-24 the maintainer said "develop everything, at the end we do the tests" (relayed by the coordinator, who read it as leave to build on this record now). On 2026-12-31 the maintainer allowed a release before the trial, as experimental and off until the user turns it on (D-next). That is not an acceptance: the status stays `proposed`, and the formats marked experimental can change (see the line above; `ROADMAP.md` D132, Q192)

Number 0008 is taken by a record on branch `wave1/m95`, not merged when this was written. A first draft
of this record proposed an engine that moved the board, sent messages and deployed.
The maintainer excluded it the same day: Emberdoor provides the integration only (A10), and moves no task and sends no message
itself (A11, `ROADMAP.md` D134). It stays here as option B.

## Context

<!-- adr.v1: context -->

Emberdoor can describe almost every phase of a delivery and joins none of them. The inventory in
[`delivery-cycle.md`](../requirements/delivery-cycle.md) finds instructions and templates, one session
script that ends when the session closes (`plugins/emberdoor-core/workflows/feature-delivery.js`), and no
program that knows whether the artefact going to production is the one that was tested.

On 2026-12-24 the maintainer accepted an end-to-end cycle, from the tracker to production, that goes on
with no session open. The same day two things narrowed it. The market study
([`delivery-system.md`](../research/delivery-system.md) §3) found that the user's platforms already start work from a ticket, move
the board, notify the chat, hold production for an approval and queue deployments. And the maintainer
decided that Emberdoor provides only the integration, at the user's own cost (A10). What is left to
decide is what Emberdoor itself holds, where, and which rule it applies. The 65 requirements in force are in
`REQ-DELIV-001` to `-068`; the contracts are in [`delivery-cycle-contracts.md`](../requirements/delivery-cycle-contracts.md).

Constraints treated as fixed (not decided here):

- The eleven decisions A1 to A11 of the maintainer (`delivery-cycle.md`, "What was asked").
- No runtime dependency: Node's standard library only (fact-0002).
- Emberdoor never widens permissions (fact-0025). A headless session turns "ask" into a denial (fact-0021).
- Published contracts are never edited (fact-0003), and only schemas in the kernel's directory are validated (fact-0015).
- D51 and D81: an agent stops before an outward, paid, irreversible or regulated action; a pre-authorisation covers one run.
- Plan limits of the forges: `delivery-cycle.md`, sources S1, S5, S6, S12, S13.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | All sessions are closed after a push → the release still advances: steps lost = 0, measured by a fixture cycle with no Claude process | Reliability | 25 |
| D2 | An attacker takes the job where Emberdoor runs → credentials able to write to tracker, chat, registry or an environment = 0; tenants reached ≤ 1 | Security | 20 |
| D3 | A project uses another tracker, forge or target → files changed outside adapters and data = 0 | Flexibility | 20 |
| D4 | A small team installs it → services to host = 0, features of its platforms duplicated = 0 | Maintainability | 15 |
| D5 | A person must act → time until they are told ≤ 2 minutes | Performance efficiency | 10 |
| D6 | Someone asks why a digest is in production → steps with no recorded evidence = 0 | Security (accountability) | 10 |
| | | **Total** | **100** |

## Considered options

<!-- adr.v1: options[] -->

No person-days were estimated for any option.

### Option A — Keep the session-driven workflow and extend it (what exists)

`feature-delivery.js` gains steps for tracker, chat and deployment. A person starts it; the M17 gate asks before each outward call.

- **Pros:** exists; every outward MCP call already passes a tested gate; nothing to install in CI.
- **Cons:** a closed laptop stops the release; environment credentials must reach a developer's machine; a session would deploy, which A5 forbids.
- **Cost:** build smallest · run: model use for every step, paid by the user · reverse: nothing to undo.

### Option B — An engine in the project's CI that does everything (first draft)

A program with a queue of effects moves the item, posts messages, reminds approvers, queues environments and starts deployments.

- **Pros:** one behaviour on every platform; works where a vendor's integration is missing.
- **Cons:** rebuilds five things the platforms offer, against A10; needs write tokens for tracker and chat in CI; needs a schedule that spends the user's CI minutes; needs a standing permission that D81 does not foresee.
- **Cost:** build large · run: up to 1,440 extra runs a month at one every 30 minutes · reverse: delete a workflow and a branch.

### Option C — A hosted control plane

A service with a webhook address, a queue and a database serves all tenants.

- **Pros:** seconds of latency; one view over all projects.
- **Cons:** Emberdoor would host and pay, and hold the credentials of every tenant: against A7 and A10.
- **Cost:** build largest · run: a server, a database and on-call · reverse: migrate every tenant's history out.

### Option D — Only the vendors' integrations, set up by Emberdoor's instructions

Jira automation, the GitHub apps for Jira, Slack and Teams, forge environments. No program of ours.

- **Pros:** maintained by the vendors; the least code; nothing to break.
- **Cons:** nothing compares the digest with what was tested; the evidence stays in four places; what a plan does not enforce is found at the first release.
- **Cost:** build smallest after A · run: the user's plans · reverse: nothing of ours to undo.

### Option E — The vendors' integrations, plus a record and a rule (proposed)

As D, and Emberdoor adds one step to the user's own pipeline. The step reads facts, writes them to a branch of the project's
repository and answers one question: may these digests go to this environment? It also checks the configuration and the plans before the start.

- **Pros:** the platforms do what they are good at; in CI Emberdoor needs only read access to everything outside the project's own repository; the refusal is the same on every platform.
- **Cons:** depends on the vendors' integrations and their gaps; a git branch is not a database; the user must connect several things.
- **Cost:** build medium · run: seconds in jobs that run anyway · reverse: delete the step and the branch.

## Scoring

| Driver | Weight | A | B | C | D | E |
|---|---|---|---|---|---|---|
| D1 survives a closed session | 25 | 0 | 4 | 4 | 4 | 4 |
| D2 credentials at risk | 20 | 4 | 3 | 1 | 4 | 3 |
| D3 neutrality | 20 | 3 | 3 | 3 | 1 | 3 |
| D4 nothing hosted or duplicated | 15 | 4 | 1 | 0 | 5 | 4 |
| D5 the person is told | 10 | 1 | 2 | 3 | 4 | 4 |
| D6 evidence | 10 | 2 | 4 | 3 | 1 | 4 |
| **Weighted total** | **100** | **230** | **295** | **240** | **325** | **360** |

Evidence for each 4 and 5: D1/B to E: CI, servers and vendor apps run without a session (S7) · D2/A: the M17 gate and its
tests; D2/D: environment secrets stay behind the platform's approval (S1), and no program of ours runs ·
D4/A, D, E: nothing to host, study §3.3 · D5/D, E: approval notices in the vendors' apps (S27, S28) · D6/B, E: a second
non-forced push is refused, so no step is overwritten (S23).

**Corrected after a review on 2026-12-24.** D2/E was 4, with the reason "our step holds no write token". That was wrong: the step
writes the record to the project's repository, and on GitHub the right it needs (*contents: write*) covers the repository and not one branch. E is 3 and its
total goes from 380 to 360. B keeps its 3, which flatters it: it would also hold tokens for the tracker and the chat.

**Sensitivity:** E leads D by 35 points, and all of it comes from D3 and D6: without those two drivers D scores 295 and E 260. **If one
record and one rule across platforms are worth nothing to users, option D is better, and cheaper.** M164 tests exactly that.
Capping every score at 3 keeps E first: E 300, B 260, D 240, C 215, A 195. So does removing D1: E 260, A 230, D 225, B 195, C 140.

## Decision outcome

<!-- adr.v1: decision -->

We will let the user's own platforms run the delivery, and add one step to their pipeline that keeps an
append-only record on a branch of the project's repository and refuses a promotion whose artefact, tests,
receipt or rehearsal do not match, because that is the part no platform read offers. It needs no
service, no cost of ours, and no token for the tracker, the chat, the registry or an environment. It does need to write to the project's
own repository.

Option D stays the fallback: removing the step leaves exactly that.

### 1. Who does what

| Work | Done by | Emberdoor |
|---|---|---|
| Item, priority, assignee, board column | the tracker and its automation (S25) | reads; checks that the rules exist |
| Link between item and code | the vendor's app, through the item's key in branch and pull request (S26) | names the branch with the key |
| Starting work | a person, or the platform's agent | `pick`: branch, worktree, brief |
| Review, merge | the forge and a person | a required check, `emberdoor/delivery` |
| Build, tests, deployment, rollback | the user's CI, running the user's commands | generates the pipeline; reads the results |
| One deployment at a time | the forge's queue (S3) | checks that no waiting run can be dropped |
| Approval | the forge's environment | reads it. Where there is none: `manual` |
| Notices to people | the vendors' apps for Slack and Teams (S27, S28) | writes run titles that say what to do |
| What was tested, by whom, and where it runs | nobody, across vendors | **the record** |
| May this go there? | nobody, against the evidence | **the rule** |
| What must not leave a developer's machine | nobody before the push | **the gates** (M17, M94, `pick`) |

### 2. The step

`emberdoor delivery reconcile` reads the present facts for one commit, task or release, computes the next states as a pure
function, and pushes the new entries without force. If the push is refused it fetches and recomputes, up to 5 times, then
exits 2. `emberdoor delivery promote --check <environment>` reconciles first and then answers: exit 0 allowed, 1 refused, 2 could
not measure. The pipeline stops on 1 and 2.

It runs inside jobs that exist anyway: after the build, after the functional tests, before and after each deployment. There is
no schedule by default, because it would spend the user's minutes (REQ-DELIV-058).

**A job of the record names its task or its release (R9).** A run that names nothing looks at everything that is open, and one red test of anybody ends it with 1. So no job waits for such a run:
the job that others wait for runs `reconcile --branch` or `--release` first, and only that decides how it ends. The rest of the record is brought up to date by a second step whose end counts for nothing.
A red task then stops its own way, and no other change, release or hotfix.

**The least permission.** The job that writes the record is separate from build and test, and runs no code of the pull request: it reads git objects
and results. It has the right to write to this repository, and no other token. On GitHub that is *contents: write*, plus the right to set a
check if the check is not simply the job's own result. That right reaches every branch without protection. So whoever takes this job could write to them,
and `check` reports a main branch that is not protected. Dependencies of the project are installed and run in build and test, never in this job.

**How the step gets there.** The plugin is installed by Claude Code on a person's machine, not on a CI runner. The pipeline must fetch Emberdoor itself, at one exact version.

| Way | For | Against |
|---|---|---|
| **A copy committed in the project**, with the commit it comes from and the hash of each file | works on every forge and with no network; an update is a pull request that shows every line | many files of ours in the user's repository; a pull request could change the copy, so it must be read from the main branch, like the tenant file (REQ-DELIV-008) |
| **An action pinned by commit** | short; the usual way on GitHub | GitHub only, so GitLab and Azure DevOps need another; an organisation can forbid actions from outside |
| **Fetching Emberdoor's public repository at one commit**, then running it with Node | the same two lines on every forge; git names a commit by the hash of its content, so another content cannot answer to that name | needs the network and the public repository at every run |

**Proposed: the third.** The pipeline holds the full commit, never a tag or a branch;
what was fetched is compared with it before it runs, and a difference stops the pipeline with exit 2. The runner needs git and Node, and no Claude Code.
The choice is settled in M155, before the first pipeline is generated for anyone, because changing it later means changing every user's pipeline.

**What the pin protects from, and what it does not (R3).** It protects from a change upstream: nobody can put other code behind that commit. It does **not** protect from who can push a branch to this repository. The platform runs
the pipeline file of the commit or ref of the event ([GitHub](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflows), read by the reviewer on 2026-12-31), so a pull request that changes the pin runs with its own pin before anybody merges it,
also in the job that writes the record. That job is as trustworthy as every person who can push. Accepted for the first release: forks are left out, and who can push a branch can usually push to the record too. The next step, when a rule of the platform lets
only the pipeline write the record, is two files: the build runs from the change, and the job of the record starts after it from the default branch (`workflow_run` on GitHub; the other platforms were not looked at).

**Only a published version (R4).** `pipeline --at` accepts a commit only when the public repository has a release for it that is neither a draft nor a trial, and prints the name of that version beside the commit. Otherwise, or when nobody can say, it ends with exit 2.
It asks with no credential and sends nothing of the project.

**Another address (R5).** `pipeline --address <address>` names a mirror, for a runner that cannot reach the public repository. The comparison with the commit makes that safe. The committed copy of the table is **not built**.
The permanent address has to be settled before the first pipeline is given to anyone, because every job holds it.

An event only says where to look. Its content is never taken as the fact, so a duplicated, late or lost event is harmless.

### 3. How the cycle starts and goes on

| Moment | What starts it |
|---|---|
| An item is assigned | the tracker tells the person. With a vendor's agent, the platform starts it, at the user's cost |
| Work begins | the developer runs `pick`, or the vendor's agent opens a branch |
| Build, tests, development | the forge's event for the pull request |
| Acceptance | the forge's event for a published release (R1) |
| Production | the same event, and then the platform's approval of the waiting job; or a person, by hand, when production is `manual` |

After the push nothing needs a session (A5). Changes made only in the tracker, such as a new assignee, are read at the next run or `pick`.

### 4. The states of a task

A state is **computed** from facts, never set by a request.

```mermaid
stateDiagram-v2
  [*] --> planned
  planned --> assigned: assignee set and item ready
  assigned --> in_development: branch with the key exists
  in_development --> in_verification: pull request open
  in_verification --> in_development: unit or end-to-end red
  in_verification --> dev_queued: candidate built, tests green, receipt matches
  dev_queued --> in_functional_test: digest observed in development
  dev_queued --> in_development: deployment failed
  in_functional_test --> in_development: tests failed
  in_functional_test --> mergeable: tests passed on the observed digest
  mergeable --> in_verification: new commit, main moved and the tree differs, or its tests ran again and failed
  mergeable --> merged: merged on the forge
  merged --> in_release: a release contains it
  in_release --> delivered: the release is live
  in_release --> replaced: it is live, and a person says that another task took the place of this one
  in_release --> merged: the release was superseded, expired or rolled back
  in_release --> in_development: the release was rejected
  delivered --> [*]
  replaced --> [*]
```

- **`blocked`** (read from the tracker) and **`cancelled`** can come from any state before `merged`.
- **Reassignment is not a state.** It raises the task's assignment number; a worktree picked under an old number is refused (REQ-DELIV-028).
- Analysis is the work between `planned` and `assigned`: the requirement and its criteria exist.
- When two transitions are possible at once, the recompute writes each step in order, so the history has no jump.

### 5. The states of a release

```mermaid
stateDiagram-v2
  [*] --> cut
  cut --> in_acceptance: digests chosen by source tree, deployed, observed, tests passed
  cut --> rejected: deploy or tests failed, or somebody rejects
  in_acceptance --> cut: displaced by a hotfix
  in_acceptance --> accepted: a named person accepts, on the platform or, when acceptance is manual, by a word that is only stated
  in_acceptance --> rejected: somebody rejects, or a test fails
  accepted --> awaiting_approval: rollback rehearsed, promotion allowed
  accepted --> rejected: somebody rejects, or a test of acceptance fails
  awaiting_approval --> approval_expired: the platform's limit passed
  approval_expired --> awaiting_approval: started again, all checks repeated
  approval_expired --> rejected: somebody rejects, or a test of acceptance fails
  awaiting_approval --> rejected: approval refused, somebody rejects, or a test of acceptance fails
  awaiting_approval --> deploying: approved on the platform, or done by hand
  deploying --> verifying: new digest observed
  deploying --> rolling_back: failed, or old or mixed digests observed
  verifying --> live: checks passed for the observation time
  verifying --> rolling_back: checks failed
  rolling_back --> rolled_back: previous digest observed
  rolling_back --> rollback_failed: failed or unknown
  rollback_failed --> rolled_back: a person resumes, and the previous digests are there
  rollback_failed --> verifying: a person resumes, and the digests of the release are there, whole
  live --> [*]
  rolled_back --> [*]
  rejected --> [*]
```

- **A yes opens one step:** the one of the environment it names, given by a named account after what it approves was there. Where the delivery
  file says that the platform holds the job, only the platform's own answer counts.
- **Who may approve is read for each environment,** in the `approvers` of `environment.v1`. A list that is missing, empty or unreadable means nobody: no yes counts there, not even an enforced one,
  nobody may confirm for production, and `reconcile` ends with exit 2 and the reason. It never means anybody. No command writes the list or a confirmation, and an agent must not sign either.
  **"An agent never confirms" holds only where the platform enforces it:** when every change of the delivery file on the default branch needs the review of a person whom production lists, and nobody can go around that. Without such a rule, whoever can write to the branch can write an entry, an agent too, and an agent that works
  with the account of a listed person is that person for the platform. So a confirmation counts only while `reconcile` sees the rule. Not seen, or not enforced, is "not measured", exit 2, for the task; `check` reads no such rule yet and answers exit 2 for a file with a confirmation. What is read is the rule of today, not the one when the entry was merged. While it is not seen, every run that names nothing looks again at the finished tasks that rest on a confirmation, and their `success` becomes `pending`, also when the platform only failed to answer once: each task then has to be named to get it back. `status` asks no platform, so it shows the recorded words and says that it did not look at the rule. When the rule is seen, that costs one question for the whole run. A run that names a task or a release looks only at that, so its exit code does not depend on another task. The scheduled run is the one that names nothing.
- **A manual acceptance waits for a person too.** Tests alone accept nothing. A word that was only stated counts when it comes from an account that the
  environment lists, and it is marked `stated`. It never opens production: `status` says so, and the promotion answers "evidence complete, acceptance not enforced" (REQ-DELIV-041).
- **A no closes** from the cut until production is being changed, whenever it was given and whoever gave it. In the same second as a yes, it wins.
- **Tested** means that every kind of test the environment names is there and passed: `functional` and `commands.verify`. One that names none never counts.
- **Every result is recorded once,** the first time a run of `reconcile` sees it: whatever it says, however late it came, whether the steps could be written or not, for tasks and releases alike.
  One result is one kind of test in one attempt of a run. It has a file of its own beside the steps, named after its content, so two runs that see it write the same file. It is no step: it changes no state.
- **One rule decides what the results allow.** A release does not become `live`, and a task does not become `mergeable` or go further, while the record holds a result that the platform no longer gives as it was,
  or one that is not good and that no later complete run made up for. A complete run is a pass that ran at least one test and skipped none, of the same kind in the same environment: for a release on the same
  digests, for a task on the same commit or a later one of its change. The answer is exit 1 for a red result and exit 2 for the others. Exit 1 says that a test is red, also of a task somebody still works on, and not that the command failed. A kind of test that the delivery file does not name counts too. For a release, a result on wholly other
  digests is about another build, and one without digests counts.
- **A pass on another change of the same task counts only when the facts show that it ran on code that holds what the result was about:** after that change was merged, on a later merge or on a source tree given from the merge on.
  Two trees in the second of the merge show nothing, and neither does a pass with no known tree. Nothing of a change that was closed without a merge goes on, so there a later commit is enough. For a result on a commit that nobody knows, the pass has to hold the last commit of every change.
- **The results of a release count for its tasks too,** for the last step only: a task is written `in_release`, because that is so, and does not become `delivered` while a result stands against its release.
- **A newer release can deliver a task whose release went wrong in production.** It has to be live with nothing against it by the rule above, and to hold every merged change of the task. The earliest live release for which both are true
  delivers the task, also when a later one goes wrong. While there is none, the results of one release count: of the latest live one that holds the changes or may hold them, or else of the first one that was live with the task. What stands against the old release stays with the old release, exit code included, and
  `status` and `reconcile` show it in the history of the task: "release 1.5.0 failed verify in production; delivered with release 1.5.1". A release that is live but cannot be judged is exit 2.
- **A change that is merged later is part of the task too.** Each release is asked for all the merged changes that are known at the time of the look, so also for one that was merged after that release was live. While one is missing, the task does not become `delivered`, and `reconcile` names the change and the release.
  A task that was recorded as `delivered` before that merge keeps its step, because the record is history. Its exit code and its check are the same as if nobody had looked before. When nothing went wrong in the first release, the task only waits for the next one, with exit 0.
- **That a release holds a change is proven with git,** not with the list of items of the platform. The merge has to be in the history of the commit of the release, and everything that the change did has to stand: each line as it was written, each name and mode of a file, and nothing that it took out may be there again at its place.
  Lines that it took out and that are back at another place of the file are not looked for.
  Only another merged change of the same task may write on those lines, because that one is asked for as well. "It does not hold it" needs a proof too: every place is again what it was before. Everything else is "could not measure".
  So work of somebody else on the very lines of the change is exit 2, also when it is a repair: a repair, and a revert with other work on top, can leave the same files and, when they were merged as one commit, the same history. The same answer is given when a file is gone, or when the clone has not the commits or left files out. Nothing is fetched for it.
  A second change that does the work in another way after a revert of the first one is not enough: that a part of the task is missing looks the same. That the lines stand does not say that they still run: code around them can turn them off, and only the tests of the release can show it.
  A copy of the change on another branch is another commit and is not recognised. When a merge puts several commits on the branch without a commit of its own, only the last one is compared. For the first release that goes live with the task, the list of the platform is still believed for the changes that were merged before it was live.
- **Where other work is on the lines of a change, a person can say what git cannot.** `reconcile` names the file, the lines, each later commit with its task and change when the record holds them, and the release it looked at. It gives one cause for each place, and prints the entry to write.
  The entry goes into the delivery file (`confirmations`, which like `reconciliations` needs `tenant.v2`), so it counts only from the default branch, and only from an account that the production environment lists, like a stated approval. Claude is always asked before it writes there. The account is what the file says; no text calls it proven.
  - It is bound to the task, to the release with its commit, and to the complete list of the later commits on those lines. Another commit of the release, or another list, counts for nothing.
  - "Still there" delivers the task, and every text says "delivered, confirmed by" and the account. "Replaced" names the task that did it, and gives a state of its own, `replaced`, which is an end and is not `delivered`. Both give exit 0. The check on the tested commit is `success` for the first and `neutral` for the second, also when the task had been delivered before it was replaced: what the commit was tested for is no longer what runs in production.
  - It answers that one question. A merge that is not in the release, a change that was taken back whole, a clone that cannot tell and a result that failed, was skipped or was deleted stay what they are, also for `replaced`.
  - It stops to count when a later live release has one more commit on the same lines, or one that this clone has not. A step that was recorded with it stays, because the record is history; the exit code and the check follow the later release, which can be confirmed on its own.
  - The step names the release, its commit, the account and the meaning. The reason is free text, so it stays in the delivery file of the commit that the step names. After that the entry may leave the file.
  - An accepted trial of a release is not such a word. It could count only if the record held the conditions of the task itself and the exact release that was tried. It holds neither today: an acceptance is about a release and an environment.
- **`success` belongs to the commit that was tested,** the one that a recorded `mergeable` step names. Any other commit of the task is `pending`, also when the task is merged or delivered and also when that commit is tested later: more work needs a task of its own.
  After `replaced`, every tested or merged commit is `neutral`. An open commit that was not tested stays `pending`, because a platform can count `neutral` like `success` for a required check.
- **Evidence comes from one repository.** The address of the remote, after what git makes of it, has to be an https or ssh address of the repository that the delivery file names, and the file on its default branch has to name the same one. The name of the remote and `--remote` say nothing about that. Otherwise the answer is exit 2 and `success` becomes `pending`.
  - The address is accepted by a closed form, one for https and one for ssh with its two spellings, not by a list of bad characters: programs do not agree on where a host ends. What the form lets through has one reading, so the host that is compared is the one git connects to; the tests ask git itself. The cost: an address with an encoded character in the user or the password, or a repository name with an accent, is refused.
  - git reads the objects of the commit, not what the clone shows in their place: replaced objects and grafts are switched off for every call. A clone that borrows objects from another folder (`objects/info/alternates`, or a link in the store) is exit 2 for every command of the record. **Accepted limit:** the objects in the clone's own store are relied on, because git does not check them again when it reads them; the page asks for a new clone that only the user or the pipeline can write to.
- **The repository's own git settings are let through by a closed list,** not refused by a list of bad ones: git learns new settings that start programs. The names are read before each call to the remote, never the values, with every file that they include. A name that is not in the list is exit 2 with the name. The list holds what `git clone` and `actions/checkout` with its default token write, each with its reason
  (`plugins/emberdoor-core/lib/reach-remote.mjs`); a header is let through only for the host of the repository over https. The settings of the person's own account stay, and hooks, signing of a push, bundles, alternate refs, a file monitor and submodules are switched off on every call. Between the question and the call, somebody who can write to `.git` can still change it.
- **A `success` can always be taken away.** Without a written record no check gets better, but one that says `success` is lowered when it is not proven now: a result is bad, or the record was changed, was rewritten or is incomplete.
  This holds for the last commit of every change of the task, because each can be merged on its own. The check follows the change that was opened last, and on the others it is never raised.
- **Nothing makes up for a result that is gone,** in the task or the release that it belongs to. A task whose release lost a result can still be delivered by a newer release, which stands on results of its own. A state that was already recorded stays, because the record is history, but the check on the commit is no longer `success`. The subject can still end without success, by a rejection or a cancelled item.
  An adapter therefore hands over every attempt of a run, and none that has not ended.
- **A red run of a named kind ends a release** that is not in production yet, also after a pass: a step `rejected` names the run, a new pass does not bring it back, and the way out is a new release. A task that was `mergeable` goes back.
  Once production is being changed, a red run of acceptance rolls nothing back: the rule above keeps the release from `live`. After a result that proved nothing, the acceptance and the approval are given again on the new pass.
- **Old records stay readable.** An earlier form of this record wrote a step from a state to itself for a result that held a release. Nothing writes it any more; where it is there, its result has to be there still.
- **A recorded step counts only while the platforms give it again,** with its accounts, verdicts and digests. One step that differs stops the run.
- **Each step is judged with the delivery file of the commit it names,** so a later change of the file stops no record. Only commits that the default branch itself went
  through count, by first parent: a file that was only on another branch never judges. A step may not name an older file than the step before.
  A new step asks again whose word the acceptance is, with the file of today: a reference says nothing about who spoke, and an account can be taken off the list.
  What this cannot show: whoever may write to the record can add a step that names an older file of the default branch, as long as no newer one was used. The facts still have to give that step.
- **A deleted fact is "could not measure".** No word in the delivery file makes up for it: anybody who can change the default branch could write one, and bring back a pass that a
  deleted red run had ended. A release has a way out: a new release. A task has none in this version, not even new tests (M154): its item can only be cancelled.
- **A late fact is asked for by a person.** When a fact arrives after later steps were recorded, the run stops and names it. A request in the delivery file
  (`reconciliations`) then adds one step, `reconciled`: it names the late facts and the last step that all the facts still give, and the state is computed from there. The old steps stay
  and no longer count. The request cannot choose the state, and it covers nothing but the facts it names: without them, the whole old record has to be given again,
  at every later run too. The account in the request is what the file says, not something proven.
- **`superseded`** ends a release that has not reached `deploying` when a newer one is cut. An accepted one is superseded only by a person.
- **The pivot is `deploying` in production.** Everything before it can be dropped unseen by users. After it, the only automatic
  way back is the previous digest. A `forward-only` release has none and must name a repair path first (REQ-DELIV-047).
- **`rollback_failed` halts the environment:** every promotion to it is refused until a person resumes it. Repeating a failed rollback on
  an unknown state can do harm, so nothing repeats it.
- **`resume` has one meaning, for the environment and for the release (R7).** It counts when a person started it on the platform, from the pipeline of the default branch, and the digests it saw are wholly the ones of before or wholly the ones that
  were being deployed. Mixed, unknown or other digests end nothing: a person first brings one of the two versions there. With the ones of before the release is `rolled_back`. With its own it was repaired forward and goes to `verifying`, where it is tested
  again before it is `live`. The job looks, runs the environment's `verify`, and deploys nothing.
- **A copy in the record may close, and never open (R6).** Anyone who can write to a repository may delete a run there, and a platform keeps runs and their files for a limited time. So a failed run that only the record still has halts the environment, and the answer is exit 2 with its name.
  Only a later `resume` that the platform gives ends it. The cost: once the platform has forgotten both the failed run and the `resume` that ended it, a person starts `resume` again, each time that happens. A forged copy causes a delay and no release.
  **A copy counts unless the platform still gives that very run, with the same time, end and digests (R10).** A run that is started again keeps its number on some platforms (GitHub: the run number "does not change if you re-run the workflow run", https://docs.github.com/en/actions/reference/workflows-and-actions/variables, read 2026-12-31), so the platform then shows the last attempt where the failed one was. The number alone would end the halt with nobody having looked.
  So an adapter hands over every attempt of a run as a run of its own, with the attempt in its `ref` (`run/123/attempts/2`).
  For an old step the copies do stand in, because the question there is what the step rested on when it was written. Nothing is deployed on that answer: the promotion rule asks for now.
- **What cannot be asked again is not a contradiction.** When a recorded step rests on the promotion rule or on a receipt, and the rule cannot tell now because an item or an environment cannot be read, the answer is exit 2 and names what was not read. Exit 1 stays for a platform that answers something else.

### 6. Which artefact is promoted

The maintainer's order puts the development deployment before the merge, and the artefact must not be rebuilt. A merge makes a
new commit, so a rule on commits would always force a second build. The rule is on the **source tree**: a digest belongs to the
tree it was built from, and a release may use it only if `git rev-parse <main>^{tree}` is the same tree.

Measured (S23): the tree is equal after a squash, a merge commit and a rebase when the branch was up to date, and differs when it was not.

| Case | What happens |
|---|---|
| Branch up to date when merged | same tree: the tested digests go to acceptance, then production |
| Main moved first | different tree: the candidate is void. The branch is updated, built and tested again before the merge |
| Merged anyway | one new candidate is built from main and passes development and functional tests before acceptance |
| Several tasks in one release | the candidate of the last merge: its tree contains the others |

A candidate is a **set** of digests, one per component. A frontend must read its addresses when it starts; one built with an
environment's address inside cannot be promoted (REQ-DELIV-039).

Builds run for branches of the same repository, never for forks. A branch could change its own build workflow and publish a
digest that does not come from its tree. Where attestations are available the check verifies workflow and commit. Where they are not (private
repositories below Enterprise Cloud, S5), the record says `provenance: unavailable`, and the check asks for a required review on
the build files. That risk stays.

### 7. Branches, acceptance and hotfix

There is one long-lived code branch, the main one. **Acceptance and production have no branches**: an environment branch would mean
a merge between acceptance and production, so a new commit and, once the branches differ, a new tree and a new build, against
A6. What is where is in the record, checked by observing.

A hotfix cannot start from main when main holds work that is not accepted:

1. `emberdoor delivery hotfix <item>` creates `hotfix/<item>` from the source commit of the digests in production;
2. its candidate is built there; receipt, unit and end-to-end tests are the same;
3. it skips development and takes acceptance next. A release that was there goes back to `cut`;
4. a person accepts and a person approves production, as always;
5. its source commit is tagged, and a pull request brings the change to main. Until that is merged, the next normal release is refused.

**The rule of the environment names tags (R1).** Acceptance and production start from a published release. GitHub compares the rule "deployment branches and tags" of an environment with `GITHUB_REF`
That holds for the pipeline that Emberdoor prints. A project whose own pipeline deploys from a branch is right too, so the project says which it is (`delivery.releasesFrom` in `config.json`: `tag` or `branch`). A rule that stops that kind is a finding, and a rule without tags in a project that does not say is "could not measure", with the question. The setting is no field of the delivery file, whose versions are frozen.
([read 2026-12-31](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)), and for a release that is `refs/tags/<tag>`
([read 2026-12-31](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)). So a rule that names only the main branch and `hotfix/*` refuses every deployment of a release. The rule has to name:

- the pattern of the **tags** that a release has, for the deployment. Name patterns are set for branches and for tags apart;
- the **default branch**, for what a person starts by hand there (`resume`): that run has the ref of the branch it was started on.

Whoever may create a tag of that pattern chooses the commit, and with it the pipeline file. So a rule of the platform has to say who may create such tags. The approval of a person stays in front of production in every case.
`check --online` reads the rule of the environment and says when no tag, or every ref, may deploy, or that it could not read it. It does not read who may create the tags, and says so.
None of this was tried on a real GitHub.

### 8. The receipt

`receipt.v1` (branch `wave1/m94`, not merged) is a private file on one machine, with no digest and no tenant. It is not changed.
`emberdoor delivery evidence` writes a reduced copy to the record under the commit's id: commit, tree, state, kinds of command with their
results, acceptance ids. No paths, no arguments, no session id. The developer pushes it with the branch.

The promotion joins four facts: receipt commit = source commit = the commit CI tested = the commit that produced the digests.
The receipt's changed files must be empty. The receipt is what a developer's machine states; **CI runs the tests again**, and
a green receipt never replaces a red run. If the branch was only brought up to date with main and git can repeat that merge
without a conflict, the receipt is carried over (REQ-DELIV-036).

A pull request made without Emberdoor, a hotfix written by hand or one from Claude Agent for Jira or Copilot, has no receipt, and A8
makes it unpromotable. That is a real limit on "use your own platforms": open question 4.

### 9. Writes, and the tiers of M17

| Path | What stops an outward action |
|---|---|
| MCP, in a session | the M17 gate asks; headless means denied |
| Command line, in a session | a new rule in `guard-bash` for `emberdoor delivery setup --apply` and the project's deploy command: asks |
| In CI | there is nothing to allow: Emberdoor pushes to its own branch and sets its own check |
| Production | the platform's approval, or a person's hands |

So the engine needs no standing permission, and D81 is not touched. **A gap that stays:** a session with a provider's token in its
shell can call the provider with `curl`, and the gate does not see it. `check` warns when it finds a credential of the tenant in the
shell, and `pick` refuses to start (REQ-DELIV-064).

### 10. When the plan does not offer an approval

| Forge and plan | What the platform enforces | Production |
|---|---|---|
| GitHub, public repository, any current plan; private, Enterprise | required reviewers, no self-review, no administrator bypass (S1) | gated |
| GitHub, private, Pro or Team | environment secrets and branches, **no reviewers** | **manual** |
| GitHub, private, Free | no environments | **manual** |
| GitLab Premium or Ultimate; Azure DevOps | deployment approvals; approvals on the environment (S12, S13) | gated |
| GitLab Free | no approvals | **manual** |

`check` says this before the cycle starts, with the plan that offers the approval and what is not enforced without it. The rest of
the cycle works. **Manual** means that the generated pipeline has no production job. A person deploys with their own means;
Emberdoor answers `promote --check` before and records the observed digest after. A production workflow that a person starts by hand is also manual, and is not a fault. Nothing is presented as an approval that the
platform did not enforce. Acceptance follows the same rule. Emberdoor reads the protection rules and does not guess the plan.

### 11. The record

Branch `emberdoor/delivery`, with no common history with the code, protected against forced pushes and deletion where the plan offers rulesets (S6):

```text
format-<n>.json                the format of the record; the highest number counts
tasks/<item>/<seq>.json        one step of a task
releases/<id>/<seq>.json       one step of a release
<the folder of either>/results/<sha256>.json  one result that was seen
evidence/<commit>/<kind>.json  reduced receipt, test results, candidate
environments/<name>/<sha256>.json  copy of a run: deployment, rehearsal, end of a halt
```

**The format has a number (R2).** The record lives in the user's repository and is read by versions that nobody can update from here: a pipeline holds one commit of Emberdoor, and each person's machine another. The number is raised with every new kind of file, step or move.
A version that meets a higher one than it knows reads nothing and ends with exit 2, "written by a newer version of Emberdoor". Exit 1 stays for damage: what a version does not know in a record of its own format. A file of the record is never changed, so each number is a file of its own.
This has to be there before the first release, also an experimental one, because a pin already in use cannot learn it. Until that release the format may still change without a new number. After it every change raises the number, also while the cycle is experimental, and what an older record needs then (to be read, or to begin a new one) is said in the release notes.

**The record has an end.** Above 50,000 files no version reads it, and every command ends with exit 2. From 40,000 on `reconcile`, `status` and `verify-ledger` say so. At 200 files a day the end comes after 250 days. A new start from a snapshot is **not built**, and how long a large record takes to read was not measured.

One file per step: two subjects never conflict, and two writers of the same step always do. Each entry holds the hash of the one
before it for the same subject. A result is chained to nothing: its name is the hash of what it says, and the history of the branch shows when one was taken out.
`reconcile` reads that history too, and adds nothing to a record from which a file was removed.

The record never overrides a platform. Before a promotion the tree, the digests, the CI results and the approval are read again from their owners
(REQ-DELIV-040), so a forged entry about them causes nothing but a delay.

**Three facts have no other owner: the receipt, the rehearsal and the end of a halt.** The chain of hashes has no signature, so whoever can push to the
branch can add a well-formed entry that says one of them is true. **A forged entry can therefore help to cause a release.** What stands against it:

| Fact | What the check asks for | What stays possible |
|---|---|---|
| Rehearsal | the platform's own list of runs of the environment is read, not the entry (R8): a run of the pipeline of the main branch, whose rehearsal ended well, with these digests | none by editing the record |
| End of a halt | the same list, for the pipeline's `resume` job, which runs `observe` and the environment's `verify`. A person starts it on the platform, so the forge says who. A halt deleted from the record is computed again from the failed run | someone with the right to start the job starts it: it is their act, with their name |
| Receipt | **nothing outside the developer's machine can confirm it.** CI's own run on the same commit must be green, and a receipt never replaces it | a false receipt beside a green run. The answer says that no platform confirms the receipt |

**The barrier that remains is the platform's approval**, given by a person who sees the digests and the evidence. Where production is `manual` there is no such
barrier: the person who deploys is the only one, and `check` and the limits page say so.

It is history and is not pruned (A3). That can conflict with a duty to limit how long data about people is kept, or to erase it:
account ids stay in git history. A closed record can be archived under another name and a new one started from a snapshot
without ids. How long is allowed is for a lawyer (open question 5). On a public repository the record is public: it holds
account ids and digests, never names, addresses or text (REQ-DELIV-025).

### 12. Tenant isolation

A tenant is one repository: its file, its record, its CI secrets. No process loads two, and there is no shared store and no Emberdoor
service. What is shared is the provider side: a Jira token that can see every project of a company is as wide as the
person made it. The check asks for a read-only account limited to one project and cannot prove it was done.

### 13. Costs

Every account, plan, token, CI minute and model run is the user's. Emberdoor prints what is about to be used and waits for a yes, passes the user's limit
to Claude Code where it starts a headless run (S29), and points to the platform's own hard budget for CI (S30). It counts nothing and
receives nothing. What a vendor's agent spends, Emberdoor cannot see, and says so.

### 14. The desktop application

It opens a tenant's repository, shows the record, edits the tenant file and starts the same commands. It holds no state of its own and
no credential. Its approval button opens the platform's page: an approval collected in the application would stop nobody who holds a
token. It is not the engine: a closed laptop must not stop a release.

## The integration, failure by failure

### Synchronous or not

| Call | All four conditions for a synchronous call? | Choice |
|---|---|---|
| Platform event → pipeline | no: the sender does not need the result | asynchronous |
| Step → forge, registry, before a promotion | yes: the decision needs the answer, one level deep, no loop over a collection | synchronous, 10 s a call; no answer means no promotion |
| Step → tracker | no: no promotion needs it. A rejection stated there refuses, once it has been read | synchronous read, but its failure is recorded and does not stop anything |
| Step → chat | — | never called |
| Deploy job → environment | the command waits for the target | synchronous inside the job, with the environment's own time limit |

Three services in series at 99.9% each give 99.7%, about 2 h 11 min a month. A promotion depends only on the forge, the registry and the
target. No availability figure was verified for these providers; the reason to keep the chain short does not depend on it.

### The failure table

| Failure | Detected by | Caller sees | System state | Recovery |
|---|---|---|---|---|
| Time-out, the request was applied (deployment, push to the record) | the digest is observed; the branch is fetched | the next step's result | done, not yet recorded | the observation records it |
| Time-out, the request was not applied | the same reads: before them the two cannot be told apart | the next step's result | not done | push again. A deployment is not repeated by itself: it has failed |
| Duplicate delivery | the fact gives no new step, or the step's file exists | exit 0, no change | unchanged | none |
| Out-of-order delivery | the step reads the present fact | exit 0 | the present fact | none |
| Runs slower than the pushes, for long | the forge's queue; age of waiting tasks in `status` | runs wait | correct, late | a run for an old commit is refused quickly; over 100 waiting, the forge drops new ones (S3) and they are run again |
| Poison input: it can never be read | strict reading | the run fails, exit 2, with provider and reason | no fact recorded | correct the mapping or the item, run the job again |
| An answer with a shape or value the adapter does not know | strict reading | `unmapped`, or exit 2 | the state does not move; the native value is kept | new mapping in data |
| Record or forge not available | push or fetch fails | exit 2, the pipeline stops | nothing promoted | run again. A deployment in progress ends and is observed later |
| Crash after a deployment, before recording it | the next run finds a digest it did not know | nothing | deployed, not recorded | the next reconcile records it, with the CI run that did it |

### Delivery and idempotency

Events are **at least once** at best, and can be lost. The effect is effectively once because steps are computed from facts and keyed by them.
Exactly-once is not promised. Order is kept per task and per release, never between them.

| Operation | Strategy | Key, lifetime, collision |
|---|---|---|
| A step of the record | file name and non-forced push | tenant, subject, sequence; as long as the record; a second writer is refused and recomputes |
| The check `emberdoor/delivery` | natural: it sets a result for a commit | commit; the last result wins |
| Deploy | natural: "this environment runs this digest" | environment, component, digest; observed before and after |
| Create an item (in a session) | the requirement's id is stored in the item and looked up first | as long as the item; a crash before it is stored can leave a double, which the plan step shows |

There is **no outbox**: Emberdoor changes no state together with a message. Its only writes are the record itself and a check that is recomputed.

### One adapter for each platform

A task is an item on a tracker, changes on a code platform and runs of a pipeline, and a project may have the three from three vendors. So the facts come from three parts, each chosen by its own `provider` and each with its own credential:

| Part | Gives | When it does not answer |
|---|---|---|
| tracker | the item: its state and who has it | the task changes no state and says why. No condition of a release is in it, so a release goes on |
| code platform | branches, changes, the release and its commit, the review, the check | nothing is judged: exit 2 |
| pipeline | builds, tests, deployments, what ran, approvals, the runs of an environment | nothing is judged: exit 2 |

`lib/platform-parts.mjs` joins them. No adapter knows another one, and a test puts three together that share no line. No version ships such a part yet.

### Limits, retries, dead letters

| Hop | Bound | At the bound |
|---|---|---|
| Runs for one environment | one, the others in the forge's queue: 100 on GitHub with `queue: max` (S3). The queue holds a job, not a chain of jobs: the functional tests between a deployment and the second look are outside it, so another change can be deployed in the middle | new ones are dropped by the forge, and seen as cancelled. A deployment in the middle is found by the second look: that run is lost, and passes nothing |
| Calls to one provider in a run | one at a time, 100 at most, 5 minutes in total | exit 2 |

**Retry policy.** 1. *What:* reads and record pushes, on time-outs, 408, 429, 502, 503, 504; never 400, 401, 403, 404, 422. 2. *Wait:* full jitter,
`random(0, min(20 s, 1 s × 2^attempt))`. 3. *How many:* 3 attempts, and the run's 5 minutes win. 4. *Budget:* 10% of the run's calls, or 3 if greater.
5. *Where:* only in the adapter's HTTP client; workflows do not re-run themselves, and a deployment is never retried. 6. *`Retry-After`* is obeyed; if it
exceeds the run's limit, exit 2.

**Circuit breaker.** After 3 failures in a row a provider is left alone for the rest of the run, and its facts are `could-not-measure`. The next run starts
with it closed: runs are short and nothing is shared between them.

**Dead letters.** There is no queue of ours, so none. The failed run in the user's CI is the place where a problem is seen, kept (by the CI's own retention) and run again.

### Compensation

| Step | Way back | Repeatable |
|---|---|---|
| Deployed to development or acceptance | the pipeline deploys the previous digests | yes |
| Merged | a revert pull request, by a person | — |
| **Deployed to production (pivot)** | previous digests if `reversible`; otherwise the named repair path | once, then halt |

It is an orchestrated flow, and the orchestrator is the user's pipeline. Others can see a release in progress: the countermeasures are the red check while a candidate is under
test, the forge's queue, and reading every fact again before the pivot.

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- In CI Emberdoor holds no token that can write to a tracker, a chat, a registry or an environment. What it does hold can write to the project's own repository, in a job that runs no code of the pull request (§2).
- The digests in production are the ones that were tested, and `why <digest>` shows ticket, commit, tests, approver and environment in one place.
- If Emberdoor is removed or stops being maintained, the user's delivery still works.

**Negative**

- The user's pipeline gets a job that can write to the repository. Without protection on the main branch, whoever takes that job can write there.
- We accept functional completeness below the original request, in exchange for security and maintainability: the board, the messages and the reminders are as good as the vendors' apps, and where a pair has no app, that part is missing.
- We accept performance efficiency lost for the correctness of the artefact: each merge voids the tested candidates of every other open pull request. With N of them ready, one merge can cost N builds and N functional runs, **on the user's bill**. `check` says it.
- On a private GitHub repository below Enterprise production is manual. Many teams are in that case.
- A change made only in the tracker reaches the record at the next run, not at once.
- Five contracts, two sets of states and the adapters must be maintained.

**The strongest argument against this decision.** Option D may be enough. The platforms do almost all of the work, move faster than a volunteer project, and one of
them may add the missing check: comparing a digest with its evidence is not hard for whoever owns the pipeline, the registry and the approval. On GitHub alone, required
checks, attestations and environments already come close. Emberdoor would then be a second record that someone must trust and keep alive. No user has asked for it. The answer is
that the record is worth something only **across** vendors and across clients, and that is not proven. **So M164 runs the same
ticket twice, first with the platforms alone. If the steps they leave are two or fewer, or are all settings
of a platform, choose option D and release the set-up instructions only.** This test was to come before any code;
since D132 it comes before the first release that is not experimental, so what it can save is the upkeep, not the building.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| Users do not need the record | M164, and the interviews prepared by M87 | the stop rule above | maintainer |
| Someone with write access forges the record | the promotion check finds a different fact, or no CI run behind the entry. `verify-ledger` finds an edited entry, not a well-formed added one | facts read again from their owners; the run behind a rehearsal or the end of a halt is read; protected branch; the platform's approval. A forged receipt beside a green run is not found | release engineer |
| A branch publishes a digest that is not from its tree | provenance check fails, or `unavailable` in the record | attestations where offered; required review on build files | supply-chain guardian |
| A plan's limits change and the check tells an old truth | the date beside each plan fact; a monthly look at the pages | read the rule itself whenever the platform allows | integration architect |
| Rebuilds after each merge cost the user too much | candidates voided per release, from the record | small pull requests; the user's CI budget | maintainer, at the review |
| "Manual" is read as "approved by Emberdoor" | the word `approved` in a report without a platform's approval behind it: a test | fixed vocabulary: `enforced`, `stated`, `manual` | security architect |

## Fitness function

```bash
node --test plugins/emberdoor-delivery/test/architecture.test.mjs
```

This file did not exist when the record was written: M153 writes the test for the core, the operations and the states; its rules on a generated pipeline are added in M155. It must fail when: the core names a provider, a build tool or a
cloud; an operation has no tier; the engine writes anything but the record and its check; a capability marked "Emberdoor" is not in the list of REQ-DELIV-067; a generated pipeline
calls a model, has a schedule, or deploys to production without a platform approval; an import is neither Node's nor Emberdoor's; or a pair of states outside the two tables is
accepted. Since the review it also fails, by other files of the same folder, when: a job waits for a run of the record that names no task and no release (`pipeline.test.mjs`); a record of a newer format is called damaged (`record-format.test.mjs`);
a halt that only the record holds lets a promotion through (`halt.test.mjs`); a tracker and a code platform of two vendors need a common module (`parts.test.mjs`); or this record names a rule for the environment that does not fit the ref of the event that deploys (`pipeline.test.mjs`). The record becomes `accepted` only with the command passing. Wired into: the repository's test job, through `plugins/*/test/*.test.mjs`.
Failure means: give the work back to the platform, move the provider's knowledge to its adapter, or write a new record.

## Implementation notes

- **Where it lives:** proposed as a new plugin, `emberdoor-delivery`, because not every user of the kernel needs it, and the kernel's surface is to be frozen at
  1.0. The schemas must be in `plugins/emberdoor-core/schemas/` (fact-0015). The alternative is `emberdoor-ops` (open question 6).
- **What it reuses:** `lib/stacks.mjs` and `data/stacks.json` (M94), `lib/config-layers.mjs` (M95) for the guard on the file, `check-result.v1`, and `connectors.json` (M70) for
  provider and plan facts, if M70 accepts these rows.
- **Order:** `ROADMAP.md` §5.21; the names used before are in [`delivery-cycle-milestones.md`](../requirements/delivery-cycle-milestones.md).
- **What changes in existing assets:** `sync-tracker`, `jira-setup`, `slack-workflow`, `scaffold-pipeline` and `release` stay as the instructions a session follows. The seven defects of the inventory are fixed on their own.
- **Exit path if we are wrong:** remove the step from the pipeline. The record stays readable as plain files.

### Open questions for the maintainer

They are Q186 to Q191 of `ROADMAP.md` §7.2, in this order, each with what it blocks and what holds with no answer. Q199 asks about the six assumptions of `delivery-cycle.md`.

1. M164 needs a paid Jira plan for about a month and some API use, both at the maintainer's cost. Is that approved, and with which limit?
2. Is the pilot repository public or private? Public gives real approvals on any plan. Private below Enterprise means manual production, which most customers would have.
3. Who accepts and who approves production in the pilot, and where does it run?
4. A pull request made without Emberdoor has no receipt, so it can never be promoted (A8). Keep that, or allow a named person's acceptance, recorded as `no receipt`? Proposed: keep it in the pilot, decide after.
5. How long may the record keep the account ids of the people who worked and approved? This needs a lawyer, not Emberdoor (`delivery-system.md` §7.3).
6. A new plugin `emberdoor-delivery`, or part of `emberdoor-ops`?

## Related

- Supersedes / superseded by: —
- Depends on: ADR-0006 and ADR-0008 (configuration layers; the second on `wave1/m95`)
- Requirements: `REQ-DELIV-001` to `REQ-DELIV-068`, less -022, -024 and -056, withdrawn
- Roadmap: M17 (tiers), M48 (.NET), M63 (contract v2), M70 (connectors), M94 (receipts and stacks), M95 (layers), M101 (overlap), M110 (engagement), M136 (unattended runs, not needed here)
- Memory facts: fact-0002, fact-0003, fact-0015, fact-0021, fact-0025
