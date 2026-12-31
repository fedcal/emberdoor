---
title: Put a trial page online for free, and take it back
description: Before you open an account, see what each free plan needs, where each password goes and where a charge could start. Then deploy a page and go back.
sidebar:
  order: 6.2
last_reviewed: "2026-12-31"
---

:::caution[Before you create a Jira site]
Make a **new** Jira site for this trial, and give it **no payment method**. Atlassian says that "pay as you go" is [on by default for most organisations](https://www.atlassian.com/licensing/usage-based-pricing), and that it [depends on a payment method](https://support.atlassian.com/subscriptions-and-billing/docs/manage-pay-as-you-go-usage-for-a-meter/). With one on file, use beyond the free amount can be charged. Read on 2026-12-31.
:::

:::caution[Experimental]
The delivery cycle is experimental and was never tried on real platforms. Nobody has yet followed this guide from the first step to the last.
:::

This page goes with [the guide for the free plans](/en/how-to/try-the-delivery-cycle-for-free/). That one shows an approval, a notice and a board, and deploys nothing. This one adds a free host: you put a page online after your own yes, publish a second version, and go back to the first.

**Steps 1 to 7 of the other guide come first:** this page goes on from what they make.

1. Read the next three parts before you open any account.
2. Do steps 1 to 7 of [the other guide](/en/how-to/try-the-delivery-cycle-for-free/).
3. Come back here, to [Put the page online](#put-the-page-online).

## What to create, and with which rights

| Where | What you create | The least it needs |
|---|---|---|
| GitHub | an account on the Free plan, and a **public** repository `delivery-trial` | a token for Emberdoor that expires in 7 days, for that one repository: **Actions**, read-only, and **Metadata**, read-only |
| Host: GitHub Pages | nothing new. It is part of the same repository | the right to publish pages, given in a file to one job only |
| Jira | a new site on the Free plan, and a space `TRIAL` | Atlassian's app on GitHub, for `delivery-trial` only. **It can write there**, see below. No token for Emberdoor |
| Slack | a workspace on the Free plan, and a channel `delivery-trial` | GitHub's app for Slack, for `delivery-trial` only. **It can write there**, see below. No token for Emberdoor |

**The two apps can do much more than read.** You cannot make their rights smaller: you can only choose the repositories. Read on 2026-12-31:

- [GitHub's app for Slack](https://docs.github.com/en/integrations/reference/slack-permissions) can write the code, the workflows, the Actions, the deployments, the issues and the pull requests.
- [Atlassian's app](https://support.atlassian.com/jira-cloud-administration/docs/permissions-required-for-github-for-jira/) can write the code, the deployments, the issues and the pull requests. It can read the Actions, the settings of the repository and its security alerts.

So choose **Only select repositories** and `delivery-trial`, never all of them, and keep nothing of value in that repository. If you do not want this, skip steps 6 and 7 of the other guide: this page works without Slack and Jira.

GitHub adds one thing by itself: a token can always read [every public repository](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), and not only the one you chose. Yours still cannot change anything.

## Where each credential goes

| Credential | Where it is kept | Where it must never be |
|---|---|---|
| Your passwords for GitHub, Jira and Slack | your password manager | anywhere else |
| The GitHub token for Emberdoor | your password manager, and a variable of one terminal window while you use it | a file, a chat (also the one with Claude), a screenshot |
| The right to publish the page | nowhere. GitHub [makes a token for each job](https://docs.github.com/en/actions/concepts/security/github_token), and it stops working when the job ends | there is nothing to copy |
| What you allow the two apps to do on GitHub | with GitHub and Atlassian, until you take it away ([Undo everything](#undo-everything)) | there is nothing to copy |
| Jira and Slack for Emberdoor | they do not exist. This version reads neither of them | |

## What is free, and where a charge could start

Read on the vendors' pages on 2026-12-31. If a page asks for a card, stop and go back: this trial never needs one.

| Platform | Free | Where it could start to cost |
|---|---|---|
| GitHub Actions | the standard machines, [in public repositories](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | in a private repository, use counts against a monthly amount. Beyond it, use is billed if there is a payment method, and blocked if there is none. The larger machines are billed in public repositories too |
| GitHub Pages | [in public repositories](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), up to 1 GB for a site and about 100 GB of traffic a month. Not for an online business | in a private repository it needs a paid plan. If you make the repository private on GitHub Free, [the page goes offline](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility) |
| Jira Free | [10 people and 150 automation steps a month](https://www.atlassian.com/software/jira/pricing) | beyond the steps, if "pay as you go" is on. If it is off, [the automations stop](https://support.atlassian.com/cloud-automation/docs/how-is-my-usage-calculated/) until the next month. Atlassian's pages do not say how it is set on a new free site: look, as below |
| Slack Free | [90 days of messages and 10 apps](https://slack.com/help/articles/27204752526611-Feature-limitations-on-the-free-version-of-Slack) | only if you choose to upgrade. A trial of a paid plan [may start without your asking](https://slack.com/help/articles/202878523-Try-a-paid-Slack-plan-for-free): it needs no card and ends by itself |

**To look at "pay as you go" in Jira**, open Atlassian Administration, then **Billing and subscriptions**. In the list **Subscriptions** choose the meter of the automation steps. If it is on, open the menu beside **Update limit** and choose [**Disable pay as you go**](https://support.atlassian.com/subscriptions-and-billing/docs/manage-pay-as-you-go-usage-for-a-meter/).

Claude Code, which you need for Emberdoor, has [an account of its own](https://code.claude.com/docs/en/setup#authenticate). This page does not say what it costs.

## Put the page online

First finish steps 1 to 7 of [the other guide](/en/how-to/try-the-delivery-cycle-for-free/). From there you have the repository, the token, and the environment `production` with its reviewer and its rule for the tags `v*`.

**The page is public.** Anyone on the internet can open it, and GitHub [records the address of each visitor](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Write only invented text.

1. In the repository open **Settings**, then **Pages**. Under **Source** choose [**GitHub Actions**](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
2. If you made `.github/workflows/trial.yml`, delete it: it waits at the same environment, and you would be asked twice.
3. Choose **Add file**, **Create new file**. Name it `site/index.html`, with this text, and choose **Commit changes**:

```html title="site/index.html"
<!doctype html>
<html lang="en">
  <title>Delivery trial</title>
  <h1>Version 1</h1>
</html>
```

4. In the same way create `.github/workflows/pages.yml`:

```yaml title=".github/workflows/pages.yml"
name: pages
on:
  release:
    types: [published]
  workflow_dispatch:
permissions: {}
jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/upload-pages-artifact@184611a949513b20f61dfa428290541c8711cfdf # v5.0.1
        with:
          path: site
  production:
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: production
      url: ${{ steps.deploy.outputs.page_url }}
    steps:
      - id: deploy
        uses: actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346 # v5.0.1
```

5. Open **Releases**, **Create a new release**. Make a tag `v1.0.0` and choose **Publish release**.
6. Open **Actions** and the run called `pages`. `build` should end, and `production` should wait. Choose [**Review deployments**](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/review-deployments), tick `production`, and choose **Approve and deploy**. Do it on the same day: the package of the page [is kept for one day](https://github.com/actions/upload-pages-artifact/blob/v5.0.1/action.yml).
7. Open `https://YOUR-NAME.github.io/delivery-trial/`, with your GitHub name. It should say **Version 1**. It [can take up to 10 minutes](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site).

**Not tried:** a page deployed through an environment called `production`. GitHub [allows a name of your own](https://github.com/actions/deploy-pages/blob/v5.0.1/README.md) but advises `github-pages`. If it refuses the last job, that may be why. [Tell us](https://github.com/fedcal/emberdoor/issues) what it said.

## Publish a second version, then go back

1. Open `site/index.html`, choose the pencil, write `Version 2` in place of `Version 1`, and commit. The page online should not change: a commit deploys nothing here.
2. Publish a release with the tag `v1.1.0`, and approve it as before. The page should say **Version 2**.
3. Now go back. Open **Actions**, `pages`, [**Run workflow**](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow). In the menu that names the branch choose the tag `v1.0.0`, and choose **Run workflow**.
4. Approve it. The page should say **Version 1** again.

**Not tried:** choosing a tag in that menu. GitHub's page speaks only of branches. If you see no tags, write `Version 1` again in the file and publish it as `v1.2.0`: the page is as before, but that is a new version and not a way back.

Do not use **Re-run all jobs** on the old run. The first package could still be there, and the step that deploys stops when it finds two with the same name.

**What it proves:** that on this host a person's yes comes before each version, and before the way back too.

## See what Emberdoor reads of it

In the folder with `.emberdoor/delivery.json`, in the terminal where you put the token (step 4 of [the other guide](/en/how-to/try-the-delivery-cycle-for-free/)):

```bash
node ~/.claude/plugins/marketplaces/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs delivery read
```

Under `Environments`, the line of `production` should say `last deployment succeeded` and `release v1.0.0`, because you went back. It also says `What runs there now is not known`: Emberdoor repeats what GitHub recorded, and does not open your page.

The command only reads. It ends with exit code 0, or with 2 when GitHub did not give a part: `What this does not show` names it.

## What is experimental, and off by default

| Command | From the start | What it does today |
|---|---|---|
| `delivery check`, `delivery read` | on | they look, and write nothing |
| every other `delivery` command | **off** | answers `the delivery cycle is off`, with exit code 2 |

To look at one of the others, write this in `.emberdoor/config.json`. If the file is there already, add only the part `delivery`.

```json title=".emberdoor/config.json"
{
  "delivery": { "experimental": true }
}
```

Then, in the same terminal:

```bash
node ~/.claude/plugins/marketplaces/emberdoor/plugins/emberdoor-core/bin/emberdoor.mjs delivery setup --plan
```

It lists what a person would have to make on GitHub for the whole cycle, and ends with `Nothing was written` and exit code 1. `setup --apply` answers exit code 2, because this version creates nothing on GitHub. So the pipeline that you used on this page is yours, not Emberdoor's. To switch the cycle off again, take the part `delivery` away.

## Undo everything

1. **The page.** In the repository open **Settings**, **Pages**. Next to **Your site is live at** open the menu and choose [**Unpublish site**](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site). Open the address again: the page should be gone.
2. **The workflow.** Delete `.github/workflows/pages.yml`, so that no later release puts the page back.
3. **The environment**, if you keep the repository. **Settings**, **Environments**: [delete `production`](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments). Its rules go with it.
4. **The two apps, in two places.** On GitHub open your picture, **Settings**, **Applications**. Under **Installed GitHub Apps** [uninstall](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps) the apps for Slack and for Atlassian. Under **Authorized GitHub Apps** [choose **Revoke**](https://docs.github.com/en/apps/using-github-apps/reviewing-and-revoking-authorization-of-github-apps) beside each: this is your own yes that lets an app act in your name, and uninstalling does not take it away. Look under **Authorized OAuth Apps** too.
5. **All the rest**: the token, Slack, Jira and the repository, in the order of [step 8 of the other guide](/en/how-to/try-the-delivery-cycle-for-free/#8-undo-everything). Deleting the repository [also deletes the page](https://docs.github.com/en/pages/getting-started-with-github-pages/deleting-a-github-pages-site).

## What this does not prove

- The way back builds the old version again from its tag. Emberdoor's own rule asks for more: the very package that was approved, known by its digest.
- One page without a database says nothing about data. Going back does not bring back data that a new version changed.
- The checks of the roadmap for the whole cycle stay open.

The commands of Emberdoor were run against a stand-in for GitHub, not a real account. The names of buttons were taken from the vendors' pages on 2026-12-31, and may change.
