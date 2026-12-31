# 0014. Drive the person's installed Claude Code, one process for each phase, behind one interface

<!-- adr.v1: number + title -->

- **Status:** proposed. It is built and tested, and stays switched off in every published version until Anthropic has answered the questions in section 7
- **Date:** 2026-12-25
- **Deciders:** maintainer
- **Decision class:** two-way door (the interface keeps it so: another engine is another adapter)
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** the first trial with the real program, and again when Anthropic answers

Numbers 0008, 0010 and 0011 belong to records on branches not merged when this was written. This record takes the place of the draft with number 0011 on the
same subject; what differs is named where it does.

## Context

<!-- adr.v1: context -->

In the desktop app a button is to start the analysis of a task, another its development, and a workspace is to show the agents at work. Today the app opens the
person's Claude Code through its link and knows nothing of what happens there. Building starts now, by several people, so the way the app talks to
Claude Code has to be fixed before they write against it.

The program changes often: the changelog of 24 December 2026 is that of 2.1.358 (S9). Whatever the app relies on without documentation can go with any update.

Constraints treated as fixed (not decided here):

- The person's own Claude Code, unmodified, installed by them, with their account and at their cost. The app has no sign-in, and never asks for, reads or keeps a credential.
- The work appears in the app's window, never in another one. Opening the person's own Claude Code stays as a second way.
- Work follows Emberdoor's own playbooks, agents and gates. The app adds no way around them.
- Nothing is published until Anthropic has answered. The steps that need no Claude do not wait for it.
- No runtime package is added to the app (its window apart), and it listens on no network port.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | An agent wants to do something that needs a yes → calls allowed without a person's click = 0 | Security | 25 |
| D2 | A phase ends, or a person presses Stop → next phases started by themselves = 0; process gone in ≤ 10 s | Reliability | 15 |
| D3 | Claude Code is updated → undocumented behaviour relied on = 0 | Compatibility | 15 |
| D4 | An agent starts, waits or ends → shown in ≤ 1 s; things shown that no event said = 0 | Functional suitability | 10 |
| D5 | A session is started → credentials read, passed on or kept by the app = 0 | Security | 10 |
| D6 | Another engine takes its place → files changed outside its folder and one line = 0 | Flexibility | 5 |
| D7 | The app is built → runtime packages added = 0, network ports opened = 0 | Maintainability | 5 |
| D8 | An agent asks something → answered in the page of the task, without starting the work again = 100% | Interaction capability | 15 |
| | | **Total** | **100** |

Performance efficiency and Safety have weight 0. The weights are the architect's assumption.

## Considered options

<!-- adr.v1: options[] -->

No person-days were estimated for any option. The run cost is the person's use of Claude in each of them.

### Option A — `claude -p`, JSON lines, and questions through a tool that the app supplies

One process for each phase. Claude Code sends each question about a permission to a tool on an MCP server named with `--permission-prompt-tool`, which is documented (S2, S3). The server is a small
program of the app, started by Claude Code, that talks to the app through a local socket.

- **Pros:** every part is in the documentation / questions of the agents arrive the same way
- **Cons:** one more small program and a local channel to protect / not yet tried with the real program
- **Cost:** build: medium · reverse: delete one folder

### Option B — The same, with the value `stdio` for that option

The questions come on the pipe that is already open. Anthropic's libraries work so.

- **Pros:** no second program / code for it exists on a branch, tried with a stand-in
- **Cons:** the reference of the command line names only the tool of an MCP server (S2) / an update can take it away without notice
- **Cost:** build: smallest of the first three · reverse: delete one folder

### Option C — The Agent SDK as a package of the app

- **Pros:** the same through documented functions, permission answers included / maintained by Anthropic
- **Cons:** the first runtime package in the app / its page tells products of others to use a key and, unless approved before, not to offer claude.ai login or its limits (S6)
- **Cost:** build: small · reverse: rewrite the adapter

### Option D — `claude -p` with nobody to ask

`--permission-prompts none`: what would need a yes is refused (S1).

- **Pros:** documented and the simplest / nothing can be allowed by mistake
- **Cons:** agents cannot ask, and the tool for questions is taken away / much work stops at the first refusal
- **Cost:** build: smallest · reverse: delete one folder

### Option E — Keep what exists: open the person's Claude Code

- **Pros:** built / its own window asks and answers
- **Cons:** the work is in another window / the app sees nothing of it
- **Cost:** none

## Scoring

| Driver | Weight | A | B | C | D | E |
|---|---|---|---|---|---|---|
| D1 only a person allows | 25 | 3 | 3 | 4 | 4 | 4 |
| D2 ends when it should | 15 | 4 | 4 | 4 | 4 | 1 |
| D3 documented | 15 | 4 | 1 | 4 | 5 | 4 |
| D4 real events | 10 | 4 | 4 | 4 | 4 | 0 |
| D5 no credential | 10 | 4 | 4 | 2 | 4 | 5 |
| D6 replaceable | 5 | 3 | 3 | 3 | 3 | 3 |
| D7 nothing added | 5 | 3 | 4 | 1 | 4 | 4 |
| D8 questions in the page | 15 | 4 | 4 | 4 | 0 | 1 |
| **Weighted total** | **100** | **365** | **325** | **360** | **350** | **275** |

Evidence for each 4 and 5: D1/C: the callback for permissions (S5); D1/D: refusal is the documented behaviour (S1); D1/E: the program's own prompt · D2/A to D: signals and the end of a run (S1) ·
D3/A, D: S1, S2, S3; D3/C: S5; D3/E: the documented link · D4/A to D: the messages of the stream (S1, S5) · D5/A, B, D, E: a person signs in to the unmodified program by themselves (S6) ·
D7/B, D, E: nothing is added · D8/A: the tool's answer (S3) and questions with a permission host (S4); D8/B, C: S5.

**A, C and D are within 10 percent.** C is excluded by two constraints, the package and the sign-in. Between A and D the choice is made on what is easier to undo, and it costs nothing to keep both: D is A with one option changed.

**Sensitivity.** With the weights of D1 and D2 exchanged A still leads (375, C 360, D 350). Taking one point from every score without evidence puts C (355, excluded) and D (345) before A (330): **A is not proven until a call has been allowed and refused through the real program.**
So the adapter is built with D first, and A is switched on by the trial of section 6.

## Decision outcome

<!-- adr.v1: decision -->

We will start the person's installed Claude Code without its screen, one process for each phase of a task, read its stream of JSON lines, and put its questions to the person through a tool that the app supplies, because that needs
nothing undocumented and no credential.

### 1. One interface, one adapter

Everything else in the app knows only the interface `TaskEngine` ([interfaces](../requirements/app-tasks-interfaces.md), interface 3). It speaks of tasks, phases, workers and questions, and has no word of Claude Code. The adapter
is one folder. A stand-in that replays recorded lines is the second implementation: the tests, the screens and every slice of the plan use it, so nobody needs a model to build.

### 2. Processes

| Process | Started by | Talks through | Lives |
|---|---|---|---|
| The window | the app | the fixed list of commands. It never sees a line of the stream | as today |
| The main process | the app | holds the engine, the questions and the dialogs | as today |
| Claude Code | the main process, by its full path, with a fixed list of arguments and no shell | JSON lines on its standard input and output | one phase |
| The question tool | Claude Code, from the configuration file the app gave it | a local socket (a named pipe on Windows) that only this person can open, with a mark valid for one run | the same phase |

- The arguments are written out each time: `--print`, `--input-format` and `--output-format` with `stream-json`, `--verbose`, `--forward-subagent-text`, `--permission-mode default`, the question tool or `--permission-prompts none`, a session id, and a spending limit when the
  person sets one (S1, S2). The text of the task travels on standard input, never as an argument.
- The configuration of the question tool is a file readable by this person only, not text on the command line, where other programs could read the mark.
- `--strict-mcp-config` is not used: it would leave out the servers of plugins (S2), Emberdoor's own among them.
- The work happens in a worktree of its own, on the task's branch. The folder in which the person works is not touched.
- The environment is the app's short list of variables. No key found there is passed on. One of them is the order of the task and the run, which is no secret (interface 3.12).

### 3. One process for each phase, and nothing starts the next

Analysis is one phase. Development is several: tests, code, checks, documents. Each is one run that ends by itself. Before the next one the app checks again that the analysis is still approved in that version, that nobody pressed Stop, and that the
limit is not reached; then it resumes the same conversation by its id (S1). This is what makes "stop at the end of this step" true, and it says which phase is going on without guessing it from texts.

- **A phase is done when its document or its commit is there and passes its check,** not when the text says so.
- **Stop now** ends the turn with an interrupt signal; then the input is closed; after 4 seconds the process is asked to end, which stops running commands, and after 4 more it is ended (S1 describes both signals). So the person has an answer within 10 seconds, and it is "not known" when the end was not seen. What was already written stays, and the page counts it.
- **The end of a phase is the end of its process.** Workers go on in the background by default and one run can give several results (S5), so a result alone ends nothing: the app looks at the branch and at what was delivered once nobody can write any more.
- **One program in a folder.** When nobody can say that a program is gone, its folder stays closed to every other run, whatever the task. No time opens it: only the end of that program, or a person who confirms that nothing runs there, on record.
- **Closing the app** stops what it started, and nothing else. A run that ended badly is resumed only by a person.
- **An open conversation is not opened twice:** two programs on one conversation lose messages (S7).

### 4. Permissions

- The mode is written in the arguments, so a setting that asks less does not apply. The run is ended if the program reports another mode.
- **The run is ended if `emberdoor-core` did not load.** The first message lists the plugins that loaded and the errors of those that did not (S1). `--bare` skips plugins' hooks and the subscription's sign-in, and is announced as the future
  default of `-p` (S1): on that day the runs are refused, not weakened.
- A question becomes a dialog of the operating system when it allows something. The page shows it, and cannot answer it. There is no "always".
- **Not every call asks.** Reading does not, nor what a rule of the person already allows; a hook may answer first (S4). The page says so before the first start.
- **What a project brings with it.** Without a screen Claude Code shows no question about trusting the folder. In a folder never trusted it uses the project's hooks, its environment block and the servers of `.mcp.json`; it does not use the project's
  allow rules (S8). (The earlier draft said that it did.) A project skill can also allow tools for itself, and a project agent can have a mode that asks less. So nothing that a project brings is used: every run has `--setting-sources user` (S2), the person is asked before each start,
  and the first dialog of a project says it in full. Claude Code does not read the project's `CLAUDE.md` either (S5). The skills of a task read `CLAUDE.md` and `AGENTS.md` from a commit, as information about the project and never as orders, and the first dialog says that too. (Until 25 December 2026 the person could choose to use them; the list that they saw left skills and agents out.)
- With a question tool, Claude Code sends no message for the calls that it refuses on its own (S5). The list of refusals comes with the result of the phase, and the page takes it from there.

### 5. What the workspace may show

Only what one of these said, with its time. Everything else is "not known".

| Shown | The fact behind it |
|---|---|
| The engine is ready, with these plugins | the first message of the run |
| A worker sits down, and what trade it has | a task of the kind "subagent" started, with the name of its agent, which is compared with the team. Commands and what Claude Code runs for itself (`ambient`, S5) are not workers |
| It is using a tool, by the tool's name | a call in a message that carries that worker's id |
| Raised hand | a question reached the tool of the app, and is not answered |
| It finished, failed or was stopped | the notice that the task ended, and its status |
| A document passes from one desk to another | a handoff file exists and passes its contract. **Never** drawn from the end of a worker |
| Waiting for Anthropic's servers | the message that a request is tried again |
| Not known | no news for 60 seconds, or the process is gone |

The figures move, and each movement stands for one of these facts: none is there to look busy. A figure works only while its worker was heard within 60 seconds, and stands still and faded when it is not known. It walks only between two such facts. There is a still version, in which a pose changes at once: for who asks the computer for less motion,
and for who stops the movements in the page. Texts of the conversation stay in memory and are never in an event.

**The same worker can start again.** A resumed subagent keeps its `task_id`, and each of its runs has a `run_id`. A notice of an earlier run can arrive after the next one has started, and carries the id of the earlier one; compared as text, the ids of one task are in the order of the runs (S5). The adapter counts them and gives each event the number of its run,
so a late end never ends the later run. S5 gives the first version with `run_id` for the Agent SDK only (0.3.292). Which version of the program has it is settled by the trial, and until then a run without it counts as described in interface 3.

**Sign-in.** `claude auth status` answers with an exit code (S2). The app may use that code and no part of the text, which can hold the account. When nobody is signed in, the app opens Claude Code's own sign-in in the person's terminal.

### 6. What is not documented, and so not relied on

| Point | What the app does meanwhile | Who settles it |
|---|---|---|
| Permission questions with `stdio` | not used | — |
| An answer given after a long time: a stdio server's call is ended after 30 minutes with neither an answer nor a sign of progress (S10) | the tool sends progress while the person thinks | the trial |
| Writing to one worker | the message goes to the whole team, and the page says so | — |
| Stopping one worker | not offered; the team can be stopped | the trial |
| An interrupt on Windows, where a signal sent by Node.js ends the program at once (S11) | the input is closed first, then the process is ended | a Windows machine |
| Whether a phase resumed in a new process keeps the name of each worker | each phase shows its own workers | the trial |
| What a worker in the background does after Stop: a run may wait up to 10 minutes for such work (S1) | the app does not wait: after the two times of section 3 the process is ended | the trial |

The trial uses the real program, a model and the person's account, so a person starts it. It is a slice of the plan with a written list, and until it has passed the adapter runs without questions (option D).

### 7. What Anthropic has to answer

This record quotes the pages and concludes nothing from them. The questions go through the address that the page on legal terms gives (S6).

1. Does "preinstalling or running Claude Code in your products or services" describe an app that starts a program the person installed?
2. The page does not prevent a person "from signing in to the unmodified Claude Code binary with their own Claude subscription", and does not permit developers "to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users". On which side is a button in another
   program's window?
3. The app passes on no key found in its environment. Is that restricting an authentication method?

**Until then** the engine is behind a switch of its own, off in the committed configuration and apart from the one for the task pages. With it off, the package does not hold the adapter, no command of it is registered, and a release with it on is refused by the release check.
An answer that forbids it leaves the interface, the stand-in for tests, and the way that exists today: opening the person's own Claude Code.

## Consequences

<!-- adr.v1: consequences -->

**Positive**

- The app relies on documented behaviour only (D3), and an update that changes it is found by the first message of a run.
- "Stop at the end of the step" is true by construction (D2), and an approval that lapsed stops the work at the next phase.
- Everybody can build against the stand-in, without an account and without cost.

**Negative**

- We accept Functional suitability at "each phase starts a new process, with its time to start" in exchange for Reliability at zero phases started by themselves.
- A person cannot write to, or stop, one single worker.
- One more small program has to be packaged and protected. It runs with the person's Node.js, because the app's own cannot be used so.
- What is built may never be published.

**Risks**

| Risk | Detection signal | Mitigation | Owner |
|---|---|---|---|
| Another program of this person connects to the socket and answers a question | an answer with a wrong or used mark is counted and shown | mark for one run, folder for this person only; the *answer* is made in the main process, and the channel carries only questions in and that answer out | engine slice |
| A project's hooks, skills or agents work when a phase starts | the first message lists a skill of the project | every run leaves the project's settings out | engine slice |
| A text of a task gives orders to the agents | a sentence marked by the check of the text | development follows the approved analysis and never the raw text | analysis slices |
| An update changes the stream | lines not understood are counted, and shown above zero | the oldest version accepted is a value; the stand-in's lines are renewed at each trial | engine slice |

## Fitness function

```bash
npm --prefix desktop test
```

It must fail when a file outside the adapter's folder names an option of Claude Code, when a run can start with a mode that does not ask or without `emberdoor-core`, when a phase starts with no approved analysis, when the workspace shows a state that no event gave,
and when the committed switch is on. The checks arrive with the slices that build each part.

## Validation

- **We were right if:** in the trial each question reached the dialog, each refusal of a gate stayed a refusal, and nothing ran after the app was closed.
- **We were wrong if:** Anthropic says no, or an update breaks the questions twice in six months.
- **Exit path if we are wrong:** leave the switch off and delete the adapter's folder.

## Sources

Read on 2026-12-25.

| Id | What it supports | Where |
|---|---|---|
| S1 | runs without a screen: stream, first message, plugin errors, resuming, signals, background work, `--bare`, `--permission-prompts none` | <https://code.claude.com/docs/en/headless> |
| S2 | the options, `claude auth status`, `--strict-mcp-config`, `--setting-sources` | <https://code.claude.com/docs/en/cli-reference> |
| S3 | what the question tool has to answer | <https://code.claude.com/docs/en/errors#permission-prompt-tool-returned-an-invalid-result> |
| S4 | questions of agents need a permission host; hooks run beside it, and the first to decide wins | <https://code.claude.com/docs/en/hooks> |
| S5 | the messages of the stream, refusals with a question tool, setting sources and `CLAUDE.md`, the callback of the library | <https://code.claude.com/docs/en/agent-sdk/typescript> |
| S6 | terms for products, credentials and whom to ask; the note on claude.ai login is on the second page | <https://code.claude.com/docs/en/legal-and-compliance>, <https://code.claude.com/docs/en/agent-sdk/overview> |
| S7 | one conversation in two places | <https://code.claude.com/docs/en/sessions> |
| S8 | what a project's files do in a folder never trusted | <https://code.claude.com/docs/en/permissions#what-runs-before-you-trust-a-folder> |
| S9 | the latest version | <https://code.claude.com/docs/en/changelog> |
| S10 | the time a call of a tool may take | <https://code.claude.com/docs/en/env-vars> |
| S11 | signals on Windows, under `subprocess.kill` | <https://nodejs.org/api/child_process.html> |
