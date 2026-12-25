# 0009. Let the user's platforms run the delivery; Emberdoor keeps one record and refuses untested promotions

<!-- adr.v1: number + title -->

- **Status:** proposed
- **Date:** 2026-12-24
- **Deciders:** maintainer (not yet decided; the constraints below were accepted on 2026-12-24, the architecture was not)
- **Decision class:** one-way door (the tenant file, the layout of the record and the state names become things users' repositories contain)
- **Supersedes:** —
- **Superseded by:** ADR-0013, in part, once that record is accepted: the order of merge and trial, the single long-lived branch, and what the app may write. The rest stands
- **Review by:** the end of the closing trial (M163 by script, M164 with real accounts), before the first release of the cycle
- **Building before the decision:** on 2026-12-24 the maintainer said "develop everything, at the end we do the tests" (relayed by the coordinator, who read it as leave to build on this record now). That is not an acceptance: the status stays `proposed`, the formats can change, and they are frozen only at the first release, after the trial (`ROADMAP.md` D132, Q192)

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

**Proposed: the third, with the first for a runner that cannot reach the public repository.** In both the pipeline holds the full commit, never a tag or a branch;
what was fetched is compared with it before it runs, and a difference stops the pipeline with exit 2. The runner needs git and Node, and no Claude Code. The version changes only
by a pull request a person merges. The choice is settled in M155, before the first pipeline is generated for anyone, because changing it later means changing every user's pipeline.

An event only says where to look. Its content is never taken as the fact, so a duplicated, late or lost event is harmless.

### 3. How the cycle starts and goes on

| Moment | What starts it |
|---|---|
| An item is assigned | the tracker tells the person. With a vendor's agent, the platform starts it, at the user's cost |
| Work begins | the developer runs `pick`, or the vendor's agent opens a branch |
| Build, tests, development | the forge's event for the pull request |
| Acceptance | the forge's event for the merge, on the main branch |
| Production | the platform's approval of the waiting job; or a person, by hand, when production is `manual` |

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
  mergeable --> in_verification: new commit, or main moved and the tree differs
  mergeable --> merged: merged on the forge
  merged --> in_release: a release contains it
  in_release --> delivered: the release is live
  in_release --> merged: the release was superseded, expired or rolled back
  in_release --> in_development: the release was rejected
  delivered --> [*]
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
  cut --> rejected: deploy or tests failed
  in_acceptance --> cut: displaced by a hotfix
  in_acceptance --> accepted: a named person accepts on the platform, or acceptance is manual
  in_acceptance --> rejected: a named person rejects
  accepted --> awaiting_approval: rollback rehearsed, promotion allowed
  awaiting_approval --> approval_expired: the platform's limit passed
  approval_expired --> awaiting_approval: started again, all checks repeated
  awaiting_approval --> rejected: approval refused
  awaiting_approval --> deploying: approved on the platform, or done by hand
  deploying --> verifying: new digest observed
  deploying --> rolling_back: failed, or old or mixed digests observed
  verifying --> live: checks passed for the observation time
  verifying --> rolling_back: checks failed
  rolling_back --> rolled_back: previous digest observed
  rolling_back --> rollback_failed: failed or unknown
  rollback_failed --> rolled_back: a person repairs and resumes
  live --> [*]
  rolled_back --> [*]
  rejected --> [*]
```

- **`accepted` by a manual acceptance** is marked so. The promotion then answers "evidence complete, acceptance not enforced" (REQ-DELIV-041).
- **`superseded`** ends a release that has not reached `deploying` when a newer one is cut. An accepted one is superseded only by a person.
- **The pivot is `deploying` in production.** Everything before it can be dropped unseen by users. After it, the only automatic
  way back is the previous digest. A `forward-only` release has none and must name a repair path first (REQ-DELIV-047).
- **`rollback_failed` halts the environment:** every promotion to it is refused until a person resumes it. Repeating a failed rollback on
  an unknown state can do harm, so nothing repeats it.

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

The production environment must accept deployments from the main branch and from `hotfix/*`.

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
tasks/<item>/<seq>.json        one step of a task
releases/<id>/<seq>.json       one step of a release
evidence/<commit>/<kind>.json  reduced receipt, test results, candidate
environments/<name>/<seq>.json deployments, rehearsals, halts
```

One file per step: two subjects never conflict, and two writers of the same step always do. Each entry holds the hash of the one
before it for the same subject.

The record never overrides a platform. Before a promotion the tree, the digests, the CI results and the approval are read again from their owners
(REQ-DELIV-040), so a forged entry about them causes nothing but a delay.

**Three facts have no other owner: the receipt, the rehearsal and the end of a halt.** The chain of hashes has no signature, so whoever can push to the
branch can add a well-formed entry that says one of them is true. **A forged entry can therefore help to cause a release.** What stands against it:

| Fact | What the check asks for | What stays possible |
|---|---|---|
| Rehearsal | the CI run named in `cause.ref` is read from the forge: it exists, it is the generated pipeline as it is on the main branch, its rehearsal job ended well, with these digests | none by editing the record |
| End of a halt | the same, for the pipeline's `resume` job. A person starts it on the platform, so the forge says who. A halt deleted from the record is computed again from the failed run | someone with the right to start the job starts it: it is their act, with their name |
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

### Limits, retries, dead letters

| Hop | Bound | At the bound |
|---|---|---|
| Runs for one environment | one, the others in the forge's queue: 100 on GitHub with `queue: max` (S3) | new ones are dropped by the forge, and seen as cancelled |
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
since D132 it comes before the first release, so what it can save is the upkeep, not the building.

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
accepted. The record becomes `accepted` only with the command passing. Wired into: the repository's test job, through `plugins/*/test/*.test.mjs`.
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
