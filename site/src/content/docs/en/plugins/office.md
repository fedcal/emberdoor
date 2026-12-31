---
title: emberdoor-office
description: "Which agents are working in your Claude Code sessions, on which tool, for how long, and which one asked you something, from a local record that holds no text."
sidebar:
  order: 17
last_reviewed: "2026-12-31"
---

`emberdoor-office` is **incubating** and off by default. When several agents work at once, it says who is
working, on which tool, for how long, and who asked you for a permission.

**It only looks.** Nothing here starts, stops, allows or refuses anything, and switching it off changes
nothing about what Emberdoor enforces. It shows what was reported and proves nothing about the work.

:::note
Tested on macOS only. The recorder ran in three real sessions of Claude Code 2.1.358 whose model replies were scripted, and
the office was compared with the transcripts of those sessions. None of the three holds a permission question, so
"asked you at" has never been seen with real events. The page was tested in a hidden browser, the pane in Claude
Code's own test kit. Nobody has yet used it in daily work, nor on Windows or Linux.

No real notification has ever been shown in our tests, on any system: there, the program that shows it is replaced.
:::

## See who is working

Enable the plugin, restart Claude Code, work, then ask *"Who is working?"* or run
`/emberdoor-office:office show`. This is the office as text; the page and the pane below draw the same state:

```text
Session s-1, project 00aa11bb22cc33dd, last news 2 s ago
  session        main conversation  idle                              5 s
  emberdoor-dev  spring-engineer    asked you at 18:40  (Bash)  4 s
```

The first column is the room: the plugin an agent comes from, or `lobby` for the agents of Claude Code.

| It says | It means |
|---|---|
| using a tool (`Bash`) | the call began and its result has not been reported |
| asked you at 18:40 | the session asked you for a permission at that time, and the agent has reported nothing since. It may wait, or may already be at work on your yes: no event says that you answered. Its next event ends the question |
| unknown, was using a tool; unknown, asked you at 18:40 | no news for a minute. The agent may be inside a long command. Silence is never shown as work, nor as waiting |
| at least 5 s | how long the agent was heard, when there is no news of it now |
| ended | the agent reported its end. A gate can refuse an end: the agent then goes on, and is shown at work again from its next call |
| start not seen | the recorder was off when the agent began |

On the page, the tool of an agent has the time of its call beside it:

| It says | It means |
|---|---|
| `Read, for 29 s, and 1 more call` | the agent is in two calls. The tool and the time are those of the oldest |
| `Bash, stopped` | a gate stopped that call, so no time is counted for it |
| `Bash`, with no time | the agent, or a gate, asked a person. Whether the call goes on is not known |

`export <session>` prints one session as JSON for a bug report. Read it before you send it.

## The page and the pane

Both draw the same state, from the same record and with the same code. Each agent sits at a desk in the room of its
plugin; a figure is made from the agent's name, and a sign and a word say how it is. Beside the drawing the same things
are written as a list, so nothing is said by the drawing alone.

| | The page | The pane |
|---|---|---|
| Open it | `/emberdoor-office:office open` prints an address for your browser | type `/office-pane` |
| Shows | all recent sessions, or one | the session it is in |
| Also | replay of a past session, what is installed and whether its hooks are intact | |
| Needs | a small server on this computer, only while you look | nothing: no port, no process |
| Limits | closes after ten minutes with nobody looking, after an hour with nothing recorded even if a tab is open, and when the plugin is switched off | needs a Claude Code with panes (tested with 2.1.358); not in Desktop sessions over WSL or SSH; its code runs inside Claude Code, without a sandbox |

The page listens on `127.0.0.1` only. Its address holds a key made for that run: do not share it. A request with
another `Host`, `Origin` or key is refused, and the page can ask nothing of any other place.

For one session, both also show what Emberdoor wrote in the project:

- **Gates**: which one stopped or asked, whom, and the page that explains it. Never the command, the path or the reason.
- **Tokens and context**: *measured* or *estimated*; the cost only with your own price list, otherwise `UNPRICED`.
  How full the context of the session is, is known only while `emberdoor statusline` is in use. The one of each agent is shown
  when the project's record holds it, as *estimated*: nobody has yet checked in a live session that the figure is that of the agent's own model. A token budget that was found passed
  at the end of the session is said too.
- **Memory and handoffs**: how many lessons and signals wait, the ids of the facts that Emberdoor put before the prompts of the
  session, and each handoff with its state. Facts that an agent looked up by itself are not counted here.

What nobody measured is shown as *not measured*, never as 0.

## Being told, and the status line

`emberdoor notify` runs in a terminal and tells you:

- when an agent asked you more than a minute ago and nothing was heard of it since;
- when a long turn ends, or one ends badly;
- when a session ends with one of the project's token budgets passed.

If you said yes to a long command you are told all the same, because nobody reports your yes. If the agent did something
else after asking you are not told, even if its question is still open.

It uses the notifications of the system, or the bell of the terminal where there are none, and says names, identifiers
and numbers only. The open page does the same if the project asks for it in `.emberdoor/config.json`:

```json
{ "office": { "notify": true, "notifyAfterSeconds": 60, "quietHours": "22:00-07:00" } }
```

`emberdoor statusline` prints one line for the status line of Claude Code: whether the gates are on, how many
agents asked you, how full the context is, which token budgets were passed, the last gate that spoke.
`emberdoor profile --statusline` shows the change to the project's settings and then makes it. The line works without this
plugin too, and then leaves out who asked.

## Choose between mockups

`/emberdoor-office:office mockups` shows the approaches of a design record (`design.v1`) side by side, each with its
drawing, and marks the one you choose in that record. It does not write who chose: the page cannot know who pressed the
button, so tell Claude in the chat too. If the record was changed while the page was open, nothing is chosen and you see
it as it is now. Choosing approves nothing, and a design already approved is not changed.

A drawing is made of plain elements and inline styles, with its pictures written inside it. There is a closed list of what
it may hold (`lib/drawing.mjs`). A drawing with anything else in it, such as a link to another place, is not shown, and
the page says why. Two approaches need names that differ in their letters or digits, because the file of each drawing is
named after them.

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

**To delete it.** There is one record for all your projects. Switching the plugin off inside a running session deletes
the whole of it, where Claude Code runs the pane's module. Switched off in any other way, the recording stops and the files stay.
`emberdoor-core` then deletes them, in two steps: a session tells you, and a later one, at least seven days after, deletes them if nothing
wrote in the record. It does so only when your own settings say `false` for this plugin, and every other settings file it can find, in
all the projects Claude Code has listed, was read and does not switch it on. In any doubt it keeps the files and says so once: a project folder that
is no longer there is a doubt too. It cannot see `--settings`, a device profile, or a subfolder or worktree that Claude Code has not listed.
Claude Code deletes the folder when you
[uninstall the plugin](https://code.claude.com/docs/en/plugins/cli-reference#plugin-uninstall) from its last
place without `--keep-data`. To delete the record alone, delete `events.jsonl` and `events.1.jsonl` in that folder.
`emberdoor uninstall` lists both files, and `emberdoor uninstall --apply` removes them, for every project.

## What it cannot say

- That Claude Code died: a program that dies reports nothing, so its agents become *unknown*.
- How an agent ended, and who called it. No hook gives these. The refusals of Emberdoor's own gates come from the project's metrics, and only on the page and in the pane.
- Which call a permission is for, when an agent calls the same tool several times at once. If another of those calls returns first, the agent is shown at work although its question may still be open.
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
| `office` | `/emberdoor-office:office [show \| open \| mockups \| check \| export <session>]` | `/emberdoor-office:office show` |

| Skill | Use it when | Input → output |
|---|---|---|
| `office` | Use when someone asks who is working, whether an agent is stuck or asked something, what a past session did, or to see mockups side by side. Not for judging the work of an agent, and not for commanding one. | local event record -> who is working, as text (0/1/2) |

| Skill | Model | Effort | Invoked by | Tools | Declared agent | Forks |
|---|---|---|---|---|---|---|
| `office` | `haiku` | `low` | you or Claude | Allowed tools: `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/office-record.mjs *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/office.mjs *)`, `Bash(node ${CLAUDE_PLUGIN_ROOT}/scripts/companion.mjs *)`; Disallowed tools: `mcp__*`, `Write`, `Edit`, `NotebookEdit` |  | no |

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
