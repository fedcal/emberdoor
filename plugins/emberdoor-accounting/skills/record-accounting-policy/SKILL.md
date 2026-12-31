---
name: record-accounting-policy
description: Write down how something is booked when it could be booked in more than one way - who decided it, which paragraph of the framework it is about, what was not chosen and why - so that next year it is done the same way. Use when someone asks "do we expense this or spread it", "how did we do this last year", or when an accountant gives an instruction. Never decides, and never copies the text of a standard.
user-invocable: true
argument-hint: "\"<what the choice is about>\""
model: sonnet
effort: medium
allowed-tools: Read Grep Glob WebFetch Bash(emberdoor.mjs register show *) Bash(emberdoor.mjs register check *) Bash(emberdoor.mjs register example *)
disallowed-tools: mcp__*
metadata:
  emberdoor.vertical: accounting
  emberdoor.io: "a choice + its paragraph -> accounting-policies register + adr.v1"
license: Apache-2.0
---

# Record an accounting policy

A choice nobody wrote down is made again every year, each time a little differently. A person makes it, usually the accountant. You
write it so that it can be found.

**First: is this work agreed?** Run the check `engagement ready accounting` with the skill `/emberdoor-core:contracts`. If it
does not answer "may start", stop: show the person the missing fields it names and offer
`/emberdoor-business:open-engagement`. Never fill them in yourself. When it says
that the work is not tied to an engagement, go on, and tell the person so in one line.

## 1. The choice

1. What is it about, in the words of the business? One choice at a time.
2. Which ways of booking it are possible? At least two, or there is nothing to decide.
3. Which framework applies? Ask the accountant. Never assume one from the country or the size of the company.
4. Who decides, and when? "The program did it that way" is not a decision.

If nobody has decided, stop here: write the ways and the question, and give them to the person for the accountant.

## 2. The paragraph

Open the framework where it is published, today, and write its name, the number of the paragraph, the address and the day.
**A pointer, not its text**: standards belong to their publishers. At most 25 words between quotation marks, and only when the words
matter. If the text is behind a payment, write what the person or the accountant read, and that you did not.

## 3. Write it

Before the first row, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/ignore-lines.mjs"` and the `git check-ignore` line it prints. Then one row of
`accounting-policies` (`emberdoor.mjs register show accounting-policies`), and:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/policy-pointer-check.mjs"
```

0: the choice has its paragraph, page and person. 1: something is missing, or too much was quoted. 2: no register.

A row is never changed when the policy changes: a new one is written, with its day.

## 4. The decision record

The same choice as `adr.v1`, so that it stands with the other decisions of the project. Check it with
`/emberdoor-core:contracts`. The number is the next free one of the project's records.

```json
{
  "schema": "adr.v1", "producedBy": "record-accounting-policy", "number": 12,
  "title": "Small tools are a cost in the month they are bought", "status": "accepted", "date": "2026-01-02",
  "deciders": ["Ada Example"],
  "context": "Tools below the amount agreed with the accountant can be booked in two ways. Example framework 1, paragraph 12, read on 2026-01-02.",
  "options": [
    { "name": "A cost in the month", "pros": ["one entry"], "cons": ["a month with many tools looks worse"] },
    { "name": "Spread over the life of the tool", "pros": ["the cost follows the use"], "cons": ["a list to keep for small amounts"] }
  ],
  "decision": "A cost in the month, from 2026-01-01 on.",
  "consequences": { "negative": ["Months cannot be compared without looking at the tools bought."] }
}
```

`status` is `proposed` until the person named has said yes.

## Done when

- [ ] `policy-pointer-check.mjs` answered 0 in this session, or what stopped it is stated.
- [ ] The choice has a person, a day, a paragraph and the way that was not taken.
- [ ] No text of a standard was copied beyond 25 words.
