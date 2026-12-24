---
title: Write your own rules
description: Turn a project rule into one the gates apply to every write and shell command, test it with examples, and know what it cannot see.
sidebar:
  order: 3
last_reviewed: "2026-12-24"
---

Use this page when a sentence in `CLAUDE.md` is not enough: "never edit `generated/`", "do not publish
from a session". A rule in `.foundry/rules.json` is checked by the write and shell gates at every
call, whatever the agent remembers.

Prerequisites: a project with `.foundry/` (run `foundry init`), and a text editor. You write the file.
When an agent wants to change it, the Write and Edit tools ask you first and a shell command is denied.

## Write the first rule

1. Start from the example: `foundry rules example > .foundry/rules.json`. Run it in your own terminal.
2. Keep the rules you need and change them:

   ```json
   {
     "schema": "rules.v1",
     "rules": [{
       "id": "no-generated-edits",
       "kind": "path",
       "action": "block",
       "paths": ["generated/**"],
       "message": "Files under generated/ are written by the build. Change the source and run the build.",
       "reason": "A hand edit is lost at the next build.",
       "examples": { "stops": ["generated/client.ts"], "passes": ["src/client.ts"] }
     }]
   }
   ```

3. Run `foundry rules check`. It exits `0` when the file can be applied and every example does what it
   says, `1` with one line per problem, `2` when there is no file to read or the examples together take
   longer than 5 seconds. `foundry doctor` runs the same check with the same limit.
4. Commit the file, so the whole team has the same rules.

The agent receives `message` and then `reason`, exactly as you wrote them. `foundry rules list` shows
you the reason beside each rule.

## The four kinds

| `kind` | Stops | Needs | May have |
|---|---|---|---|
| `path` | a write to a file, by tool or by a shell command whose target can be read | `paths` | `except` |
| `command` | a Bash or PowerShell command that matches | `pattern` | `ignoreCase` |
| `content` | a write that adds matching text. Text already in the file does not count | `pattern` | `paths`, `except`, `ignoreCase` |
| `mode` | every file write while the file says `"mode": "<name>"` | `mode` | `except` |

`paths` and `except` are globs, as in `protectedPaths`. They start from the folder that holds the
`.foundry/` of the file, wherever the session is. `pattern` is a JavaScript regular expression.

A file can have more than one name, because a link leads somewhere else. `paths` applies when one of its
names matches. `except` releases it only when all of them do: a link inside an excepted folder does not
open the folder it leads to.

`action` is `block` or `warn`. `block` denies the call. `warn` lets it run and adds your message to what
the agent reads. There is no action that allows something: a rule can only restrict, and never releases
a built-in gate.

A `mode` is how you say "read only for now": add `"mode": "review"` to the file to enter it and remove
the line to leave it. The system's temporary folder stays writable.

## Let a rule go

- `"expires": "2027-03-31"` in the rule: it stops applying after that day, and `foundry rules check` says so.
- One exception: an entry with `"gate": "rule:no-generated-edits"` in `.foundry/overrides.json`, with a
  reason and an end date. See [Override or disable a gate](/foundry/en/how-to/override-a-gate/).
- `enforcement: "off"` stops every gate, your rules included. `enforcement: "warn"` does not soften them:
  the rule already says whether it blocks or warns.

Where projects are nested, the rules of every governing `.foundry/` apply together.

## When the file is wrong

A rules file that cannot be read or is not valid is not ignored: every write and shell command is
denied with the exact problem, until the file is corrected. The agent may still propose the correction
with the Write or Edit tool, and you are asked before it is written.

The same holds for a file above one of these limits: 128 KB, 200 rules, 500 globs, 200 characters for one
glob and 16,384 for all of them, 1,000 characters for a pattern.

The built-in gates judge a call before your rules do. Whatever the file holds, it does not delay or hide
a denial of theirs. When a built-in gate has a question for you, your `block` rules answer first.

A pattern has 250 ms on one text, and all your rules have 3 seconds on one call, the reading of the files
included. What is not checked in that time counts as a match for a `block` rule.
`"onTimeout": "report"`, on a rule with a `pattern`, lets the call run and records it instead. The limits
are times on a clock, measured on macOS only: a very busy machine can reach them with a harmless pattern.

## See what fired

`foundry gates report --rules` adds one row per rule. Without `--rules` the report leaves your ids out,
because it is made to be pasted in public. When the rules file cannot be applied, `--rules` says so and
exits `2`.

## What a rule cannot see

- **Other programs.** `node build.js` is one command to the gate; the files that script writes are not judged.
- **Text put together while a command runs.** A variable or a substitution can hide a match from a `command` rule.
- **Files written by MCP tools.**
- **Meaning.** A rule compares text and paths. "Keep functions small" cannot be written here.

A rules file is also text that a repository gives to your agent. When you open a project someone else
wrote, its messages reach the agent as written, like its `CLAUDE.md`. Foundry introduces them as
"A rule of this project" and does not filter them. Read `.foundry/rules.json` before you work in a
repository you do not trust.

## Verify

Ask the agent to edit `generated/client.ts`. The call is denied and shows `rule:no-generated-edits` and
your message. `foundry doctor` has a line that says how many rules are in force.
