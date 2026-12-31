---
title: emberdoor-delivery
description: "Incubating. Checks the delivery your own platforms run: what is configured, what is missing, what your platform does not enforce and what costs money."
sidebar:
  order: 6.5
last_reviewed: "2026-12-24"
---

`emberdoor-delivery` answers one question in one place: is a person really asked before production? It is for a team whose tracker,
chat, pipeline and environments already exist. You describe them in one file. One command says what is configured, what is missing,
what your platform does not enforce and what costs money.

:::caution[Incubating]
This plugin is off by default. Today it checks your delivery and shows what GitHub shows. The delivery cycle (the record, promotions and the pipeline) is **experimental: never tried on real platforms**, and off until you
[turn it on](#turn-the-cycle-on). See [what it does not do yet](#what-it-does-not-do-yet).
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

- It cannot fill the record from a real platform: `emberdoor delivery reconcile` answers `unsupported`, exit code 2. `read` shows the platform, and keeps nothing.
- It does not refuse a build that was not tested. Until it does, only the rules of your code platform protect production.
- `--online` and `read` know GitHub's public site only. GitLab, Azure DevOps, a server of your own and another pipeline give exit code 2.
- It does not read whether the automations of your tracker and your chat are active. It lists them for you to look at.
- It accepts one production environment.
- The format of [the record](#the-record) and of the pipeline that it prints may still change while the cycle is experimental. A later version may ask you to begin a new record.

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

## Your own names

A project can give its own name to each state and to each environment. The name is shown beside the state and does not make a new one.

```json
{
  "stateLabels": [{ "kind": "task", "state": "in_functional_test", "label": "Testing with the client" }]
}
```

An environment takes a `label` of its own, next to its `id`.

## Turn the cycle on

The cycle is experimental: never tried on real platforms. Its rules are tested against simulated ones only. While it is off, each of its commands ends with exit code 2 and does nothing; `check` and `read` always work.
To turn it on for a project, add this to `.emberdoor/config.json` and commit it, so that your pipeline finds it too. In a personal or global configuration the key does nothing, and `check` says so:

```json
{
  "delivery": { "experimental": true }
}
```

To turn it off, set it to `false`. This switch loosens no rule. Production always needs the yes of a named person, and a way back that was rehearsed before. On GitHub this version reads issues, changes and the printed pipeline, up to the tests in development. It does not
read Jira, the image registry, the halts of an environment or the approvals of a release. So on a real project `promote` still ends with exit code 2, and the printed pipeline deploys nothing. To try what works today without spending anything, follow [Try the delivery cycle on free plans](/en/how-to/try-the-delivery-cycle-for-free/).

## The record

The record is one history of every task and release, on the branch `emberdoor/delivery` of your own repository. Each step is one small file, chained to the
one before. The commands that work on it are built and tested against a simulated platform:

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

**What it needs.** The job that writes the record needs permission to write to the repository. On GitHub that is `contents: write`, and `checks: write` for the
check on the commit, and nothing more. The permission covers every branch without protection, so protect the main one and keep this job apart from build and test.
GitHub lets only an app write a check, and the token of GitHub Actions counts as one; a personal token cannot. The commands of the record need git 2.31 or later.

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

In this version no confirmation counts on a real project: `reconcile` reads no platform yet.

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

**When versions differ.** The record says which format it has. A version of Emberdoor that meets a newer one reads nothing, ends with exit code 2 and says so: update Emberdoor there, or the commit that your pipeline uses. It does not mean that the record is damaged.

**When a deployment broke an environment.** Nothing more is deployed there until a person has looked and starts `resume` on your platform. It counts only when one version is there, whole: the one of before, or the one that was being deployed.
If your platform has deleted the failed run, or somebody started it again under the same number, the record still remembers it: the exit code is 2, and a new `resume` is needed.

**When the clocks differ.** A bad result that your platform dates later than the clock of the computer refuses the promotion. A good one with such a date proves nothing yet: the exit code is 2, and the answer says how large the difference is.

**When the new version does not prove itself.** Where the delivery file says `previous-digest`, only a clean pass of the `verify` command keeps the new version. Any other end brings the version of before back: an exit code other than 0, a limit of time, a stopped command, or a run that somebody cancels during the verification.
There is one exception: when nobody can say what runs there, nothing is deployed again and a person has to look.

**A hotfix skips development and nothing else.** It has to start from the version that runs in production, and hold only its own fix. A commit that has not been released, and that the default branch or any other branch in your clone has too, is named and refused, also when it was copied with `cherry-pick` or squashed. The record says that development was skipped.
Emberdoor cannot see work that was never on another branch, or that somebody wrote again by hand: whoever reviews the change has to. It knows only the branches of the clone where it runs, so the clone has to hold them all.

**Your platform may ask for the approval of production twice.** In the pipeline that `emberdoor delivery pipeline` prints, the deployment and the second look after the tests both use the secrets of production, so your platform can hold each of them for a person. This is safe: the second one deploys nothing. It only looks whether the same version is still there.

**Which refs may deploy.** The pipeline that Emberdoor prints deploys to production from a published release, so from its tag. On GitHub the rule of the environment then has to name the tags of your releases, and your default branch for `resume`: a rule with branches only stops every release.
If your own pipeline deploys from a branch, a rule with branches only is right. Say which one it is in `.emberdoor/config.json`:

```json
{ "delivery": { "releasesFrom": "tag" } }
```

Write `"branch"` if you release from a branch, and keep the other settings of that file. For acceptance and production `check --online` then ends with exit code 1 if the rule stops your releases. If you do not say it and the rule names no tag, it asks you, and ends with exit code 2.

Also limit who may create those tags: whoever can create one chooses the commit.

**End-to-end tests on what was built.** Write the stack of your tests in `ci/end-to-end.stack.yaml`, in the format of Docker Compose. Name your images by variable, one for each component:

```yaml
services:
  api:
    image: ${EMBERDOOR_IMAGE_API}
  web:
    image: ${EMBERDOOR_IMAGE_WEB}
  database:
    image: postgres:17
```

`emberdoor delivery stack` starts it with the digests of the build, runs `endToEnd.command`, and removes the containers with their volumes, also when the tests fail or somebody stops them. If one of your images has a tag in place of the variable, nothing starts and the exit code is 1. If something is left on the machine, the exit code is 2, even when the tests passed. Your command gets the images and the name of the stack, and no credential. The stack file can mount folders of your computer into the containers, and the question before the start says so. `stack` refuses to start from a shell that holds a credential of an environment, and when Docker works on another machine. It does not see containers that your tests start in another way. With that file the printed pipeline uses this command; without it, a note says that nothing checked which images were tested. We tried it once with Docker Compose on a Mac, and never on GitHub.

**Make a repository ready.** `setup` reads your delivery file, looks at your code platform, and lists what the cycle needs: environments, labels, two branch rules, the branch of the record, the pipeline, and the automations that you switch on in your tracker and your chat.

```bash
emberdoor delivery setup --plan
```

`--plan` writes nothing. `--apply` makes what is missing, after a yes. It changes nothing that already stands, so it never removes a protection or changes who may approve. A step that needs a plan nobody could confirm is printed for you to do. **Today `--apply` cannot make anything on a real platform, GitHub included:** it gives exit code 2 and does nothing. We tested it on an imitation platform only. On GitHub, `--plan` reads the environments and the two branches. It does not read the labels.

**A database and a folder for each task.** Two tasks on one machine should not read each other's test data. Say in the delivery file which server is throwaway, by the name of the variable that holds its address, and give a pattern with `{item}`:

```json
"tasks": {
  "throwaway": {
    "databaseUrl": "TEST_DATABASE_URL",
    "database": "orders_{item}",
    "files": "tmp/tasks/{item}"
  }
}
```

```bash
emberdoor delivery area ORD-142 -- npm test
emberdoor delivery clean ORD-142
```

`area` makes the database and the folder, or finds the ones it made before, and runs your command there. In that command `TEST_DATABASE_URL` is the address of the task's own database, and `EMBERDOOR_TASK_FILES` is the folder. The address is never printed. It refuses a server that an environment uses, and a shell that holds the credential of an environment.

`clean` removes the database, the folder and the worktree of the item, and only what `area` marked for that item. A worktree with work that is not committed stays, and is named. The branch always stays. Files that git ignores go with the worktree, for example a local `.env`, and nobody can bring them back. So `clean` first shows everything that goes, with the name of each of these files, and then asks. Without a yes it removes nothing. For a worktree with such files, or with commits that are on no remote, `--yes` is not enough: a person has to answer at a terminal. A worktree in which `area` never ran always stays. `clean` does not ask your tracker whether the item is closed.

This works with PostgreSQL, through `psql` on your machine. We tried it once on PostgreSQL 16. Add the folder to `.gitignore`.

**`observe` asks before it runs your command.** The delivery file can name a command that says which version runs in an environment. That command is in a file of the repository, so `emberdoor delivery observe` shows it and the names of the variables it gets, and runs it only if you write `yes`. In a pipeline nobody can answer: write `--yes` there, as the printed pipeline does. Without an answer the exit code is 2.
The command gets the ordinary variables of the system, the names of the environment and of the component, and the variables that `credentials` names for that environment. If it needs another one, name it there, even if it is not a secret. This does not close it in: it runs with your account and can read your files.

**When the author approves.** If the person who approved a release wrote a commit of it, or had one of its tasks last, `promote`, `status`, `why` and `reconcile` say "approved by the author". They call it somebody else's approval only when the code platform gives an account for every commit and every task had somebody with an account of that same platform. Otherwise they say that this is not known: for example when one commit has no account, or when your tasks are in Jira and the approval is on GitHub, because the two accounts cannot be compared. Emberdoor does not refuse such an approval: whether an author may approve is a rule of your platform.

**Production stays production.** Only an environment with the role `production` asks for an approval. If a commit gives that environment another role in the delivery file, `promote` refuses it and names the commit where it was production. If you really stopped using it for production, give the new environment another id and another environment of your platform. On GitHub `Production` and `production` are one environment, and Emberdoor treats them so. For the other platforms it compares the names as they are written, because we have not checked their rule.

**Whether the image is still there.** `promote` asks the registry for every digest, each time. A digest that the registry does not have refuses the promotion, and one that nobody could read gives exit code 2. It also says who can vouch for the build: `verified` when the attestation of every component names this source tree, `unavailable` when your platform offers no attestation for this repository. With `unavailable`, whoever can change the build can publish another image, so ask for a review of the build files. This version has no part that reads a real registry yet.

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

The file follows `tenant.v1`, or `tenant.v2` when it has `reconciliations`, `confirmations` or `ci.credentials`: change the value of `schema`, and nothing else. Each
environment in it follows `environment.v1`. A step of the record follows `delivery-step.v1`, and the answer of `promote --check` follows `promotion.v1`. These two are experimental, as the cycle is: they may change in an update. When the record changes, an older Emberdoor says that it is newer and reads nothing, and you may have to begin a new record. The fields are in
[Contracts](/en/reference/contracts/). `tenant.v1` and `environment.v1` are published: a change to them is a new version. For a field they do not
have, use `extra`: nothing reads it, and the check names it. An example for Spring Boot, Angular and three environments is in
`plugins/emberdoor-delivery/examples/spring-boot-angular/delivery.json`. The output of `--json` is described in
`plugins/emberdoor-delivery/references/json-output.md`.
