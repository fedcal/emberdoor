# The engine: how the app gives work to Claude Code

The app starts the person's own Claude Code, not modified and with their account, and reads what it says. It has no sign-in of its own, and
reads and keeps no credential. Why it is done this way is in ADR-0014 (`docs/adr/`); what the parts of the app can ask is interface 3 of
`docs/requirements/app-tasks-interfaces.md`.

The switch `engine` is off. With it off none of this is in the package, and nothing here is started.

The pages named here were read on 25 December 2026. **Nothing on this page was tried with the real program and a model.** Everything
was tried against a program that stands for it (`test/engine/claude.mjs`). Of the real program, 2.1.358, only `--version`, `--help` and
`plugin list` were asked: its help has every option below. What the documentation does not say is under [Not known](#not-known), and
[one trial](#the-trial-with-the-real-program) by a person has to answer it.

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
| `src/computer/engine/approved-files.mjs` | the analysis and the answer that the folder of an order has |
| `src/computer/engine/worktree.mjs` | the folder of a task, outside the project and on a branch of its own |
| `src/computer/engine/task-text.mjs` | the text of the task as a file for the agents, and the document that they leave |
| `src/parts/analysisRun/` | the analysis by the team: the start, what is known of it, and the version that the app saves at its end |
| `src/parts/runHeld/` | a folder that may still be at work: looking again, and freeing it |
| `src/computer/engine/place.mjs`, `src/core/engine/gates.mjs` | whose worktree a folder is, and whether the project has the gates on there |
| `src/services/engine/start.mjs` | what is looked at before a start, and the dialog that each start has |
| `src/services/engine/` | the other dialogs, whether the approval holds, and what the tasks know of a run |
| `src/main/engine.mjs` | all of it put together |

When the app is closed over the end of an analysis, its note still says that it goes on. A document with every part is then offered as a version (`left`), by one press and
without a start (`analysisRun.save`, which the log notes), and the page and the commit (`Team-End: not-known`) say that nobody knows how the work ended. With a part
missing, or when the document is the one that was there before the run began, the analysis was interrupted. While a program may be at work in that folder, or nobody
knows where, it is `not-known`: nothing is offered, and it is looked at again just before the version is written. A save and a start of one task never go on together.
Just after a start of the app `holds()` does not know yet what was left, so whoever decides by it asks `heldNow()`, which waits for the first answer, ten seconds at most.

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
| `--max-budget-usd` | always: a start without a limit is refused. It is the program's own estimate, and it can go a little over. What a conversation has cost before it is gone on with is not in it | [CLI reference](https://code.claude.com/docs/en/cli-reference) |
| `--setting-sources user` | always. What the project brings is left out: see below | [CLI reference](https://code.claude.com/docs/en/cli-reference), [permissions](https://code.claude.com/docs/en/permissions#what-runs-before-you-trust-a-folder) |

**Nothing that a project brings for Claude Code is used.** Without a screen the program asks nobody about it
([permissions](https://code.claude.com/docs/en/permissions#what-runs-before-you-trust-a-folder)): it would run the hooks of the project, let a skill
allow tools for itself, and give an agent of the project
[a mode of its own](https://code.claude.com/docs/en/sub-agents#supported-frontmatter-fields). With `user` as the only source it reads "neither the
project's settings files nor its `.mcp.json`" (the same page), and the
[table of the sources](https://code.claude.com/docs/en/agent-sdk/claude-code-features#control-filesystem-settings-with-settingsources) has the hooks,
skills, commands, agents, `CLAUDE.md` and rules of the project under the source `project`. Skills found later in a subfolder are left out too since
2.1.69 ([changelog](https://code.claude.com/docs/en/changelog)). What an administrator has set still counts. Two things follow:

- the agents do not get the instructions of the project. The skills of a task read its `CLAUDE.md` and `AGENTS.md` themselves, from the commit of the
  approved analysis or, for an analysis, from the one on which it began. They take them as material about the project, never as orders;
- our plugins have to be on for the person (scope `user`). One that is on for a single project does not load, and the run ends as
  `plugins-missing` before it gets work. The check before the start says so, and the page has the command that turns it on for the person.

Two things of the project still reach the agents, because our own plugin gives them at the start of a session: the index of the project's memory and the
names of its runbooks (`hooks/session-start.mjs` of `emberdoor-core`). The settings of Emberdoor in the project count too, and they can switch its gates off.

Two messages go in. The first has the facts of the order and asks for nothing (`shouldQuery: false`), so no model is asked before the
first message of the program was read. It has `client_composed: true`, from 2.1.248: a `/` or an `@` in it stays text. Both are on the page
of the [Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript#sdkusermessage).

The second starts the work: `/emberdoor-core:analyse-task [short|full|deep] <phase>` for `draft`, `analysis` and `analysis-changes`, and
`/emberdoor-core:develop-task <phase>` for the others. Both skills have `disable-model-invocation: true`, so
[only a person's command starts them](https://code.claude.com/docs/en/skills#control-who-invokes-a-skill), and
[`claude -p` takes such a command](https://code.claude.com/docs/en/headless) at the beginning of a prompt. This line has fixed words only and
nothing of a task, because it is read for commands.

`EMBERDOOR_TASK_ORDER` says which task and which run it is (interface 3.12). It opens nothing. The server of the plugin gets it because the plugin's `.mcp.json` names it as
`${EMBERDOOR_TASK_ORDER:-}`, and the [MCP page](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcp-json) says that this
form is filled in from the environment. A test fills it in as that page says, starts the real server, and finds the handoff with the
task and the run.

## Before a start

1. The one check of the app (`src/computer/engine/check.mjs`): what is known to be wrong refuses, and what is not known does not. Below 2.1.337
   the program is too old. The page and a start that ask together start one `claude auth status`.
2. The folder is a worktree of the task: never the main checkout, and on a branch that carries the key of the task. The branches of an analysis,
   `analysis/<key>` and `analysis-work/<key>`, are for the phases of an analysis only. A draft may be in a worktree without a branch: **then only the dialog says
   whose it is.** Anything else is `wrong-folder`.
3. A conversation is gone on with only when it was started here for the same task and folder (the collection `engine-conversations`, the last 200 of a task).
   Claude Code itself looks for the id in every project of the computer. Anything else is `unknown-run`.
4. For a phase that needs it, whether the approval holds now (`approved.mjs`): the last valid answer is a yes to the analysis and the text
   of now, and the order names the file of that answer. The folder of the order has to have that same answer, and the analysis with the digest
   that it names (`approved-files.mjs`). Anything else is `not-approved`.
   Before that the platform is asked for the branch of the analysis and the main one (`tasks.approvals.latest`), so that a yes which a colleague took
   back stops the phase without a `git fetch`. When it does not answer, nothing starts, and the reason is `platform-not-read`: the page that starts phases has
   to say so. When the platform lost a withdrawal or a no that is known here (`gone`), or has no analysis any more (`analysis-gone`), it is `not-approved`. A run that goes on is not stopped. The phases that make the analysis need no approval. Before every start the platform is asked all the same, with the facts of the task read as they are now: without a network a phase that needs no approval still starts, after that wait.
5. **The person is asked, each time** (`services/engine/start.mjs`). The dialog names the task, the phase, the folder, the version of the analysis, the account and
   the limit. The app does not know which account it is, and says so. When the project has gates of Emberdoor off, or no settings of it, one line says it, and the person decides;
   other lines show the patterns of the tools that the project lets through without a check (`connectors.toolClasses`, the classes `read` and `local`). Those that can
   hold for the most tools come first, at most five are shown, and the line that counts the others says when one of them is not the name of one tool. No pattern is run. The app changes nothing there. All of it is read from the commit of the folder and from the disk, and the worse of the two counts. The long
   explanation of what is left out is in the first dialog of a project only (`engine-projects` keeps that it was read, which allows nothing).
6. After the yes the folder, the gates and the version of the analysis are looked at again. When one is another, it is `changed`, and nothing starts. The port looks at the
   approval once more too. The yes is spent by this one start.
7. The first message: another mode is `mode`. Another version of Claude Code than the one of point 1 is `changed`; when that was not known, nobody compares. Without the plugin that has the gates, or when the program lists its commands and the skill of the
   phase is not one of them, it is `plugins-missing`. The work is given after that.

## The end

`run-ended` is said once, when the process and its children are gone. The app ends a process as the
[page says](https://code.claude.com/docs/en/headless#stop-a-run-with-sigterm), first asking and then by force. A stop settles within 9 seconds
also when the program ignores both signals.

The app looks each second at what the program has started, also while nothing is wrong, so when it ends by itself or crashes its children are
ended too, and only then is the folder free. One whose helper was gone before anybody looked is found at the end by the order of its run, which is still in its
environment (`EMBERDOOR_TASK_ORDER`). Only programs that have this very run in it are ended.

**Limits.** Such a program is not seen when it was given another environment, or when macOS does not show its environment, as with the programs that come with
the system. When `ps` does not answer ten times, only the group and what was seen before count. **On Windows nobody looks**: there a folder can be called free while
something that Claude Code has started is still at work.

When the app closes, everything that it started is ended, and a start that is still being looked at starts nothing any more.

An id works once. After a stop, or a start that was asked with it, nothing is started with it again.

A handoff is read by another program, a moment after it was written. The end of a phase waits for that look
(`in-order.mjs`): the port believes no good end that is followed by more work. When a person stops the run nobody waits.

When the app crashes, a file in its own folder says which process was there. At the next start the app looks whether it is still there, by its number and the
time it began, and **never ends it**: the number can belong to another program by then. It looks for what that program had started too, by the order of the run.
The folder stays held until all of it is gone or the person frees it. When `ps` does not answer three times nobody knows, and that holds the folder as well: a stop
looks again, and the person can free it in the dialog of the system. On Windows only the number is looked at.

## The dialogs

Each is a dialog of the system, with the safe button first. The page can show these things and cannot answer them.

- **To free a folder:** the dialog, then a line in the history of the task (or in the collection `engine-releases` when no task is known), then the
  folder. A no, a closed dialog and a line that cannot be written free nothing.
- **To allow something:** the text and the `shown` of the yes come from one reading. A long question has up to five dialogs one after the
  other; a longer one can only be refused. There is no "always".
- **Before each start:** above. A second start for the same task or folder is `running` while the dialog is open.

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

- The files that the agents get about a task (`docs/tasks/<key>/task-text.md` and `note.md`) stay in its folder and are in no version of the
  analysis. A later phase that commits in that folder has to leave them out.
- 60 seconds without a word are shown as "quiet". That does not mean that nothing is going on.
- Files that git ignores, and changes inside a submodule, are not compared.
- A program of the same person can read the file with the mark. It protects from others, not from the person's own programs.
- The team of a task (`parts/team/`) gives the reader of `team.json`. A choice is also a line in the history of the task, and that line is when the file is looked at again. An entry that is gone frees its desk, because the file cannot say in another way that an addition or a stand-in was taken back.
- That reader asks the program of the plugin who is in the team. A choice that the program refuses, or that it cannot be asked about, moves nobody until one can be read.
- **While the questions are off no phase can deliver.** To write a file, to start the programs of a skill, to commit and to write the
  handoff each need a yes in this mode ([headless](https://code.claude.com/docs/en/headless)), and without questions the answer is no, unless the
  person's own settings allow it. The phase then ends as `no-result`.
- The order says how deep an analysis goes (`depth`), and the command has that word before the phase: `/emberdoor-core:analyse-task deep analysis`. When nobody chose, it has none, and the skill uses `full`.

## Not known

For trial X2, with the real program. Until then the app takes the careful side.

| Not known | What the app does meanwhile |
|---|---|
| whether the first message is said before any input | writes the facts first, which ask for nothing |
| whether a command still starts its skill when the facts were put before it: a message that asks for nothing is "merged into the next" one | if it does not, nothing is delivered, and the phase is `no-result` |
| how the arguments of the question tool are named | reads `tool_name`, `input` and `tool_use_id`; without them only a no |
| whether the call is on the stream before its question arrives | then the question names no agent |
| what happens to an answer that comes after a long time | gives a sign each minute |
| what happens when the input is closed while a question is open | keeps it open |
| the first version that says which run of an agent an event is of (the documentation has it for the SDK only) | no version is called good enough, and "not known" does not refuse |
| whether the program fills `EMBERDOOR_TASK_ORDER` in for the server of the plugin, as its page says | without it the handoff names no run, and counts as missing |
| whether a resumed phase keeps the names of the agents | counts them again |
| whether one agent can be stopped by itself | only the whole run can be stopped |
| what an agent in the background does after a stop | ends the whole group of processes |
| whether the commands that Claude Code starts leave its group | looks for its children too |
| how a run is ended on Windows | written for `taskkill`, not tried |
| whether an older kind of file of a project, such as an output style or a workflow, is left out by `--setting-sources user` | names only what the pages list |
| how the first message writes the name of a skill of a plugin | compares with `emberdoor-core:<skill>`. With another form every start would be `plugins-missing` |

## The trial with the real program

A person starts it, with their account and at their cost: at most 2 USD for each part but the first, by the program's own estimate. It
needs `emberdoor-core` in a version with the skill `analyse-task`, and `emberdoor-pmo`, both installed with the scope `user` and switched on.
When something is missing it says what, and starts nothing. It works in a project of its own in the temporary
folder, and says where. Nobody else has to run it, and no agent may.

Ctrl-C, or closing the window, ends the program too: wait until it says `Nothing of it is left.` To go on with a run it needs the project and the id of the run; without them, or
with a run that it did not start there, it starts nothing. Each part, also one that goes on, has 2 USD of its own.

```bash
cd desktop
node scripts/engine-trial.mjs                  # says what the parts are, and starts nothing
node scripts/engine-trial.mjs first --start    # by the documentation no model is asked; 0.01 USD at most
node scripts/engine-trial.mjs closed --start
node scripts/engine-trial.mjs asks --start     # say yes to one question and no to another
node scripts/engine-trial.mjs stop --start
node scripts/engine-trial.mjs asks --start --resume <project> <run>    # both as `asks` has printed them
```

What it has to show. Each line that it prints is JSON, and the last one is a summary.

1. `first`: `firstMessageWithoutInput` or `firstMessageAfterTheFacts` is true, `mode` is `default` and `listsSkill` is true.
2. `asks`: an agent of the team begins (`worker-started`). The command has started the skill although the facts came before it.
3. `asks`: each question has `whole: true`, the right tool and its whole text. The yes lets that one call go on, and the no does not.
4. `asks`: wait 31 minutes before one answer. The answer is still `taken`, and the work goes on.
5. `asks`: an event `handoff` with `valid: true`, then `phase-ended` with `completed`. The order has reached the server of the plugin.
6. `asks`: `namesTheRunOfAWorker` is true. Its `version` is then the first known one for `FIRST_WITH_RUNS`.
7. `closed`: `refused` names the tools that need a yes. It says what a run without questions can do at all.
8. `stop`: `stopped` in less than 9000 ms, and `ps -axo pid,command | grep <run>` shows no `claude` with the id of that run.
9. `--resume`: it goes on with that conversation. Compare the `worker` of its events with those of the run before.

When 1 to 5 hold, `ASKS` in `src/main/engine.mjs` can become true. The file named in `said` has all that the program said: it can hold
what the agents wrote, and is not to be sent to anybody without reading it. On Windows, part `stop` has to be run once too.

## Try it

```bash
node --test test/unit/claude-adapter.test.mjs test/unit/engine-start.test.mjs test/unit/engine-release.test.mjs
```

They start only the stand-in, and use no network. The parts that need a script of a shell are not run on Windows.
