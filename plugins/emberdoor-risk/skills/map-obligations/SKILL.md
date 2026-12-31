---
name: map-obligations
description: Tie each rule a business must follow (law, contract, standard) to what it does about it, who answers for it and what shows it, and list the rules with nothing behind them. Use when someone asks "which rules apply to us and are we doing something about each", before an inspection, a big customer's questionnaire or a new market, or when a law or a contract changed. Not for assessing code against a packaged law (emberdoor-legal compliance-scan), for due dates (the obligations calendar) or for deciding what a law requires. Not legal advice.
allowed-tools: Read Grep Glob Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
argument-hint: "[law, contract or area]"
user-invocable: true
model: opus
effort: high
metadata:
  emberdoor.vertical: risk
  emberdoor.io: "sources read today + the owner's answers -> .emberdoor/registers/obligation-controls.json, checked"
license: Apache-2.0
---

# Map each obligation to a control

> **Not legal advice.** The map shows what a source said on a day and what the business says it does. Whether
> a rule applies, and whether the control is enough, is for a person who can answer for it.

This map has no due dates. A rule with a date also gets a row in the one calendar, `obligations`
(described by the kernel). Name the row here in its `notes`.

**First: is this work agreed?** Run the check `engagement ready risk` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## Fill it

1. Run `emberdoor.mjs register show obligation-controls` to read the fields and the rules.
2. Ask which sources to start from: the contracts signed, the laws their adviser named, the standards they
   chose. Start with one source and finish it. Ask also in which countries the business works, sells or employs. For these
   run the check `pack-coverage` with the skill `/emberdoor-core:contracts`. A country with no pack is **not covered**:
   write it at the top of your answer, and never use the pack of another country for it.
3. Open the source today. For a law, use the official publication of that country or of the EU, never a
   summary. Search for the rule only: never put the business's name, a customer or words of a contract in a query.
   For a contract, the signed file. Record the address or path, the day, and the `place`: article
   or clause. If you cannot open the official text, say so and write no row from memory.
4. One row is one thing to do. Keep close to the source's words, in your own short sentence, and do not copy
   long passages. A standard sold under licence is cited by number only.
5. `applies` starts as `not-determined`. Show the row to the person and ask. `yes` and `no` carry the name of
   who said it, and `no` carries the reason in `notes`.
6. Look for the control in the project before you ask: a policy, a setting, a test, a scheduled job. Write
   what you found, and in `evidence` the file or the command and its output. **If you find nothing, leave both
   empty.** Nothing found is a gap to show, and never a sign that all is well.

## Check

```bash
emberdoor.mjs register check obligation-controls
```

The command comes from `emberdoor-core` and is on PATH as `emberdoor.mjs`. If it
does not know `register`, `emberdoor-core` is too old: say so and stop, because nothing was checked.

| Result | Do this |
|---|---|
| 0 | Say how many obligations are mapped, from which sources, and which sources were not read. |
| 1 | `no-control` and `nothing-shows-it` are the gaps: list them first, each with its owner. `applies-not-determined` is a question: list who must answer. |
| 2 | Say what is missing. Nothing was mapped. |

Close with the boundary sentence and the notice the command prints. Never sum the result up as
"compliant", "in order" or "covered".

## What this does not do

- It does not find the obligations nobody named. Say which areas were not looked at, the countries not covered first.
- It does not judge whether a control is enough, and quotes no fine or penalty.

## Names of people

These rows name people, so the file stays out of git unless the user decides otherwise. Say so before writing
it, and give them the line for their ignore file: `.emberdoor/registers/obligation-controls.*` and `.emberdoor/registers/obligations.*`. Never edit their ignore file unasked.
