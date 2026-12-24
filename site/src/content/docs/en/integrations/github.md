---
title: "Connect GitHub"
description: "Read issues into one common format, set up repository rules and triage, using GitHub's command-line tool gh."
sidebar:
  order: 2
  label: "GitHub"
last_reviewed: "2026-12-24"
---

Read issues into one common format, set up repository rules and triage, using GitHub's command-line tool gh.

## What Foundry can do

- Read issues and their history (`/foundry-pmo:sync-tracker`).
- Set up labels, milestones, a project board, templates and branch rules, showing the commands first (`/foundry-pmo:github-setup`).
- Triage open issues and pull requests (`/foundry-oss:triage-inbox`, in the foundry-oss plugin).

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Guarantee the same result twice: these are instructions Claude follows, not a synchronisation program.
- Change Projects board automation, which is done in GitHub's web interface.

## How it connects

- **CLI**: gh, signed in with your own GitHub account.

## Before you start

- A GitHub account with access to the repository.
- The gh tool installed (see cli.github.com).
- The admin role on the repository, only if Foundry should set branch rules.

## Permissions

| Permission | Why |
|---|---|
| `repo` | Read and write issues, labels and milestones. gh asks for it as a minimum. |
| `read:org` | Part of gh's minimum set, used for organisations. |
| `gist` | Part of gh's minimum set. Foundry does not use it. |
| `project` | Only to read or change Projects boards. |
| `workflow` | Only if Claude must write GitHub Actions workflow files. |

Read [where a token goes](/foundry/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. In your own terminal, sign in. A browser opens; approve the request there. gh stores the token in the system credential store, or in a plain text file if none is available. Source: [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login).

   ```bash title="Terminal"
   gh auth login
   ```

2. Only if you use Projects boards, add that permission. Source: [GitHub CLI: gh auth refresh](https://cli.github.com/manual/gh_auth_refresh).

   ```bash title="Terminal"
   gh auth refresh --scopes project
   ```

3. Start Claude Code in the project and ask for the operation you want, for example a dry run of the repository setup.

   ```text title="Claude Code prompt"
   /foundry-pmo:github-setup --dry-run
   ```

## Check that it works

```bash title="Terminal"
gh auth status
```

**Expected answer.** It lists the signed-in account for github.com and its authentication state, with no reported problem. If an account has a problem, the command exits with code 1. Source: [GitHub CLI: gh auth status](https://cli.github.com/manual/gh_auth_status).

## Disconnect and revoke

1. Sign out. By default this revokes the GitHub CLI token and removes it from your computer. Source: [GitHub CLI: gh auth logout](https://cli.github.com/manual/gh_auth_logout).

   ```bash title="Terminal"
   gh auth logout
   ```

2. To check on GitHub: profile picture, Settings, Applications, tab Authorized OAuth Apps, then Revoke next to GitHub CLI if it is still listed (\[UNVERIFIED\]: the name shown in the list). Source: [GitHub: reviewing your authorized OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/reviewing-your-authorized-oauth-apps).

## Paid features

GitHub lists protected branches among the features that a free plan does not have on private repositories. Rulesets have their own plan conditions.

**Without it.** Without it, a private repository's main branch accepts direct pushes: nothing on GitHub forces a review or a passing check. Source: [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).

## Common errors

| What you see | What to do |
|---|---|
| gh: command not found | Install gh from cli.github.com. |
| A command reports a missing scope | Add the scope it names with `gh auth refresh --scopes`. |
| 403 or 404 while setting branch rules | You are not an admin of the repository, or the plan does not include the feature. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- Which plan includes rulesets on a private personal repository: the two GitHub pages read do not state it for every account type.

## Sources

- [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login), read on 2026-12-24
- [GitHub CLI: gh auth status](https://cli.github.com/manual/gh_auth_status), read on 2026-12-24
- [GitHub CLI: gh auth refresh](https://cli.github.com/manual/gh_auth_refresh), read on 2026-12-24
- [GitHub CLI: gh auth logout](https://cli.github.com/manual/gh_auth_logout), read on 2026-12-24
- [GitHub: reviewing your authorized OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/reviewing-your-authorized-oauth-apps), read on 2026-12-24
- [GitHub: about protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), read on 2026-12-24
- [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), read on 2026-12-24
- [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), read on 2026-12-24

Foundry is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/foundry-core/data/integrations.json`; do not edit it by hand.
