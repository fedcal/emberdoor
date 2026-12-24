---
title: "Connect Jira Cloud"
description: "Read a Jira project into one common format and configure it, through Jira's REST API with your own API token."
sidebar:
  order: 3
  label: "Jira Cloud"
last_reviewed: "2026-12-24"
---

Read a Jira project into one common format and configure it, through Jira's REST API with your own API token.

## What Foundry can do

- Read issues with their history and normalise them (`/foundry-pmo:sync-tracker`).
- Propose and apply project configuration, dry run first (`/foundry-pmo:jira-setup`).

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Work with Jira Data Center or Server: the instructions target Jira Cloud.
- Configure everything on team-managed projects, where part of the setup is possible only in the web interface.

## How it connects

- **API**: Jira Cloud REST API, called with curl. This is what Foundry's instructions use.
- **MCP**: Atlassian also offers a remote MCP server (see sources). Foundry's Jira instructions do not use it; if you add it, the connector gate applies to its tools.

## Before you start

- A Jira Cloud site and an account that can see the project.
- curl, and Claude Code started from the same terminal where you set the variables.
- Project administrator permission, only for configuration changes.

## Permissions

| Permission | Why |
|---|---|
| `read:jira-work` | Read projects, fields, issues and their history. |
| `read:jira-user` | Read your own profile, used by the connection check. |
| `read:board-scope:jira-software, read:project:jira, read:sprint:jira-software` | Only to read boards and sprints. |

Read [where a token goes](/foundry/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. Open `id.atlassian.com/manage-profile/security/api-tokens` and choose Create API token with scopes. Give it a name and a short expiry (1 to 365 days), select Jira, select only the read scopes above (\[UNVERIFIED\]: that the screen lists them under these names), and create it. Copy it once. Source: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

2. Find your site's Cloud ID: open this address in the browser, with your site name. It returns a value called cloudId. Source: [Atlassian: retrieve your site's Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/).

   ```text title="Address"
   https://your-site.atlassian.net/_edge/tenant_info
   ```

3. In a terminal (macOS or Linux), set the address, your email and the project key. A token with scopes uses the `api.atlassian.com` address, not your site's. Source: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

   ```bash title="Terminal"
   export JIRA_BASE_URL="https://api.atlassian.com/ex/jira/YOUR-CLOUD-ID"
   export JIRA_EMAIL="you@example.com"
   export JIRA_PROJECT_KEY="PROJ"
   ```

4. Type the token at a hidden prompt: run the line, paste the token, press Enter. Nothing is shown.

   ```bash title="Terminal"
   read -rs JIRA_API_TOKEN && export JIRA_API_TOKEN
   ```

5. On Windows use PowerShell 7.1 or newer for the token, and set the other three variables with `$env:NAME`. Source: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```powershell title="PowerShell"
   $env:JIRA_API_TOKEN = Read-Host -MaskInput
   ```

6. Start Claude Code from that terminal and ask for a read, with a dry run first.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /foundry-pmo:sync-tracker --provider jira --dry-run
   ```

## Check that it works

```bash title="Terminal"
printf 'user = "%s:%s"\n' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/myself"
```

**Expected answer.** A JSON description of your own user, with fields such as accountId and displayName. An error message or an empty answer means the address, email, token or scope is wrong. Source: [Jira Cloud platform REST API v3, OpenAPI file](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json), [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

## Disconnect and revoke

1. Open the API tokens page and select Revoke next to the token. Source: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

2. Close the terminal, or remove the variable.

   ```bash title="Terminal"
   unset JIRA_API_TOKEN
   ```

## Paid features

On the Free plan, permissions, roles and work-level security are limited, and audit logs are limited.

**Without it.** You may not be able to stop other users of the site from changing the project, or to see afterwards who changed a setting. Source: [Atlassian: Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/).

## Common errors

| What you see | What to do |
|---|---|
| 401 | The email does not match the token, or the token was revoked or expired. |
| 401 or 403 with a new scoped token | `JIRA_BASE_URL` must be the `api.atlassian.com` address, and the scope must be on the token. |
| 404 for a project you know exists | Jira hides what your account cannot see. |
| A search is refused as unbounded | The query needs a restriction, for example `project = PROJ`. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- That the token screen offers exactly the scope names above: they are the OAuth scope names in Atlassian's API files.
- That board and sprint calls work with a scoped token.
- Which extra scopes each configuration change needs. Only the read set is described here.

## Sources

- [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/), read on 2026-12-24
- [Atlassian: retrieve your site's Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/), read on 2026-12-24
- [Jira Cloud platform REST API v3, OpenAPI file](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json), read on 2026-12-24
- [Jira Software Cloud REST API, OpenAPI file](https://developer.atlassian.com/cloud/jira/software/swagger.v3.json), read on 2026-12-24
- [Atlassian: Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/), read on 2026-12-24
- [Atlassian: remote MCP server](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/), read on 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), read on 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), read on 2026-12-24

Foundry is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/foundry-core/data/integrations.json`; do not edit it by hand.
