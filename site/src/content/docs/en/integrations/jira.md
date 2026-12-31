---
title: "Connect Jira Cloud"
description: "Read a Jira project into one common format and configure it, through Jira's REST API with your own API token."
sidebar:
  order: 3
  label: "Jira Cloud"
last_reviewed: "2026-12-31"
---

Read a Jira project into one common format and configure it, through Jira's REST API with your own API token.

## What Emberdoor can do

- Read issues with their history and normalise them (`/emberdoor-pmo:sync-tracker`).
- Propose and apply project configuration, dry run first (`/emberdoor-pmo:jira-setup`).

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Work with Jira Data Center or Server: the instructions target Jira Cloud.
- Configure everything on team-managed projects, where part of the setup is possible only in the web interface.

## How it connects

- **API**: Jira Cloud REST API, called with curl, and by a Node script of Emberdoor's to read issues. This is what Emberdoor's instructions use.
- **MCP**: Atlassian also offers a remote MCP server (see sources). Emberdoor's Jira instructions do not use it; if you add it, the connector gate applies to its tools.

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

- A Jira Cloud site and an account that can see the project (Jira now calls a project a "space" on some pages). To see that it is there: open the project in the browser.
- Node.js 22 or newer: Emberdoor reads the board through a script. To see that it is there: `node --version`.
- curl, which macOS and most Linux systems include. The Windows steps use PowerShell instead. To see that it is there: `curl --version`.
- On Windows, PowerShell 7.1 or newer, needed to type the token unseen. To see that it is there: `$PSVersionTable.PSVersion`.
- Project administrator permission, only for configuration changes.

## Permissions

| Permission | Why |
|---|---|
| `read:jira-work` | Read projects, fields, issues and their history. |
| `read:jira-user` | Read your own profile, used by the connection check. |
| `read:board-scope:jira-software, read:project:jira, read:sprint:jira-software` | Only to read boards and sprints. |

Read [where a token goes](/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. Open `id.atlassian.com/manage-profile/security/api-tokens` and choose Create API token with scopes. Atlassian may first email you a one-time passcode. Give the token a name and a short expiry (1 to 365 days), select Jira, select the read scopes in the table above (the board ones only if you read boards or sprints), and create it. Copy it once. Source: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

2. Find your site's Cloud ID: open this address in the browser, with your site name. It returns a value called cloudId. Source: [Atlassian: retrieve your site's Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/).

   ```text title="Address"
   https://your-site.atlassian.net/_edge/tenant_info
   ```

3. Open a terminal and go to your project folder: a new terminal opens elsewhere, where Emberdoor is not set up and its gates stay silent. Do the steps that follow in this same window.

   ```bash title="Terminal"
   cd "/path/to/your/project"
   ```

4. In a terminal (macOS or Linux), set the address, your email and the project key. A token with scopes uses the `api.atlassian.com` address, not your site's. Source: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

   ```bash title="Terminal (macOS, Linux)"
   export JIRA_BASE_URL="https://api.atlassian.com/ex/jira/YOUR-CLOUD-ID"
   export JIRA_EMAIL="you@example.com"
   export JIRA_PROJECT_KEY="PROJ"
   ```

5. Type the token at a hidden prompt: run the line, paste the token, press Enter. Nothing is shown.

   ```bash title="Terminal (macOS, Linux)"
   read -rs JIRA_API_TOKEN && export JIRA_API_TOKEN
   ```

6. On Windows, in PowerShell, set the same four values. Source: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```powershell title="PowerShell (Windows, not tried)"
   $env:JIRA_BASE_URL = "https://api.atlassian.com/ex/jira/YOUR-CLOUD-ID"
   $env:JIRA_EMAIL = "you@example.com"
   $env:JIRA_PROJECT_KEY = "PROJ"
   $env:JIRA_API_TOKEN = Read-Host -MaskInput
   ```

7. Check the connection now, in this window and before starting Claude Code. The first call proves the token, the second that your account sees the project.

   ```bash title="Terminal (macOS, Linux)"
   : "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/myself"
   : "${JIRA_EMAIL:?not set}" "${JIRA_API_TOKEN:?not set}" && cfg=$(printf '%s:%s' "$JIRA_EMAIL" "$JIRA_API_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/user = "&"/') && printf '%s\n' "$cfg" | curl -sS --config - "$JIRA_BASE_URL/rest/api/3/project/$JIRA_PROJECT_KEY"
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   $h = @{ Authorization = "Basic " + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes("$($env:JIRA_EMAIL):$($env:JIRA_API_TOKEN)")) }
   Invoke-RestMethod -Uri "$env:JIRA_BASE_URL/rest/api/3/myself" -Headers $h
   Invoke-RestMethod -Uri "$env:JIRA_BASE_URL/rest/api/3/project/$env:JIRA_PROJECT_KEY" -Headers $h
   ```

   **Expected answer.** First your own user, with accountId and displayName; then the project, with its key. An error from either means the address, email, token, scope or project key is wrong. A search alone would not tell you: Jira can answer it with an empty list. Source: [Jira Cloud platform REST API v3, OpenAPI file](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json), [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/), [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod).

8. Start Claude Code from this window. Ask for a dry run first, which only prints the calls, then run it again without `--dry-run` to see a real read.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /emberdoor-pmo:sync-tracker --provider jira --dry-run
   /emberdoor-pmo:sync-tracker --provider jira
   ```

## Disconnect and revoke

1. Open the API tokens page and select Revoke next to the token. Source: [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/).

2. Close the terminal, or remove the variable.

   ```bash title="Terminal (macOS, Linux)"
   unset JIRA_API_TOKEN
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   Remove-Item Env:JIRA_API_TOKEN
   ```

## Paid features

On the Free plan, permissions, roles and work-level security are limited, and audit logs are limited.

**If missing.** You may not be able to stop other users of the site from changing the project, or to see afterwards who changed a setting. Source: [Atlassian: Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/).

## Common errors

| What you see | What to do |
|---|---|
| The search returns an empty list | Run the check again. A wrong or expired token, or the site address with a scoped token, can give an empty list and no error. Emberdoor reports "could not read" when the check fails. |
| Emberdoor says `other-account` | The token is not of the account that the organisation profile names, and nothing was read. Use the right token, or correct the profile: see \[`emberdoor account check`\](/en/reference/cli/#emberdoor-account-check-source). |
| 401 | The email does not match the token, or the token was revoked or expired. |
| 401 or 403 with a new scoped token | `JIRA_BASE_URL` must be the `api.atlassian.com` address, and the scope must be on the token. |
| 404 for a project you know exists | Jira hides what your account cannot see. |
| A search is refused as unbounded | The query needs a restriction, for example `project = PROJ`. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- That the token screen offers exactly the scope names above: they are the OAuth scope names in Atlassian's API files.
- That board and sprint calls work with a scoped token.
- Which extra scopes each configuration change needs. Only the read set is described here.
- The PowerShell commands were not run on Windows.

## Sources

- [Atlassian: manage API tokens](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/), read on 2026-12-24
- [Atlassian: retrieve your site's Cloud ID](https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/), read on 2026-12-24
- [Jira Cloud platform REST API v3, OpenAPI file](https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json), read on 2026-12-24
- [Jira Software Cloud REST API, OpenAPI file](https://developer.atlassian.com/cloud/jira/software/swagger.v3.json), read on 2026-12-24
- [Atlassian: Jira Cloud plans](https://support.atlassian.com/jira-cloud-administration/docs/explore-jira-cloud-plans/), read on 2026-12-24
- [Atlassian: remote MCP server](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/), read on 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), read on 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), read on 2026-12-24
- [Atlassian: search returns 200 without a token](https://support.atlassian.com/jira/kb/jira-cloud-jql-search-rest-api-returns-200-ok-without-api-token), read on 2026-12-24
- [JRACLOUD-97088: wrong token, 200 and no issues](https://jira.atlassian.com/browse/JRACLOUD-97088), read on 2026-12-24
- [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod), read on 2026-12-24

Emberdoor is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/emberdoor-core/data/integrations.json`; do not edit it by hand.
