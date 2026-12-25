# The engine: how the app gives work to Claude Code

The app starts the person's own Claude Code, not modified and with their account, and reads what it says. It has no sign-in of its own, and
reads and keeps no credential. Why it is done this way is in ADR-0014 (`docs/adr/`); what the parts of the app can ask is interface 3 of
`docs/requirements/app-tasks-interfaces.md`.

The switch `engine` is off. With it off none of this is in the package, and nothing here is started.

The pages named here were read on 25 December 2026. **Nothing on this page was tried with the real program and a model.** Everything
was tried against a program that stands for it (`test/engine/claude.mjs`). What the documentation does not say is under
[Not known](#not-known), and trial X2 has to answer it.

## The files

| Where | What |
|---|---|
| `src/core/engine/port.mjs` | the port: numbers the news, checks them, keeps the limits of time, holds the folders |
| `src/computer/engine/claude/options.mjs` | what the program is started with, and what it is given to do |
| `program.mjs`, `family.mjs` | one process and its children: the launch, and how it is ended |
| `run.mjs`, `outcome.mjs`, `lines.mjs` | from the first line to `run-ended` |
| `workers.mjs` | the agents at work |
| `ask-program.mjs`, `channel.mjs`, `questions.mjs`, `about.mjs` | the questions |
| `trace.mjs`, `handoffs.mjs`, `in-order.mjs`, `branch.mjs`, `results.mjs` | what a phase has delivered |
| `marks.mjs` | what a start of the app that crashed has left |
| `project.mjs` | what the project brings that works by itself |
| `src/services/engine/` | the dialogs, whether the approval holds, and what the tasks know of a run |
| `src/main/engine.mjs` | all of it put together |

## What it is started with

`argumentsOf` writes the arguments out each time. No shell is used, and no text of a task is among them: the work goes in on the input.

| Option | Why | Page |
|---|---|---|
| `--print`, `--input-format stream-json`, `--output-format stream-json`, `--verbose` | one line of JSON for each message, both ways | [headless](https://code.claude.com/docs/en/headless), [CLI reference](https://code.claude.com/docs/en/cli-reference) |
| `--forward-subagent-text` | what the agents say comes too; from 2.1.211 | [CLI reference](https://code.claude.com/docs/en/cli-reference) |
| `--permission-mode default` | nothing is allowed by itself. The first message has to say the same mode, or the run ends | [permissions](https://code.claude.com/docs/en/permissions) |
| `--permission-prompts none` | what needs a yes is refused; from 2.1.259. Used while the questions are off | [headless](https://code.claude.com/docs/en/headless#turn-off-permission-prompts-in-unattended-runs) |
| `--mcp-config`, `--permission-prompt-tool mcp__emberdoor-app__ask` | the question goes to the app. Used when the questions are on | [CLI reference](https://code.claude.com/docs/en/cli-reference) |
| `--session-id` or `--resume` | the conversation has the id of the run | [CLI reference](https://code.claude.com/docs/en/cli-reference) |
| `--max-budget-usd` | when the person gave a limit. It is the program's own estimate | [CLI reference](https://code.claude.com/docs/en/cli-reference) |
| `--setting-sources user` | when the person chose to leave the settings of the project out | [CLI reference](https://code.claude.com/docs/en/cli-reference), [settings](https://code.claude.com/docs/en/settings) |

The first line on the input asks for nothing (`shouldQuery: false`), so no model is asked before the first message was read. Each message has
`client_composed: true`, from 2.1.248: a `/` or an `@` in a text stays text. Both are on the page of the
[Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript#sdkusermessage).

`EMBERDOOR_TASK_ORDER` says which task and which run it is (interface 3.12). It opens nothing. **A project that sets this variable does
not start:** its settings would win over what the app says.

## Before a start

1. The one check of the app (`src/computer/engine/check.mjs`): what is known to be wrong refuses, and what is not known does not. Below 2.1.337
   the program is too old. The page and a start that ask together start one `claude auth status`.
2. The person is asked before the first run in a project, and again when what it brings is another. `claude -p` uses the hooks,
   variables and servers of a project without asking
   ([permissions](https://code.claude.com/docs/en/permissions#what-runs-before-you-trust-a-folder)). With "without them" the
   instructions of the project are not read either.
3. For a phase that needs it, whether the approval holds now (`approved.mjs`). Until slice T8 is there, no approval can be read, and these phases answer `not-approved`.
4. The first message: another mode is `mode`, and without the plugin that has the gates it is `plugins-missing`. The work is given after that.

## The end

`run-ended` is said once, when the process and its children are gone. The app ends a process as the
[page says](https://code.claude.com/docs/en/headless#stop-a-run-with-sigterm), first asking and then by force. A stop settles within 9 seconds
also when the program ignores both signals.

An id works once. After a stop, or a start that was asked with it, nothing is started with it again.

A handoff is read by another program, a moment after it was written. The end of a phase waits for that look
(`in-order.mjs`): the port believes no good end that is followed by more work. When a person stops the run nobody waits.

When the app crashes, a file in its own folder says which process was there. At the next start the app looks whether it is still there, by its number and the
time it began, and **never ends it**: the number can belong to another program by then. The folder stays held until it is gone or the person frees it.

## The dialogs

Each is a dialog of the system, with the safe button first. The page can show these things and cannot answer them.

- **To free a folder:** the dialog, then a line in the history of the task (or in the collection `engine-releases` when no task is known), then the
  folder. A no, a closed dialog and a line that cannot be written free nothing.
- **To allow something:** the text and the `shown` of the yes come from one reading. A long question has up to five dialogs one after the
  other; a longer one can only be refused. There is no "always".
- **Before the first run in a project:** above.

A no in a dialog is `declined`.

## The questions

They are written and proven against a stand-in, and are **off** (`ASKS` in `src/main/engine.mjs`) until X2 has seen them with the real program. Until then
Claude Code refuses by itself what would need a yes.

The program starts a small tool (`ask-program.mjs`) with the person's Node.js, by the
[stdio transport of MCP](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports). The tool speaks with the app through a
socket, or a named pipe on Windows, that only this person can open, with a mark that is good for one run and one connection. The app listens on no port of the network.
The form of the answer is [documented](https://code.claude.com/docs/en/errors#permission-prompt-tool-returned-an-invalid-result), and so are the
[fields of a choice](https://code.claude.com/docs/en/agent-sdk/user-input). A question that cannot be read whole can only be refused.
A call that says nothing for 30 minutes is ended ([variables](https://code.claude.com/docs/en/env-vars)), so the tool gives a sign each minute.

## What a phase has delivered

| | |
|---|---|
| the handoff | read by the program of the plugin. It has to be new and to name this run |
| `blocked`, `in-progress` | a blocked handoff is `blocked`, before its files are looked at; one that is still in progress is `missing` |
| tests, code, documents, changes | each file it lists is there, is new, and is in the commit. A file that was taken away is delivered too when git says so: the commit of the start has it, and the one of the end does not |
| analysis | the document of the task is among them and new. When a part is missing it is `invalid` (`src/core/tasks/analysis.mjs`) |
| draft, checks, preparing a release | the handoff is the result |

The app reads the branch with git and its own SHA-256, never with `git status` or `git diff`: those start programs that the project
can name in its settings.

## Limits

- Hooks inside a skill or an agent of the project are not in the list that the person sees.
- A settings file that changes during a run can set the variable. The handoff then names another run, and counts as missing.
- 60 seconds without a word are shown as "quiet". That does not mean that nothing is going on.
- A child that left the group of a program that crashed is not seen.
- Files that git ignores, and changes inside a submodule, are not compared.
- A program of the same person can read the file with the mark. It protects from others, not from the person's own programs.
- Nobody reads `team.json` yet (slice C11), so no figure takes or leaves a desk because the team changed. The end of a task does free the desks.
- The skills `analyse-task` and `develop-task` that the work names are slice K2, and are not in the plugin yet.

## Not known

For trial X2, with the real program. Until then the app takes the careful side.

| Not known | What the app does meanwhile |
|---|---|
| whether the first message is said before any input | writes a line that asks for nothing |
| how the arguments of the question tool are named | reads `tool_name`, `input` and `tool_use_id`; without them only a no |
| whether the call is on the stream before its question arrives | then the question names no agent |
| what happens to an answer that comes after a long time | gives a sign each minute |
| what happens when the input is closed while a question is open | keeps it open |
| the first version that says which run of an agent an event is of (the documentation has it for the SDK only) | no version is called good enough, and "not known" does not refuse |
| whether `EMBERDOOR_TASK_ORDER` reaches the server of the plugin | without it the handoff names no run, and counts as missing |
| whether a resumed phase keeps the names of the agents | counts them again |
| whether one agent can be stopped by itself | only the whole run can be stopped |
| what an agent in the background does after a stop | ends the whole group of processes |
| whether the commands that Claude Code starts leave its group | looks for its children too |
| how a run is ended on Windows | written for `taskkill`, not tried |
| whether `--setting-sources user` leaves `.mcp.json` out too | the dialog speaks of the settings only |

## Try it

```bash
node --test test/unit/claude-adapter.test.mjs test/unit/engine-release.test.mjs
```

They start only the stand-in, and use no network. The parts that need a script of a shell are not run on Windows.
