---
title: "Connect Linear"
description: "Read Linear issues and their history into one common format, through Linear's API with your own key."
sidebar:
  order: 6
  label: "Linear"
last_reviewed: "2026-12-24"
---

Read Linear issues and their history into one common format, through Linear's API with your own key.

## What Emberdoor can do

- Read issues, cycles and history and normalise them (`/emberdoor-pmo:sync-tracker`).

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Set up a Linear workspace: there is no Linear setup skill.

## How it connects

- **API**: Linear's GraphQL API with a personal API key.
- **MCP**: Linear's MCP server signs in through the browser, so there is no key to handle. Add it with the command below, then use `/mcp`. The connector gate applies to its tools.

  ```bash title="Terminal"
  claude mcp add --transport http linear-server https://mcp.linear.app/mcp
  ```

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

- A Linear account, in a workspace where members may create API keys.
- curl, which macOS and most Linux systems include. The Windows steps use PowerShell instead. To see that it is there: `curl --version`.
- On Windows, PowerShell 7.1 or newer, needed to type the token unseen. To see that it is there: `$PSVersionTable.PSVersion`.

## Permissions

| Permission | Why |
|---|---|
| `Read` | Enough to read issues and history. Limit the key to the teams you need. |

Read [where a token goes](/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. In Linear open Settings, Account, Security & Access and create a personal API key with the Read permission only, limited to your teams. Source: [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks), [Linear: GraphQL API](https://linear.app/developers/graphql).

2. Open a terminal and go to your project folder: a new terminal opens elsewhere, where Emberdoor is not set up and its gates stay silent. Do the steps that follow in this same window.

   ```bash title="Terminal"
   cd "/path/to/your/project"
   ```

3. Type the key at a hidden prompt: run the line, paste the key, press Enter. The first line is for macOS and Linux, the second for Windows PowerShell. Source: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```bash title="Terminal (macOS, Linux)"
   read -rs LINEAR_API_KEY && export LINEAR_API_KEY
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   $env:LINEAR_API_KEY = Read-Host -MaskInput
   ```

4. Check the connection now, in this window and before starting Claude Code.

   ```bash title="Terminal (macOS, Linux)"
   : "${LINEAR_API_KEY:?not set}" && cfg=$(printf '%s' "$LINEAR_API_KEY" | LC_ALL=C sed 's/[\\"]/\\&/g; s/.*/header = "Authorization: &"/') && printf '%s\n' "$cfg" | curl -sS --config - -H 'Content-Type: application/json' --data '{"query":"{ viewer { id name email } }"}' https://api.linear.app/graphql
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   Invoke-RestMethod -Method Post -Uri https://api.linear.app/graphql -Headers @{ Authorization = $env:LINEAR_API_KEY } -ContentType 'application/json' -Body '{"query":"{ viewer { id name email } }"}'
   ```

   **Expected answer.** JSON with data.viewer holding your id, name and email. An errors list means the request failed; read it even when the request seems to succeed. Source: [Linear: GraphQL API](https://linear.app/developers/graphql), [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod).

5. Start Claude Code from this window. Ask for a dry run first, which only prints the calls, then run it again without `--dry-run` to see a real read.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /emberdoor-pmo:sync-tracker --provider linear --dry-run
   /emberdoor-pmo:sync-tracker --provider linear
   ```

## Disconnect and revoke

1. Revoke the key in Linear: your own keys are on the Security & Access page where you created them. Workspace admins see all keys under Settings, Administration, API. Source: [Linear: GraphQL API](https://linear.app/developers/graphql), [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks).

2. Remove the variable.

   ```bash title="Terminal (macOS, Linux)"
   unset LINEAR_API_KEY
   ```

   ```powershell title="PowerShell (Windows, not tried)"
   Remove-Item Env:LINEAR_API_KEY
   ```

## Paid features

The free plan includes API access and limits the number of issues and teams.

**If missing.** No protection Emberdoor relies on is known to be missing. The limit concerns how many issues and teams you can have. Source: [Linear: pricing](https://linear.app/pricing).

## Common errors

| What you see | What to do |
|---|---|
| Authentication error | For a personal key the header carries the key alone, without the word Bearer. |
| You cannot create a key | A workspace admin can switch member keys off under Settings, Administration, API. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- The PowerShell commands were not run on Windows.

## Sources

- [Linear: GraphQL API](https://linear.app/developers/graphql), read on 2026-12-24
- [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks), read on 2026-12-24
- [Linear: MCP server](https://linear.app/docs/mcp), read on 2026-12-24
- [Linear: pricing](https://linear.app/pricing), read on 2026-12-24
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp), read on 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), read on 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), read on 2026-12-24
- [PowerShell: Invoke-RestMethod](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/invoke-restmethod), read on 2026-12-24

Emberdoor is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/emberdoor-core/data/integrations.json`; do not edit it by hand.
