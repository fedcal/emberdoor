---
name: author-industry-pack
description: Write or revise the data file that tells Emberdoor what an industry expects: its questions, the records with their owners, dated sources and the decisions left to people. Use when no installed pack covers a field or a source has changed. Not for the controls of a law, which go in a compliance pack (emberdoor-legal), or for a stack of tools.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs packs lint *) Bash(emberdoor.mjs industry packs) Write Edit
disallowed-tools: mcp__*
argument-hint: "<industry id>"
user-invocable: true
model: sonnet
effort: high
metadata:
  emberdoor.vertical: industry
  emberdoor.io: "dated sources + a domain brief -> a pack.v5 file that passes emberdoor packs lint"
license: Apache-2.0
---

# Write an industry pack

The format and every fact name are in `${CLAUDE_PLUGIN_ROOT}/packs/INDUSTRY-PACK.md`. The other files of that folder are examples.

1. **Look at one small company of the field.** Which files does it really have: a catalogue, a lot list, a register of
   vehicles? A record nobody keeps helps nobody. Start with two to four, each with an owner.
2. **Read each source yourself**, at the body that publishes it, and note the day. If a page refuses you, write
   `"edition": "unknown"` with the address in `searched` and what happened. Never fill in an edition from memory.
3. **Link the law, do not retell it.** A `law` row names a control of an installed compliance pack. Never copy the text
   of a standard, and paraphrase nothing from one you have not read.
4. **Write the questions** a person of that field can answer with yes or no.
5. **Write what the pack never does** and what it does not cover, and what one person working alone needs.
6. Give a record a `check` where a file can be read: `register` with its columns is enough for most tables.
7. Run `emberdoor.mjs packs lint <file>` and mend what it names.

| Result | Do this |
|---|---|
| 0 | Show the pack and its sources to someone who works in that field. Write in `basis` who read it, or that nobody has. |
| 1 | Each line names what to mend. |
| 2 | The file could not be read. |

## What this does not do

It writes no control and no verdict. A pack is a list of questions and records with dated sources.

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it does not know `industry`, or says
that the plugin is not enabled, say so and stop: nothing was checked.
