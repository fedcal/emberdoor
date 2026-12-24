---
title: "Connect GitLab"
description: "Read GitLab issues and their history into one common format, using GitLab's command-line tool glab."
sidebar:
  order: 5
  label: "GitLab"
last_reviewed: "2026-12-24"
---

Read GitLab issues and their history into one common format, using GitLab's command-line tool glab.

## What Emberdoor can do

- Read issues with state and label history and normalise them (`/emberdoor-pmo:sync-tracker`).

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Set up a GitLab project: there is no GitLab setup skill.
- Manage merge requests, pipelines or protected branches through a dedicated instruction.

## How it connects

- **CLI**: glab, signed in with your own GitLab account.
- **MCP**: GitLab also has its own MCP server, which your group or instance must allow. Emberdoor's instructions do not use it.

## Before you start

If you added the marketplace when the project was called Foundry, type `@foundry` where a command below says `@emberdoor`: [why](/en/start/upgrade/).

- Emberdoor added to your project, with these plugins installed and enabled. Each installs switched off until you enable it. [Add Emberdoor to an existing project](/en/integrations/add-to-existing-project/).

  ```text title="Claude Code prompt"
  /plugin install emberdoor-pmo@emberdoor
  /plugin enable emberdoor-pmo@emberdoor
  /reload-plugins
  ```

  To see that they are there, run the last line in a terminal: each plugin must be listed as enabled.

  ```bash title="Terminal"
  claude plugin list
  ```

- A GitLab account with access to the project.
- glab: with Homebrew on macOS or Linux, `brew install glab`; on Windows, `winget install glab.glab` or `scoop install glab`. To see that it is there: `glab --version`.

## Permissions

| Permission | Why |
|---|---|
| `api, write_repository` | What GitLab's documentation requires for a personal access token used with glab. It allows writing, although Emberdoor only needs to read. The browser sign-in gives write access too. On your own GitLab server the built-in application asks for openid, profile, read\_user, write\_repository and api, so it can read and write. For gitlab.com GitLab's page does not say it separately; expect the same. |

Read [where a token goes](/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. Open a terminal and go to your project folder: a new terminal opens elsewhere, where Emberdoor is not set up and its gates stay silent. Do the steps that follow in this same window.

   ```bash title="Terminal"
   cd "/path/to/your/project"
   ```

2. In your own terminal, sign in and pick the browser method, so that you handle no token. glab stores credentials in the system keyring, or as plain text if there is none. Source: [GitLab CLI: authentication](https://docs.gitlab.com/cli/authentication/), [GitLab CLI: glab auth login](https://docs.gitlab.com/cli/auth/login/).

   ```bash title="Terminal"
   glab auth login
   ```

3. For your own GitLab server, add its host name. The browser sign-in needs GitLab 19.7 or newer, or an OAuth application your administrator created. Source: [GitLab CLI: authentication](https://docs.gitlab.com/cli/authentication/).

   ```bash title="Terminal"
   glab auth login --hostname YOUR-GITLAB-HOST
   ```

4. Check the connection now, in this window and before starting Claude Code.

   ```bash title="Terminal"
   glab auth status
   ```

   **Expected answer.** It shows your authentication state for the GitLab instance of the current folder, with no error. Source: [GitLab CLI: glab auth status](https://docs.gitlab.com/cli/auth/status/).

5. Start Claude Code from this window. Ask for a dry run first, which only prints the calls, then run it again without `--dry-run` to see a real read.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /emberdoor-pmo:sync-tracker --provider gitlab --dry-run
   /emberdoor-pmo:sync-tracker --provider gitlab
   ```

## Disconnect and revoke

1. Sign out: this removes the stored credential from your computer only. Use your server's host name if it is not gitlab.com. Source: [GitLab CLI: glab auth logout](https://gitlab.com/gitlab-org/cli/-/raw/main/docs/source/auth/logout.md).

   ```bash title="Terminal"
   glab auth logout --hostname gitlab.com
   glab auth logout --hostname YOUR-GITLAB-HOST
   ```

2. After a browser sign-in, the authorisation stays on GitLab: avatar, Edit profile, Access, Applications, and under Authorized applications select Revoke next to the application. Source: [GitLab: OAuth applications](https://docs.gitlab.com/integration/oauth_provider/).

3. If you created a personal access token, revoke it: avatar, Edit profile, Access, Personal access tokens, the three dots next to the token, Revoke. Source: [GitLab: personal access tokens](https://docs.gitlab.com/user/profile/personal_access_tokens/).

## Paid features

Iterations (GitLab's sprints) need the Premium or Ultimate tier.

**If missing.** On the Free tier Emberdoor's reports have no sprint data. Source: [GitLab: iterations](https://docs.gitlab.com/user/group/iterations/).

## Common errors

| What you see | What to do |
|---|---|
| glab: command not found | Install glab. |
| The wrong server is used | For your own GitLab server add `--hostname` to the login. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- Whether the read-only scope read\_api is enough for glab.
- The scopes of the built-in browser sign-in on gitlab.com: GitLab states them for its own servers.
- The Windows install commands were not run.

## Sources

- [GitLab CLI: README](https://gitlab.com/gitlab-org/cli/-/raw/main/README.md), read on 2026-12-24
- [GitLab CLI: authentication](https://docs.gitlab.com/cli/authentication/), read on 2026-12-24
- [GitLab CLI: glab auth login](https://docs.gitlab.com/cli/auth/login/), read on 2026-12-24
- [GitLab CLI: glab auth status](https://docs.gitlab.com/cli/auth/status/), read on 2026-12-24
- [GitLab CLI: glab auth logout](https://gitlab.com/gitlab-org/cli/-/raw/main/docs/source/auth/logout.md), read on 2026-12-24
- [GitLab: personal access tokens](https://docs.gitlab.com/user/profile/personal_access_tokens/), read on 2026-12-24
- [GitLab: access token scopes](https://docs.gitlab.com/security/tokens/access_token_scopes/), read on 2026-12-24
- [GitLab: iterations](https://docs.gitlab.com/user/group/iterations/), read on 2026-12-24
- [GitLab: MCP server](https://docs.gitlab.com/user/model_context_protocol/mcp_server/), read on 2026-12-24
- [glab: installation options](https://gitlab.com/gitlab-org/cli/-/blob/main/docs/installation_options.md), read on 2026-12-24
- [GitLab: OAuth applications](https://docs.gitlab.com/integration/oauth_provider/), read on 2026-12-24

Emberdoor is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/emberdoor-core/data/integrations.json`; do not edit it by hand.
