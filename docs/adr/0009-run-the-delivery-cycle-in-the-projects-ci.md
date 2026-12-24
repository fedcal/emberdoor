# 0009. Run the delivery cycle in the project's own CI, over an append-only ledger in its repository

<!-- adr.v1: number + title -->

- **Status:** proposed
- **Date:** 2026-12-24
- **Deciders:** maintainer (not yet decided; the constraints below were accepted on 2026-12-24, the architecture was not)
- **Decision class:** one-way door (the tenant file, the ledger layout and the state names become things users' repositories contain)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the end of slice DC-5, when the pilot has carried one release to production and rolled one back

Number 0008 is taken by a record on branch `wave1/m95`, not merged when this was written.

## Context

<!-- adr.v1: context -->

Foundry can describe almost every phase of a delivery and joins none of them. The inventory in
[`delivery-cycle.md`](../requirements/delivery-cycle.md) finds instructions and templates for
analysis, trackers, pipelines and releases, one session script that ends when the session closes
(`plugins/foundry-core/workflows/feature-delivery.js`), and no program that takes a task from one
phase to the next. Assignment, functional tests against an environment, Teams and the tenant do not exist.

On 2026-12-24 the maintainer accepted an end-to-end cycle, from the tracker to production, that
starts from an event and goes on with no session open. That needs a place where state lives, a
program that moves it, and a rule for which artefact is promoted. Those three are decided here. The
64 requirements are `REQ-DELIV-001` to `-064`; the contracts are in
[`delivery-cycle-contracts.md`](../requirements/delivery-cycle-contracts.md).

Constraints treated as fixed (not decided here):

- The nine decisions A1 to A9 of the maintainer (`delivery-cycle.md`, "What was asked").
- No runtime dependency: Node's standard library only (fact-0002).
- Foundry never widens permissions (fact-0025). A headless session turns "ask" into a denial (fact-0021).
- Published contracts are never edited (fact-0003), and only schemas in the kernel's directory are validated (fact-0015).
- D51 and D81: an agent stops before an outward, paid, irreversible or regulated action; a pre-authorisation covers one run.
- Plan limits of the forges: `delivery-cycle.md`, sources S1, S5, S6, S12, S13.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | All sessions are closed after a merge → the release still advances: steps lost = 0, measured by a fixture cycle with no Claude process | Reliability | 25 |
| D2 | An attacker takes the machine that runs the cycle → tenants whose credentials are exposed ≤ 1, and credentials held by Foundry = 0 | Security | 20 |
| D3 | A project uses another tracker, forge or target → files changed outside adapters and data = 0 | Flexibility | 20 |
| D4 | A small team installs it → services the team must host and patch = 0 | Maintainability | 15 |
| D5 | A tracker event happens → time until the task's state reflects it ≤ 30 minutes when the schedule is on time, ≤ 2 minutes for events inside the forge | Performance efficiency | 10 |
| D6 | Someone asks why a digest is in production → steps with no recorded evidence = 0 | Security (accountability) | 10 |
| | | **Total** | **100** |

## Considered options

<!-- adr.v1: options[] -->

### Option A — Keep the session-driven workflow and extend it (what exists)

`feature-delivery.js` gains steps for tracker, chat and deployment. A person starts it; subagents do
the work; the M17 gate asks before each outward call.

- **Pros:** exists; every outward MCP call already passes a tested gate; nothing to install in CI.
- **Cons:** a closed laptop stops the release; environment credentials must reach a developer's machine; a deployment would be run by a session, which A5 forbids.
- **Cost:** build smallest · run: model use for every step · reverse: nothing to undo. No person-days were estimated for any option.

### Option B — A deterministic engine in the project's CI, with a ledger branch (proposed)

A command-line program with no model reads the current facts from the tracker, the forge, the
registry and the environment, compares them with the ledger, and performs the next allowed step. The
project's CI starts it on its own events and on a schedule. The ledger is a branch of the project's
repository, written with non-forced pushes.

- **Pros:** needs no server; credentials stay in the CI's secrets, per project; every step is a file with an author and a time; works offline on fixtures.
- **Cons:** a git branch is not a database, and CI is not a scheduler with guarantees; latency in minutes; anyone who can push can write to the ledger unless the branch is protected.
- **Cost:** build medium · run: CI minutes (at most 1,440 scheduled runs a month at the default interval: $8.64 at $0.006 a minute if each run is billed as one minute, on a private repository; nothing on a public one, S4) · reverse: delete one workflow file and one branch.

### Option C — A hosted control plane

A service with a webhook address, a queue and a database serves all tenants.

- **Pros:** seconds of latency; interactive approval buttons in the chat; one view over all projects.
- **Cons:** someone must host, patch and answer for it; one service holds the credentials of every tenant; against A7 unless each call goes back to the user's secret manager.
- **Cost:** build largest · run: a server, a database and on-call · reverse: migrate every tenant's history out.

### Option D — Configure the vendors' own integrations and write no engine

Jira automation, the vendors' GitHub, Slack and Teams apps, GitHub environments and a merge queue,
set up by Foundry skills.

- **Pros:** maintained by the vendors; low latency; the least code.
- **Cons:** the rules live in five consoles and differ for each provider; nothing checks a digest against a receipt; a merge queue on private repositories needs Enterprise Cloud (S6); the second provider means doing it all again.
- **Cost:** build small per provider · run: automation steps and app plans · reverse: remove each integration by hand.

## Scoring

| Driver | Weight | A | B | C | D |
|---|---|---|---|---|---|
| D1 survives a closed session | 25 | 0 | 4 | 4 | 4 |
| D2 credential exposure | 20 | 4 | 4 | 1 | 3 |
| D3 neutrality | 20 | 3 | 3 | 3 | 1 |
| D4 nothing to host | 15 | 5 | 4 | 1 | 3 |
| D5 latency | 10 | 3 | 2 | 3 | 4 |
| D6 evidence | 10 | 2 | 4 | 3 | 2 |
| **Weighted total** | **100** | **265** | **360** | **255** | **285** |

Evidence for each 4 and 5: D1/B, C, D: CI, servers and vendor apps run without a session (S7) ·
D2/A: the M17 gate and its tests; D2/B: environment secrets are unreachable before the approval (S1) ·
D4/A: nothing is installed; D4/B: one workflow file, no host · D5/D: vendor events are pushed (S14) ·
D6/B: the second of two non-forced pushes is refused (S23).

**Sensitivity:** the choice rests on D1. With D1 removed, A scores 265 and B 260. With D1's weight
moved to D2, A scores 365 and B 360. If surviving a closed session stops being a requirement, option
A is as good and cheaper. Capping every score at 3 leaves the order of the first two unchanged: B 290, D 250, C 230, A 215.

## Decision outcome

<!-- adr.v1: decision -->

We will run the delivery cycle as a deterministic program in each project's own CI, with an
append-only ledger on a branch of that project's repository, because it is the only option that goes
on when every session is closed while Foundry holds no credential, nobody hosts a service, and one
rule covers every provider.

A Claude session analyses, writes code and prepares changes. The engine moves tasks and releases.
People merge, accept and approve. The CI deploys.

### 1. Who holds which truth

| Fact | Owner | The engine |
|---|---|---|
| Who has the task, its priority, its board column | tracker | reads the assignee; writes the column and one link |
| Code, pull request, review, merge | forge | reads; publishes one required check, `foundry/delivery` |
| Test results, build | CI | reads the results of the same commit |
| Artefact | registry | reads digests |
| What is running | the environment | observes the digest with the project's `observe` command |
| Approval | the forge's environment, or the tenant's fallback | reads it; never writes it |
| Order of steps, evidence, waiting effects | ledger | the only writer |

The ledger never overrides an owner. Before any irreversible step the engine reads each fact again
from its owner (REQ-DELIV-040), so a forged ledger entry can delay a release, but not cause one.

### 2. The engine

One entry point, `foundry delivery reconcile`. It does the same whatever started it:

1. load the tenant file from the default branch, and one tenant only;
2. read the facts for the subjects named by the event, or for all open subjects on a schedule;
3. compute the next transition from the ledger and the facts, as a pure function;
4. commit the transition **and** the effects it causes (the outbox) in one ledger commit;
5. push without force. If refused, fetch, recompute from step 3, up to 5 times, then exit 2;
6. perform the waiting effects that the tenant allows, and record each result.

An event is a hint about where to look. Its content is never trusted as the fact. This makes a
duplicated, reordered or lost event harmless, and makes the schedule the mechanism that is
relied on; events only make it faster.

### 3. How events arrive

| Source | Path | Latency |
|---|---|---|
| Pull request, merge, build, deployment | the forge's own workflow events | the CI's start time |
| Tracker, default | the scheduled reconcile asks for items changed since the last cursor, minus 10 minutes of overlap | the interval, 30 minutes by default, more if the CI is late (S7) |
| Tracker, optional | Jira automation calls the forge to start the engine's workflow at once | seconds, if the allowance of automation steps is not used up (S22) |
| A person | `foundry delivery reconcile`, or starting the workflow by hand | at once |

The default needs no credential of the forge inside Jira. The optional path does: it should start
the workflow with `workflow_dispatch`, whose token needs *Actions: write*, and not with
`repository_dispatch`, whose token needs *Contents: write* and could push code (S7). Either way the
event only starts a reconcile. The Jira cursor is read from `/rest/api/3/search/jql`, which can lag
behind writes, hence the overlap.

### 4. The state machine of a task

```mermaid
stateDiagram-v2
  [*] --> planned
  planned --> assigned: assignee set and item ready
  assigned --> in_development: picked by the assignee
  in_development --> in_verification: pull request open, commit pushed
  in_verification --> in_development: unit or end-to-end red
  in_verification --> dev_queued: candidate built, unit and end-to-end green, receipt matches
  dev_queued --> in_functional_test: environment free, digest observed
  dev_queued --> in_development: deployment failed
  in_functional_test --> in_development: tests failed
  in_functional_test --> mergeable: tests passed on the observed digest
  mergeable --> in_verification: new commit, or main moved and the tree differs
  mergeable --> merged: a person merges
  merged --> in_release: a release contains it
  in_release --> delivered: the release is live
  in_release --> merged: the release was superseded, expired or rolled back
  in_release --> in_development: the release was rejected
  delivered --> [*]
```

- **`blocked`** and **`cancelled`** can be entered from any state before `merged`. `blocked` keeps
  the state to return to. A cancelled task frees its environment and its throwaway data.
- **Reassignment is not a state.** It raises the task's assignment number. A transition request
  carries the number it was made under, and an old number is refused (REQ-DELIV-028).
- Analysis is the work between `planned` and `assigned`: the requirement and its criteria exist.
- Each transition names its evidence. `in_verification` to `dev_queued`, for example, needs three:
  result files of the source commit, digests in the registry, and the receipt.

### 5. The state machine of a release

```mermaid
stateDiagram-v2
  [*] --> cut
  cut --> acceptance_queued: digests chosen by source tree
  acceptance_queued --> in_acceptance: deployed, digest observed, tests passed
  acceptance_queued --> rejected: deploy or tests failed
  in_acceptance --> acceptance_queued: displaced by a hotfix
  in_acceptance --> accepted: a named person accepts
  in_acceptance --> rejected: a named person rejects
  accepted --> awaiting_approval: rollback rehearsed, promotion check passed
  awaiting_approval --> approval_expired: deadline passed
  approval_expired --> awaiting_approval: a person asks again, checks run again
  awaiting_approval --> rejected: approval refused
  awaiting_approval --> deploying: a named person approves
  deploying --> verifying: new digest observed
  deploying --> rolling_back: failed, or old or mixed digests observed
  verifying --> live: checks pass for the observation window
  verifying --> rolling_back: checks fail
  rolling_back --> rolled_back: previous digest observed
  rolling_back --> rollback_failed: failed or unknown
  rollback_failed --> rolled_back: a person resolves and resumes
  live --> [*]
  rolled_back --> [*]
  rejected --> [*]
```

- **`superseded`** ends a release that has not reached `deploying` when a newer one is cut. An
  accepted release is superseded only by a person.
- **The pivot is `deploying` in production.** Everything before it can be dropped without a trace
  for users. After it, the only automatic compensation is the previous digest, and a `forward-only`
  release has none: it must name a repair path before it may start (REQ-DELIV-047).
- **`rollback_failed` halts the environment.** Compensation is not retried forever, because repeating
  a failed rollback on an unknown state can do harm. It stops, calls a person and waits.

### 6. Which artefact is promoted

The maintainer's order puts the development deployment before the merge, and the artefact must not
be rebuilt. A merge makes a new commit, so a rule on commits would always force a second build. The
rule is on the **source tree**: a digest belongs to the tree it was built from, and a release may use
it only if `git rev-parse <main>^{tree}` is the same tree.

Measured (S23): the tree is equal after a squash, a merge commit and a rebase when the branch was up
to date, and differs when it was not.

| Case | What happens |
|---|---|
| Branch up to date when merged | same tree: the tested digests go to acceptance, then production |
| Main moved first | different tree: the candidate is void. The branch is updated, built and tested again before the merge |
| Merged anyway | one new candidate is built from main and passes development and functional tests before acceptance |
| Several tasks in one release | the candidate of the last merge: its tree contains the others |

A candidate is a **set** of digests, one per component. A frontend must therefore read its addresses
when it starts; one built with an environment's address inside cannot be promoted (REQ-DELIV-039).

Builds run for branches of the same repository, never for forks. A branch could change its own build
workflow and publish a digest that does not come from its tree. Where attestations are available, the
promotion check verifies the workflow and the commit. Where they are not (private repositories below
Enterprise Cloud, S5), it cannot, the record says `provenance: unavailable`, and a review is required
for a change to the build files. That risk stays.

### 7. Branches, acceptance and hotfix

There is one long-lived code branch, the main one. **Acceptance and production do not have branches**: an
environment branch would mean a merge between acceptance and production, so a new commit and, as soon
as the branches differ, a new tree and a new build, against A6. What is where is the ledger's answer,
checked by observing.

A hotfix cannot start from main when main holds work that is not accepted:

1. `foundry delivery hotfix <item>` creates `hotfix/<item>` from the source commit of the digests in production;
2. its candidate is built there; receipt, unit and end-to-end tests are the same;
3. it skips development and takes acceptance next. A release that was there returns to `acceptance_queued`;
4. a person accepts and a person approves production, as always;
5. its source commit is tagged, and a pull request brings the change to main. Until that is merged, the next normal release is refused.

The production environment must accept deployments from the main branch and from `hotfix/*`.

### 8. The receipt

`receipt.v1` (branch `wave1/m94`, not merged) is a private file on one machine, with no digest and no
tenant. It is not changed. `foundry delivery evidence` writes a reduced copy to the ledger under the
commit's id: commit, tree, state, the kinds of command with their results, the acceptance ids. No
paths, no arguments, no session id.

The promotion joins four facts: receipt commit = source commit = the commit CI tested = the commit
that produced the digests. The receipt's changed files must be empty. The receipt is what a
developer's machine states; **CI runs the tests again**, and a green receipt never replaces a red run.
If the branch was only brought up to date with main and git can repeat that merge without a conflict,
the receipt is carried over (REQ-DELIV-036). A hotfix written without Foundry has no receipt: open question 5.

### 9. Unattended writes and the tiers of M17

The M17 gate works on the names of MCP tools, inside a session. It cannot see an API call made by CI,
and asking in CI has no one to answer. The tier is therefore a property of the **operation**, in one
table used by every adapter:

| Path | Who performs it | What stops it |
|---|---|---|
| MCP, in a session | the model | the M17 gate: asks for `outward` and `irreversible`; headless means denied |
| Command line, in a session | the model, through the shell | a new rule in `guard-bash` for outward `foundry delivery` verbs: asks |
| API, in CI | the engine | the operation must be in `automation.allow`, in the tenant file on the default branch, which a person reviewed. `irreversible` can never be listed |
| Production | the CI's deploy job | the environment's approval, by a person |

What may be listed: move an item's column, write its link, comment, post to a named channel, deploy to
development, deploy to acceptance. What may not: production, merge, delete, permissions, protection rules.

This is a standing permission for a fixed program, while D81 allows only one run at a time for an
agent. The two fit only if the maintainer agrees that the engine is not an agent (open question 1).

**A gap that stays:** a session with a provider's token in its environment can call the provider with
`curl`. The gate does not see it. The tenant's credentials should therefore exist only in CI and in
the MCP client's own sign-in, not in a developer's shell. `foundry delivery check` warns when it finds one there.

### 10. Production approval when the plan does not offer it

| Forge and plan | Mechanism | Strength |
|---|---|---|
| GitHub, public repository, any current plan; private, Enterprise | required reviewers, no self-review, no administrator bypass | the platform holds the secrets until a person approves |
| GitHub, private, Pro or Team | `person-started`: a named approver starts the production workflow by hand for one release id; secrets are limited to the main branch and `hotfix/*` | weaker: the check on the person is our code in a reviewed file, not the platform's rule. Not allowed at `scale: enterprise` |
| GitHub, private, Free | none: no environments (S1) | production is `absent` |
| GitLab Premium or Ultimate; Azure DevOps | deployment approvals; approvals on the environment (S12, S13) | platform |
| GitLab Free | `person-started`, as above | weaker |

The record always says which mechanism was used. Whether the weaker one is acceptable is open question 2.

### 11. The ledger

Branch `foundry/delivery`, with no common history with the code, protected against forced pushes and
deletion where the plan offers rulesets (S6):

```text
tasks/<item>/<seq>.json        one transition of a task
releases/<id>/<seq>.json       one transition of a release
evidence/<commit>/<kind>.json  reduced receipt, test results, candidate
environments/<name>/<seq>.json deployments, rehearsals, halts
outbox/<key>.json              an effect to perform
sent/<key>.json                its result: provider id, attempts, time
dead/<key>.json                what could not be processed, and why
```

One file per step means that two subjects never conflict, and two writers of the same step always do.
Each entry holds the hash of the one before it for the same subject. Entries are never pruned: the
ledger is history (A3). That can conflict with a duty to limit how long data about people is kept, or to erase it:
account ids stay in git history. A closed ledger can be archived under another name and a new one
started from a snapshot without ids. How long is allowed is for a lawyer (open question 8). An effect is finished when `sent` holds its key; the outbox file stays.

On a public repository the ledger is public. It holds account ids and digests, never names, addresses
or text (REQ-DELIV-025).

### 12. Tenant isolation

A tenant is one repository: its file, its ledger, its CI secrets. No process loads two. There is no
shared store that could leak, and no Foundry service. A wrong `tenant` id in an event is refused.
What is shared is the provider side: a Jira token that can see every project of a company is as wide
as the person made it. The check asks for a service account limited to one project and cannot prove it was done.

### 13. The desktop application

It opens a tenant's repository, shows the ledger, edits the tenant file and starts the same commands.
It can also guide the analysis and the project's creation by opening a Claude session. It holds no
state of its own and no credential, and it is not the engine: a closed laptop must not stop a
release. It can show several tenants side by side, reading each one separately.

## The integration, failure by failure

### Synchronous or not

| Call | All four conditions for a synchronous call? | Choice |
|---|---|---|
| Event → engine | no: the sender does not need the result | asynchronous: started, not done |
| Engine → tracker, chat | no: a release must not depend on their availability | asynchronous, through the outbox |
| Engine → forge, registry, before a promotion | yes: the decision needs the answer, one level deep, no loop over a collection | synchronous, 10 s per call; no answer means no promotion |
| Deploy job → environment | the command waits for the target | synchronous inside the job, with the environment's own time limit; the engine only observes |

Three services in series at 99.9% each give 99.7%, about 2 h 11 min a month. With tracker and chat
behind the outbox, a promotion depends only on the forge, the registry and the target. No availability
figure was verified for these providers; the reason to keep the chain short does not depend on it.

### The failure table

| Failure | Detected by | Caller sees | System state | Recovery |
|---|---|---|---|---|
| Time-out, the request was applied | the effect is in `outbox` with no `sent` | exit 2 | the provider has it, the ledger does not | read first, then record. Tracker: the column is already right. Deployment: observe the digest |
| Time-out, the request was not applied | the same: they cannot be told apart | exit 2 | neither has it | the same read finds nothing, and the call is made again |
| Duplicate delivery | the fact gives no transition, or the step's file exists | exit 0, no change | unchanged | none |
| Out-of-order delivery | the engine reads the present fact | exit 0 | the present fact | none; the older event changes nothing |
| Engine slower than the events, for long | age of the oldest waiting effect and of the last full reconcile | `status` exits 1 | correct but late | events for one subject collapse into one reconcile; only the last message per subject is sent; raise the interval |
| Poison event or effect | parse failure, or five failed runs | the run ends 1 | the subject keeps its state, the item is in `dead` | fix, then `foundry delivery replay <key>` |
| Answer the adapter cannot parse, unknown value | the adapter's strict reading | exit 2, or `unmapped` | no transition | new mapping in data; the native value was kept |
| Ledger or forge not available | push or fetch fails | exit 2 | no transition and no effect: effects follow the push | the next reconcile. A deployment in progress ends by itself and is observed later |
| Crash after the effect, before recording it | `outbox` without `sent` at the next start | nothing | the effect was done once | repeated: no effect for the tracker and deployments, possibly a second chat message |

### Delivery and idempotency

Delivery is **at least once**. With the keys below the effect is effectively once, except for the
chat, where a duplicate message is possible and accepted. Exactly-once is not promised anywhere.
Order is kept per task and per release, never between them.

The key is `sha256(tenant, subject, operation, target, seq)`: facts of the domain, not transport ids.
It lives as long as the ledger. The same key with another content is a bug: refused, exit 1, dead letter.

| Operation | Strategy |
|---|---|
| Move an item's column | natural: it sets a state. Read, skip if already there |
| Create an item | the key is stored in the item and looked up first. Search can lag, so an unknown outcome is read again after the overlap time before any second try. A crash before the key is stored can still leave a double, which the plan step shows |
| Link an item to its delivery | Jira remote link with a fixed `globalId`, which updates (S21) |
| Comment | one comment per task, updated; its id is stored in `sent` |
| Post to the chat | one message per subject, updated through its stored id. A lost answer can cause a second one |
| Deploy | natural: "this environment runs this digest". Observe before and after |
| Ledger step | the file name and a non-forced push |

### Flow limits

| Hop | Bound | At the bound |
|---|---|---|
| Runs of the engine | one per tenant, with a queue that keeps the waiting ones (`queue: max`, up to 100, S3) | extra starts are lost; the schedule catches up |
| Effects per run | 100, one call at a time per provider | the rest waits; oldest first |
| Chat | one message a second per channel | wait; collapse per subject |
| Tracker | one call at a time; obey `Retry-After` | stop for this run after 3 failures in a row |
| Candidates for one environment | one in test, the others in the ledger in order of arrival | a task with a newer commit replaces its own older entry only |

The alert is the age of the oldest waiting effect: over two reconcile intervals, `status` exits 1 and
the workflow run fails, so the forge shows it even when the chat is the part that is down.

### Retry policy

1. **What:** time-outs, 408, 429, 502, 503, 504, for operations with a key. Never 400, 401, 403, 404, 422.
2. **Wait:** full jitter, `random(0, min(20 s, 1 s × 2^attempt))`.
3. **How many:** 3 attempts in a run, 5 runs, then dead letter. The run's time limit wins over both. A run in which the provider was down for everyone does not count, so a long outage does not fill `dead`.
4. **Budget:** retries at most 10% of the run's calls, or 3 if greater.
5. **Where:** only in the adapter's HTTP client. Workflows do not re-run jobs by themselves, and MCP calls from a session are not retried.
6. **`Retry-After`** is obeyed; if it exceeds the run's limit, the effect waits for the next run.

**Circuit breaker:** after 3 failures in a row the provider is left alone for the run. The next run
makes one trial call first. While it is open, reads give `could-not-measure` and effects wait.

**Dead letters:** any entry in `dead` makes `status` exit 1. They stay in the ledger. The procedure is
the runbook `.foundry/runbooks/replay-delivery.md`, to be written in DC-2.

### Compensation

| Step | Compensation | Repeatable |
|---|---|---|
| Item moved | move it to the state the ledger says | yes |
| Message sent | update it, saying what changed. It cannot be unsent | yes |
| Deployed to development or acceptance | deploy the previous digests | yes |
| Merged | a revert pull request, by a person | — |
| **Deployed to production (pivot)** | previous digests if `reversible`; otherwise the named repair path | once, then halt |

Between steps, others can see a release in progress. The countermeasures: `foundry/delivery` stays red
while a candidate is under test; the environment's entry in the ledger is a visible lock; and every
fact is read again before the pivot.

## Consequences

<!-- adr.v1: consequences.positive / .negative / .risks -->

**Positive**

- No step after the pull request depends on an open session, and no Foundry server exists to fail or be attacked.
- The digests in production are the ones that were tested, and the ledger says by whom and when.
- A provider or a stack is added as an adapter and data. The same core runs on fixtures, offline.

**Negative**

- We accept performance efficiency at about 30 minutes by default for a tracker change, in exchange for security: no credential of the forge inside the tracker.
- We accept repeated work for the correctness of the artefact: each merge voids the tested candidates of every other open pull request. With N of them ready, one merge can cost N builds and N functional runs. A shared development environment runs them one at a time.
- The user's repository gains a workflow, a branch and, when private, a running cost.
- Production on a private GitHub repository below Enterprise has either a weaker approval or none.
- Six contracts, two state machines and a set of adapters must be maintained.

**The strongest argument against this decision.** It rebuilds a workflow engine out of a git branch
and a CI scheduler. Both are weak at it: no transactions across subjects, no timers, late or dropped
schedules, a history that anyone with write access may try to alter. Products made for this exist,
and the vendors' own integrations (option D) would connect Jira, GitHub and Slack with no code
of ours. If most users stay on one forge and one tracker, neutrality is paid for and not used, and we
carry the maintenance alone. The answer is only partial: we found no such integration that refuses a
promotion for a digest that was not tested or a receipt that does not match, and that refusal is what
Foundry is for. So DC-1 to DC-3 build that refusal first, with no provider account. **If the pilot shows that people want
the messages and the board and not the refusal, stop after DC-5 and choose option D for the rest.**

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| Someone with write access forges the ledger | `verify-ledger` exits 1; the promotion check finds a different fact | protected branch; facts read again from their owners | release engineer |
| A branch publishes a digest that is not from its tree | provenance check fails, or `unavailable` in the record | attestations where offered; required review on build files | supply-chain guardian |
| Schedules are late or dropped | age of the last reconcile | forge events; start by hand; optional push from Jira | pipeline engineer |
| Rebuilds after each merge slow the team | candidates voided per release, from the ledger | small pull requests; one environment per task (later) | maintainer, at the review of this record |
| A provider changes its tools or endpoints, as Jira's search did | the conformance suite against recorded answers; `unmapped` count | the adapter is the only place that knows the provider | integration architect |
| The rule on the engine and D81 is read as a way around the gates | an operation in the ledger that is not in `automation.allow` | fixed list; irreversible never allowed; changes to the file are reviewed | security architect |

## Fitness function

```bash
node --test plugins/foundry-delivery/test/architecture.test.mjs
```

This file does not exist yet: the record is `proposed`, and DC-2 writes the test. It must fail when: the core
names a provider, a build tool or a cloud; an operation has no tier; an irreversible operation can be
listed in `automation.allow`; a workflow of the cycle calls a model; an import is neither Node's nor
Foundry's; or a pair of states outside the two tables is accepted. The record becomes `accepted` only
with the command passing. Wired into: the repository's test job, through `plugins/*/test/*.test.mjs`.
Failure means: move the provider's knowledge to its adapter, or write a new record.

## Implementation notes

- **Where it lives:** proposed as a new plugin, `foundry-delivery`, because not every user of the kernel
  needs an engine, and the kernel's surface is to be frozen at 1.0. The schemas must be in
  `plugins/foundry-core/schemas/` (fact-0015). The alternative is `foundry-ops` (open question 6).
- **What it reuses:** `lib/stacks.mjs` and `data/stacks.json` (M94) for commands, `lib/config-layers.mjs`
  (M95) for the guard on the file, `check-result.v1` for check results, `connectors.json` (M70) for provider facts.
- **Order:** [`delivery-cycle-milestones.md`](../requirements/delivery-cycle-milestones.md).
- **What changes in existing assets:** `sync-tracker`, `jira-setup`, `slack-workflow`, `scaffold-pipeline`
  and `release` stay as the instructions a session follows, and point to the engine. The seven defects
  of the inventory are fixed on their own.
- **Exit path if we are wrong:** delete the engine's workflow. Pipelines, environments and approvals
  still work, because they belong to the project. The ledger stays readable as plain files.

### Open questions for the maintainer

1. Is the engine in CI, a fixed program with a reviewed list of operations, outside the "one run" limit of D81? If not, every tracker and chat write waits for a person.
2. Is the pilot repository public or private, and on which plan? Is the weaker `person-started` approval acceptable on private Pro and Team?
3. Who approves production and who is the deputy, and after how long do the reminder, the escalation and the expiry come? Proposed: 1, 2 and 7 days.
4. Where does the pilot run: which target, and which Jira site and Slack workspace?
5. Can a hotfix written without Foundry, so with no receipt, go to production on a named person's written acceptance? Proposed: no in the pilot.
6. A new plugin `foundry-delivery`, or part of `foundry-ops`?
7. One shared development environment per project first, or one per task from the start? Proposed: shared.
8. How long may the ledger keep account ids of the people who worked and approved? This needs a lawyer, not Foundry (`docs/research/delivery-system.md` §7.3).

## Related

- Supersedes / superseded by: —
- Depends on: ADR-0006 and ADR-0008 (configuration layers; the second on `wave1/m95`)
- Requirements: `REQ-DELIV-001` to `REQ-DELIV-064`
- Roadmap: M17 (tiers), M48 (.NET), M63 (contract v2), M70 (connectors), M94 (receipts and stacks), M95 (layers), M101 (overlap), M110 (engagement), M136 (unattended runs)
- Memory facts: fact-0002, fact-0003, fact-0015, fact-0021, fact-0025
