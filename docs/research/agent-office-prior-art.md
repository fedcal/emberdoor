# Agent office: what exists already, and when not to build ours

Read on 2026-12-25 for milestone M66 (REQ-MKT-012). Stars, licence and last push come from the GitHub
API; everything else comes from each project's README on that day. **"Not said" means that the README does
not say it, not that the project cannot do it.** No code, picture, palette or layout was opened or used.

## The projects

| Project | Stars | Licence | Last push | Works with | Form | Where its state comes from | Can it act on a session | Text version of the state |
|---|---:|---|---|---|---|---|---|---|
| [pixel-agents-hq/pixel-agents](https://github.com/pixel-agents-hq/pixel-agents) (was pablodelucca/pixel-agents) | 10,782 | MIT | 2026-12-14 | Claude Code; others "on the roadmap" | VS Code extension and a local web page | hooks, and Claude Code's transcripts, "also read in hooks mode" | yes: launches agents, shows their terminals | not said |
| [rullerzhou-afk/clawd-on-desk](https://github.com/rullerzhou-afk/clawd-on-desk) | 6,976 | AGPL-3.0 | 2026-12-24 | Claude Code, Codex, Cursor, Copilot, Gemini and more | desktop pet | "agent hooks and logs" | yes: Allow or Deny from a card | not said |
| [pixtuoid/pixtuoid](https://github.com/pixtuoid/pixtuoid) | 629 | MIT | 2026-12-25 | Claude Code, Codex, Copilot CLI and others | drawn in the terminal | a hook and "the agent's own session logs" | brings a terminal to the front; a paired device "may change" some things | yes, an agent dashboard in the terminal |
| [W17ant/Claude-Office](https://github.com/W17ant/Claude-Office) | 482 | MIT | 2026-12-06 | Claude Code; five others marked experimental | local web page | hooks and status line, written into `~/.claude/settings.json`; its card shows the end of the agent's transcript | yes: "click Allow right in the office" | not said |
| [rolandal/pixel-agents-standalone](https://github.com/rolandal/pixel-agents-standalone) | 60 | MIT | 2026-08-12 | Claude Code | local web page | transcripts | not said | not said |
| [rdwnilyas-coder/pixel-hero-agents](https://github.com/rdwnilyas-coder/pixel-hero-agents) | 18 | the README says MIT, GitHub does not recognise it | 2026-06-20 | Claude Code | local web page | transcripts | not said | not said |
| [alminisl/agent-office](https://github.com/alminisl/agent-office) | 11 | none: no rights are given | 2026-09-30 | Claude Code | local web page | transcripts and `~/.claude/sessions` | yes: starts, ends and deletes agents | not said |
| [ruvnet/ruflo](https://github.com/ruvnet/ruflo), its console and Mission Control | 85,206 | MIT | 2026-12-25 | Claude Code, Codex and other MCP clients | pane beside Claude Code, and a terminal program | its own workflows, logs and results | yes, "or give Claude permission to operate the console" | yes: `--plain` prints one frame |

A search of GitHub for "claude code agent office pixel art" gave 173 repositories on the same day. Those not
in the table have 68 stars or fewer (caglarutkuguler/cubicle, rezored/cubicle-crew, Glsme/agent-monitor and
smaller ones); their READMEs were not read, and the stop condition below was not checked against them.

## What is not a difference any more

REQ-MKT-012 asked for a scope built on what the leaders do not claim. Three of its ideas no longer hold:

- **Hooks as a source.** Four of the eight use them.
- **Nothing leaves the machine.** pixtuoid says "no outbound connections", W17ant says "Nothing leaves your
  machine". We keep the rule because it is right, not because it sets us apart.
- **A pane beside the chat, tokens, cost and replay.** Ruflo's console says it has all four.

## What is left, and is the scope of M66

| Difference | What the README of each leader says instead |
|---|---|
| **It only looks.** No button starts, stops, allows or refuses anything, and no setting of the user is written | pixel-agents launches agents; clawd and Claude-Office answer permission questions; ruflo can operate; pixtuoid is the nearest |
| **It never opens a transcript.** The state comes only from documented hook fields, by a closed list, and no text of the conversation can get into the record | pixel-agents, pixtuoid, clawd, Claude-Office, pixel-agents-standalone, pixel-hero-agents and agent-office read transcripts or session logs |
| **It says which Emberdoor gate refused what** (the panel of REQ-ECCP-020) | none can: the gates are ours |
| **Silence is shown as unknown**, never as work, and the same state exists as plain text | not said by any, except the text version of pixtuoid and ruflo |

A reader who wants an office to play with, or to command agents from, should use one of the projects above.

## The lines this rests on

Each is a part of the README read on 2026-12-25, without its bold marks.

| Project | Line |
|---|---|
| pixel-agents | "The office is also where you run them: launch an agent into a project" |
| pixel-agents | "Transcripts are also read in hooks mode for details not present in an event." |
| clawd-on-desk | "Allow or Deny tool requests from a floating card or a global hotkey" |
| clawd-on-desk | "driven by agent hooks and logs" |
| pixtuoid | "and from the agent's own session logs" |
| Claude-Office | "you can click Allow right in the office" |
| Claude-Office | "and the end of the agent's own transcript" |
| pixel-hero-agents | "renders every Claude Code session as a pixel-art character" |
| pixel-agents-standalone | "Watches JSONL transcripts, parses agent activity, serves the UI." |
| agent-office | "stops a running `claude` process with SIGTERM" |
| agent-office | "Transcripts are parsed for titles, prompts, replies, tool calls" |
| ruflo | "or give Claude permission to operate the console" |

## The stop condition

**Before building.** M66 is not built if one project of the table, under a licence that lets people use it,
says in its README all three of these: it takes its state without reading transcripts or session logs; it
cannot act on a session; it gives the same state as text. A user would then have what M66 offers, apart
from the panel of our own gates, which could be a small addition to that project.

*Result on 2026-12-25: not met.* No row has all three. pixtuoid comes nearest and reads session logs.

**While building.** The table is read again before the browser page and the pane are started. If the
condition above is met then, what remains is the recorder, the text view and the panel of our own gates.

*Result on 2026-12-31, before the page and the pane were started: not met.* The eight READMEs were read again
that day. pixtuoid still reads the agent's own session logs. pixel-agents still reads transcripts in hooks mode and
launches agents, and now also describes a kind of read-only mode without its token. The others still read transcripts,
answer permission questions or operate.

**After release.** M66 is frozen, and gets only security fixes, if one quarter after the release that
carries it no person other than the maintainer has opened an issue or a discussion about it, and the
maintainer counts no opt-in installation of his own in daily use. Emberdoor has no telemetry, so nothing
else can be counted.
