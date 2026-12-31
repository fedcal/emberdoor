---
title: Try the delivery cycle on free plans
description: Step by step, with no code to write, on the free plans of the three platforms, see what GitHub, Jira and Slack really do in a delivery, and what Emberdoor can read of it.
sidebar:
  order: 6.1
last_reviewed: "2026-12-31"
---

:::caution[Experimental]
The delivery cycle is experimental: never tried on real platforms. This trial is how a person begins to find out what holds. It deploys nothing.
:::

You make one test repository, one test board and one test chat, and look at what each platform does. You do not need to program. Each step says what it proves. Most of it proves something about the platforms and not yet about Emberdoor.

**Cost on GitHub, Jira and Slack: nothing,** if you choose the free plan each time and give no payment card. If a page asks for a card, or offers a trial of a paid plan, stop and go back.

:::caution[Jira can charge you: read this before you create the site]
Use a **new** Jira site for this trial, and give it **no payment method**. Do not use a site of your company or one that already has a card. Atlassian says that pay as you go is [on by default for most customers](https://www.atlassian.com/licensing/usage-based-pricing) (read on 31 December 2026): where it is on, the automations go on after the free steps of the month, and each further step is charged. The page does not say how it is on the Free plan. So before you make the rule of [step 7](#7-see-the-board-move-by-itself), open Billing in Atlassian Administration, look at the meter of the automations, and turn pay as you go off if it is on.
:::

**Claude Code is apart.** Step 4 needs it, because Emberdoor installs through it, and it needs an account of its own. Read [which accounts it accepts](https://code.claude.com/docs/en/setup#authenticate) first: this guide says nothing about what they cost. The other steps work without it.

## Before you begin

You need a computer and an e-mail address. For step 4 you also need Claude Code and Node.js, in the versions that [the installation page](/en/start/installation/#requirements) names. Three words come back often:

- a **repository** is a folder that GitHub keeps for you;
- an **environment** is a place where an application runs. Here it is only a name;
- a **token** is a password for a program. Whoever has it can do what it allows.

**Three rules for the token.** Keep it in a password manager. Never put it in a file of the repository. Never paste it in a chat, and that includes the chat with Claude. If it ends up in one of these, delete it at once ([step 8](#8-undo-everything)) and make a new one.

Use invented names and texts everywhere. The repository is public: everybody can read it.

## 1. Make a public test repository

1. Sign in to GitHub, or [create an account](https://github.com/signup) on the Free plan.
2. Choose **New repository**, call it `delivery-trial`, choose **Public**, and tick the box that adds a README.

It has to be public. On GitHub Free, Pro and Team the approval of a person is offered [only for public repositories](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments). A public repository also uses GitHub's standard machines [for free](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

## 2. Say who approves production

In the repository, following [GitHub's page](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments):

1. Open **Settings**, then **Environments**, then **New environment**. Call it `production` and choose **Configure environment**.
2. Tick **Required reviewers**, add yourself, and choose **Save protection rules**. Leave **Prevent self-review** off, because you are alone in this trial. In a real team, turn it on.
3. Under **Deployment branches and tags** choose **Selected branches and tags**, then **Add deployment branch or tag rule**. In **Ref type** choose **Tag**, write `v*`, and choose **Add rule**.

The last rule matters. A deployment that begins with a published release comes from a tag, so a rule that names only branches would stop it.

## 3. Make the smallest token

Emberdoor needs one token, for GitHub, that can only read. It needs none for Jira and none for Slack: this version reads neither.

1. On GitHub open your picture, **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, **Generate new token** ([GitHub's page](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)).
2. Name: `delivery-trial`. Expiration: 7 days.
3. **Repository access**: **Only select repositories**, and choose `delivery-trial`.
4. **Permissions**: **Actions**, **Read-only**. **Metadata**, **Read-only**, is added by itself. Add nothing else.
5. Choose **Generate token** and save it in your password manager. GitHub shows it once.

## 4. Compare Emberdoor with GitHub's page

1. Install Emberdoor. Start Claude Code and type these lines one at a time, as on [the installation page](/en/start/installation/):

```text
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-core@emberdoor
/plugin install emberdoor-delivery@emberdoor
/plugin enable emberdoor-delivery@emberdoor
/reload-plugins
```

2. In an empty folder on your computer, make a folder called `.emberdoor`, and in it a file called `delivery.json` with this text. Put your GitHub name in place of `YOUR-NAME`:

```json title=".emberdoor/delivery.json"
{
  "schema": "tenant.v1",
  "tenant": "trial",
  "components": [{ "id": "app", "path": ".", "stack": "node" }],
  "forge": {
    "provider": "github",
    "repository": "YOUR-NAME/delivery-trial",
    "credentials": { "token": "FORGE_READ_TOKEN" }
  },
  "environments": [
    {
      "schema": "environment.v1",
      "id": "production",
      "role": "production",
      "order": 1,
      "forgeEnvironment": "production",
      "approval": "platform"
    }
  ],
  "notUsed": [
    { "role": "development", "reason": "this is only a trial" },
    { "role": "acceptance", "reason": "this is only a trial" }
  ]
}
```

`FORGE_READ_TOKEN` stays as it is: it is the name of a variable, not the token.

3. Open a terminal in that folder (on Windows, Git Bash), and not in Claude Code. Write the first line, press Enter, paste the token, and press Enter again. Nothing appears while you paste: that is right. Then write the other two lines.

```bash
read -rs FORGE_READ_TOKEN
export FORGE_READ_TOKEN
node ~/.claude/plugins/marketplaces/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs delivery check --online
```

4. Look for the line `approval:production`. It should say `enforced`, name your account number, and say `tags that may deploy to "production": v*`. Compare it with the page of step 2.

The command ends with exit code 1, because the file leaves out the commands and the other parts of a real project. That is expected here. The variable is gone when you close the terminal.

**What it proves:** that Emberdoor reads the approval as GitHub's page shows it. This is the one thing in this guide that closes an open check of Emberdoor (roadmap, M152). Write down the day, the text of the command and what the page said. If they differ, that is worth more: [tell us](https://github.com/fedcal/emberdoor/issues), without the token.

## 5. See a job wait for a person

1. On GitHub choose **Add file**, **Create new file**. As its name write `.github/workflows/trial.yml`, and as its text:

```yaml title=".github/workflows/trial.yml"
name: trial
on:
  release:
    types: [published]
permissions: {}
jobs:
  production:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - run: echo "Nothing is deployed here"
```

2. Choose **Commit changes**.
3. Open **Releases**, **Create a new release**. Make a tag `v0.0.1` and choose **Publish release**.
4. Open **Actions**. The run should say that it waits for a review. Choose **Review deployments**, tick `production`, and approve.
5. Do it again with a tag called `test-1`. The run should be refused, because the rule names only `v*`.

**What it proves:** that GitHub holds the job until a person says yes, and that the rule on tags does what its documentation says. It proves nothing about Emberdoor's own pipeline, which is not used here.

:::caution[The apps of steps 6 and 7 can write in the repository]
**The two apps can do much more than read.** You cannot make their rights smaller: you can only choose the repositories. Read on 2026-12-31:

- [GitHub's app for Slack](https://docs.github.com/en/integrations/reference/slack-permissions) can write the code, the workflows, the Actions, the deployments, the issues and the pull requests.
- [Atlassian's app](https://support.atlassian.com/jira-cloud-administration/docs/permissions-required-for-github-for-jira/) can write the code, the deployments, the issues and the pull requests. It can read the Actions, the settings of the repository and its security alerts.

So choose **Only select repositories** and `delivery-trial`, never all of them, and keep nothing of value in that repository. If you do not want this, skip steps 6 and 7: the rest of this trial works without them, and so do the commands of Emberdoor.
:::

## 6. See the notice in Slack

1. [Create a workspace](https://slack.com/get-started) on the Free plan, with a channel `delivery-trial`.
2. Add [GitHub's app for Slack](https://docs.github.com/en/integrations/how-tos/slack/integrate-github-with-slack). When GitHub asks which repositories it may see, choose only `delivery-trial`.
3. In the channel write `/invite @github`, and then:

```text
/github subscribe YOUR-NAME/delivery-trial workflows
```

4. Publish another release, `v0.0.2`. The notice should appear in the channel, with the way to approve [from there](https://docs.github.com/en/integrations/how-tos/slack/customize-notifications).

**What it proves:** that the notice and the approval work with the vendor's app alone. It does not close a check of Emberdoor: this version does not read that approval back into its record.

## 7. See the board move by itself

1. Create a [Jira](https://www.atlassian.com/software/jira/free) site on the Free plan and a space with the key `TRIAL`. Create one item: its key is `TRIAL-1`.
2. Install the app **GitHub for Atlassian** and connect it to `delivery-trial` only, following [Atlassian's page](https://support.atlassian.com/jira-cloud-administration/docs/integrate-with-github/).
3. In the settings of the space open the automations and make one: when a [**pull request is merged**](https://support.atlassian.com/cloud-automation/docs/jira-automation-triggers/), move the item to **Done**.
4. On GitHub edit the README. When you save, choose to make a new branch, call it `TRIAL-1-readme`, open the pull request, and merge it.
5. Look at the board: the item should be in **Done**, and nobody moved it.

**What it proves:** that Jira's own rule moves the item. It does not close a check of Emberdoor: this version does not read Jira, so it cannot say whether the rule is on.

## What the free plans do not do

Read on the vendors' pages on 2026-12-31.

| Platform | Limit | What it means here |
|---|---|---|
| GitHub Free | [No required reviewers in a private repository](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments), and [no environments there at all](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) | the trial works in a public repository only. In a private one nobody is asked before production |
| Jira Free | [10 people, one site, 150 automation steps in a month](https://www.atlassian.com/software/jira/pricing). After that the rules [stop until the next month](https://support.atlassian.com/cloud-automation/docs/how-is-my-usage-calculated/) only if pay as you go is off: see the warning at the top of this page | enough for this trial. In a busy month, with pay as you go off, the board stops following the work |
| Jira Free | [Every person is an administrator](https://www.atlassian.com/software/jira/pricing) | nobody can be kept from changing the rules or moving an item by hand |
| Slack Free | [Messages of the last 90 days, 10 apps, no workflows](https://slack.com/help/articles/27204752526611-Feature-limitations-on-the-free-version-of-Slack). What is older than a year is deleted | a notice in Slack is no proof of who approved: that stays on GitHub |

To go further before you undo it, [put a trial page online](/en/how-to/put-a-trial-page-online-for-free/) and take it back.

## 8. Undo everything

Do it in this order, so that nothing keeps an access that you forgot.

1. **Token.** GitHub, **Settings**, **Developer settings**, **Fine-grained tokens**: **Delete** beside `delivery-trial`. Remove it from the password manager.
2. **The two apps, in two places.** On GitHub open your picture, **Settings**, **Applications**. Under **Installed GitHub Apps** [uninstall](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps) the apps for Slack and for Atlassian. Under **Authorized GitHub Apps** [choose **Revoke**](https://docs.github.com/en/apps/using-github-apps/reviewing-and-revoking-authorization-of-github-apps) beside each: this is your own yes that lets an app act in your name, and uninstalling does not take it away. Look under **Authorized OAuth Apps** too. If you use one of these apps for other work, leave it, and only take `delivery-trial` away from it.
3. **Slack.** If the workspace was made for this trial, its owner can [delete it](https://slack.com/help/articles/204067366-Delete-a-Slack-workspace). This cannot be undone. In a workspace that you already had, write `/github unsubscribe YOUR-NAME/delivery-trial workflows`.
4. **Jira.** [Deactivate the subscription](https://support.atlassian.com/subscriptions-and-billing/docs/cancel-a-subscription/). Atlassian's page says when the data is deleted.
5. **Repository.** Last: **Settings**, **Danger Zone**, **Delete this repository** ([GitHub's page](https://docs.github.com/en/repositories/creating-and-managing-repositories/deleting-a-repository)). Some deleted repositories can be restored for 90 days, so do not think of it as erased at once.
6. Delete the folder on your computer. To remove the plugin, open `/plugin` in Claude Code.

## What this trial does not prove

A free trial by one person does not replace the trial of a whole delivery. Nothing here shows that Emberdoor's record, its rule for promotions or its pipeline work on a real platform. Those checks stay open in the roadmap (M155 to M159 and M164), and the cycle stays experimental until they hold.
The names of buttons change: these were taken from the vendors' pages on 2026-12-31, and nobody has yet followed this guide from the first step to the last.
