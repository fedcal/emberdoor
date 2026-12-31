---
title: Check a delivery
description: Describe your tracker, chat, pipeline and environments in one file, and read what is missing, what your platform does not enforce and what costs money.
sidebar:
  order: 6
last_reviewed: "2026-12-24"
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

## The automations of your tracker and your chat

The platforms' own automations move the items and send the notices; Emberdoor does neither. A person switches each one on. The lines
that begin with `automation:` give what to write there, the permission it needs and, for Jira, how many steps each plan allows.

- **Jira.** One rule for each change of column that an event can cause: its name, its trigger, its condition and the column. The columns
  are those of `tracker.stateMap`: a new branch moves the item to the first one that means `in-progress`, and a deployment to production
  to the last one that means `done`. Give the rule exactly that name. The check says for which columns there is no rule: a person moves the item there.
- **Another tracker.** The vendor's own way, with its page.
- **Slack and Teams.** The command to write in the channel, with your repository and the events that start a delivery, and what each notice shows.
  Without the events [GitHub's app](https://docs.github.com/en/integrations/how-tos/slack/customize-notifications) tells only of the runs that a pull request starts, and nobody hears of a release that waits.

Offline they are `not-checkable`. With `--online` each one is:

| State | What it means |
|---|---|
| `active` | the rule was seen: Jira has one with that name, switched on, for this project. What the rule does was not read. Or a person said that it worked |
| `missing` | Jira has no such rule, or it is switched off, or it is for another project; or the file does not say how the channel is connected. Exit code 1 |
| `could-not-measure` | no program may read it. Exit code 2 |

Jira shows its rules only to an administrator, and at an address with the cloud id of the site. Do not give that right to the reading account
for this alone. Move a test item, or wait for a test notice, and write what you saw in the settings of the project. The check prints the entry to copy:

```json
{ "delivery": { "automationsSeen": [
  { "id": "automation:tracker:branch-created", "for": "Emberdoor: Branch created -> In Progress", "by": "Ada Example", "at": "2026-12-31" }
] } }
```

It counts for that rule, word for word. When you rename the column, the check asks again. When Jira itself says that the rule is not there, your entry does not count.

## For another program

`emberdoor delivery check --json` prints the same report as one JSON document. Every sentence in it has a code, so that a program
can show it in another language. The fields and the codes are in `plugins/emberdoor-delivery/references/json-output.md`.
