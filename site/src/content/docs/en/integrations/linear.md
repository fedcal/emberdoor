---
title: "Connect Linear"
description: "Read Linear issues and their history into one common format, through Linear's API with your own key."
sidebar:
  order: 6
  label: "Linear"
last_reviewed: "2026-12-24"
---

Read Linear issues and their history into one common format, through Linear's API with your own key.

## What Foundry can do

- Read issues, cycles and history and normalise them (`/foundry-pmo:sync-tracker`).

## What it cannot do

- Run on its own, without a Claude Code session, or react to events on the platform.
- Set up a Linear workspace: there is no Linear setup skill.

## How it connects

- **API**: Linear's GraphQL API with a personal API key.
- **MCP**: Linear's MCP server signs in through the browser, so there is no key to handle. Add it with `claude mcp add --transport http linear-server https://mcp.linear.app/mcp`, then use `/mcp`. The connector gate applies to its tools.

## Before you start

- A Linear account, in a workspace where members may create API keys.
- curl.

## Permissions

| Permission | Why |
|---|---|
| `Read` | Enough to read issues and history. Limit the key to the teams you need. |

Read [where a token goes](/foundry/en/integrations/#where-a-token-goes) before you create one.

## Steps

1. In Linear open Settings, Account, Security & Access and create a personal API key with the Read permission only, limited to your teams. Source: [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks), [Linear: GraphQL API](https://linear.app/developers/graphql).

2. In a terminal, type the key at a hidden prompt. On Windows, use Read-Host -MaskInput. Source: [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

   ```bash title="Terminal"
   read -rs LINEAR_API_KEY && export LINEAR_API_KEY
   ```

3. Start Claude Code from that terminal and ask for a read.

   ```bash title="Terminal"
   claude
   ```

   ```text title="Claude Code prompt"
   /foundry-pmo:sync-tracker --provider linear --dry-run
   ```

## Check that it works

```bash title="Terminal"
printf 'header = "Authorization: %s"\n' "$LINEAR_API_KEY" | curl -sS --config - -H 'Content-Type: application/json' --data '{"query":"{ viewer { id name email } }"}' https://api.linear.app/graphql
```

**Expected answer.** JSON with data.viewer holding your id, name and email. An errors list means the request failed; read it even when the request seems to succeed. Source: [Linear: GraphQL API](https://linear.app/developers/graphql).

## Disconnect and revoke

1. Revoke the key in Linear. Workspace admins see existing keys under Settings, Administration, API; for your own key, look on the Security & Access page where you created it (\[UNVERIFIED\]). Source: [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks).

2. Remove the variable.

   ```bash title="Terminal"
   unset LINEAR_API_KEY
   ```

## Paid features

The free plan includes API access and limits the number of issues and teams.

**Without it.** No protection Foundry relies on is known to be missing. The limit concerns how many issues and teams you can have. Source: [Linear: pricing](https://linear.app/pricing).

## Common errors

| What you see | What to do |
|---|---|
| Authentication error | For a personal key the header carries the key alone, without the word Bearer. |
| You cannot create a key | A workspace admin can switch member keys off under Settings, Administration, API. |

## Not verified

- No step here was run against a real account: commands and menu names come from the sources.
- Where a member revokes their own key.

## Sources

- [Linear: GraphQL API](https://linear.app/developers/graphql), read on 2026-12-24
- [Linear: API and webhooks](https://linear.app/docs/api-and-webhooks), read on 2026-12-24
- [Linear: MCP server](https://linear.app/docs/mcp), read on 2026-12-24
- [Linear: pricing](https://linear.app/pricing), read on 2026-12-24
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp), read on 2026-12-24
- [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host), read on 2026-12-24
- [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), read on 2026-12-24

Foundry is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/foundry-core/data/integrations.json`; do not edit it by hand.
