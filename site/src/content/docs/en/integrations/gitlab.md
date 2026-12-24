---
title: "Connect GitLab"
description: "Read GitLab issues and their history into one common format, using GitLab's command-line tool glab."
sidebar:
  order: 5
  label: "GitLab"
last_reviewed: "2026-12-24"
---

Read GitLab issues and their history into one common format, using GitLab's command-line tool glab.

## What Foundry can do

- Read issues with state and label history and normalise them (`/foundry-pmo:sync-tracker`).

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Set up a GitLab project: there is no GitLab setup skill.
- Manage merge requests, pipelines or protected branches through a dedicated instruction.

## How it connects

- **CLI**: glab, signed in with your own GitLab account.
- **MCP**: GitLab also has its own MCP server, which your group or instance must allow. Foundry's instructions do not use it.

## Before you start

- A GitLab account with access to the project.
- glab installed. On macOS with Homebrew: `brew install glab`.

## Permissions

| Permission | Why |
|---|---|
| `api, write_repository` | What GitLab's documentation requires for a personal access token used with glab. It allows writing, although Foundry only needs to read. |

Read [where a token goes](/foundry/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. In your own terminal, sign in and pick the browser method, so that you handle no token. glab stores credentials in the system keyring, or as plain text if there is none. Source: [GitLab CLI: authentication](https://docs.gitlab.com/cli/authentication/), [GitLab CLI: glab auth login](https://docs.gitlab.com/cli/auth/login/).

   ```bash title="Terminal"
   glab auth login
   ```

2. Start Claude Code in the project and ask for a read.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /foundry-pmo:sync-tracker --provider gitlab --dry-run
   ```

## Check that it works

```bash title="Terminal"
glab auth status
```

**Expected answer.** It shows your authentication state for the GitLab instance of the current folder, with no error. Source: [GitLab CLI: glab auth status](https://docs.gitlab.com/cli/auth/status/).

## Disconnect and revoke

1. Sign out: this removes the stored credential from your computer. Source: [GitLab CLI: glab auth logout](https://gitlab.com/gitlab-org/cli/-/raw/main/docs/source/auth/logout.md).

   ```bash title="Terminal"
   glab auth logout --hostname gitlab.com
   ```

2. If you created a personal access token, revoke it: avatar, Edit profile, Access, Personal access tokens, the three dots next to the token, Revoke. Source: [GitLab: personal access tokens](https://docs.gitlab.com/user/profile/personal_access_tokens/).

## Paid features

Iterations (GitLab's sprints) need the Premium or Ultimate tier.

**Without it.** On the Free tier Foundry's reports have no sprint data. Source: [GitLab: iterations](https://docs.gitlab.com/user/group/iterations/).

## Common errors

| What you see | What to do |
|---|---|
| glab: command not found | Install glab. |
| The wrong server is used | For your own GitLab server add `--hostname` to the login. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- The permissions granted by the browser sign-in, and how to remove that authorisation on the GitLab website.
- Whether the read-only scope read\_api is enough for glab.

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

Foundry is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/foundry-core/data/integrations.json`; do not edit it by hand.
