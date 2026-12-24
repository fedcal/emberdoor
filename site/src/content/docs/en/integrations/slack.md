---
title: "Connect Slack"
description: "Decide which events deserve a Slack message, design it and post it with your own Slack app."
sidebar:
  order: 4
  label: "Slack"
last_reviewed: "2026-12-24"
---

Decide which events deserve a Slack message, design it and post it with your own Slack app.

## What Foundry can do

- Design channels, rules for what gets posted, and message layouts (`/foundry-pmo:slack-workflow`).
- Post a message to a channel you name.
- Measure how noisy a channel is, if you grant history access for that audit only.

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Receive commands or button clicks from Slack: there is no Slack app code in Foundry.

## How it connects

- **API**: Slack Web API, called with curl and the bot token of an app you create.
- **MCP**: Slack offers an MCP server for Claude Code (plugin slack), which a workspace admin must approve. The connector gate applies to its tools.

## Before you start

- A Slack workspace where you may create and install apps, or an admin who approves yours.
- curl.

## Permissions

| Permission | Why |
|---|---|
| `chat:write` | Post messages in channels the app belongs to. |
| `channels:read` | Find a public channel by name. |
| `channels:history` | Only for a time-limited noise audit: it reads what people wrote. Remove it afterwards. |

Read [where a token goes](/foundry/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. Create an app in Slack's app settings: Create New App, then follow the screens to Create. Source: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

2. In OAuth & Permissions, under Scopes and Bot Token Scopes, use Add an OAuth Scope to add chat:write and channels:read. Source: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

3. Select Install to Workspace, then Allow. The token is then shown on the OAuth & Permissions page, under OAuth Tokens. Source: [Slack: create and configure an app](https://docs.slack.dev/app-management/quickstart-app-settings/).

4. In a terminal, type the bot token (it starts with `xoxb-`) at a hidden prompt. On Windows, use Read-Host -MaskInput. Source: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```bash title="Terminal"
   read -rs SLACK_BOT_TOKEN && export SLACK_BOT_TOKEN
   ```

5. Add the app to each channel it must post in: click the channel name in its header, then the Agents & apps tab. Source: [Slack Help: guide to apps](https://slack.com/help/articles/360001537467-Guide-to-apps-in-Slack).

6. Start Claude Code from that terminal and begin with a design, without posting.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /foundry-pmo:slack-workflow --design --dry-run
   ```

## Check that it works

```bash title="Terminal"
printf 'header = "Authorization: Bearer %s"\n' "$SLACK_BOT_TOKEN" | curl -sS --config - https://slack.com/api/auth.test
```

**Expected answer.** JSON containing "ok": true, with your workspace under team. "ok": false with invalid\_auth or not\_authed means the token is wrong or missing. Source: [Slack API: auth.test](https://docs.slack.dev/reference/methods/auth.test).

## Disconnect and revoke

1. Remove the app: workspace name, Tools & settings, Manage apps, Installed Apps, your app, App Details, tab Configuration, Remove App. Source: [Slack Help: remove apps](https://slack.com/help/articles/360003125231-Remove-apps-and-customized-integrations).

2. Revoking the token alone does not uninstall the app. Remove the variable from your terminal too. Source: [Slack API: auth.revoke](https://docs.slack.dev/reference/methods/auth.revoke).

   ```bash title="Terminal"
   unset SLACK_BOT_TOKEN
   ```

## Paid features

The free plan limits the number of apps you can add and how far back messages can be seen; older messages are eventually deleted.

**Without it.** Slack is then not a record: keep decisions and incident timelines somewhere else as well. Source: [Slack Help: limits of the free plan](https://slack.com/help/articles/115002422943-Feature-limitations-on-the-free-version-of-Slack).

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

Foundry is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/foundry-core/data/integrations.json`; do not edit it by hand.
