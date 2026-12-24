---
title: "Integrations"
description: "Which platforms Foundry connects to, how, what leaves your computer, which calls it asks about and who pays."
sidebar:
  order: 0
last_reviewed: "2026-12-24"
---

New here? First [add Foundry to your existing project](/foundry/en/integrations/add-to-existing-project/).

Foundry is an independent project. It is not an official product of, or endorsed by, any provider named here. This page is generated from `plugins/foundry-core/data/integrations.json`; do not edit it by hand.

## Words used here

- Kernel: foundry-core, the plugin every other one builds on.
- Gate: a check that runs before an action and can ask you or stop it.
- Doctor: the command that checks the installation (foundry doctor).
- Scope: in Claude Code, where a plugin is installed; on a platform, one permission of a token.
- Headless: Claude Code run without its interface, with `claude -p`.
- Normalise: put items from different trackers in one common shape.
- Dry run: print what would be done, without doing it.

## What connects to what

| Platform | Connects through | What Foundry does today |
|---|---|---|
| [GitHub](/foundry/en/integrations/github/) | CLI | Read issues into one common format, set up repository rules and triage, using GitHub's command-line tool gh. |
| [Jira Cloud](/foundry/en/integrations/jira/) | API, MCP | Read a Jira project into one common format and configure it, through Jira's REST API with your own API token. |
| [Slack](/foundry/en/integrations/slack/) | API, MCP | Decide which events deserve a Slack message, design it and post it with your own Slack app. |
| [GitLab](/foundry/en/integrations/gitlab/) | CLI, MCP | Read GitLab issues and their history into one common format, using GitLab's command-line tool glab. |
| [Linear](/foundry/en/integrations/linear/) | API, MCP | Read Linear issues and their history into one common format, through Linear's API with your own key. |

## Not available

These do not exist yet. There are no steps to follow. See the [roadmap](/foundry/en/project/roadmap/).

- **Microsoft Teams**: Foundry has no Teams integration.
- **Azure DevOps**: Foundry has no Azure DevOps integration.
- **Automatic delivery cycle (from ticket to production)**: It is accepted as a goal and not built. Nothing in Foundry moves a task forward when no session is open.

## What leaves your computer

- Foundry connects nothing by itself. A connection exists when you install a provider's tool or create a credential, and Claude runs a command or calls a tool that uses it.
- Those calls go from your computer to the provider. What you write (an issue, a message, a setting) is stored there under the provider's rules.
- What a command prints or a tool returns becomes part of the conversation, so it is sent to the service that runs the Claude model. Do not read into a session data that may not go there.

## Which calls Foundry asks about

Foundry's connector gate asks you to confirm a call only when the call goes through an MCP tool (a name starting with `mcp__`). Details: [connector](/foundry/en/reference/gates/connector/).

- The gate works once the project has a `.foundry` folder, and only while it is on: enforcement set to off, or connectors.gate set to false, switches it off.
- Commands run with gh, glab or curl are not seen by the connector gate. Claude Code's own permission settings decide whether you are asked. Most of Foundry's platform instructions use these commands.
- Some read-only tools are asked about too, because the gate decides from the tool's name. Some actions that cannot be undone are labelled only as outward; they are still asked. Issue #303 tracks both.
- In headless mode (`claude -p`) a confirmation cannot be shown, so by default the call is denied. A permission host or a PermissionRequest hook can approve it; the bypassPermissions mode was not measured.

Examples of MCP tool names and how the gate classes them today:

| Tool name | Class | Foundry asks |
|---|---|---|
| `mcp__github__list_issues` | `read` | no |
| `mcp__github__create_pull_request` | `outward` | yes |
| `mcp__github__delete_file` | `irreversible` | yes |
| `mcp__atlassian__createJiraIssue` | `outward` | yes |
| `mcp__slack__slack_send_message` | `outward` | yes |
| `mcp__slack__slack_read_channel` | `outward` | yes |
| `mcp__linear__list_issues` | `read` | no |
| `mcp__linear__save_issue` | `outward` | yes |
| `mcp__gitlab__create_merge_request` | `outward` | yes |

## Where a token goes

- Never paste a token in a chat, in a file tracked by git, or in a command line.
- For a command-line tool (gh, glab), use its login: by default it keeps the credential in your operating system's credential store.
- For a token read from an environment variable, type it at a hidden prompt in the terminal from which you then start Claude Code. It lasts until you close that terminal. Your shell history keeps the command, not the value.
- Claude Code also reads variables from the env key of `~/.claude/settings.json`, your personal file. The value is stored there as plain text. Never put a token in the project's `.claude/settings.json`, which is shared.
- Claude Code starts its commands, hooks and local MCP servers with your environment, so all of them can read the variable. The gh and glab logins can be used by any command, in any project and any terminal, until you revoke them.
- Nothing in Foundry's hooks stops a command from printing a token. Once printed, it is part of the conversation: revoke it.
- If you set `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1`, Claude Code removes credentials from the environment of the commands it starts, and the guides that use a variable then fail. It leaves GitHub tokens in place.
- Smallest permissions and a short life for every token.

Source: [Claude Code: environment variables](https://code.claude.com/docs/en/env-vars), [Claude Code: hooks](https://code.claude.com/docs/en/hooks), [GitHub CLI: gh auth login](https://cli.github.com/manual/gh_auth_login), [GitLab CLI: glab auth login](https://docs.gitlab.com/cli/auth/login/), [PowerShell: Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host).

## Who pays

Foundry is free software under the Apache-2.0 licence. It sells, hosts and resells nothing. Your accounts, your plans, your usage on each platform and your access to Claude are yours, and so are their costs.
