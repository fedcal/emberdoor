---
name: choose-pattern
description: Choose how to structure code inside one program, or decide that no pattern is needed. Starts from the forces and a number, compares each option with a plain function or module, and names the price, the warning signs and the idiom in Python, Go and TypeScript. Covers object, functional, concurrency, architectural, distributed, data, front-end state and AI-agent patterns, and hands over what another agent owns. Use when deciding which design pattern fits, how to organise a module, how to stop a growing if/else or switch, whether to add an interface, a repository or a state machine, or when a review finds an abstraction with one implementation.
user-invocable: true
argument-hint: "[the problem, or the pattern someone proposed]"
model: opus
effort: medium
allowed-tools: Read Grep Glob Bash Write Edit Skill
metadata:
  emberdoor.vertical: dev
  emberdoor.io: "a design problem inside one program -> forces + options + choice (or none) -> one line or adr.v1"
license: Apache-2.0
---

# Choose a pattern, or none

A pattern is a price paid to make one kind of change cheap. Paid for a change that never comes, it is
only the price. So the order is: the problem, a number, the plain solution, and then the pattern.

## When NOT to use this

- Two systems exchange data across a network, a team or a vendor: `integration-architect`.
- Where to cut services, which runtime, build or buy: `solution-architect`.
- How many agents, which loop: `emberdoor-ai:agent-architect`.
- The code is hard to read and its structure is fine: rename and split functions first.

## Deliberately not covered

Recognising the patterns a codebase already uses: Step 2 does it by reading, without a tool. Framework
features: the project's own documentation knows them better. Names of patterns for their own sake.

## Step 1 — The forces, before any name

Write down, asking the person for what is missing:

1. What changes, and how often? Name the last two times.
2. What has to stay the same while it changes?
3. Who is hurt today, and how?
4. One to three quality attributes, **each with a number**: "a new payment method in one day", "95% under
   200 ms", "40 editors at once".

With no forces, give no pattern. Answer with these questions, even when the person named a pattern. "Use
the factory pattern here" is a proposal, and the forces decide on it.

## Step 2 — What the code does already

Look for the same force elsewhere in the repository. `find-existing-code` searches by words.

- The code already answers this force in some way: continue that way. If you recommend another, say what it
  costs to have both.
- Describe what you find as a reading ("`orders/store.py:12` looks like a repository: it is the only
  module with queries"), and never as a fact about what the author meant.

## Step 3 — Options

```bash
node "${CLAUDE_SKILL_DIR}/scripts/patterns.mjs" list
node "${CLAUDE_SKILL_DIR}/scripts/patterns.mjs" show strategy state
```

`list` gives the force of each pattern, one line each; `--family` narrows it (`object`, `functional`,
`concurrency`, `architectural`, `distributed`, `data`, `frontend-state`, `ai-agent`). Open with `show` only
the two or three that match a force from Step 1.

Compare at most three options. One is always **none**: a function, a module or a feature of the language.
Say the option in the words of the project's language. In Python a strategy is a function in a dict; in Go
an interface is declared where it is used. A pattern that is missing from the catalogue may still be right:
say that its price comes from you and not from a source.

## Step 4 — The smallest one that meets the numbers

Recommend **none** unless a number from Step 1 rules it out, and say which number.

Refuse a strategy, an observer, ports and adapters, a repository or any interface that has one
implementation and no second one that exists or was agreed. "We might need it" names nobody. A test
double does not count as the second.

Write the choice down and let the script check it:

```json
{
  "problem": "A new carrier means editing one 300-line function.",
  "forces": ["carriers are added every quarter", "the last two broke an existing one"],
  "attributes": [{ "name": "time to add a carrier", "number": "1 day" }],
  "options": [
    { "id": "none", "ruledOutBy": "time to add a carrier" },
    { "id": "strategy", "implementations": ["DHL", "UPS"] }
  ],
  "chosen": "strategy"
}
```

```bash
node "${CLAUDE_SKILL_DIR}/scripts/patterns.mjs" judge choice.json
```

Exit 0 accepted, 1 refused or something to ask (it says what), 2 the file could not be read. The script
checks that the reasoning is complete. It cannot know whether what you wrote is true.

## Step 5 — Record it and keep it true

- **Easy to undo**: one line in the change, with the force and the option not taken.
- **Hard to undo**: `write-adr`, with the forces, the options and what was given up. Beside it, one command
  that fails when the code stops following the choice, made of what the project already has: an import rule,
  a search, a test. Break the rule on purpose once, see it fail, and put that output in the record.

## Exit criteria

1. The forces and at least one number are written, in the person's words.
2. "None" was compared, and the number that ruled it out is named, or it was chosen.
3. The option chosen has its price and its warning signs written next to it.
4. The idiom is that of the project's language.
5. A choice that is hard to undo has an ADR and a command that was seen to fail.
