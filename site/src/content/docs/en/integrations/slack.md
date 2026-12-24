---
title: "Connect Slack"
description: "Decide which events deserve a Slack message, design it and post it with your own Slack app."
sidebar:
  order: 4
  label: "Slack"
last_reviewed: "2026-12-24"
---

Decide which events deserve a Slack message, design it and post it with your own Slack app.

## What Emberdoor can do

- Design channels, rules for what gets posted, and message layouts (`/emberdoor-pmo:slack-workflow`).
- Post a message to a channel you name.
- Measure how noisy a channel is, if you grant history access for that audit only.

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Receive commands or button clicks from Slack: there is no Slack app code in Emberdoor.

## How it connects

- **API**: Slack Web API, called with curl and the bot token of an app you create.
- **MCP**: Slack offers an MCP server for Claude Code (plugin slack), which a workspace admin must approve. The connector gate applies to its tools.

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

- A Slack workspace where you may create and install apps, or an admin who approves yours.
- curl, which macOS and most Linux systems include. The Windows steps use PowerShell instead. To see that it is there: `curl --version`.
- On Windows, PowerShell 7.1 or newer, needed to type the token unseen. To see that it is there: `$PSVersionTable.PSVersion`.

## Permissions

| Permission | Why |
|---|---|
| `chat:write` | Post messages in channels the app belongs to. |
| `channels:read` | Find a public channel by name. |
| `channels:history` | Only for a time-limited noise audit: it reads what people wrote. Remove it afterwards. |

Read [where a token goes](/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. Open `api.slack.com/apps` and select Create New App, then Pick features and Continue. Give the app a name and pick the workspace, then select Continue until the review page and Create. If a window says the app cannot do anything yet, select Create Anyway. Source: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

2. In OAuth & Permissions, under Scopes and Bot Token Scopes, use Add an OAuth Scope to add chat:write and channels:read. Source: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

3. Select Install to Workspace, then Allow. The token is then shown on the OAuth & Permissions page, under OAuth Tokens. Source: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

4. Add the app to each channel it must post in: in the channel, send /invite @ followed by the name of your app, for example `/invite @YourApp`. A message confirms it was added. Source: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

5. Open a terminal and go to your project folder: a new terminal opens elsewhere, where Emberdoor is not set up and its gates stay silent. Do the steps that follow in this same window.

   ```bash title="Terminal"
   cd "/path/to/your/project"
   ```

6. Type the bot token (it starts with `xoxb-`) at a hidden prompt: run the line, paste the token, press Enter. The first line is for macOS and Linux, the second for Windows PowerShell. Source: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```bash title="Terminal (macOS, Linux)"
   read -rs SLACK_BOT_TOKEN && export SLACK_BOT_TOKEN
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   $env:SLACK_BOT_TOKEN = Read-Host -MaskInput
   ```

7. Check the connection now, in this window and before starting Claude Code.

   ```bash title="Terminal (macOS, Linux)"
   : "${SLACK_BOT_TOKEN:?not set}" && cfg=$(printf '%s' "$SLACK_BOT_TOKEN" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/header = "Authorization: Bearer &"/') && printf '%s\n' "$cfg" | curl -sS --config - https://slack.com/api/auth.test
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   Invoke-RestMethod -Uri https://slack.com/api/auth.test -Headers @{ Authorization = "Bearer $env:SLACK_BOT_TOKEN" }
   ```

   **Expected answer.** JSON containing "ok": true, with your workspace under team. "ok": false with invalid\_auth or not\_authed means the token is wrong or missing. This proves only that the token is valid: auth.test needs no scope, so it does not show that the app can post or that it is in the channel. Source: [Slack API: auth.test](https://docs.slack.dev/reference/methods/auth.test), [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod).

8. Start Claude Code from this window and begin with a design, without posting.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /emberdoor-pmo:slack-workflow --design --dry-run
   ```

## Disconnect and revoke

1. Remove the app: workspace name, Tools & settings, Manage apps, Installed Apps, your app, App Details, tab Configuration, Remove App. Source: [Slack Help: remove apps](https://slack.com/help/articles/360003125231-Remove-apps-and-customized-integrations).

2. Revoking the token alone does not uninstall the app. Remove the variable from your terminal too. Source: [Slack API: auth.revoke](https://docs.slack.dev/reference/methods/auth.revoke).

   ```bash title="Terminal (macOS, Linux)"
   unset SLACK_BOT_TOKEN
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   Remove-Item Env:SLACK_BOT_TOKEN
   ```

## Paid features

The free plan limits the number of apps you can add and how far back messages can be seen; older messages are eventually deleted.

**If missing.** Slack is then not a record: keep decisions and incident timelines somewhere else as well. Source: [Slack Help: limits of the free plan](https://slack.com/help/articles/115002422943-Feature-limitations-on-the-free-version-of-Slack).

## Common errors

| What you see | What to do |
|---|---|
| not\_in\_channel | Add the app to the channel. |
| channel\_not\_found | The channel value is wrong, or the app cannot see that channel. |
| missing\_scope | Add the scope and install the app again. |
| The command succeeds but nothing is posted | Slack reports failures inside the answer: read the ok field. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- The exact label of the token field.
- The PowerShell commands were not run on Windows.

## Sources

- [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/), read on 2026-12-24
- [Slack API: auth.test](https://docs.slack.dev/reference/methods/auth.test), read on 2026-12-24
- [Slack API: chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage), read on 2026-12-24
- [Slack API: auth.revoke](https://docs.slack.dev/reference/methods/auth.revoke), read on 2026-12-24
- [Slack Help: remove apps](https://slack.com/help/articles/360003125231-Remove-apps-and-customized-integrations), read on 2026-12-24
- [Slack Help: guide to apps](https://slack.com/help/articles/360001537467-Guide-to-apps-in-Slack), read on 2026-12-24
- [Slack Help: limits of the free plan](https://slack.com/help/articles/115002422943-Feature-limitations-on-the-free-version-of-Slack), read on 2026-12-24
- [Slack: connect the Slack MCP server to Claude](https://docs.slack.dev/ai/slack-mcp-server/connect-to-claude), read on 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), read on 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), read on 2026-12-24
- [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod), read on 2026-12-24

Emberdoor is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/emberdoor-core/data/integrations.json`; do not edit it by hand.
