---
title: "Connect GitHub"
description: "Read issues into one common format, set up repository rules and triage, using GitHub's command-line tool gh."
sidebar:
  order: 2
  label: "GitHub"
last_reviewed: "2026-12-24"
---

Read issues into one common format, set up repository rules and triage, using GitHub's command-line tool gh.

## What Emberdoor can do

- Read issues and their history (`/emberdoor-pmo:sync-tracker`).
- Set up labels, milestones, a project board, templates and branch rules, showing the commands first (`/emberdoor-pmo:github-setup`).
- Triage open issues and pull requests (`/emberdoor-oss:triage-inbox`, in the emberdoor-oss plugin).

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Guarantee the same result twice: these are instructions Claude follows, not a synchronisation program.
- Change Projects board automation, which is done in GitHub's web interface.

## How it connects

- **CLI**: gh, signed in with your own GitHub account.

## Before you start

If you added the marketplace when the project was called Foundry, type `@foundry` where a command below says `@emberdoor`: [why](/en/start/upgrade/).

- Emberdoor added to your project, with these plugins installed and enabled. Each installs switched off until you enable it. [Add Emberdoor to an existing project](/en/integrations/add-to-existing-project/).

  ```text title="Claude Code prompt"
  /plugin install emberdoor-pmo@emberdoor
  /plugin enable emberdoor-pmo@emberdoor
  /plugin install emberdoor-oss@emberdoor
  /plugin enable emberdoor-oss@emberdoor
  /reload-plugins
  ```

  To see that they are there, run the last line in a terminal: each plugin must be listed as enabled.

  ```bash title="Terminal"
  claude plugin list
  ```

- A GitHub account with access to the repository.
- The gh tool: see cli.github.com, or on Windows `winget install --id GitHub.cli`. To see that it is there: `gh --version`.
- The admin role on the repository, only if Emberdoor should set branch rules.
- On Windows, PowerShell 7.1 or newer, needed to type the token unseen. To see that it is there: `$PSVersionTable.PSVersion`.

## Permissions

| Permission | Why |
|---|---|
| `repo` | gh requires it. It is far more than issues: full read and write access to every public and private repository you can reach, code included, plus collaborators and webhooks, and organisation resources. Emberdoor needs only a part of it, and gh cannot remove it. |
| `read:org` | Part of gh's minimum set, used for organisations. |
| `gist` | Part of gh's minimum set. Emberdoor does not use it. |
| `project` | Only to read or change Projects boards. |
| `workflow` | Only if Claude must write GitHub Actions workflow files. |

Read [where a token goes](/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. Open a terminal and go to your project folder: a new terminal opens elsewhere, where Emberdoor is not set up and its gates stay silent. Do the steps that follow in this same window.

   ```bash title="Terminal"
   cd "/path/to/your/project"
   ```

2. Before you sign in, choose how gh gets access: either a narrow token (this step), or the sign-in of the next step, which grants repo. For the narrow one, create a fine-grained token in GitHub (Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token) for this one repository, with a short expiry, Issues read and write, Pull requests read (the triage lists pull requests), and Administration read and write only for branch rules; then type it at the hidden prompt. gh reads it from `GH_TOKEN`. These permissions cover issues, labels, milestones, reading pull requests and branch rules, not writing files such as templates. Organisation Projects need the separate organisation permission Projects; your own Projects are out of reach. An organisation may have to approve the token first, and outside collaborators cannot use this kind of token. Not tried. Source: [gh help environment](https://cli.github.com/manual/gh_help_environment), [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login), [GitHub: personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), [GitHub: permissions for fine-grained tokens](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens).

   ```bash title="Terminal (macOS, Linux)"
   read -rs GH_TOKEN && export GH_TOKEN
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   $env:GH_TOKEN = Read-Host -MaskInput
   ```

3. Skip this step if you use the token above. Otherwise, in your own terminal, sign in. A browser opens; approve the request there. gh stores the token in the system credential store, or in a plain text file if none is available. Source: [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login).

   ```bash title="Terminal"
   gh auth login
   ```

4. Only if you signed in and use Projects boards, add that permission. Source: [GitHub CLI: gh auth refresh](https://cli.github.com/manual/gh_auth_refresh).

   ```bash title="Terminal"
   gh auth refresh --scopes project
   ```

5. Check the connection now, in this window and before starting Claude Code.

   ```bash title="Terminal"
   gh auth status
   ```

   **Expected answer.** It lists the signed-in account for github.com and its authentication state, with no reported problem. If an account has a problem, the command exits with code 1. Source: [GitHub CLI: gh auth status](https://cli.github.com/manual/gh_auth_status).

6. Start Claude Code from this window and ask for the operation you want: here a dry run of the repository setup, or the triage of open items.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /emberdoor-pmo:github-setup --dry-run
   /emberdoor-oss:triage-inbox
   ```

## Disconnect and revoke

1. Sign out. From gh 2.106.0 this also revokes the token. An older version only removes it from your computer and it stays valid: check with `gh --version` and update first, or do the next step. From gh 2.108.0 a new sign-in gets a token that expires. Source: [GitHub CLI: gh auth logout](https://cli.github.com/manual/gh_auth_logout), [GitHub CLI 2.106.0 release notes](https://github.com/cli/cli/releases/tag/v2.106.0), [GitHub CLI 2.108.0 release notes](https://github.com/cli/cli/releases/tag/v2.108.0).

   ```bash title="Terminal"
   gh --version
   gh auth logout
   ```

2. Revoke on GitHub as well: profile picture, Settings, Applications, tab Authorized OAuth Apps, then Revoke next to GitHub CLI if it is still listed. If you made a fine-grained token, delete it under Developer settings and remove `GH_TOKEN`. Source: [GitHub: reviewing your authorized OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/reviewing-your-authorized-oauth-apps).

   ```bash title="Terminal (macOS, Linux)"
   unset GH_TOKEN
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   Remove-Item Env:GH_TOKEN
   ```

## Paid features

GitHub lists protected branches among the features that a free plan does not have on private repositories. Rulesets have their own plan conditions.

**If missing.** A private repository's main branch accepts direct pushes: nothing on GitHub forces a review or a passing check. Source: [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).

## Common errors

| What you see | What to do |
|---|---|
| gh: command not found | Install gh from cli.github.com. |
| A command reports a missing scope | Add the scope it names with `gh auth refresh --scopes`. |
| 403 or 404 while setting branch rules | You are not an admin of the repository, or the plan does not include the feature. |
| Any command Claude runs uses your GitHub login | That is how gh works: the login serves every project, and gh auth token prints it. Sign out when you finish. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- The fine-grained token was not tried with gh or Emberdoor.
- The PowerShell commands were not run on Windows.

## Sources

- [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login), read on 2026-12-24
- [GitHub CLI: gh auth status](https://cli.github.com/manual/gh_auth_status), read on 2026-12-24
- [GitHub CLI: gh auth refresh](https://cli.github.com/manual/gh_auth_refresh), read on 2026-12-24
- [GitHub CLI: gh auth logout](https://cli.github.com/manual/gh_auth_logout), read on 2026-12-24
- [GitHub: reviewing your authorized OAuth apps](https://docs.github.com/en/apps/oauth-apps/using-oauth-apps/reviewing-your-authorized-oauth-apps), read on 2026-12-24
- [GitHub: about protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), read on 2026-12-24
- [GitHub: plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), read on 2026-12-24
- [GitHub: about rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets), read on 2026-12-24
- [gh help environment](https://cli.github.com/manual/gh_help_environment), read on 2026-12-24
- [GitHub: scopes for OAuth apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/scopes-for-oauth-apps), read on 2026-12-24
- [GitHub: personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens), read on 2026-12-24
- [GitHub: permissions for fine-grained tokens](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens), read on 2026-12-24
- [GitHub CLI 2.106.0 release notes](https://github.com/cli/cli/releases/tag/v2.106.0), read on 2026-12-24
- [GitHub CLI 2.108.0 release notes](https://github.com/cli/cli/releases/tag/v2.108.0), read on 2026-12-24
- [GitHub CLI: install on Windows](https://github.com/cli/cli/blob/trunk/docs/install_windows.md), read on 2026-12-24

Emberdoor is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/emberdoor-core/data/integrations.json`; do not edit it by hand.
