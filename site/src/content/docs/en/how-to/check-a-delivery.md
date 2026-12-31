---
title: Check a delivery
description: Describe your tracker, chat, pipeline and environments in one file, and read what is missing, what your platform does not enforce and what costs money.
sidebar:
  order: 6
last_reviewed: "2026-12-31"
---

Use this page to find out whether the way from a task to production is described completely, before the first release or
when nobody is sure who approves it. It needs the plugin [`emberdoor-delivery`](/en/plugins/delivery/), which is incubating.

Prerequisites: a project with `.emberdoor/` (run `emberdoor init`) and the plugin installed and enabled. The offline check needs
no account and no network.

Two words used here: the **code platform** is where your repository lives, such as GitHub; an **environment** is a place where your
application runs, such as a test server.

## 1. Write the file

Create `.emberdoor/delivery.json`. This is the smallest file that is accepted; it is not complete, and the check will say so:

```json title=".emberdoor/delivery.json"
{
  "schema": "tenant.v1",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "environments": [
    { "schema": "environment.v1", "id": "development", "role": "development", "order": 1 }
  ]
}
```

A complete one, for Spring Boot, Angular and three environments, is in
`plugins/emberdoor-delivery/examples/spring-boot-angular/delivery.json`. You can also run the skill
`/emberdoor-delivery:check-delivery`: it reads the repository and asks for what it does not find.

**Your environments.** There can be any number, with any name, and each can have a `label` in your own language. What counts is the
`role`: `development`, `acceptance` (where people try a release), `production`, or `other`. Several environments may have the
same role, but only one can be production. If you have one production for each region or customer, describe one of them.

**If you do without one,** say why. The check then stops asking for it:

```json
{ "notUsed": [{ "role": "acceptance", "reason": "one customer, who tries it in development" }] }
```

Several environments can be `development` or `acceptance`: the work then has to pass in every one, in the number of `order`. The `kind` of a test
result can be any name too, such as `security-scan`; each kind you name has to pass.

**Who may approve.** List the accounts in `approvers`, inside each environment. When the list is missing or empty, **nobody** may approve
there, and nobody may confirm for production: [`reconcile`](/en/plugins/delivery/#the-record) ends with exit code 2 and says why.

```json
{ "id": "production", "approvers": [{ "provider": "github", "accountId": "1002" }] }
```

**Never write a credential in this file.** A key such as `credentials.token` holds the *name* of a variable. The value
stays in the secret store of your platform.

## 2. Run the check

```bash
emberdoor delivery check
```

| Exit code | Meaning |
|---|---|
| `0` | the file is complete. Nothing was tried |
| `1` | something to fix: a key or a file is missing, wrong or not enforced |
| `2` | something could not be measured. This is not a pass |

Do not make exit code `0` the only condition for merging a change that can edit the delivery file: whoever edits the file decides
what complete means. A person should review it.

The answer and what to fix come first. Then the check lists what it cannot tell, and then every part with its state and who does the work.

- It looks whether the folders, scripts and runbooks that the file names are in the project. It does not run them.
  A command runs from the root of the repository, so its paths start there, even when your pipeline works in another folder.
- It compares the repository in the file with the git remotes of this folder. A different one is something to fix.
- `configured` means that the file has what is needed. It does not mean that it works, or that an approval is enforced.

## 3. Ask your code platform

Offline, an approval is only what the file says. To read the real rule, on GitHub:

1. Create a fine-grained personal access token, limited to this repository, with the read-only permissions **Metadata** and
   **Actions**.
2. Put it in a variable of your terminal or of your pipeline, and write the **name** of the variable in `forge.credentials.token`.
3. Run `emberdoor delivery check --online`.

The command makes one call for the repository and one for each environment that needs an approval. It writes nothing. The report names
the host, the repository and the variable it used. A variable that does not hold a GitHub credential is not sent.

| State of `approval:<environment>` | What it means |
|---|---|
| `enforced` | GitHub has a rule for this environment: a job that names it waits until a reviewer approves. The check does not read your workflows, so look that the job that deploys names it |
| `manual` | nothing holds it: anyone who can run the workflow can deploy. If your plan does not offer the rule, the plan that does is named |
| `could-not-measure` | there was no usable answer, or your jobs run on another pipeline. It is never shown as enforced |

If you accept a `manual` approval, write `"approval": "manual"` in that environment, or `"ticket"` when a person approves in a change
ticket. The check then keeps showing it, and stops counting it as something to fix.

## 4. Read what costs money

The last part lists what is paid, and on whose account: pipeline minutes and what the vendor's own agents use. Emberdoor pays
nothing and counts no minutes. Set a budget that stops usage on the platform, at the page the check links. `--plans` adds what the
vendors' plans offer, each with its page and the day it was read.

## Accounts you need

The tracker, the chat, the code platform and their plans are yours. For a part that is missing, the check names the account to
create and links to the vendor's page. The tracker and the chat are optional.

The platforms' own automations move the items and send the notices; Emberdoor does neither. The lines `automation:tracker` and `automation:chat` say how to set them up and
which permission that needs. They are `configured`, `missing`, or `not-checkable` when no program could read them. This version can read none, so look at them yourself: the check lists them at the end.

## Get delivery records from GitHub

`emberdoor delivery reconcile` writes the record of a task from what GitHub shows. Four steps set a project up, in this order.
This was tested against a simulated GitHub only.

### Step 1. Commit the delivery file on the default branch

This is a small file with which a task reaches `mergeable`. Put your own names, repository and account number in it.

```json title=".emberdoor/delivery.json"
{
  "schema": "tenant.v2",
  "tenant": "orders",
  "components": [{ "id": "api", "path": "backend", "stack": "maven" }],
  "tracker": { "provider": "github", "project": "example/orders" },
  "forge": { "provider": "github", "repository": "example/orders", "credentials": { "token": "FORGE_READ_TOKEN" } },
  "oneEnvironment": true,
  "environments": [
    { "schema": "environment.v1", "id": "production", "role": "production", "order": 1, "approvers": [{ "provider": "github", "accountId": "1002" }] }
  ]
}
```

`oneEnvironment` says that production is the only environment. With a branch where work is merged before it is tried, name it in
`branches.development` instead. With an environment of development a task stops at `dev_queued`.

### Step 2. Make the pipeline say how many tests ran

A green check does not say it. For each commit, post one status `emberdoor/tests/<kind>` for `unit`, for `end-to-end` (unless
`endToEnd.skip` says why not) and for each kind that your components name in `results`. The description is
`ran N, failed 0, skipped 0`, with the numbers that your test runner reported. **Give a kind in `results` to each pipeline that has
to run.** One that does not start, for example because of a filter on paths, leaves its kind without a count, and the task waits.
This is the part for `unit`:

```yaml
permissions:
  contents: read # for actions/checkout in a private repository
  statuses: write
steps:
  - uses: actions/checkout@<SHA> # <TAG>
    with:
      ref: ${{ github.event.pull_request.head.sha || github.sha }}
  - id: unit
    run: ./scripts/unit-tests.sh # yours: writes counts=ran N, failed N, skipped N to $GITHUB_OUTPUT
  - if: ${{ !cancelled() }}
    env:
      GH_TOKEN: ${{ github.token }}
      COMMIT: ${{ github.event.pull_request.head.sha || github.sha }}
      COUNTS: ${{ steps.unit.outputs.counts }}
    run: gh api "repos/$GITHUB_REPOSITORY/statuses/$COMMIT" -f state=success -f context=emberdoor/tests/unit -f description="$COUNTS"
```

Replace `<SHA>` and `<TAG>` with the commit and the version of the release of `actions/checkout` that you use.

- Naming one permission sets all the others to none, so a private repository needs `contents: read` for the checkout
  ([GitHub: permissions](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#permissions),
  [actions/checkout](https://github.com/actions/checkout#recommended-permissions)).
- `ref` checks out the commit of the pull request. Without it, the job tests the commit that a merge would give, and states
  the counts for another one.
- In a pull request from a fork the token can only read, so the status is not posted and the task waits.

### Step 3. Give `reconcile` a way to read GitHub and to write the record

On your computer, run `gh auth login` with an account that may write to the repository, and leave `FORGE_READ_TOKEN` empty. Git must
be able to push to the repository too (`gh auth setup-git` uses the same sign-in).

In a workflow, use a file of its own on the default branch, such as this one:

```yaml title=".github/workflows/delivery-record.yml"
name: delivery-record
on:
  workflow_run:
    workflows: [ci] # the name of your pipeline
    types: [completed]
  schedule:
    - cron: '17 * * * *'
  workflow_dispatch:
    inputs:
      task:
        description: Number of an issue to record
permissions:
  contents: read
concurrency:
  group: delivery-record
  cancel-in-progress: false
  queue: max
jobs:
  record:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: write
      actions: read
      checks: read
      statuses: read
      issues: read
      pull-requests: read
      deployments: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          repository: fedcal/emberdoor
          ref: <SHA> # <TAG>
          path: emberdoor-tool
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 22
      - env:
          GH_TOKEN: ${{ github.token }}
          TASK: ${{ inputs.task }}
        run: |
          if [ -n "$TASK" ]; then
            node emberdoor-tool/plugins/emberdoor-core/bin/emberdoor.mjs delivery reconcile --task "$TASK"
          else
            node emberdoor-tool/plugins/emberdoor-core/bin/emberdoor.mjs delivery reconcile
          fi
```

- **Do not run it on `pull_request` or `push` to the branch of the change.** The job would be a pipeline on that commit that has not
  ended, and the task would wait for it for ever. `workflow_run`, `schedule` and `workflow_dispatch` run on the default branch.
- **Never check out the code of the pull request here.** This job can write to the repository.
- **Emberdoor inside the workflow** is a second checkout of its repository, at one commit. Replace `<SHA>` and `<TAG>` with a
  release that has `delivery reconcile` for GitHub (the [changelog](/en/project/changelog/) says which), and resolve the commit with
  `gh api repos/fedcal/emberdoor/commits/<TAG> --jq .sha`. When the `.claude/settings.json` of your project lists plugins, enable
  `emberdoor-delivery` there, or the command answers that it is not enabled.
- A run without a task looks at the tasks that the record holds already. Start the workflow by hand with the number once for each
  new one.

### Step 4. Run a task

Assign the issue. Open a pull request from a branch of the same repository, with `Closes #142` in its description. When the
pipeline has ended:

```bash
emberdoor delivery reconcile --task 142
emberdoor delivery status
```

A run that is made again, a status that is pending and a new pipeline on the commit take the task out of `mergeable` until all has
passed again. A run that `concurrency` cancelled has to be run again, also where a newer run of the same workflow passed.

After a release, add `--release <tag>`. A release stays `cut`. What `mergeable` means and what it does not is on
[the page of the plugin](/en/plugins/delivery/#what-the-record-gets-from-github).

## For another program

`emberdoor delivery check --json` prints the same report as one JSON document. Every sentence in it has a code, so that a program
can show it in another language. The fields and the codes are in `plugins/emberdoor-delivery/references/json-output.md`.
