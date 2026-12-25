---
title: emberdoor-office
description: "Which agents are working in your Claude Code sessions, on which tool, for how long, and which one waits for you, from a local record that holds no text."
sidebar:
  order: 17
last_reviewed: "2026-12-25"
---

`emberdoor-office` is **incubating** and off by default. When several agents work at once, it says who is
working, on which tool, for how long, and who waits for a permission.

**It only looks.** Nothing here starts, stops, allows or refuses anything, and switching it off changes
nothing about what Emberdoor enforces. It shows what was reported and proves nothing about the work.

:::note
This version shows the office **as text**. A drawn page and a pane beside the chat are planned and do not
exist yet. The recorder was tested with inputs written from the hooks reference, on macOS, and has not yet
been watched in a live session.
:::

## See who is working

Enable the plugin, restart Claude Code, work, then ask *"Who is working?"* or run
`/emberdoor-office:office show`. The answer looks like this:

```text
Session s-1, project 00aa11bb22cc33dd, last news 2 s ago
  session        main conversation  idle                              5 s
  emberdoor-dev  spring-engineer    waiting for a permission  (Bash)  4 s
```

The first column is the room: the plugin an agent comes from, or `lobby` for the agents of Claude Code.

| It says | It means |
|---|---|
| using a tool (`Bash`) | the call began and its result has not been reported |
| waiting for a permission | the session asked you. Answer there; if you already said yes, the call is running, and this stays until it returns |
| unknown, was using a tool | no news for a minute. The agent may be inside a long command. It is never shown as busy on silence |
| start not seen | the recorder was off when the agent began |

`export <session>` prints one session as JSON for a bug report. Read it before you send it.

## What is recorded

While the plugin is enabled, its hooks write one line for each event of **every session on this computer**, in
the plugin's own data folder (`~/.claude/plugins/data/`), never in a project.

| Recorded | Never recorded |
|---|---|
| the time and the name of the event | prompts and answers |
| identifiers of the session, the agent, the call and the task | what a tool was given or gave back |
| the names of the agent and of the tool | the title and the description of a task |
| how long a call took | error messages, and the reason of a refusal |
| one of a few words: `failed`, `limit`, `sign-in`, `refused`, `permission` | paths. The project is a mark computed from its path |

Two things to know before you enable it:

- **Names are recorded.** If the name of one of your agents or tool servers is itself a secret, do not enable the plugin.
- The mark hides a project's path from a reader, not from someone who already knows that path and computes the same mark.

The record holds two files of about 2 MB. `/emberdoor-office:office check` reads every line again: **0** each
line holds only what is in the list, **1** some line does not, with its number and never its text, **2** there is
nothing to read or it could not be read. `check` finds a field or a sentence out of place. It cannot
know that a name is private.

**To delete it.** Disabling the plugin stops the recording and leaves the files. Claude Code deletes the folder when you
[uninstall the plugin](https://code.claude.com/docs/en/plugins/cli-reference#plugin-uninstall) from its last
place without `--keep-data`. To delete the record alone, delete `events.jsonl` and `events.1.jsonl` in that folder.
`emberdoor uninstall` works on one project and does not touch it.

## What it cannot say

- That Claude Code died: a program that dies reports nothing, so its agents become *unknown*.
- How an agent ended, who called it, and which gate refused a call. No hook gives these.
- Which call a permission is for, when an agent calls the same tool several times at once. If another of those calls returns first, the agent is shown at work although it still waits.
- The last moments of `claude -p`, where Claude Code stops the hooks that run in the background.
- That you said yes to a permission. No hook reports it.
- When Claude Code's own `web-fetch` agent starts and ends: for these two events it does not run the hooks of plugins.

The full format, with the source of each statement, is in
[`references/event-format.md`](https://github.com/fedcal/emberdoor/blob/main/plugins/emberdoor-office/references/event-format.md).
Why it exists beside other tools, and when it will not be built further, is in the
[prior-art table](https://github.com/fedcal/emberdoor/blob/main/docs/research/agent-office-prior-art.md). If you want an
office to play with, or to command agents from, that page names better ones.

## Enable it

<!-- gen:enable:start -->
Install and enable it with the three lines below. The plugin ships `defaultEnabled: false`, so nothing loads until `/plugin enable` runs, and it depends on `emberdoor-core`, which the install pulls in. Restart Claude Code or run `/reload-plugins` afterwards.

```text title="Claude Code prompt"
/plugin marketplace add fedcal/emberdoor
/plugin install emberdoor-office@emberdoor
/plugin enable emberdoor-office@emberdoor
```
<!-- gen:enable:end -->

## Agents

<!-- gen:agents:start -->
This plugin has no agents.
<!-- gen:agents:end -->

## Skills

<!-- gen:skills:start -->
| Skill | Invocation | Example |
|---|---|---|
| `office` | `/emberdoor-office:office [show \| check \| export <session>]` | `/emberdoor-office:office show` |

| Skill | Use it when | Input → output |
|---|---|---|
| `office` | Use when someone asks who is working, whether an agent is stuck or waiting, or what a past session did. Not for judging the work of an agent, and not for commanding one. | local event record -> who is working, as text (0/1/2) |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `office` | `haiku` | `low` | you or Claude | Allowed tools: `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/office-record.mjs *)`; Disallowed tools: `mcp__*`, `Write`, `Edit`, `NotebookEdit` |  | no |

Claude Code reads `agent` together with `context: fork`. Where the Forks column says no, the skill only names the agent in its own text.
<!-- gen:skills:end -->

## Hooks

<!-- gen:hooks:start -->
| Event | Matcher | Script | Timeout | On failure | What it does |
|---|---|---|---|---|---|
| `SessionStart` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `UserPromptSubmit` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `SubagentStart` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `SubagentStop` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `PreToolUse` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `PostToolUse` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `PostToolUseFailure` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `PostToolBatch` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `PermissionRequest` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `PermissionDenied` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `TaskCreated` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `TaskCompleted` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `Stop` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `StopFailure` | (every occurrence) | `record.mjs` | none |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
| `SessionEnd` | (every occurrence) | `record.mjs` | 5 s |  | Writes one line about the event for the agent office: names, time, result; never a text or a path. Runs in the background, never prints and never blocks. |
<!-- gen:hooks:end -->
