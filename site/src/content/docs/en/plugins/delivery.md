---
title: emberdoor-delivery
description: "Incubating. Checks the delivery your own platforms run: what is configured, what is missing, what your platform does not enforce and what costs money."
sidebar:
  order: 6.5
last_reviewed: "2026-12-31"
---

`emberdoor-delivery` answers one question in one place: is a person really asked before production? It is for a team whose tracker,
chat, pipeline and environments already exist. You describe them in one file. One command says what is configured, what is missing,
what your platform does not enforce and what costs money.

:::caution[Incubating]
This plugin is off by default, and today it checks, and shows what GitHub shows. The delivery cycle it prepares is **not available**: see
[what it does not do yet](#what-it-does-not-do-yet). The format of the file is fixed; more parts will use it.
:::

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-delivery@emberdoor
/plugin enable emberdoor-delivery@emberdoor
```
<!-- gen:enable:end -->

## What it does today

- Reads `.emberdoor/delivery.json`, the description of your delivery. It refuses an unknown key, two productions, and a value that
  looks like a credential, without printing it. It recognises known kinds of credentials, not every one.
- Looks whether the folders, scripts and runbooks named in the file are in the project, and whether the file names the repository
  that this folder comes from. It runs nothing.
- Lists every part with its state and with who does it: your platform, Emberdoor, a person or nobody.
- Says which plan of your vendor offers what is missing, with the page that says so and the day it was read.
- With `--online`, reads from GitHub whether an environment has a rule that holds a job until a person approves. It makes read-only
  calls, with your own token. It does not read your workflows: only a job that names the environment waits.
- Says, for the tracker and the chat, whether the platform's own automation is configured, missing or not checkable, how to set it up and which
  permission that needs. In this version every one is `not-checkable`: you have to look at it yourself.
- Shows [what GitHub shows now](#what-github-shows-now) of your items, changes, checks, releases and environments. It only reads.
- Asks you before Claude writes `.emberdoor/delivery.json` with a file tool or with a shell command that names the file. An override
  does not remove the question. [Some ways are not seen](#hooks).

[Check a delivery](/en/how-to/check-a-delivery/) goes through it step by step.

When a run has both findings and something it could not measure, it exits 1.

## What it does not do yet

- It fills the record from GitHub only, and [not every state can be reached](#what-the-record-gets-from-github). It writes no check on a commit there.
- It does not refuse a build that was not tested. Until it does, only the rules of your code platform protect production.
- It gives no database or files to each task.
- `--online` and `read` know GitHub's public site only. GitLab, Azure DevOps, a server of your own and another pipeline give exit code 2.
- It does not read whether the automations of your tracker and your chat are active. It lists them for you to look at.
- It accepts one production environment.

## What GitHub shows now

```bash
emberdoor delivery read                             # the repository named in .emberdoor/delivery.json
emberdoor delivery read --repository owner/name     # any repository you can see, with no file
emberdoor delivery read 142                         # one item, or one release by its tag
```

It goes through your own `gh`, which keeps your credential to itself. When the delivery file names a variable for the forge's
token and that variable is set, it uses that token instead. Emberdoor never asks for a credential, and never stores or prints one.
Every call is a GET, and nothing is written: no record, no check, no file.

For each item you see the assignee, the change that closes it, its checks and the release that holds it. For each release you see
its commit, its items and where that commit was deployed.

**Not known is not done.** GitHub does not show all that the cycle asks for. It says that a check passed, and not how many tests
ran. It says that a deployment succeeded, and not which build is running now. When what happened goes further than what can be shown,
the state is *not known*, with the reason. So a merged and closed item is not shown as delivered.

| What you may see | Why |
|---|---|
| fewer checks than on the site | the last attempt of each check is counted. GitHub's page counts every attempt, and a skipped one as passed |
| *no longer keeps them* | GitHub deletes old results. No result is not a pass |
| *not looked at closely* | one run follows 10 items and 3 releases. Ask for another one by its key |
| *reading stopped* | one run reads the 200 entries that changed last |
| *not given*, exit code 2 | a missing right, the network, or the rate limit, with the time when it starts again |
| a change *from a fork* | anyone can write "closes #1" in a change from a fork, so it counts only once it is merged |

An item is linked to a change by GitHub's closing keywords in the change's description, such as `Closes #142`.

## What the record gets from GitHub

`emberdoor delivery reconcile --task 142` reads the history of an issue and writes what it proves into [the record](#the-record). It asks like `read`: GET only, through your own `gh`,
or with the token in the variable that the delivery file names. When that variable is set, `gh` is not used. The token that [Check a delivery](/en/how-to/check-a-delivery/) describes, with **Metadata** and **Actions**, is not enough here, and GitHub's list of permissions for
a fine-grained personal token names none for checks. So leave the variable empty and use `gh`, or use the token of a workflow
with `contents: write` for the record and `actions`, `checks`, `statuses`, `issues`, `pull-requests` and `deployments` on `read`.

| State | When it is reached |
|---|---|
| `assigned` | somebody is assigned to the issue: without an assignee it stays `planned`, also when it was closed. With `tasks.json`, also an approved analysis on the branch `analysis/<key>` |
| `in_development`, `in_verification` | a change says that it closes the issue. A red check sends it back |
| `mergeable` | every check on the last commit has ended and none is red, and the counted tests passed. Only without an environment of development, with `branches.development` or `oneEnvironment` |
| `dev_queued` | the same, in a project with an environment of development. It stops here |
| `merged`, `in_release` | the change was merged after that, and a release that you name with `--release` lists the issue |
| `cut` | a release was published. It stops here |

**A green check does not say how many tests ran,** and a run in which none ran is green as well. So the task waits until your pipeline says the count, with a status on the commit that
it tested. [Get delivery records from GitHub](/en/how-to/check-a-delivery/#get-delivery-records-from-github) sets this up in four steps.

**The counts are what somebody said.** Whoever can write a status on the repository can state any count, and Emberdoor does not look at who posted it. A kind of test cannot begin with `check-`, `pipeline-` or `status-`.
A status under `emberdoor/tests/` whose kind is not a valid name, such as `e2e_ui`, keeps the task back.

**Not known from GitHub, and never guessed:** which build runs in an environment, who approved a deployment and when, a change that was linked to the issue by hand, and whether the target branch
moved on after the checks. For the last one, turn on *Require branches to be up to date before merging*. A task with more than 25 pushes, or a list that is longer than one run reads, is
exit code 2. One run makes at most 100 calls, and that limit is reached first: each commit of a task takes five, one more for each run of a workflow and one for each earlier attempt.
Where each commit starts 5 runs, a task gives exit code 2 at 11 pushes, every time. Name one task at a time in a project with many.

**When the checks count as passed.** Every pipeline on the commit has ended, the last attempt of each run of GitHub Actions ended as success, neutral or skipped with no red job,
no commit status is pending, and at least one job of GitHub Actions passed. Neutral and skipped do not block, because a job with a condition ends so; they are never the pass.
A check of another app can keep the task back and is never the pass.

- A red run is made up for only by a later attempt of the same run.
- A red check of another app stays red for that commit: push a new commit.
- A run that was cancelled gives no pass.
- A task that is `mergeable` goes back to `in_verification` when a run is made again, a new pipeline or check begins or a status is pending, and `status` names it. It is
  `mergeable` again when all has passed. A red result sends it to `in_development`, whatever else runs. So the record holds both moves also when nobody looked in between.
- A check that GitHub shows late, with a beginning before steps that are recorded, still counts: a red or unfinished one takes a `mergeable` task back, and a green one changes
  nothing. Nothing is removed: a `reconciled` step that names no account says what was seen. After the merge the task stays where it is, `reconcile` exits with 1, and `status`
  names the red result and does not exit with 0.
- A workflow that starts when the change is closed and fails keeps the task from `merged` until it passes. A task that was `mergeable` stays so although the change is merged.
- A pipeline that ended without a job, red, cancelled or waiting for an approval, keeps the task back, also one of another app.
- After a branch is renamed, GitHub may no longer list its earlier pushes: the exit code is then 2.

**What `mergeable` does not say:**

- that GitHub lets the change be merged: a draft, or a change with conflicts, can reach it;
- that the pipeline of another app has run: one that is queued and has shown no check is not waited for;
- that a workflow which did not start at all, for example because of a filter on paths, would pass;
- that a run which somebody deleted was green: a deleted run leaves nothing to read;
- that somebody with the right to write opened the change. In a public repository of an organisation a member who can only read may open one from an existing branch, with `Closes #70` in it;
- that the counts came before the merge: counts said after it give `mergeable` and `merged`, dated at the counts.

**The yes to an analysis is what the file says.** The account in the approval file is not compared with who committed it, so whoever can write on the analysis branch can write the yes of another person.

With `tasks.json`, a credential that may not read the contents of the repository looks the same as a task without an analysis. A yes is not judged when GitHub names no account for who wrote the analysis
and more than one person is known, and a document larger than 64 KiB is not read: both are exit code 2.

## Your own names

A project can give its own name to each state and to each environment. The name is shown beside the state and does not make a new one.

```json
{
  "stateLabels": [{ "kind": "task", "state": "in_functional_test", "label": "Testing with the client" }]
}
```

An environment takes a `label` of its own, next to its `id`.

## The order of your project

Without these keys, work is merged into the default branch after it was tried in development, and a release is accepted before production. Two keys of
`tenant.v2` change that:

```json
{
  "schema": "tenant.v2",
  "branches": { "development": "develop", "mergeInto": ["develop"] }
}
```

- **`branches.development`** is the branch that work is merged into before it is tried. Only a change into that branch counts as the merge of a task. When the project
  has no environment of development, the checks of the change are enough to merge it. The default branch is for what was tried and approved, so it cannot be this one.
- **`branches.mergeInto`** lists the branches that a person may merge into from the desktop app. Empty or missing means none. Nothing reads it yet.
- **`oneEnvironment: true`** says that production is the only environment. Publishing then needs the approval of production, a person tries the release there, and their yes
  ends it. A no of somebody whom production lists sends the release to `rolling_back`; the no of anybody else keeps it from `live`.

**The states of your tracker** can also be matched in `.emberdoor/tracker.json`, by the desktop app (`stepStates` and `otherStates`). That file counts. When it and
`tracker.stateMap` say different things of one state, `check` exits 1 and names the state. When it cannot be read, the exit code is 2.

## Analyses and answers given in the app

**An analysis comes first where the group says so.** In a project that has `.emberdoor/tasks.json` on its default branch, a task goes from `planned` through `in_analysis` and
`analysis_ready`, and it becomes `assigned` only with an assignee and an approved analysis. The branch of an analysis does not start development, in any project.
The yes has to come from an account that `approvers.analysis` lists, and it names one version of the analysis and one text of the task: when either changes before development began,
another yes is needed. In a group of two or more nobody approves their own analysis. An empty list means nobody. So does a file that is there and cannot be read: `reconcile` then
ends with exit code 2.

**The answer of a trial** is a file of the record, `decisions/<release>/<id>.json`, in the form `approval.v1`. A yes accepts the release when the environment lists the account and
its approval is not `platform`. A no closes that version, whoever gave it. A yes can be taken back by who gave it. An answer is always `stated`, and it never stands for the approval of
production. `reconcile` lists the ones that do not count, with the reason.

## The record

The record is one history of every task and release, on the branch `emberdoor/delivery` of your own repository. Each step is one small file, chained to the
one before. The whole cycle is tested against a simulated platform. From GitHub it gets [a part of it](#what-the-record-gets-from-github):

| Command | What it does |
|---|---|
| `emberdoor delivery reconcile` | reads the platforms, computes the states again, and adds only what is new. It never merges or forces a push |
| `emberdoor delivery status` | shows the state of each task and release, since when, and who acts next |
| `emberdoor delivery why <digest>` | shows how a digest got where it is: item, commit, tests, receipt, approver, environments, or `missing` |
| `emberdoor delivery verify-ledger` | finds a step or a result that was edited, removed or reordered, and a branch that was rewritten since you last read it |

**A step states a fact and does not prove it.** Anyone who can write to the branch can add a well-formed step. So `reconcile` never starts from the recorded state
alone: it computes the history again from the platforms and adds nothing unless they give every recorded step again, with its accounts, results and digests. `why` gives the
link to the platform that holds each fact, and marks the ones that only the record holds.

**Who moves a release on.** Passed tests accept nothing by themselves: a release waits for a named person, also where the approval is `manual`. Where the delivery file says
`platform`, only the platform's own approval counts. A yes counts for the environment it names, when it comes after the tests it is about. A rejection counts from anybody, at any time
until production is being changed. `status` shows beside each release whether the word was `enforced` by a platform, only `stated`, or `manual`, and who gave it.

**Who may approve is read for each environment,** in its own `approvers`. A list that is missing or empty means that **nobody** may approve there, and for production that
nobody may confirm: no approval counts, not even one that the platform enforced. A task of a release that was deployed anyway is not proven either. `reconcile` then ends with exit code 2 and names the environment. A list that cannot be read stops the whole run
in the same way, and nothing is recorded. `emberdoor delivery check` names an environment that lists nobody before you need it.

**What it needs.** The job that writes the record needs permission to write to the repository. On GitHub that is `contents: write`, beside
[what it reads](#what-the-record-gets-from-github). The permission covers every branch without protection, so protect the main one and keep this job apart from build and test.
This version writes no check on GitHub. The commands of the record need git 2.31 or later.

**Where the record is read from.** Only from the repository that the delivery file names, over https or ssh, whatever the remote is called and whatever `--remote` says. For a folder, `file:`, a fork or another
host, the answer is exit code 2, and a check that said `success` becomes `pending`. The delivery file on the default branch has to name the same repository. A host alias from `~/.ssh/config` is another name, so it is refused too.

The address has to be a plain one: `https://host/path`, `ssh://host/path` or `git@host:path`, with a port, a user or, for https, a password if you need them. In the path, the user and the password only letters without accents, digits, `.`, `_` and `-` are taken, with `~` in a password and `%20` for a space in the path. Anything else is refused, also when git could use it: a `%40` in a user, for example. Then leave the user and the password out of the address and let the credential helper of your account give them.

What `git replace` or `.git/info/grafts` changed in the clone is not used. A clone that borrows objects from another folder is not read at all: `--reference` and `--shared` make one, and so does a link in `.git/objects`. The answer is exit code 2.

`reconcile` relies on the objects that the clone holds: git does not check them again when it reads them. Run it in a new clone from your platform that only you or your pipeline can write to.

**Git settings in the repository.** A setting can start a program or send git somewhere else. So before each call to the remote, the names of the settings in the repository's own files are read, never their values, and only the ones known to do no harm are let through.
Any other one ends the command with exit code 2 and its name. Take it out of the repository, or set it for your own account with `git config --global`: the settings of your account are your choice. No hook is started, no submodule is entered, and no variable whose name begins with `GIT_` is passed on. So a key named in `GIT_SSH_COMMAND` or `GIT_SSH` is not used: name it in your account, with `git config --global core.sshCommand` or in `~/.ssh/config`.

| How the clone was made | The commands that ask the remote |
|---|---|
| `git clone`, also with `--depth`, `--single-branch` or `--origin` | work |
| `actions/checkout` with its default token, also with `submodules` | work |
| `actions/checkout` with `ssh-key` | exit code 2: it writes `core.sshCommand` into the repository. Use the default token |
| `git clone` with `--filter`, `--sparse` or `--recurse-submodules`, and `actions/checkout` with `filter`, `sparse-checkout` or `lfs` | exit code 2 |
| `git clone` with `--reference` or `--shared` | exit code 2, also for the commands that ask no remote |

A setting for one address, `http.<address>.extraheader`, is let through only for the host of your repository over https: it is how `actions/checkout` passes its token.

**When you rewrote the branch yourself.** This clone keeps reporting it, and nothing is added. Check the branch, then run
`git update-ref -d refs/emberdoor/delivery`: the clone starts again from what the branch holds now.

An acceptance that was only stated does not open production, and `status` says so. Nobody can tell from outside whether a person approved their own work:
if that matters, let the platform forbid it.

**Which test results count.** `reconcile` records every test result the first time it sees it, for tasks and releases, whatever it says and also when it stops for another reason. Then one rule holds:

| A recorded result that | Exit code | What makes up for it |
|---|---|---|
| failed | 1 | a later complete run of the same test |
| skipped a test, ran none, or could not be measured | 2 | a later complete run of the same test |
| is no longer on your platform as it was | 2 | nothing, for the task or release that it belongs to |

Until then a release does not become `live`, a task does not become `mergeable`, and the check on the commit is not `success`. A state that was reached before stays in the record. A complete run skips no test and runs at least one. It has to be the same test in the same
environment: for a release on the same digests, for a task on the same commit or a later one of its change. A test that the delivery file does not name counts too.

**Exit code 1 for an open task means that a test of it is red.** The command itself worked: it read and recorded everything. It is so also while somebody is still working on the task.
With no task or release named, one open task with a red test is enough for exit code 1.

**When a task has two changes,** a pass on one counts for a result of the other only after the other was merged, and only when it ran on code that holds that merge: on a later merge, or on a source tree
that the platform gave after it. When you close a change without merging it, a later pass on the other change is enough. The check of the task follows the change that was opened last.
`success` is only for the commit that was tested. A new commit on a task that is merged or delivered is `pending` and stays so, also when it is tested: open a task for that work.
On the other change `success` is only ever taken away, so to merge that one after a bad result, open it again as a new change.

**When a release is live and one of its results is bad,** its tasks stay `in_release` and do not become `delivered`. A task that was `delivered` before stays so, and its check is not `success` any more.
For the task, two things make up for it:

- a later complete run of the same test on the same digests, unless the result was deleted;
- a newer release that holds the change of the task and is live, with every required result passed and none skipped or not measured. The task is then `delivered` with the newer one.

The bad result stays in the record. `status` shows it in the history of the task, for example `release 1.5.0 failed verify in production (run/1200); delivered with release 1.5.1`. The old release still answers with exit code 1 or 2 when you name it.

`reconcile` asks git whether the newer release holds the change. That the platform lists the task in it is not enough.

| The newer release that is live | The task | Exit code |
|---|---|---|
| holds the change, and nothing stands against it | becomes `delivered`, also when a later release goes wrong | 0 |
| holds the change, and one of its own results is bad | stays `in_release` | 1 when a test failed, otherwise 2 |
| does not hold it: the change was reverted, was merged later, or the release comes from another branch | stays `in_release` | the one of the old release: 1 when a test failed there, otherwise 2 |
| cannot be read: lines of the change were written again, only a part of it is there, or your clone has not the commit | stays `in_release`, until you settle it as described below or a later release answers | 2 |

A release holds a change when each line that the change wrote is there as it was written, and nothing that it took out is back at its place. Lines that come back at another place of the file are not looked for. Work elsewhere in the same files does not matter.

**Repair a failed release with a change of the same task.** That change may write on the lines of the first one, and the task becomes `delivered` with the release that holds both. When a change of another task writes on those lines, the answer is exit code 2: git cannot tell a repair from a revert with other work on top.

**When another task wrote on the same lines, you can settle it.** `reconcile` names the release, the file, the lines and each later commit, with its task and change when the record knows them. It also prints the start of the entry to write. Look at the release, then put the entry into `.emberdoor/delivery.json`, in a reviewed commit on the default branch:

```json
{
  "schema": "tenant.v2",
  "confirmations": [{
    "task": "ORD-142",
    "release": { "id": "r-8", "commit": "1111111111111111111111111111111111111111" },
    "laterCommits": ["2222222222222222222222222222222222222222"],
    "meaning": "still-there",
    "by": { "provider": "github", "accountId": "1002" },
    "at": "2026-12-24T10:00:00Z",
    "reason": "I placed an order in production, and it is sent as before"
  }]
}
```

| `meaning` | The task | Exit code |
|---|---|---|
| `still-there`: what the task did still works in that release | `delivered`, always shown as *delivered, confirmed by* the account | 0 |
| `replaced`: another task does it in another way on purpose. Name that task in `replacedBy` | `replaced`, which is an end and not `delivered`. The check on the commits that were tested or merged is `neutral`, never `success` | 0 |

In this version no confirmation counts on a real project: `reconcile` does not read that rule yet.

- **It answers for one release only,** built from that commit, and for that complete list of later commits. When a later live release has one more commit on the same lines, the entry no longer counts, and the exit code is 2 again. You can write a new entry for the later release.
- **It covers nothing else.** A merge that is not in the release, a test that failed, was skipped or was deleted, and a clone without the whole history stay what they are.
- **A person writes it.** The account must be one of the `approvers` of the production environment; when that lists nobody, no entry counts. No command writes the entry, and Claude asks you before it writes in this file: do not let it sign for you. Nothing in the entry proves who wrote it, so every text says *not verified*.
- **It counts only while your platform protects the file.** Every change of `.emberdoor/delivery.json` on the default branch has to need the yes of an `approver` of production, of nobody else, and nobody may go around that. Where `reconcile` cannot see such a rule, or sees that there is none, the entry does not count and the exit code is 2. `emberdoor delivery check` answers 2 as well for a file with such an entry, because it does not read the rule yet.
  Without that rule, anybody who can write to the branch can write an entry, an agent too. An agent that works with the account of a listed person is that person for the platform. The rule is looked at as it is today, not as it was when the entry was merged.
  One change can add an approver and an entry that this approver signs. Whoever reviews the file has to look at both.
  While the rule is not seen, every `reconcile` that names no task and no release looks again at the finished tasks that rest on an entry: the exit code is 2 and their check becomes `pending`. One that names a task or a release looks only at that. So run it on a schedule without a name. One question that the platform does not answer is enough for this, and counts like a rule that is not there. When the rule is back, or the platform answers again, name each of these tasks to get its check back.
  `status` asks no platform. It still shows `delivered, confirmed by`, as recorded, and says below it that the rule was not looked at.
  Name the task as well when you take out the entry of a task that an earlier release had delivered: no other run notices that.
- After the step is recorded, the entry may leave the file. A task that an earlier release had already delivered gets no new step: keep the entry there.

That a person accepted the release after a trial does not count as this answer. It could count only if the record held the conditions of that task and the exact release that was tried. Today it does not hold them.

When a task has more than one merged change, the release has to hold all of them. If you revert the first one and do the work in another way, the task stays `in_release`: nobody can tell that from a task with a part missing.

**A change that you merge after the release went live counts too.** The task is not `delivered` until a release with nothing against it holds that change as well, and `reconcile` names the change that is missing. A task that was recorded as `delivered` before the merge keeps that state. If it was delivered by a newer release after a failed one, the exit code is again the one of the failed release, and its check is no longer `success`.

`reconcile` does not see that you went back to an older release after this one was `live`.

For this, run `reconcile` in a clone with the whole history and with the commit of the release, made without `--depth` and without `--filter`. A change that you copied to another branch, for example with `git cherry-pick`, is a different commit for git, so it is not recognised.

An older release that is no longer the last one to go live is looked at only when you name it, or while one of its tasks is not `delivered`.

**`neutral` lets a change be merged.** GitHub counts it like `success` for a required check. So `neutral` is given only to commits that were tested or are already merged: another open commit of a replaced task stays `pending`.

**When the record cannot be written or used,** no check becomes `success`. One that said `success` loses it when a result is bad, and always when the record was changed, was rewritten or is there only in part.
The next run with the whole record gives it back. If you name no task and the branch of the record is gone, `reconcile` does not know the tasks: name them.

One case is stricter. Before production, a failed run of a test that the delivery file names makes the release `rejected`, and you need a new one. After a run that skipped a test, or could not be measured, the release has to be accepted and approved again on the new pass.
A run that somebody deletes before `reconcile` saw it leaves no trace.
With no task or release named, `reconcile` always looks at the release that went live last too.

**Do not use exit code 0 as the permission to go to production.** It says that the state was read, also when the release is `rejected`: the first line of the text then says so and names the run.
No command of this version gives that permission. It stays with the approval on your platform.

**When you change the delivery file.** Each recorded step is judged with the file of the commit it names, so the old steps stay valid and only new ones follow the new file.
An acceptance that the new file does not take, for example from a person who is no longer on the list of approvers, does not move a waiting release on: it has to be accepted again.
Only commits of the default branch count. `reconcile` therefore needs the whole history: in GitHub Actions, set `fetch-depth: 0` for `actions/checkout`. A partial clone ends with exit code 2.

**When the platform deleted an old run.** `reconcile` stops with exit code 2 and names what is missing. You cannot make up for it in the delivery file.
A release needs a new release in its place; until then this also holds for the one in production. A task keeps its last recorded state, and new tests do not change that:
cancel the item and go on with a new one. So keep the results on your platform for longer than a delivery takes.

**When a fact arrives late.** A result can reach the platform after later steps were recorded. `reconcile` then stops with exit code 1, or 2 when the late result proves nothing, and prints the late fact and the hash of the last step.
If that is what happened, ask for a new computation in the delivery file, in a reviewed commit:

```json
{
  "schema": "tenant.v2",
  "reconciliations": [{
    "subject": { "kind": "release", "id": "r-7" },
    "late": [{ "ref": "run/77", "at": "2026-12-24T09:00:00Z" }],
    "upTo": "sha256:0000000000000000000000000000000000000000000000000000000000000000",
    "by": { "provider": "github", "accountId": "1002" },
    "at": "2026-12-24T10:00:00Z",
    "reason": "The result was written an hour late"
  }]
}
```

The next run adds one step that names the late fact, and computes the state again from the facts. You cannot choose the state. The old steps stay in the record and no longer count.
`status` shows the account as *said by*, because nothing proves who wrote it. A task that the release carried needs a request of its own.

**What it holds.** Keys, commits, digests, references and account ids; no name, address or message. On a public repository the record is public.

## What it will never do

Your platforms run the delivery, on your accounts and at your cost. The plugin does not deploy, approve, merge, move a
ticket or send a message. It holds no account of its own and no shared key, and it calls no server of Emberdoor.

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `check-delivery` | `/emberdoor-delivery:check-delivery [--online]` | `/emberdoor-delivery:check-delivery --online` |

| Skill | Use it when | Input → output |
|---|---|---|
| `check-delivery` | Use when a project is about to get its first environments, when nobody can say whether the approval of production is enforced, or before a release. Do not use it to deploy, to approve, to write a pipeline or to change a platform's settings. | project + tenant.v1 -> delivery check report |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `check-delivery` | `sonnet` | `medium` | you or Claude | Allowed tools: `Read`, `Grep`, `Glob` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
This plugin registers no hooks.
<!-- gen:hooks:end -->

The question about `.emberdoor/delivery.json` comes from the write gates of
[`emberdoor-core`](/en/plugins/core/), so it works even when this plugin is off. Those gates read the text of a command, so they do
not ask when a program writes the file itself (`node -e`, `python -c`), when the name of the file comes from a variable or from another
command, or when git changes it (`git apply`, `git checkout`). Review the file like any other in a pull request.

## Contracts

The file follows `tenant.v1`, or `tenant.v2` when it has `reconciliations`, `confirmations`, `branches` or `oneEnvironment`: change the value of `schema`, and nothing else. Each
environment in it follows `environment.v1`. A step of the record follows `delivery-step.v1`. The fields are in
[Contracts](/en/reference/contracts/). `tenant.v1` and `environment.v1` are published: a change to them is a new version. For a field they do not
have, use `extra`: nothing reads it, and the check names it. An example for Spring Boot, Angular and three environments is in
`plugins/emberdoor-delivery/examples/spring-boot-angular/delivery.json`. The output of `--json` is described in
`plugins/emberdoor-delivery/references/json-output.md`.
