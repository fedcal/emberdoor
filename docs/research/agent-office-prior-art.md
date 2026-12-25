# Agent office: what exists already, and when not to build ours

Read on 2026-12-25 for milestone M66 (REQ-MKT-012). Stars, licence and last push come from the GitHub
API; everything else comes from each project's README on that day. **"Not said" means that the README does
not say it, not that the project cannot do it.** No code, picture, palette or layout was opened or used.

## The projects

| Project | Stars | Licence | Last push | Form | Where its state comes from | Can it act on a session | Text version of the state |
|---|---:|---|---|---|---|---|---|
| [pixel-agents-hq/pixel-agents](https://github.com/pixel-agents-hq/pixel-agents) (was pablodelucca/pixel-agents) | 10,782 | MIT | 2026-12-14 | VS Code extension and a local web page | hooks, and Claude Code's transcripts, "also read in hooks mode" | yes: launches agents, shows their terminals | not said |
| [rullerzhou-afk/clawd-on-desk](https://github.com/rullerzhou-afk/clawd-on-desk) | 6,976 | AGPL-3.0 | 2026-12-24 | desktop pet | "agent hooks and logs" | yes: Allow or Deny from a card | not said |
| [pixtuoid/pixtuoid](https://github.com/pixtuoid/pixtuoid) | 629 | MIT | 2026-12-25 | drawn in the terminal | a hook and "the agent's own session logs" | brings a terminal to the front; a paired device "may change" some things | yes, an agent dashboard in the terminal |
| [W17ant/Claude-Office](https://github.com/W17ant/Claude-Office) | 482 | MIT | 2026-12-06 | local web page | hooks and status line, written into `~/.claude/settings.json`; its card shows the end of the agent's transcript | yes: "click Allow right in the office" | not said |
| [rolandal/pixel-agents-standalone](https://github.com/rolandal/pixel-agents-standalone) | 60 | MIT | 2026-08-12 | local web page | transcripts | not said | not said |
| [alminisl/agent-office](https://github.com/alminisl/agent-office) | 11 | none: no rights are given | 2026-09-30 | local web page | transcripts and `~/.claude/sessions` | yes: starts, ends and deletes agents | not said |
| [ruvnet/ruflo](https://github.com/ruvnet/ruflo), its console and Mission Control | 85,206 | MIT | 2026-12-25 | pane beside Claude Code, and a terminal program | its own workflows, logs and results | yes, "or give Claude permission to operate the console" | yes: `--plain` prints one frame |

A search of GitHub for "claude code agent office pixel art" gave 173 repositories on the same day.

## What is not a difference any more

REQ-MKT-012 asked for a scope built on what the leaders do not claim. Three of its ideas no longer hold:

- **Hooks as a source.** Four of the seven use them.
- **Nothing leaves the machine.** pixtuoid says "no outbound connections", W17ant says "Nothing leaves your
  machine". We keep the rule because it is right, not because it sets us apart.
- **A pane beside the chat, tokens, cost and replay.** Ruflo's console says it has all four.

## What is left, and is the scope of M66

| Difference | What the README of each leader says instead |
|---|---|
| **It only looks.** No button starts, stops, allows or refuses anything, and no setting of the user is written | pixel-agents launches agents; clawd and Claude-Office answer permission questions; ruflo can operate; pixtuoid is the nearest |
| **It never opens a transcript.** The state comes only from documented hook fields, by a closed list, and no text of the conversation can get into the record | pixel-agents, pixtuoid, clawd, Claude-Office, rolandal and alminisl read transcripts or session logs |
| **It says which Emberdoor gate refused what** (the panel of REQ-ECCP-020, not built yet) | none can: the gates are ours |
| **Silence is shown as unknown**, never as work, and the same state exists as plain text | not said by any, except the text version of pixtuoid and ruflo |

A reader who wants an office to play with, or to command agents from, should use one of the projects above.

## The stop condition

**Before building.** M66 is not built if one project of the table, under a licence that lets people use it,
says in its README all three of these: it takes its state without reading transcripts or session logs; it
cannot act on a session; it gives the same state as text. A user would then have what M66 offers, apart
from the panel of our own gates, which could be a small addition to that project.

*Result on 2026-12-25: not met.* No row has all three. pixtuoid comes nearest and reads session logs.

**While building.** The table is read again before the browser page and the pane are started. If the
condition above is met then, what remains is the recorder, the text view and the panel of our own gates.

**After release.** M66 is frozen, and gets only security fixes, if one quarter after the release that
carries it no person other than the maintainer has opened an issue or a discussion about it, and the
maintainer counts no opt-in installation of his own in daily use. Emberdoor has no telemetry, so nothing
else can be counted.
