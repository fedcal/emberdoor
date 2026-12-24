# The events of the office

One stream of events says which agents exist, what they do, what they wait for and how they end. The format
is the record that milestone M66 describes, with a version and a few more fields. The reader is
`src/core/agents/office-event.mjs`, and the state it leads to is `src/core/agents/office.mjs`.

Status on 2026-12-24: the reader, the state and the source "a session started by the app" exist and are
tested with a stand-in program. No screen uses them. The recorder of M66 does not exist yet.

## The format, version 1

One JSON object a line. A field that is not in this table is dropped. A name that does not look like a name
(letters, digits and `. _ : / [ ] @ -`, at most 128) is dropped too, so a sentence cannot get in.

| Field | From M66 | What it is |
|---|---|---|
| `ts` | yes | when it happened, ISO 8601 |
| `event` | yes | the name of the hook, listed below |
| `session_id` | yes | the session |
| `agent_id`, `agent_type` | yes | the agent. Absent for the conversation itself |
| `tool_name`, `tool_use_id`, `duration_ms` | yes | the call of a tool |
| `task_id` | yes | an item of the task list |
| `v` | added | `1`. A record without it is read as version 1, and any other version is not read |
| `project` | added | a mark that is the same for the same project, and is not its path |
| `parent_agent_id` | added | who called the agent: `main` or an agent |
| `outcome` | added | `completed`, `failed`, `stopped`, `limit`, `budget`, `turns`, `sign-in`, `crashed`, `refused` |
| `waiting_for` | added | `permission` or `input` |

M66 lists `SessionStart`, `SubagentStart`, `SubagentStop`, `PreToolUse`, `PostToolUse`, `TaskCreated`,
`TaskCompleted` and `Stop`. This version also reads `UserPromptSubmit`, `PostToolUseFailure`,
`PermissionRequest`, `PermissionDenied`, `StopFailure` and `SessionEnd`, which are hooks too, and
two that are not hooks: `ToolProgress`, when the program says that something goes on, and
`PermissionWithdrawn`, when a question no longer waits for an answer.

It never holds a prompt, an answer, a description, what a tool was given or gave back, or a path. The app
writes none of these events to disk.

## What each source can say

| | A session started by the app | Hooks of a session started elsewhere (M66) | `claude agents --json --all` |
|---|---|---|---|
| Which agents exist, and since when | yes | yes. The hook gives no time, so the recorder adds its own | sessions only |
| Which tool an agent uses | yes | yes | no |
| Who called an agent | yes, except below the first level when the program does not name the caller | no: the hook has no such field | no |
| What it waits for | yes | yes, with `PermissionRequest`, which M66 does not list | permission, input or other |
| How an agent ended | yes | that it ended, not how | the session only |
| Which project | yes | not with the fields of M66 | the folder |
| The program died | yes, at once | no: a program that dies runs no hook | yes, at the next look |
| Delay | the time of a pipe | the time to write and read a file | the interval between two looks |

Foundry's own metrics (`.foundry/metrics/events.jsonl`) note that an agent returned and how many tokens it
used, without saying which one or when it began, so they cannot feed an office. The transcripts could, but
their format is declared internal to Claude Code and changes between versions: they are not read.

## What silence means

Nothing. After one minute without news, an agent that was at work is shown as `unknown`, with what it was
doing before and the time of the last news. One that waits for a person goes on waiting. When the program
dies, the agents that had not ended become `unknown`: neither finished nor busy.

While a tool runs inside an agent the program can be silent for a long time, so `unknown` is common and is
not a fault.
