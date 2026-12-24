# 0011. Talk to agents by starting the person's own Claude Code, behind a port

<!-- adr.v1: number + title -->

- **Status:** proposed. What is built is not connected to the application. It is connected after the maintainer's trial and Anthropic's answers, both listed below
- **Date:** 2026-12-24
- **Deciders:** maintainer. The weights below are the architect's assumption
- **Decision class:** two-way door while no installer is distributed. The port keeps it so afterwards: another way to reach agents is one more adapter
- **Supersedes:** —
- **Superseded by:** —
- **Review by:** before the first version that shows a conversation

Numbers 0008 and 0009 are taken by records on branches not merged when this was written.

## Context

<!-- adr.v1: context -->

On 2026-12-24 the maintainer asked that the desktop application show the agents at work as if they were in an
office, and let a person talk with them and with the command line. Today the application opens the person's
own Claude Code in a terminal through its documented link, and knows nothing of what happens there.

What the official documentation says (read on 2026-12-24 for Claude Code 2.1.358):

- A program can start Claude Code without a screen and exchange JSON lines with it (S1, S2).
- **No way to write to one subagent is documented** for another program. A person can do it in the terminal (S3).
- A session that is open elsewhere can be read, not joined (S4).
- Without a screen the program never asks whether a folder is trusted, and runs the hooks and tool servers of
  the project (S5).

Constraints treated as fixed (not decided here):

- No sign-in, credential or session token passes through the application. The program is unmodified, and each
  person signs in to it by themselves (S6; the coordinator's hard rule).
- Only a person's click answers a request of the program, and what Foundry's gates refuse stays refused.
- The application has no runtime dependency beyond its window (ADR-0010).
- One stream of events, the one of milestone M66.

## Decision drivers

<!-- adr.v1: drivers[] -->

| # | Driver (source → stimulus → response measure) | 25010 characteristic | Weight |
|---|---|---|---|
| D1 | A person who does not use a terminal writes to a session → commands typed in a terminal = 0 | Interaction capability | 20 |
| D2 | The program asks whether a call may run → requests answered without a person's click = 0, gates switched off = 0 | Security | 25 |
| D3 | Anthropic reads what the application does → open questions about the terms = 0 | Compatibility | 15 |
| D4 | Claude Code is updated → undocumented options relied on = 0 | Maintainability | 10 |
| D5 | The application is built on three systems → runtime packages added = 0, native modules = 0 | Maintainability | 15 |
| D6 | An agent starts, waits or ends → it is shown in ≤ 1 s, without reading internal files | Functional suitability | 15 |
| | | **Total** | **100** |

## Considered options

<!-- adr.v1: options[] -->

### Option A — Start the person's own Claude Code without a screen (proposed)

`claude --print` with JSON lines in and out. Partial text, permission requests, stopping, resuming, a spending
limit and what each agent does all come on the same pipes. Against it: the option that sends permission
requests to the program that started it, `--permission-prompt-tool stdio`, is used by Anthropic's own
libraries and is not in the command-line reference (S2, S7).

### Option B — Anthropic's Agent SDK

It does the same through documented functions. It is not under an open licence ("All rights reserved"), it is a
runtime package in an Apache-2.0 application, and its page says that, unless previously approved, third-party
products may not offer claude.ai login (S8).

### Option C — A terminal inside the window

xterm.js draws it and node-pty runs it, both MIT. The first needs a browser's document, which ADR-0010 keeps out
of the screens. The second is a native module whose stable version, 1.1.0, has no ready-made build for Linux,
and which builds itself at installation, where this repository runs no install scripts. It asks the person to
use a terminal, and gives the office no data.

### Option D — Keep what exists, and add a list

The link that opens the person's terminal, and `claude agents --json --all` for which sessions exist. Everything
is documented, and nobody can talk to a session from the application.

## Scoring

0 = fails the driver, 5 = meets it fully.

| Driver | Weight | A | B | C | D |
|---|---|---|---|---|---|
| D1 no terminal | 20 | 4 | 4 | 1 | 1 |
| D2 only a person allows | 25 | 4 | 4 | 5 | 5 |
| D3 terms are clear | 15 | 2 | 1 | 2 | 4 |
| D4 documented | 10 | 2 | 5 | 5 | 5 |
| D5 nothing added | 15 | 5 | 1 | 1 | 5 |
| D6 the office has data | 15 | 5 | 5 | 0 | 1 |
| **Weighted total** | **100** | **380** | **335** | **240** | **345** |

**Sensitivity.** A leads D by 35. If the terms turn out to forbid A (D3 = 0) the lead is 5, and a prohibition is
not a score: A is dropped. B passes A only if a non-open runtime package becomes acceptable.

## Decision outcome

<!-- adr.v1: decision -->

**Option A, behind a port, with option D shipped first and kept beside it.**

- The port is `desktop/src/core/agents/port.mjs`. The adapter is `desktop/src/computer/agents/claude-session.mjs`.
- The mode that asks before each call is written in the list of options at every start. The session is stopped
  if the program reports another mode, or if `foundry-core` is missing or did not load.
- Starting a session needs a yes in a dialog of the system that says what will run. So does each call that asks.
  The window can only ask for the question to be put, and there is no "always".
- **Not every call asks.** Claude Code lets a call go without a request when it only reads, or when an allow rule in the
  settings of the person or of the project already covers it (S5). Without a screen, the rules of a project count without
  a question about trust. The dialog at the start says so. Showing those rules before the start is proposed, not built.
- A call that cannot be shown whole cannot be allowed there. For the tools that write a file, a long text is
  given by its length, and is whole in the window.
- A message for one agent is refused. It is not sent to the conversation in its place.
- Texts stay in memory, and reach the window when the person opens that conversation. The application writes none.
  Claude Code keeps its own transcript, as always.
- A session that is open elsewhere is not opened here too: two programs on one session lose messages (S9).
- Closing the application ends the sessions it started, and no other.

**The strongest argument against this choice.** The part that matters most for safety, the permission request, rests
on an option that Anthropic uses and does not document for others. An update can change it. If it stops asking,
nothing runs unseen, because the documented default without a screen is to refuse; but the function is lost
until the adapter is changed. For that case the adapter can start with `--permission-prompts none`, which is
documented and refuses whatever would ask. The maintainer can choose it from the start.

## Consequences

<!-- adr.v1: consequences -->

- **Good:** the office has data without spending, and without a recorder. A person can write, read, allow, refuse
  and stop without a terminal. No package is added.
- **Good:** use is shown when the program reports it, as an estimate, and "not known" otherwise. A limit set by the
  person is passed to the program, which may go a little beyond it (S1).
- **Bad (functional suitability):** nobody can talk to one agent from the application. It can be stopped.
- **Bad (maintainability):** the adapter follows a program that changes often. It refuses versions older than 2.1.302.
- **Bad (interaction capability):** a person whose key is only in an environment variable is not signed in, because
  the application passes no key on.
- **Risk:** a project brings allow rules that let its agents run calls that nobody sees. Detection: the list of rules the
  program can give (`list_permission_rules`, in the types of the SDK). Owner: maintainer, before the first version.
- **Risk:** `--bare`, which skips hooks, is announced as the future default without a screen (S1). Detection: the
  session is stopped because Foundry's gates are missing. Owner: maintainer.

## What Anthropic has to confirm

To ask through <https://www.anthropic.com/contact-sales>, the address the page on legal terms gives (S6). This record
quotes and concludes nothing.

1. "Preinstalling or running Claude Code in your products or services … requires agreeing to our Commercial Terms of
   Service." Does it apply to an application that starts a program the person installed?
2. With a subscription: the Consumer Terms exclude access "through automated or non-human means" except with a key
   or "where we otherwise explicitly permit it" (S10), while the page on legal terms does not prevent a person "from
   signing in to the unmodified Claude Code binary with their own Claude subscription" (S6). Does the second cover
   messages that the person writes in another program's window?
3. Does the SDK's note on claude.ai login (S8) reach an application that uses the program and not the SDK?
4. The application passes on no key found in its own environment. Is that "restricting an authentication method" (S6)?

Until they are answered, option D can be shown, and option A stays unconnected.

## Fitness function

```bash
npm --prefix desktop test
```

It fails when a session can start with less asking, when a command of the window allows a call, when a text enters
an event, when a session without Foundry's gates goes on, when a session of another project is reached, or when
the application leaves one of its sessions running.

## Validation

- **We were right if:** in the trial with the real program every request reaches the dialog, a refusal of a gate stays a
  refusal, and nothing is left running after the application closes, on three systems.
- **We were wrong if:** Anthropic says no, or an update breaks the permission request twice in six months.
- **Exit path if we are wrong:** delete `claude-session.mjs` and keep the list, the link and the reader of M66.

**Not proven yet**, because it needs the real program and a message to a model: the handshake, the exact form of a
permission answer, stopping an agent, the spending limit, and what happens on Windows and Linux. The tests use a
stand-in whose messages match the types published with the SDK 0.3.358.

## Sources

Read on 2026-12-24.

| Id | What it supports | Where |
|---|---|---|
| S1 | JSON lines, spending limit, `--bare`, waiting for background work | <https://code.claude.com/docs/en/headless>, <https://code.claude.com/docs/en/cli-reference> |
| S2 | the messages and the permission request | <https://code.claude.com/docs/en/agent-sdk/typescript> |
| S3 | writing to a subagent in the terminal | <https://code.claude.com/docs/en/sub-agents> |
| S4 | the list of sessions | <https://code.claude.com/docs/en/agent-view> |
| S5 | what runs before a folder is trusted | <https://code.claude.com/docs/en/permissions> |
| S6 | the terms for products, credentials, names, and whom to ask | <https://code.claude.com/docs/en/legal-and-compliance> |
| S7 | `stdio` as the name of the permission tool, also in the code of the TypeScript package 0.3.358 | <https://github.com/anthropics/claude-agent-sdk-python>, `src/claude_agent_sdk/_internal/permissions.py` |
| S8 | the note on claude.ai login; the licence is in the package `@anthropic-ai/claude-agent-sdk` 0.3.358 | <https://code.claude.com/docs/en/agent-sdk/overview> |
| S9 | one session in two places | <https://code.claude.com/docs/en/sessions> |
| S10 | automated access, terms effective 2025-10-08 | <https://www.anthropic.com/legal/consumer-terms> |
