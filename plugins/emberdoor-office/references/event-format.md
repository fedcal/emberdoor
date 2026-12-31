# The event format, version 1

One JSON object a line, in `events.jsonl`. `lib/office-event.mjs` is the only reader and
`office-event.schema.json` beside this page describes one line. A field that is not in the table is
dropped. So is a value that does not look like a name (letters, digits and `. _ : / [ ] @ -`, 128 at
most), so a sentence cannot get in.

| Field | What it is | From a hook |
|---|---|---|
| `v` | `1`. A line without it is read as version 1; any other version is not read | always |
| `ts` | when it happened, ISO 8601. A hook gets no time, so the recorder uses the start of its own process | always |
| `event` | the name of the hook event | always |
| `session_id` | the session | always |
| `project` | a mark that is the same for the same project folder: 16 characters of a SHA-256 of its path | always |
| `agent_id`, `agent_type` | the agent. Absent for the main conversation | when a subagent did it |
| `tool_name`, `tool_use_id`, `duration_ms` | the call of a tool | on tool events; no `tool_use_id` on `PermissionRequest` |
| `task_id` | an item of the task list | on task events |
| `outcome` | `completed`, `failed`, `stopped`, `limit`, `budget`, `turns`, `sign-in`, `crashed`, `refused` | only `failed`, `limit`, `sign-in`, `refused` |
| `waiting_for` | `permission` or `input` | only `permission` |
| `parent_agent_id` | who called the agent | never: no hook says it |

A field that one source cannot fill is missing, and is shown as unknown. `parent_agent_id` and the other
outcomes are for a program that starts a session itself and hears more than a hook does.

## The events

`SessionStart`, `UserPromptSubmit`, `SubagentStart`, `SubagentStop`, `PreToolUse`, `PostToolUse`,
`PostToolUseFailure`, `PostToolBatch`, `PermissionRequest`, `PermissionDenied`, `TaskCreated`,
`TaskCompleted`, `Stop`, `StopFailure` and `SessionEnd` are hook events, and the plugin registers these
fifteen. `ToolProgress` (a call goes on) and `PermissionWithdrawn` (a question no longer waits) are not
hooks: only a program that started the session can write them.

Their inputs were read in the [hooks reference](https://code.claude.com/docs/en/hooks) on 2026-12-25.

## What is never recorded

What a tool was given or gave back, prompts, answers, the title and the description of a task, error
messages, the reason of a refusal, and paths. **Names are recorded**: of an agent, of a tool and of the
tool server in it. If a name you gave to an agent is itself a secret, do not switch this plugin on.
The mark of a project hides its path from a reader, not from someone who already knows the path and
computes the same mark.

## Where, and for how long

In the plugin's own data folder, which Claude Code gives as `${CLAUDE_PLUGIN_DATA}` and which is outside
every project. When `events.jsonl` reaches about 2 MB it becomes `events.1.jsonl`, and the one before is
deleted: two files at most, with all sessions in them.

Switching the plugin off inside a running session raises an event that the pane's module answers by deleting
both files. Switched off in any other way, the recording stops and the files stay; `emberdoor uninstall --apply`
removes them. Claude Code deletes the folder when you
[uninstall the plugin's last installation](https://code.claude.com/docs/en/plugins/cli-reference#plugin-uninstall)
without `--keep-data`. To delete the record alone, delete `events.jsonl` and `events.1.jsonl`.

## What the record cannot say

- **That Claude Code died.** A program that dies runs no hook. After one minute without news an agent
  that was at work is shown as `unknown`, with what it was doing before.
- **How an agent ended**, only that it ended.
- **Who called an agent.**
- **That a gate or a person refused a call.** The call is seen to start, and its batch to end. The gate
  itself is not named here: the page and the pane take it from the metrics Emberdoor writes in the project, a second
  source that they only read, and join the two by `tool_use_id`.
- **Which call a permission is for**, when an agent makes several calls of the same tool at once: the event
  names the tool and has no `tool_use_id`. If another of them returns first, the agent is shown at work
  although its question may still be open.
- **That you said yes to a permission.** No hook says it. So a question is shown with its time, never as a
  wait: the agent's next event ends it, and after a minute without news the agent is `unknown`.
- **That a call is waiting its turn.** Of calls asked together, Claude Code may run one after the other. `PreToolUse`
  comes when a call begins, so one that waits is not shown yet. Seen in a recorded session on 2.1.358.
- **That an end was refused.** A gate can send an agent back to work after its `SubagentStop`. It is shown as
  ended until its next call, and at work from then on.
- **When Claude Code's own `web-fetch` agent starts and ends**: for these two events it runs only the hooks
  that an organization manages.
- **An order finer than some milliseconds.** The hooks run side by side in the background. Readers put the
  lines in order of `ts`.
- **The last moments of `claude -p`.** Background hooks still running at the end are stopped by Claude Code.

Transcripts are not read to fill these gaps, because their format belongs to Claude Code and changes.

## Who reads it

The text view, the page and the pane, all three through the same modules: `lib/office-event.mjs` reads a line and
`lib/office.mjs` turns the lines into the state. A program elsewhere that reads this record takes a copy of those two
files and a test that the copies are equal. A second format is never written.
